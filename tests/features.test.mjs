import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {handleBook} from "../lib/book-api.mjs";
import {sha256} from "../lib/auth.mjs";
import * as bookConfig from "../public/book-config.js";
const {defaults, starterPrompts, coverDesigns, legacyCoverDesignMap, normalizeCoverDesign, sceneMaterials, sceneGroups, darkScenes, scenePalettes, sceneImages, sceneFonts, fonts} = bookConfig;
import {openDb} from "../vps/d1-sqlite.mjs";
import {migrate} from "../vps/migrate.mjs";

function createMemoryBucket() {
  const store = new Map();
  return {
    store,
    async put(key, value) {
      const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : new Uint8Array(Buffer.from(String(value)));
      store.set(key, {bytes, uploaded: new Date().toISOString(), size: bytes.byteLength});
    },
    async get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      return {body: entry.bytes, arrayBuffer: async () => entry.bytes.buffer};
    },
    async delete(key) {
      store.delete(key);
    },
    async list({prefix = ""} = {}) {
      const objects = [];
      for (const [key, v] of store.entries()) {
        if (key.startsWith(prefix)) objects.push({key, uploaded: v.uploaded, size: v.size});
      }
      return {objects};
    }
  };
}

async function createTestEnv(settingsJson = {}) {
  const db = openDb(":memory:");
  const migrationsDir = new URL("../drizzle/", import.meta.url);
  migrate(db, migrationsDir.pathname.startsWith("/") && process.platform === "win32"
    ? decodeURIComponent(migrationsDir.pathname.slice(1))
    : decodeURIComponent(migrationsDir.pathname), () => {});
  const bucket = createMemoryBucket();

  const now = Date.now();
  const ownerId = crypto.randomUUID();
  const otherUserId = crypto.randomUUID();
  const ownerAuthToken = "1".repeat(64);
  const otherAuthToken = "2".repeat(64);
  db.raw.prepare("INSERT INTO users(id,email,name,picture,role,created,last_login) VALUES(?,?,?,?,?,?,?)")
    .run(ownerId, "grad@example.test", "الخرّيج", "", "owner", now, now);
  db.raw.prepare("INSERT INTO users(id,email,name,picture,role,created,last_login) VALUES(?,?,?,?,?,?,?)")
    .run(otherUserId, "stranger@example.test", "غريب", "", "owner", now, now);
  db.raw.prepare("INSERT INTO auth_sessions(token_hash,user_id,created,expires) VALUES(?,?,?,?)")
    .run(await sha256(ownerAuthToken), ownerId, now, now + 86400000);
  db.raw.prepare("INSERT INTO auth_sessions(token_hash,user_id,created,expires) VALUES(?,?,?,?)")
    .run(await sha256(otherAuthToken), otherUserId, now, now + 86400000);

  db.raw.prepare("INSERT INTO settings(slug,content,revision,owner_user) VALUES ('book',?,1,?)")
    .run(JSON.stringify(settingsJson), ownerId);
  db.raw.prepare("INSERT INTO settings(slug,content,revision,owner_user) VALUES ('other','{}',1,?)")
    .run(otherUserId);
  db.raw.prepare("INSERT INTO settings(slug,content,revision,owner_key_hash,owner_user) VALUES ('unclaimed','{}',1,?,NULL)")
    .run(await sha256("unclaimed-secret"));

  const env = {DB: db, BUCKET: bucket};
  const req = (path, {session = "a", authToken = null, ownerKey = null, localAdmin = false, method, body, book = "book"} = {}) => {
    const cookies = ["grad_session=" + session.repeat(64)];
    if (authToken) cookies.push("grad_auth=" + authToken);
    const headers = {Cookie: cookies.join("; ")};
    if (ownerKey !== null) headers["X-Book-Owner"] = ownerKey;
    const sep = path.includes("?") ? "&" : "?";
    return handleBook(new Request("https://example.test/api/book/" + path + sep + "book=" + book, {
      method: method || (body !== undefined ? "POST" : "GET"),
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    }), env, localAdmin);
  };
  return {db, bucket, env, req, ownerAuthToken, otherAuthToken};
}

