import assert from "node:assert/strict";
import {readdirSync, readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import test from "node:test";
import {handleBook} from "../lib/book-api.mjs";
import {openDb} from "../vps/d1-sqlite.mjs";
import {migrate} from "../vps/migrate.mjs";
import {receiptQuery, releaseReceiptWorker} from "../public/book-receipt.js";

const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);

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

function createTestEnv(settingsJson = {}) {
  const db = openDb(":memory:");
  const migrationsDir = new URL("../drizzle/", import.meta.url);
  migrate(db, migrationsDir.pathname.startsWith("/") && process.platform === "win32"
    ? decodeURIComponent(migrationsDir.pathname.slice(1))
    : decodeURIComponent(migrationsDir.pathname), () => {});
  const bucket = createMemoryBucket();
  db.raw.prepare("INSERT INTO settings(slug,content,revision,owner_key) VALUES ('book',?,1,'owner-secret')")
    .run(JSON.stringify(settingsJson));
  const env = {DB: db, BUCKET: bucket};
  const req = (session, path, {method, body, headers = {}, book = "book"} = {}) => {
    const h = {Cookie: "grad_session=" + session.repeat(64), ...headers};
    const sep = path.includes("?") ? "&" : "?";
    return handleBook(new Request("https://example.test/api/book/" + path + sep + "book=" + book, {
      method: method || (body !== undefined ? "POST" : "GET"),
      headers: h,
      body
    }), env);
  };
  return {db, bucket, env, req};
}

test("API strictly rejects mismatched CliQ receipt names with 422 (zero DB/bucket writes) and auto-approves matching receipts", async () => {
  const {db, bucket, req} = createTestEnv({
    giftsEnabled: true,
    alias: "OSAIDSHB",
    graduateName: "أسيد محمد الشبول",
    receiptNames: ["أسيد محمد الشبول", "Osaid Mohammad Alshboul"],
    autoApprove: true
  });
  try {
    const pageId = crypto.randomUUID();
    const draft = {id: pageId, items: [{id: crypto.randomUUID(), type: "text", value: "ألف مبروك"}], published: false, revision: 0};
    assert.equal((await req("a", "page", {body: JSON.stringify(draft)})).status, 200);

    // 1. Mismatched recipient name -> 422, zero gifts rows, zero bucket objects
    const badNameQuery = new URLSearchParams(receiptQuery({
      ref: "CLQ20261208111111",
      fils: 20000,
      date: "2026-12-08",
      names: ["أحمد خالد العلي"]
    })).toString();
    const resBad = await req("a", "receipt/" + pageId + "?" + badNameQuery, {
      body: JPEG_BYTES,
      headers: {"content-type": "image/jpeg", "content-length": String(JPEG_BYTES.byteLength)}
    });
    assert.equal(resBad.status, 422);
    const badJson = await resBad.json();
    assert.match(badJson.error, /لا يطابق/);
    assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM gifts").get().n, 0);
    assert.equal(bucket.store.size, 0);

    // 2. Empty OCR names -> 422, zero gifts rows, zero bucket objects
    const noNameQuery = new URLSearchParams({ref: "CLQ20261208222222", fils: "20000"}).toString();
    const resEmpty = await req("a", "receipt/" + pageId + "?" + noNameQuery, {
      body: JPEG_BYTES,
      headers: {"content-type": "image/jpeg", "content-length": String(JPEG_BYTES.byteLength)}
    });
    assert.equal(resEmpty.status, 422);
    const emptyJson = await resEmpty.json();
    assert.match(emptyJson.error, /ما قدرنا نطابق/);
    assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM gifts").get().n, 0);
    assert.equal(bucket.store.size, 0);

    // 3. Matching name with 1-char OCR typo -> 200 auto-approved immediately
    const goodQuery = new URLSearchParams(receiptQuery({
      ref: "CLQ20261208333333",
      fils: 25000,
      date: "2026-12-08",
      names: ["أسيد محمد الشيول"]
    })).toString();
    const resGood = await req("a", "receipt/" + pageId + "?" + goodQuery, {
      body: JPEG_BYTES,
      headers: {"content-type": "image/jpeg", "content-length": String(JPEG_BYTES.byteLength)}
    });
    assert.equal(resGood.status, 200);
    const goodJson = await resGood.json();
    assert.equal(goodJson.status, "approved");
    assert.equal(goodJson.fils, 25000);
    assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM gifts WHERE status='approved'").get().n, 1);
    assert.equal(bucket.store.size, 1);

    // 4. Second page matching via CliQ alias (s.alias) -> 200 auto-approved
    const page2 = crypto.randomUUID();
    assert.equal((await req("b", "page", {
      body: JSON.stringify({id: page2, items: [{id: crypto.randomUUID(), type: "text", value: "مبروك"}], published: false, revision: 0})
    })).status, 200);
    const aliasQuery = new URLSearchParams(receiptQuery({
      ref: "CLQ20261208444444",
      fils: 15000,
      date: "2026-12-08",
      names: ["OSAIDSHB"]
    })).toString();
    const resAlias = await req("b", "receipt/" + page2 + "?" + aliasQuery, {
      body: JPEG_BYTES,
      headers: {"content-type": "image/jpeg", "content-length": String(JPEG_BYTES.byteLength)}
    });
    assert.equal(resAlias.status, 200);
    assert.equal((await resAlias.json()).status, "approved");

    // 5. Matching name but missing ref -> saved as pending (not rejected!)
    const page3 = crypto.randomUUID();
    assert.equal((await req("c", "page", {
      body: JSON.stringify({id: page3, items: [{id: crypto.randomUUID(), type: "text", value: "مبروك"}], published: false, revision: 0})
    })).status, 200);
    const pendingQuery = new URLSearchParams(receiptQuery({
      fils: 10000,
      names: ["Osaid Mohammad Alshboul"]
    })).toString();
    const resPending = await req("c", "receipt/" + page3 + "?" + pendingQuery, {
      body: JPEG_BYTES,
      headers: {"content-type": "image/jpeg", "content-length": String(JPEG_BYTES.byteLength)}
    });
    assert.equal(resPending.status, 200);
    assert.equal((await resPending.json()).status, "pending");
  } finally {
    db.close();
  }
});

