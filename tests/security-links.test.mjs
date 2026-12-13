import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdtempSync, rmSync} from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {fileURLToPath} from "node:url";
import qrcode from "qrcode-generator";
import {generateOwnerKey, sha256, timingSafeEqualHex} from "../lib/auth.mjs";
import {handleBook} from "../lib/book-api.mjs";
import {defaults} from "../public/book-config.js";
import {openDb} from "../vps/d1-sqlite.mjs";
import {migrate} from "../vps/migrate.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(here, "..");
const migrationsDir = path.join(rootDir, "drizzle");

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

async function createTestEnv(extraEnv = {}) {
  const db = openDb(":memory:");
  migrate(db, migrationsDir, () => {});
  const bucket = createMemoryBucket();
  const now = Date.now();

  const adminId = crypto.randomUUID();
  const ownerId = crypto.randomUUID();
  const adminToken = "a".repeat(64);
  const ownerToken = "b".repeat(64);

  db.raw.prepare("INSERT INTO users(id,email,name,picture,role,created,last_login) VALUES(?,?,?,?,?,?,?)")
    .run(adminId, "admin@example.test", "أدمن", "", "admin", now, now);
  db.raw.prepare("INSERT INTO users(id,email,name,picture,role,created,last_login) VALUES(?,?,?,?,?,?,?)")
    .run(ownerId, "grad@example.test", "الخرّيج", "", "owner", now, now);
  db.raw.prepare("INSERT INTO auth_sessions(token_hash,user_id,created,expires) VALUES(?,?,?,?)")
    .run(await sha256(adminToken), adminId, now, now + 86400000);
  db.raw.prepare("INSERT INTO auth_sessions(token_hash,user_id,created,expires) VALUES(?,?,?,?)")
    .run(await sha256(ownerToken), ownerId, now, now + 86400000);

  const env = {
    DB: db,
    BUCKET: bucket,
    ADMIN_EMAILS: "admin@example.test",
    OWNER_EMAIL: "boss@example.test",
    ...extraEnv
  };

  const req = (endpoint, {
    session = "1",
    authToken = null,
    ownerKey = null,
    localAdmin = false,
    method,
    body,
    book = "book",
    headers: extraHeaders = {}
  } = {}) => {
    const cookies = ["grad_session=" + session.repeat(64)];
    if (authToken) cookies.push("grad_auth=" + authToken);
    const headers = {Cookie: cookies.join("; "), ...extraHeaders};
    if (ownerKey !== null) headers["X-Book-Owner"] = ownerKey;
    const sep = endpoint.includes("?") ? "&" : "?";
    const url = "https://example.test/api/book/" + endpoint + (book === null ? "" : sep + "book=" + encodeURIComponent(book));
    return handleBook(new Request(url, {
      method: method || (body !== undefined ? "POST" : "GET"),
      headers,
      body: body !== undefined ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined
    }), env, localAdmin);
  };

  return {db, bucket, env, req, adminId, ownerId, adminToken, ownerToken};
}

const baseSettingsPayload = (overrides = {}) => ({
  title: defaults.title,
  intro: defaults.intro,
  coverTitle: defaults.coverTitle,
  graduateName: "أسيد",
  design: defaults.design,
  scene: defaults.scene,
  background: defaults.background,
  cloth: defaults.cloth,
  photo: defaults.photo,
  revision: 1,
  ...overrides
});

