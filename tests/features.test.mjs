import assert from "node:assert/strict";
import test from "node:test";
import {handleBook} from "../lib/book-api.mjs";
import {sha256} from "../lib/auth.mjs";
import {defaults, reactions, starterPrompts} from "../public/book-config.js";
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

  db.raw.prepare("INSERT INTO settings(slug,content,revision,owner_key,owner_user) VALUES ('book',?,1,'owner-secret',?)")
    .run(JSON.stringify(settingsJson), ownerId);
  db.raw.prepare("INSERT INTO settings(slug,content,revision,owner_key,owner_user) VALUES ('other','{}',1,'other-secret',?)")
    .run(otherUserId);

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

test("book-config exports giftEnvelope default, reactions catalog, and 5 Arabic starterPrompts", () => {
  assert.equal(defaults.giftEnvelope, true);
  assert.deepEqual(Object.keys(reactions), ["heart", "crown", "star", "dua"]);
  for (const key of Object.keys(reactions)) {
    assert.equal(typeof reactions[key].symbol, "string");
    assert.ok(reactions[key].symbol.length > 0);
    assert.equal(typeof reactions[key].label, "string");
    assert.ok(reactions[key].label.length > 0);
  }
  assert.equal(Array.isArray(starterPrompts), true);
  assert.equal(starterPrompts.length, 5);
  assert.ok(starterPrompts.every(p => typeof p === "string" && p.trim().length > 0));
});