test("receipt matching falls back to graduateName ONLY when receiptNames is empty", async () => {
  const {db, req} = createTestEnv({
    giftsEnabled: true,
    alias: "GRADALIAS",
    graduateName: "سارة خالد الحديد",
    receiptNames: []
  });
  try {
    const pageId = crypto.randomUUID();
    assert.equal((await req("a", "page", {
      body: JSON.stringify({id: pageId, items: [{id: crypto.randomUUID(), type: "text", value: "مبروك"}], published: false, revision: 0})
    })).status, 200);
    const q = new URLSearchParams({ref: "CLQ20261208555555", fils: "10000", names: JSON.stringify(["سارة خالد الحديد"])}).toString();
    const res = await req("a", "receipt/" + pageId + "?" + q, {
      body: JPEG_BYTES,
      headers: {"content-type": "image/jpeg", "content-length": String(JPEG_BYTES.byteLength)}
    });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).status, "approved");

    // Now set receiptNames to a specific name -> graduateName should no longer match
    db.raw.prepare("UPDATE settings SET content=? WHERE slug='book'").run(JSON.stringify({
      giftsEnabled: true,
      alias: "GRADALIAS",
      graduateName: "سارة خالد الحديد",
      receiptNames: ["سارة محمود العلي"]
    }));
    const page2 = crypto.randomUUID();
    assert.equal((await req("b", "page", {
      body: JSON.stringify({id: page2, items: [{id: crypto.randomUUID(), type: "text", value: "مبروك"}], published: false, revision: 0})
    })).status, 200);
    const q2 = new URLSearchParams({ref: "CLQ20261208666666", fils: "10000", names: JSON.stringify(["سارة خالد الحديد"])}).toString();
    const res2 = await req("b", "receipt/" + page2 + "?" + q2, {
      body: JPEG_BYTES,
      headers: {"content-type": "image/jpeg", "content-length": String(JPEG_BYTES.byteLength)}
    });
    assert.equal(res2.status, 422);
  } finally {
    db.close();
  }
});