test("generateOwnerKey produces 43-char URL-safe 256-bit keys and timingSafeEqualHex compares strictly", () => {
  const k1 = generateOwnerKey();
  const k2 = generateOwnerKey();
  assert.equal(k1.length, 43);
  assert.match(k1, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(k1, k2);

  assert.equal(timingSafeEqualHex("deadbeef", "deadbeef"), true);
  assert.equal(timingSafeEqualHex("deadbeef", "deadbeee"), false);
  assert.equal(timingSafeEqualHex("deadbeef", "deadbee"), false);
  assert.equal(timingSafeEqualHex("", ""), false);
  assert.equal(timingSafeEqualHex(null, "deadbeef"), false);
});

test("forged oai-authenticated-* headers are rejected by default on admin and books endpoints", async () => {
  const {db, req} = await createTestEnv();
  try {
    const forgedHeaders = {
      "oai-authenticated-user-id": "attacker-123",
      "oai-authenticated-user-email": "admin@example.test"
    };
    const forgedOwnerEmailHeaders = {
      "oai-authenticated-user-id": "attacker-456",
      "oai-authenticated-user-email": "boss@example.test"
    };

    assert.equal((await req("admin", {headers: forgedHeaders})).status, 403);
    assert.equal((await req("admin", {headers: forgedOwnerEmailHeaders})).status, 403);
    assert.equal((await req("books", {headers: forgedHeaders})).status, 401);
    assert.equal((await req("books", {method: "POST", body: {name: "مزوّر"}, headers: forgedHeaders})).status, 401);

    const state = await (await req("state", {headers: forgedHeaders})).json();
    assert.equal(state.admin, false);
    assert.equal(state.canManage, false);
  } finally {
    db.close();
  }

  // String "true" is also NOT trusted (must be strict boolean true)
  const stringEnv = await createTestEnv({TRUST_OAI_HEADERS: "true"});
  try {
    const res = await stringEnv.req("admin", {
      headers: {
        "oai-authenticated-user-id": "u1",
        "oai-authenticated-user-email": "admin@example.test"
      }
    });
    assert.equal(res.status, 403);
  } finally {
    stringEnv.db.close();
  }

  // Explicit TRUST_OAI_HEADERS: true opts in
  const trustedEnv = await createTestEnv({TRUST_OAI_HEADERS: true});
  try {
    const res = await trustedEnv.req("admin", {
      headers: {
        "oai-authenticated-user-id": "u1",
        "oai-authenticated-user-email": "admin@example.test"
      }
    });
    assert.equal(res.status, 200);
  } finally {
    trustedEnv.db.close();
  }
});

test("Google-created books store no owner_key or owner_key_hash and return ownerKey: null", async () => {
  const {db, req, ownerId, adminId, ownerToken, adminToken} = await createTestEnv();
  try {
    // Regular Google owner (even if they send forCustomer: true, it is ignored)
    const ownerRes = await req("books", {
      authToken: ownerToken,
      body: {name: "دفتر تخرجي", slug: "grad-self", forCustomer: true}
    });
    assert.equal(ownerRes.status, 200);
    const ownerData = await ownerRes.json();
    assert.equal(ownerData.slug, "grad-self");
    assert.equal(ownerData.ownerKey, null);

    const ownerRow = db.raw.prepare("SELECT owner_key, owner_key_hash, owner_user FROM settings WHERE slug='grad-self'").get();
    assert.equal(ownerRow.owner_key, null);
    assert.equal(ownerRow.owner_key_hash, null);
    assert.equal(ownerRow.owner_user, ownerId);

    // Admin creating a personal book (without forCustomer: true)
    const adminSelfRes = await req("books", {
      authToken: adminToken,
      body: {name: "دفتري الشخصي", slug: "admin-self"}
    });
    assert.equal(adminSelfRes.status, 200);
    const adminSelfData = await adminSelfRes.json();
    assert.equal(adminSelfData.ownerKey, null);

    const adminRow = db.raw.prepare("SELECT owner_key, owner_key_hash, owner_user FROM settings WHERE slug='admin-self'").get();
    assert.equal(adminRow.owner_key, null);
    assert.equal(adminRow.owner_key_hash, null);
    assert.equal(adminRow.owner_user, adminId);
  } finally {
    db.close();
  }
});

test("admin customer book stores only owner_key_hash, redacts CliQ fields on GET /owner, and locks financial fields on POST /settings", async () => {
  const {db, req, adminToken} = await createTestEnv();
  try {
    const createRes = await req("books", {
      authToken: adminToken,
      body: {name: "دفتر عميل", slug: "cust-2027", forCustomer: true}
    });
    assert.equal(createRes.status, 200);
    const created = await createRes.json();
    assert.equal(created.slug, "cust-2027");
    assert.equal(typeof created.ownerKey, "string");
    assert.equal(created.ownerKey.length, 43);
    assert.match(created.ownerKey, /^[A-Za-z0-9_-]{43}$/);

    // Plaintext owner_key MUST be NULL; only SHA-256 hash stored
    const row = db.raw.prepare("SELECT owner_key, owner_key_hash, owner_user FROM settings WHERE slug='cust-2027'").get();
    assert.equal(row.owner_key, null);
    assert.equal(row.owner_user, null);
    assert.equal(row.owner_key_hash, await sha256(created.ownerKey));

    // Admin sets CliQ financial configuration on the customer book
    const adminSettingsRes = await req("settings", {
      authToken: adminToken,
      book: "cust-2027",
      body: baseSettingsPayload({
        alias: "OSAIDSHB",
        receiptNames: ["أسيد محمد الشبول"],
        giftsEnabled: true,
        autoApprove: true,
        revision: 1
      })
    });
    assert.equal(adminSettingsRes.status, 200);

    // Admin GET /owner sees full unredacted CliQ config + canManageGifts: true
    const adminOwnerView = await (await req("owner", {authToken: adminToken, book: "cust-2027"})).json();
    assert.equal(adminOwnerView.canManageGifts, true);
    assert.equal(adminOwnerView.settings.alias, "OSAIDSHB");
    assert.deepEqual(adminOwnerView.settings.receiptNames, ["أسيد محمد الشبول"]);

    // Bearer ownerKey GET /owner works, redacts alias & receiptNames, reports canManageGifts: false
    const bearerOwnerRes = await req("owner", {ownerKey: created.ownerKey, book: "cust-2027"});
    assert.equal(bearerOwnerRes.status, 200);
    const bearerOwnerView = await bearerOwnerRes.json();
    assert.equal(bearerOwnerView.canManageGifts, false);
    assert.equal(bearerOwnerView.settings.alias, "");
    assert.deepEqual(bearerOwnerView.settings.receiptNames, []);

    // Wrong ownerKey rejected with 403
    assert.equal((await req("owner", {ownerKey: generateOwnerKey(), book: "cust-2027"})).status, 403);

    // Bearer ownerKey CANNOT change any of the 4 financial fields -> 403
    for (const attempt of [
      {alias: "HACKERCLQ"},
      {receiptNames: ["اسم مزوّر"]},
      {giftsEnabled: false},
      {autoApprove: false}
    ]) {
      const blocked = await req("settings", {
        ownerKey: created.ownerKey,
        book: "cust-2027",
        body: baseSettingsPayload({revision: 2, ...attempt})
      });
      assert.equal(blocked.status, 403, "expected 403 for " + JSON.stringify(attempt));
      const err = await blocked.json();
      assert.match(err.error, /Google/);
    }

    // Bearer ownerKey CAN update non-financial style fields (and omitted / redacted empty alias & receiptNames preserve stored CliQ config)
    const styleEdit = await req("settings", {
      ownerKey: created.ownerKey,
      book: "cust-2027",
      body: baseSettingsPayload({
        coverTitle: "عنوان جديد",
        scene: "jordanCoffee",
        alias: "",
        receiptNames: [],
        revision: 2
      })
    });
    assert.equal(styleEdit.status, 200);

    const stored = JSON.parse(db.raw.prepare("SELECT content FROM settings WHERE slug='cust-2027'").get().content);
    assert.equal(stored.coverTitle, "عنوان جديد");
    assert.equal(stored.scene, "jordanCoffee");
    assert.equal(stored.alias, "OSAIDSHB");
    assert.deepEqual(stored.receiptNames, ["أسيد محمد الشبول"]);
    assert.equal(stored.giftsEnabled, true);
    assert.equal(stored.autoApprove, true);
  } finally {
    db.close();
  }
});

test("POST /api/book/links supports status (no plaintext), rotate (invalidates old), and revoke", async () => {
  const {db, req, adminToken} = await createTestEnv();
  try {
    const created = await (await req("books", {
      authToken: adminToken,
      body: {name: "دفتر روابط", slug: "links-test", forCustomer: true}
    })).json();
    const firstKey = created.ownerKey;

    // status (both explicit and empty body) never reveals plaintext ownerKey
    const statusRes = await req("links", {authToken: adminToken, book: "links-test", body: {action: "status"}});
    assert.equal(statusRes.status, 200);
    assert.deepEqual(await statusRes.json(), {
      slug: "links-test",
      claimed: false,
      hasOwnerLink: true,
      ownerKey: null
    });

    const emptyBodyStatus = await req("links", {authToken: adminToken, book: "links-test", method: "POST"});
    assert.equal(emptyBodyStatus.status, 200);
    assert.deepEqual(await emptyBodyStatus.json(), {
      slug: "links-test",
      claimed: false,
      hasOwnerLink: true,
      ownerKey: null
    });

    // rotate issues a new 43-char key, invalidates firstKey immediately, and stores only hash
    const rotateRes = await req("links", {authToken: adminToken, book: "links-test", body: {action: "rotate"}});
    assert.equal(rotateRes.status, 200);
    const rotated = await rotateRes.json();
    assert.equal(rotated.slug, "links-test");
    assert.equal(rotated.claimed, false);
    assert.equal(rotated.hasOwnerLink, true);
    assert.equal(rotated.ownerKey.length, 43);
    assert.notEqual(rotated.ownerKey, firstKey);

    const rowAfterRotate = db.raw.prepare("SELECT owner_key, owner_key_hash FROM settings WHERE slug='links-test'").get();
    assert.equal(rowAfterRotate.owner_key, null);
    assert.equal(rowAfterRotate.owner_key_hash, await sha256(rotated.ownerKey));

    assert.equal((await req("owner", {ownerKey: firstKey, book: "links-test"})).status, 403);
    assert.equal((await req("owner", {ownerKey: rotated.ownerKey, book: "links-test"})).status, 200);

    // revoke immediately invalidates active key
    const revokeRes = await req("links", {authToken: adminToken, book: "links-test", body: {action: "revoke"}});
    assert.equal(revokeRes.status, 200);
    assert.deepEqual(await revokeRes.json(), {
      slug: "links-test",
      claimed: false,
      hasOwnerLink: false,
      ownerKey: null
    });

    assert.equal((await req("owner", {ownerKey: rotated.ownerKey, book: "links-test"})).status, 403);
    const statusAfterRevoke = await (await req("links", {authToken: adminToken, book: "links-test", body: {action: "status"}})).json();
    assert.equal(statusAfterRevoke.hasOwnerLink, false);
    assert.equal(statusAfterRevoke.ownerKey, null);

    // Invalid action -> 400
    assert.equal((await req("links", {authToken: adminToken, book: "links-test", body: {action: "bogus"}})).status, 400);
  } finally {
    db.close();
  }
});

test("POST /api/book/claim binds owner_user, wipes owner_key_hash, and invalidates old ownerKey immediately", async () => {
  const {db, req, adminToken, ownerToken, ownerId} = await createTestEnv();
  try {
    const created = await (await req("books", {
      authToken: adminToken,
      body: {name: "دفتر ربط", slug: "claim-test", forCustomer: true}
    })).json();
    const bearerKey = created.ownerKey;

    // Unauthenticated claim -> 401
    assert.equal((await req("claim", {ownerKey: bearerKey, book: "claim-test", method: "POST"})).status, 401);

    // Signed-in claim with wrong key -> 403
    assert.equal((await req("claim", {authToken: ownerToken, ownerKey: "wrong-key", book: "claim-test", method: "POST"})).status, 403);

    // Valid claim -> 200
    const claimRes = await req("claim", {authToken: ownerToken, ownerKey: bearerKey, book: "claim-test", method: "POST"});
    assert.equal(claimRes.status, 200);

    const row = db.raw.prepare("SELECT owner_user, owner_key, owner_key_hash FROM settings WHERE slug='claim-test'").get();
    assert.equal(row.owner_user, ownerId);
    assert.equal(row.owner_key, null);
    assert.equal(row.owner_key_hash, null);

    // Old bearer link immediately fails with 403 on owner, state, settings, and claim
    const oldOwnerRes = await req("owner", {ownerKey: bearerKey, book: "claim-test"});
    assert.equal(oldOwnerRes.status, 403);
    assert.match((await oldOwnerRes.json()).error, /تم ربط الدفتر/);
    assert.equal((await req("state", {ownerKey: bearerKey, book: "claim-test"})).status, 403);
    assert.equal((await req("settings", {ownerKey: bearerKey, book: "claim-test", body: baseSettingsPayload()})).status, 403);
    assert.equal((await req("claim", {authToken: ownerToken, ownerKey: bearerKey, book: "claim-test", method: "POST"})).status, 403);

    // Signed-in owner can now manage CliQ settings and cannot rotate a temp link on a claimed book
    const ownerView = await (await req("owner", {authToken: ownerToken, book: "claim-test"})).json();
    assert.equal(ownerView.mine, true);
    assert.equal(ownerView.canManageGifts, true);

    const rotateClaimed = await req("links", {authToken: adminToken, book: "claim-test", body: {action: "rotate"}});
    assert.equal(rotateClaimed.status, 409);

    const statusClaimed = await (await req("links", {authToken: adminToken, book: "claim-test", body: {action: "status"}})).json();
    assert.deepEqual(statusClaimed, {slug: "claim-test", claimed: true, hasOwnerLink: false, ownerKey: null});
  } finally {
    db.close();
  }
});

test("legacy plaintext owner_key upgrades transparently to owner_key_hash on first valid use", async () => {
  const {db, req} = await createTestEnv();
  try {
    db.raw.prepare("INSERT INTO settings(slug,content,revision,owner_key) VALUES('legacy-book','{}',1,'legacy-plain-secret')").run();
    const res = await req("owner", {ownerKey: "legacy-plain-secret", book: "legacy-book"});
    assert.equal(res.status, 200);

    const row = db.raw.prepare("SELECT owner_key, owner_key_hash FROM settings WHERE slug='legacy-book'").get();
    assert.equal(row.owner_key, null);
    assert.equal(row.owner_key_hash, await sha256("legacy-plain-secret"));
  } finally {
    db.close();
  }
});

test("GET /api/book/qr?book=osaid-2027 generates valid SVG encoding /b/osaid-2027", async () => {
  const {db, req} = await createTestEnv();
  try {
    db.raw.prepare("INSERT INTO settings(slug,content,revision) VALUES('osaid-2027','{}',1)").run();

    const res = await req("qr", {book: "osaid-2027"});
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/svg+xml");
    assert.equal(res.headers.get("referrer-policy"), "no-referrer");
    assert.equal(res.headers.get("x-frame-options"), "SAMEORIGIN");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");

    const svg = await res.text();
    assert.match(svg, /^<svg[\s>]/);
    assert.match(svg, /<\/svg>$/);

    const expected = qrcode(0, "M");
    expected.addData("https://example.test/b/osaid-2027");
    expected.make();
    assert.equal(svg, expected.createSvgTag({cellSize: 6, margin: 24, scalable: true}));
  } finally {
    db.close();
  }
});

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const {port} = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

test("VPS server scrubs legacy owner_keys at startup, serves /b/<slug> and /o/<slug> with security headers, and strips oai-authenticated-*", async () => {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), "grad-book-sec-"));
  const port = await getFreePort();
  const baseUrl = "http://127.0.0.1:" + port;
  const coverId = crypto.randomUUID();

  // Pre-seed SQLite DB with legacy plaintext owner_key rows (1 unclaimed, 1 claimed) + cover photo for preload check
  const seedDb = openDb(path.join(dataDir, "book.sqlite"));
  migrate(seedDb, migrationsDir, () => {});
  const now = Date.now();
  const userId = crypto.randomUUID();
  seedDb.raw.prepare("INSERT INTO users(id,email,name,picture,role,created,last_login) VALUES(?,?,?,?,?,?,?)")
    .run(userId, "owner@example.test", "صاحب", "", "owner", now, now);
  seedDb.raw.prepare("INSERT INTO settings(slug,content,revision,owner_key) VALUES(?,?,1,?)")
    .run("osaid-2027", JSON.stringify({photo: "/api/book/image/cover/" + coverId + "?book=osaid-2027"}), "legacy-unclaimed-key");
  seedDb.raw.prepare("INSERT INTO settings(slug,content,revision,owner_key,owner_user) VALUES(?,?,1,?,?)")
    .run("claimed-legacy", "{}", "legacy-claimed-key", userId);
  seedDb.close();

  const child = spawn(process.execPath, [path.join(rootDir, "vps", "server.mjs")], {
    cwd: rootDir,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: "127.0.0.1",
      DATA_DIR: dataDir,
      PUBLIC_URL: baseUrl,
      OWNER_EMAIL: "boss@example.test",
      ADMIN_EMAILS: "admin@example.test"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  try {
    // Wait until /healthz responds
    const deadline = Date.now() + 10000;
    let ready = false;
    while (Date.now() < deadline) {
      try {
        const r = await fetch(baseUrl + "/healthz");
        if (r.ok) { ready = true; break; }
      } catch {}
      await new Promise(r => setTimeout(r, 80));
    }
    assert.equal(ready, true, "vps/server.mjs did not become healthy in time");

    // 1. Startup scrub converted unclaimed key to SHA-256 hash and wiped claimed key completely
    const checkDb = openDb(path.join(dataDir, "book.sqlite"));
    try {
      const unclaimed = checkDb.raw.prepare("SELECT owner_key, owner_key_hash FROM settings WHERE slug='osaid-2027'").get();
      assert.equal(unclaimed.owner_key, null);
      assert.equal(unclaimed.owner_key_hash, createHash("sha256").update("legacy-unclaimed-key", "utf8").digest("hex"));

      const claimed = checkDb.raw.prepare("SELECT owner_key, owner_key_hash FROM settings WHERE slug='claimed-legacy'").get();
      assert.equal(claimed.owner_key, null);
      assert.equal(claimed.owner_key_hash, null);
    } finally {
      checkDb.close();
    }

    // 2. Clean short visitor route /b/<slug> returns 200 HTML (no redirect) with cover preload + security headers
    const bRes = await fetch(baseUrl + "/b/osaid-2027", {redirect: "manual"});
    assert.equal(bRes.status, 200);
    assert.match(bRes.headers.get("content-type") || "", /text\/html/);
    assert.equal(bRes.headers.get("referrer-policy"), "no-referrer");
    assert.equal(bRes.headers.get("x-frame-options"), "SAMEORIGIN");
    assert.equal(bRes.headers.get("x-content-type-options"), "nosniff");
    const bHtml = await bRes.text();
    assert.ok(bHtml.includes('/api/book/image/cover/' + coverId + '?book=osaid-2027&amp;w=960'));

    // 3. Clean short owner route /o/<slug> returns 200 owner.html (no redirect) with security headers
    const oRes = await fetch(baseUrl + "/o/osaid-2027", {redirect: "manual"});
    assert.equal(oRes.status, 200);
    assert.match(oRes.headers.get("content-type") || "", /text\/html/);
    assert.equal(oRes.headers.get("referrer-policy"), "no-referrer");
    assert.equal(oRes.headers.get("x-frame-options"), "SAMEORIGIN");
    assert.equal(oRes.headers.get("x-content-type-options"), "nosniff");
    const oHtml = await oRes.text();
    assert.ok(oHtml.includes('src="/owner.js"'));

    // 4. Invalid short routes return 404
    assert.equal((await fetch(baseUrl + "/b/a/b", {redirect: "manual"})).status, 404);
    assert.equal((await fetch(baseUrl + "/o/bad.slug", {redirect: "manual"})).status, 404);

    // 5. Forged oai-authenticated-* headers stripped at VPS boundary & rejected by API + API security headers present
    const forgedApi = await fetch(baseUrl + "/api/book/admin?book=osaid-2027", {
      headers: {
        "oai-authenticated-user-id": "spoof",
        "oai-authenticated-user-email": "admin@example.test"
      }
    });
    assert.equal(forgedApi.status, 403);
    assert.equal(forgedApi.headers.get("referrer-policy"), "no-referrer");
    assert.equal(forgedApi.headers.get("x-frame-options"), "SAMEORIGIN");
    assert.equal(forgedApi.headers.get("x-content-type-options"), "nosniff");
  } finally {
    child.kill();
    await new Promise(resolve => child.once("exit", resolve));
    rmSync(dataDir, {recursive: true, force: true});
  }
});