test("book-config exports giftEnvelope default and 5 Arabic starterPrompts without reactions", () => {
  assert.equal(defaults.giftEnvelope, true);
  assert.equal(Object.hasOwn(bookConfig, "reactions"), false);
  assert.equal(Array.isArray(starterPrompts), true);
  assert.equal(starterPrompts.length, 5);
  assert.ok(starterPrompts.every(p => typeof p === "string" && p.trim().length > 0));
});

test("GET /api/book/state reports canManage accurately and pages/admin/archives omit reaction", async () => {
  const {db, req, ownerAuthToken, otherAuthToken} = await createTestEnv({});
  try {
    const page1 = crypto.randomUUID();
    const item = text => [{id: crypto.randomUUID(), type: "text", value: text}];

    assert.equal((await req("page", {
      session: "b",
      body: {id: page1, name: "أحمد", items: item("ألف مبروك التخرّج"), published: true, revision: 0}
    })).status, 200);

    // Removed POST /api/book/react endpoint is no longer served or whitelisted for ownerLink
    assert.equal((await req("react", {authToken: ownerAuthToken, body: {id: page1, icon: "heart"}})).status, 404);
    assert.equal((await req("react", {localAdmin: true, body: {id: page1, icon: "heart"}})).status, 404);
    assert.equal((await req("react", {ownerKey: "owner-secret", body: {id: page1, icon: "heart"}})).status, 403);

    // GET /state returns canManage accurately (false for guests/other users/owner-link-only, true for owner/admin)
    const guestState = await (await req("state", {session: "e"})).json();
    assert.equal(guestState.canManage, false);
    assert.equal(guestState.admin, false);
    const guestPage = guestState.pages.find(p => p.id === page1);
    assert.ok(guestPage);
    assert.equal(Object.hasOwn(guestPage, "reaction"), false);

    const ownerState = await (await req("state", {authToken: ownerAuthToken})).json();
    assert.equal(ownerState.canManage, true);
    assert.equal(ownerState.admin, false);

    const otherUserState = await (await req("state", {authToken: otherAuthToken})).json();
    assert.equal(otherUserState.canManage, false);
    assert.equal(otherUserState.admin, false);

    const ownerLinkState = await (await req("state", {book: "unclaimed", ownerKey: "unclaimed-secret"})).json();
    assert.equal(ownerLinkState.canManage, false);
    assert.equal(ownerLinkState.admin, false);
    // Once a book is attached to a Google owner, bearer ownerKey is refused
    assert.equal((await req("state", {ownerKey: "owner-secret"})).status, 403);

    const adminState = await (await req("state", {localAdmin: true})).json();
    assert.equal(adminState.canManage, true);
    assert.equal(adminState.admin, true);

    // GET /admin and GET/POST /archives succeed without a reaction column or property
    const adminData = await (await req("admin", {authToken: ownerAuthToken})).json();
    const adminPage = adminData.pages.find(p => p.id === page1);
    assert.ok(adminPage);
    assert.equal(Object.hasOwn(adminPage, "reaction"), false);

    const currentArchive = await (await req("archives/current", {authToken: ownerAuthToken})).json();
    const currentArchivePage = currentArchive.pages.find(p => p.id === page1);
    assert.ok(currentArchivePage);
    assert.equal(Object.hasOwn(currentArchivePage, "reaction"), false);

    const savedMeta = await (await req("archives", {authToken: ownerAuthToken, method: "POST"})).json();
    const savedCopy = await (await req("archive/" + savedMeta.id)).json();
    const savedCopyPage = savedCopy.pages.find(p => p.id === page1);
    assert.ok(savedCopyPage);
    assert.equal(Object.hasOwn(savedCopyPage, "reaction"), false);
  } finally {
    db.close();
  }
});