test("custom amount souvenirs work when giftsEnabled=false and are blocked/hidden when giftsEnabled=true", async () => {
  const {db, req} = createTestEnv({giftsEnabled: false});
  try {
    const pageId = crypto.randomUUID();
    const souvenirId = crypto.randomUUID();
    const payload = {
      id: pageId,
      name: "صديق",
      published: true,
      revision: 0,
      items: [
        {id: crypto.randomUUID(), type: "text", value: "مبروك التخرج"},
        {id: souvenirId, type: "souvenir", value: "amount", fils: 35500, x: 70, y: 70, size: 1, angle: 0}
      ]
    };
    assert.equal((await req("a", "page", {body: JSON.stringify(payload)})).status, 200);

    // Returned in state with exact value + fils
    const stateOff = await (await req("b", "state")).json();
    const found = stateOff.pages[0].items.find(i => i.id === souvenirId);
    assert.deepEqual({type: found.type, value: found.value, fils: found.fils}, {type: "souvenir", value: "amount", fils: 35500});

    // Invalid custom fils rejected with 400
    for (const badFils of [0, -500, 100000001, 12.5, "35500"]) {
      const badRes = await req("b", "page", {
        body: JSON.stringify({
          id: crypto.randomUUID(),
          published: true,
          revision: 0,
          items: [{id: crypto.randomUUID(), type: "souvenir", value: "amount", fils: badFils}]
        })
      });
      assert.equal(badRes.status, 400, "fils=" + String(badFils) + " must fail");
    }

    // Turn giftsEnabled=true -> existing souvenir is hidden in state & archives, and new souvenir submissions fail with 409
    db.raw.prepare("UPDATE settings SET content=? WHERE slug='book'").run(JSON.stringify({giftsEnabled: true, alias: "OSAIDSHB"}));
    const stateOn = await (await req("b", "state")).json();
    assert.equal(stateOn.pages[0].items.some(i => i.type === "souvenir"), false);
    const archiveOn = await (await req("a", "archives/current", {headers: {"X-Book-Owner": "owner-secret"}})).json();
    assert.equal(archiveOn.pages[0].items.some(i => i.type === "souvenir"), false);

    const blockedRes = await req("c", "page", {
      body: JSON.stringify({
        id: crypto.randomUUID(),
        published: true,
        revision: 0,
        items: [{id: crypto.randomUUID(), type: "souvenir", value: "amount", fils: 35500}]
      })
    });
    assert.equal(blockedRes.status, 409);
  } finally {
    db.close();
  }
});