test("POST /api/book/react enforces permissions, validates input, and surfaces reactions in state/admin/archives", async () => {
  const {db, req, ownerAuthToken, otherAuthToken} = await createTestEnv({});
  try {
    const page1 = crypto.randomUUID();
    const page2 = crypto.randomUUID();
    const otherBookPage = crypto.randomUUID();
    const item = text => [{id: crypto.randomUUID(), type: "text", value: text}];

    assert.equal((await req("page", {
      session: "b",
      body: {id: page1, name: "أحمد", items: item("ألف مبروك التخرّج"), published: true, revision: 0}
    })).status, 200);
    assert.equal((await req("page", {
      session: "c",
      body: {id: page2, name: "سارة", items: item("ذكرى جميلة"), published: true, revision: 0}
    })).status, 200);
    assert.equal((await req("page", {
      session: "d",
      book: "other",
      body: {id: otherBookPage, name: "خالد", items: item("دفتر آخر"), published: true, revision: 0}
    })).status, 200);

    // 1. Random guest & non-owner signed-in user get 403
    assert.equal((await req("react", {session: "b", body: {id: page1, icon: "heart", note: "شكراً"}})).status, 403);
    assert.equal((await req("react", {authToken: otherAuthToken, body: {id: page1, icon: "heart", note: "شكراً"}})).status, 403);
    // Wrong owner link or other book's owner link gets 403
    assert.equal((await req("react", {ownerKey: "wrong-key", body: {id: page1, icon: "heart"}})).status, 403);
    assert.equal((await req("react", {ownerKey: "other-secret", body: {id: page1, icon: "heart"}})).status, 403);

    // 2. Signed-in book owner stamps reaction with note (trimmed & truncated to 120 chars)
    const longNote = "  " + "ش".repeat(150) + "  ";
    const ownerStampRes = await req("react", {
      authToken: ownerAuthToken,
      body: {id: page1, icon: "heart", note: longNote}
    });
    assert.equal(ownerStampRes.status, 200);
    const ownerStamp = await ownerStampRes.json();
    assert.deepEqual(ownerStamp, {ok: true, reaction: {icon: "heart", note: "ش".repeat(120)}});
    assert.equal(db.raw.prepare("SELECT revision FROM pages WHERE id=?").get(page1).revision, 2);

    // 3. Invalid icons -> 400; invalid ID -> 400; nonexistent / cross-book page -> 404
    for (const badIcon of ["bogus", "toString", 123, "   "]) {
      const badRes = await req("react", {authToken: ownerAuthToken, body: {id: page1, icon: badIcon}});
      assert.equal(badRes.status, 400, "icon=" + String(badIcon) + " should fail 400");
    }
    assert.equal((await req("react", {authToken: ownerAuthToken, body: {id: "not-a-uuid", icon: "star"}})).status, 400);
    assert.equal((await req("react", {authToken: ownerAuthToken, body: {id: crypto.randomUUID(), icon: "star"}})).status, 404);
    assert.equal((await req("react", {authToken: ownerAuthToken, body: {id: otherBookPage, icon: "star"}})).status, 404);

    // 4. X-Book-Owner link holder can update reaction cleanly
    const linkUpdateRes = await req("react", {
      ownerKey: "owner-secret",
      body: {id: page1, icon: "crown", note: "يسعد قلبك يا غالي!"}
    });
    assert.equal(linkUpdateRes.status, 200);
    assert.deepEqual(await linkUpdateRes.json(), {ok: true, reaction: {icon: "crown", note: "يسعد قلبك يا غالي!"}});
    assert.equal(db.raw.prepare("SELECT revision FROM pages WHERE id=?").get(page1).revision, 3);

    // 5. Admin can stamp reaction on page2
    const adminStampRes = await req("react", {
      localAdmin: true,
      body: {id: page2, icon: "dua", note: "الله يبارك فيك"}
    });
    assert.equal(adminStampRes.status, 200);
    assert.deepEqual(await adminStampRes.json(), {ok: true, reaction: {icon: "dua", note: "الله يبارك فيك"}});

    // 6. GET /state returns canManage correctly & includes reaction on each page
    const guestState = await (await req("state", {session: "e"})).json();
    assert.equal(guestState.canManage, false);
    assert.equal(guestState.admin, false);
    assert.deepEqual(guestState.pages.find(p => p.id === page1).reaction, {icon: "crown", note: "يسعد قلبك يا غالي!"});
    assert.deepEqual(guestState.pages.find(p => p.id === page2).reaction, {icon: "dua", note: "الله يبارك فيك"});

    const ownerState = await (await req("state", {authToken: ownerAuthToken})).json();
    assert.equal(ownerState.canManage, true);
    assert.equal(ownerState.admin, false);

    const otherUserState = await (await req("state", {authToken: otherAuthToken})).json();
    assert.equal(otherUserState.canManage, false);

    const adminState = await (await req("state", {localAdmin: true})).json();
    assert.equal(adminState.canManage, true);
    assert.equal(adminState.admin, true);

    // 7. GET /admin includes parsed reaction on each page
    const adminData = await (await req("admin", {authToken: ownerAuthToken})).json();
    assert.deepEqual(adminData.pages.find(p => p.id === page1).reaction, {icon: "crown", note: "يسعد قلبك يا غالي!"});
    assert.deepEqual(adminData.pages.find(p => p.id === page2).reaction, {icon: "dua", note: "الله يبارك فيك"});

    // 8. GET /archives/current AND POST /archives preserve reactions
    const currentArchive = await (await req("archives/current", {ownerKey: "owner-secret"})).json();
    assert.deepEqual(currentArchive.pages.find(p => p.id === page1).reaction, {icon: "crown", note: "يسعد قلبك يا غالي!"});
    assert.deepEqual(currentArchive.pages.find(p => p.id === page2).reaction, {icon: "dua", note: "الله يبارك فيك"});

    const savedMeta = await (await req("archives", {ownerKey: "owner-secret", method: "POST"})).json();
    const savedCopy = await (await req("archive/" + savedMeta.id)).json();
    assert.deepEqual(savedCopy.pages.find(p => p.id === page1).reaction, {icon: "crown", note: "يسعد قلبك يا غالي!"});

    // 9. Clearing reaction with empty icon sets reaction = null and increments revision
    const clearOwnerRes = await req("react", {authToken: ownerAuthToken, body: {id: page1, icon: "", note: ""}});
    assert.equal(clearOwnerRes.status, 200);
    assert.deepEqual(await clearOwnerRes.json(), {ok: true, reaction: null});
    assert.equal(db.raw.prepare("SELECT reaction FROM pages WHERE id=?").get(page1).reaction, null);
    assert.equal(db.raw.prepare("SELECT revision FROM pages WHERE id=?").get(page1).revision, 4);

    // Clearing via X-Book-Owner link also works
    const clearLinkRes = await req("react", {ownerKey: "owner-secret", body: {id: page2, icon: null}});
    assert.equal(clearLinkRes.status, 200);
    assert.deepEqual(await clearLinkRes.json(), {ok: true, reaction: null});

    const stateAfterClear = await (await req("state", {session: "e"})).json();
    assert.equal(stateAfterClear.pages.find(p => p.id === page1).reaction, null);
    assert.equal(stateAfterClear.pages.find(p => p.id === page2).reaction, null);

    // 10. Deleted page cannot be reacted to (404)
    assert.equal((await req("delete", {localAdmin: true, body: {id: page2}})).status, 200);
    assert.equal((await req("react", {localAdmin: true, body: {id: page2, icon: "star"}})).status, 404);

    // 11. Malformed/unknown reaction JSON in DB degrades safely to null everywhere
    db.raw.prepare("UPDATE pages SET reaction=? WHERE id=?").run("{corrupt", page1);
    assert.equal((await (await req("state", {session: "e"})).json()).pages.find(p => p.id === page1).reaction, null);
    db.raw.prepare("UPDATE pages SET reaction=? WHERE id=?").run(JSON.stringify({icon: "invalid", note: "x"}), page1);
    assert.equal((await (await req("admin", {authToken: ownerAuthToken})).json()).pages.find(p => p.id === page1).reaction, null);
    assert.equal((await (await req("archives/current", {ownerKey: "owner-secret"})).json()).pages.find(p => p.id === page1).reaction, null);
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
    const archiveDisabled = await (await req("archives/current", {ownerKey: "owner-secret"})).json();
    assert.equal(archiveDisabled.settings.giftEnvelope, false);

    // Omitting giftEnvelope preserves existing false value
    const preserveRes = await req("settings", {
      ownerKey: "owner-secret",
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
  } finally {
    db.close();
  }
});