test("giftEnvelope defaults to true and persists false/true toggles in POST /api/book/settings", async () => {
  const {db, req, ownerAuthToken} = await createTestEnv({});
  try {
    // Default is true even when settings.content is '{}'
    const initialState = await (await req("state")).json();
    assert.equal(initialState.settings.giftEnvelope, true);

    const basePayload = {
      title: defaults.title,
      intro: defaults.intro,
      coverTitle: defaults.coverTitle,
      graduateName: "نور",
      design: defaults.design,
      scene: defaults.scene,
      background: defaults.background,
      cloth: defaults.cloth,
      photo: defaults.photo,
      giftsEnabled: true
    };

    // Toggle giftEnvelope -> false
    const disableRes = await req("settings", {
      authToken: ownerAuthToken,
      body: {...basePayload, giftEnvelope: false, revision: 1}
    });
    assert.equal(disableRes.status, 200);
    const afterDisable = await (await req("state")).json();
    assert.equal(afterDisable.settings.giftEnvelope, false);
    const archiveDisabled = await (await req("archives/current", {authToken: ownerAuthToken})).json();
    assert.equal(archiveDisabled.settings.giftEnvelope, false);

    // Omitting giftEnvelope preserves existing false value
    const preserveRes = await req("settings", {
      authToken: ownerAuthToken,
      body: {...basePayload, revision: 2}
    });
    assert.equal(preserveRes.status, 200);
    const afterPreserve = await (await req("state")).json();
    assert.equal(afterPreserve.settings.giftEnvelope, false);

    // Toggle giftEnvelope -> true
    const enableRes = await req("settings", {
      localAdmin: true,
      body: {...basePayload, giftEnvelope: true, revision: 3}
    });
    assert.equal(enableRes.status, 200);
    const afterEnable = await (await req("state")).json();
    assert.equal(afterEnable.settings.giftEnvelope, true);

    // Legacy cover design IDs normalize gracefully on write and read without breaking old books
    assert.equal(Object.keys(coverDesigns).length, 11);
    assert.equal(normalizeCoverDesign("full"), "full");
    assert.equal(normalizeCoverDesign("fullFrame"), "fullFrame");
    for (const [oldId, nextId] of Object.entries(legacyCoverDesignMap)) {
      assert.equal(normalizeCoverDesign(oldId), nextId);
      assert.equal(Object.hasOwn(coverDesigns, nextId), true);
    }
    assert.equal(normalizeCoverDesign("bogus"), defaults.design);
    for (const fontKey of Object.values(sceneFonts)) {
      assert.equal(Object.hasOwn(fonts, fontKey), true);
    }
    const legacySave = await req("settings", {
      authToken: ownerAuthToken,
      body: {...basePayload, design: "silk", revision: 4}
    });
    assert.equal(legacySave.status, 200);
    const afterLegacy = await (await req("state")).json();
    assert.equal(afterLegacy.settings.design, "quarterBound");

    const invalidDesign = await req("settings", {
      authToken: ownerAuthToken,
      body: {...basePayload, design: "not-a-real-cover", revision: 5}
    });
    assert.equal(invalidDesign.status, 400);

    // Every scene has palette, group membership, valid dark/font metadata, and real WebP asset files on disk
    const materialsDir = path.resolve("public/assets/materials");
    const groupedKeys = sceneGroups.flatMap(([, keys]) => keys);
    assert.deepEqual([...groupedKeys].sort(), Object.keys(sceneMaterials).sort());
    for (const key of Object.keys(sceneMaterials)) {
      assert.equal(Array.isArray(scenePalettes[key]) && scenePalettes[key].length === 3, true, `palette for ${key}`);
      if (key !== "plain") {
        assert.equal(Array.isArray(sceneImages[key]) && sceneImages[key].length > 0, true, `images for ${key}`);
        for (const file of sceneImages[key]) {
          assert.equal(fs.existsSync(path.join(materialsDir, file)), true, `missing material ${file}`);
        }
      }
    }
    for (const darkKey of darkScenes) {
      assert.equal(Object.hasOwn(sceneMaterials, darkKey), true, `dark scene ${darkKey}`);
    }
    // Saving one of the newly added major scenes succeeds end-to-end
    const majorSave = await req("settings", {
      authToken: ownerAuthToken,
      body: {...basePayload, scene: "itTech", revision: 5}
    });
    assert.equal(majorSave.status, 200);
    const afterMajor = await (await req("state")).json();
    assert.equal(afterMajor.settings.scene, "itTech");
  } finally {
    db.close();
  }
});