test("draft-created-early-published-late and concurrent publishes never shift earlier published pages", async () => {
  const {db, req} = createTestEnv({giftsEnabled: false});
  try {
    const item = () => [{id: crypto.randomUUID(), type: "text", value: "ذكرى"}];

    // 1. Guest A creates an early draft (like during receipt upload), force an earlier created timestamp
    const draftA = crypto.randomUUID();
    assert.equal((await req("a", "page", {
      body: JSON.stringify({id: draftA, name: "أ", items: item(), published: false, revision: 0})
    })).status, 200);
    db.raw.prepare("UPDATE pages SET created=1000 WHERE id=?").run(draftA);
    assert.equal(db.raw.prepare("SELECT publish_seq FROM pages WHERE id=?").get(draftA).publish_seq, null);

    // 2. Guest B and Guest C publish pages (slots 1 and 2)
    const pageB = crypto.randomUUID(), pageC = crypto.randomUUID();
    assert.equal((await req("b", "page", {
      body: JSON.stringify({id: pageB, name: "ب", items: item(), published: true, revision: 0})
    })).status, 200);
    assert.equal((await req("c", "page", {
      body: JSON.stringify({id: pageC, name: "ج", items: item(), published: true, revision: 0})
    })).status, 200);

    // 3. Guest A finally publishes their early draft -> MUST get slot 3, AFTER B and C!
    assert.equal((await req("a", "page", {
      body: JSON.stringify({id: draftA, name: "أ", items: item(), published: true, revision: 1})
    })).status, 200);

    const state1 = await (await req("d", "state")).json();
    assert.deepEqual(state1.pages.map(p => p.id), [pageB, pageC, draftA]);

    // 4. Re-editing Page B keeps its original publish_seq = 1 (never moves to end!)
    assert.equal((await req("b", "page", {
      body: JSON.stringify({id: pageB, name: "ب معدل", items: item(), published: true, revision: 1})
    })).status, 200);
    const state2 = await (await req("d", "state")).json();
    assert.deepEqual(state2.pages.map(p => p.id), [pageB, pageC, draftA]);
    assert.equal(db.raw.prepare("SELECT publish_seq FROM pages WHERE id=?").get(pageB).publish_seq, 1);

    // 5. Archive snapshot respects the exact same publish_seq ordering
    const archive = await (await req("a", "archives/current", {headers: {"X-Book-Owner": "owner-secret"}})).json();
    assert.deepEqual(archive.pages.map(p => p.id), [pageB, pageC, draftA]);

    // 6. Concurrent burst of 10 publishes -> all succeed with strictly unique contiguous publish_seq 4..13
    const burstIds = Array.from({length: 10}, () => crypto.randomUUID());
    const results = await Promise.all(burstIds.map((id, i) =>
      req(i.toString(16), "page", {
        body: JSON.stringify({id, name: "ضيف " + i, items: item(), published: true, revision: 0})
      })
    ));
    assert.ok(results.every(r => r.status === 200));

    const seqs = db.raw.prepare("SELECT publish_seq FROM pages WHERE book_key='book' AND published=1 ORDER BY publish_seq").all().map(r => r.publish_seq);
    assert.deepEqual(seqs, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);

    // Earlier published pages are still at indices 0, 1, 2
    const state3 = await (await req("d", "state")).json();
    assert.deepEqual(state3.pages.slice(0, 3).map(p => p.id), [pageB, pageC, draftA]);

    // 7. Deleting and restoring Page B returns it to its original slot (index 0)
    assert.equal((await req("b", "delete", {body: JSON.stringify({id: pageB})})).status, 200);
    const stateDeleted = await (await req("d", "state")).json();
    assert.deepEqual(stateDeleted.pages.slice(0, 2).map(p => p.id), [pageC, draftA]);
    // Owner/admin restores Page B
    const restoreRes = await handleBook(new Request("https://example.test/api/book/restore?book=book", {
      method: "POST",
      headers: {Cookie: "grad_session=" + "a".repeat(64)},
      body: JSON.stringify({id: pageB})
    }), {DB: db, BUCKET: createMemoryBucket()}, true);
    assert.equal(restoreRes.status, 200);
    const stateRestored = await (await req("d", "state")).json();
    assert.deepEqual(stateRestored.pages.slice(0, 3).map(p => p.id), [pageB, pageC, draftA]);
  } finally {
    db.close();
  }
});

test("POST /api/book/page retries once on transient UNIQUE/BUSY conflict and d1-sqlite batch rolls back atomically", async () => {
  const {db, bucket} = createTestEnv({giftsEnabled: false});
  try {
    let failedOnce = false;
    const flakyDb = {
      prepare(sql) {
        const stmt = db.prepare(sql);
        return {
          bind(...args) {
            const bound = stmt.bind(...args);
            return {
              first: (...a) => bound.first(...a),
              all: () => bound.all(),
              async run() {
                if (!failedOnce && /INSERT INTO pages/i.test(sql)) {
                  failedOnce = true;
                  throw new Error("UNIQUE constraint failed: pages.book_key, pages.publish_seq");
                }
                return bound.run();
              }
            };
          }
        };
      }
    };
    const pageId = crypto.randomUUID();
    const res = await handleBook(new Request("https://example.test/api/book/page?book=book", {
      method: "POST",
      headers: {Cookie: "grad_session=" + "e".repeat(64)},
      body: JSON.stringify({
        id: pageId,
        name: "ضيف",
        published: true,
        revision: 0,
        items: [{id: crypto.randomUUID(), type: "text", value: "نجاح"}]
      })
    }), {DB: flakyDb, BUCKET: bucket});
    assert.equal(res.status, 200);
    assert.equal(failedOnce, true);
    assert.equal(db.raw.prepare("SELECT publish_seq FROM pages WHERE id=?").get(pageId).publish_seq, 1);

    // d1-sqlite batch() rolls back atomically on error
    await assert.rejects(() => db.batch([
      db.prepare("INSERT INTO settings(slug,content,revision) VALUES('temp-book','{}',1)"),
      db.prepare("INSERT INTO settings(slug,content,revision) VALUES('temp-book','{}',1)")
    ]));
    assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM settings WHERE slug='temp-book'").get().n, 0);
  } finally {
    db.close();
  }
});

test("0006_publish_seq migration backfills existing published pages per book and leaves drafts null", () => {
  const db = new DatabaseSync(":memory:");
  try {
    const migrations = new URL("../drizzle/", import.meta.url);
    const files = readdirSync(migrations).filter(f => f.endsWith(".sql")).sort();
    for (const file of files.filter(f => f < "0006_")) {
      db.exec(readFileSync(new URL(file, migrations), "utf8"));
    }
    // Seed pre-migration pages across 2 books (published + draft)
    const ins = db.prepare("INSERT INTO pages(id,owner,name,book_key,deleted,content,published,hidden,revision,created) VALUES(?,?,?,?,0,'[]',?,0,1,?)");
    ins.run("p-draft", "g:1", "Draft", "book", 0, 50);
    ins.run("p-b", "g:2", "Second", "book", 1, 200);
    ins.run("p-a", "g:3", "First", "book", 1, 100);
    ins.run("p-other", "g:4", "Other1", "other", 1, 150);

    // Apply 0006 migration
    db.exec(readFileSync(new URL("0006_publish_seq.sql", migrations), "utf8"));

    const rows = db.prepare("SELECT id, book_key, publish_seq, published_at FROM pages ORDER BY book_key, COALESCE(publish_seq, 999), id").all();
    assert.deepEqual(rows.map(r => ({...r})), [
      {id: "p-a", book_key: "book", publish_seq: 1, published_at: 100},
      {id: "p-b", book_key: "book", publish_seq: 2, published_at: 200},
      {id: "p-draft", book_key: "book", publish_seq: null, published_at: null},
      {id: "p-other", book_key: "other", publish_seq: 1, published_at: 150}
    ]);
  } finally {
    db.close();
  }
});

test("receiptQuery omits IBANs/account numbers and releaseReceiptWorker is safe when idle", () => {
  const q = receiptQuery({
    ref: "CLQ202612089999",
    fils: 20000,
    date: "2026-12-08",
    names: ["OSAID ALSHBOUL", "JO94CBJO0010000000000131000302", "1234567890"]
  });
  assert.equal(q.ref, "CLQ202612089999");
  assert.equal(q.fils, "20000");
  assert.equal(q.date, "2026-12-08");
  assert.deepEqual(JSON.parse(q.names), ["OSAID ALSHBOUL"]);

  const qIbanRef = receiptQuery({ref: "JO94CBJO0010", fils: 5000});
  assert.equal(qIbanRef.ref, undefined);
  releaseReceiptWorker();
});
