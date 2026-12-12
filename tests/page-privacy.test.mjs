import assert from "node:assert/strict";
import {readdirSync, readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import test from "node:test";
import {handleBook} from "../lib/book-api.mjs";

test("visitors read published pages of the shared book and only edit their own", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const migrations = new URL("../drizzle/", import.meta.url);
    for (const file of readdirSync(migrations).filter(f => f.endsWith(".sql")).sort()) {
      db.exec(readFileSync(new URL(file, migrations), "utf8"));
    }
    const env = {DB: {prepare(sql) {
      const query = db.prepare(sql);
      return {bind: (...args) => ({
        first: () => query.get(...args),
        all: () => ({results: query.all(...args)}),
        run: () => ({meta: query.run(...args)})
      })};
    }}};
    db.exec("INSERT INTO settings(slug,content,revision,owner_key) VALUES ('book','{}',0,'first-key'),('other','{}',0,'other-key')");
    async function request(session, path, body, key, book="book") {
      const headers = {Cookie: "grad_session="+session.repeat(64)};
      if (key !== undefined) headers["X-Book-Owner"] = key;
      return handleBook(new Request("https://example.test/api/book/"+path+"?book="+book, {
        method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body)
      }), env);
    }
    async function pages(session, key) {
      const response = await request(session,"state",undefined,key);
      assert.equal(response.status,200);
      return (await response.json()).pages;
    }
    const item = {id:crypto.randomUUID(),type:"text",value:"إهداء"};
    const page = () => ({id:crypto.randomUUID(),items:[item],published:true,revision:0});
    const first=page(), second=page(), draft={...page(),published:false};
    for (const [session,entry] of [["a",first],["b",second],["a",draft]]) {
      assert.equal((await request(session,"page",entry)).status,200);
    }
    const hidden=page(),deleted=page(),other=page();
    for(const entry of [hidden,deleted])assert.equal((await request("b","page",entry)).status,200);
    db.prepare("UPDATE pages SET hidden=1 WHERE id=?").run(hidden.id);
    assert.equal((await request("b","delete",{id:deleted.id})).status,200);
    assert.equal((await request("c","page",other,undefined,"other")).status,200);
    const authorPages=await pages("a");
    assert.deepEqual(new Set(authorPages.map(p=>p.id)),new Set([first.id,second.id,draft.id]));
    assert.deepEqual(new Set(authorPages.filter(p=>p.mine).map(p=>p.id)),new Set([first.id,draft.id]));
    const visitorPages=await pages("c");
    assert.deepEqual(new Set(visitorPages.map(p=>p.id)),new Set([first.id,second.id]));
    assert.ok(visitorPages.every(p=>!p.mine));
    const delivered=await pages("a","first-key");
    assert.deepEqual(new Set(delivered.map(p=>p.id)),new Set([first.id,second.id]));
    assert.ok(delivered.every(p=>!p.mine));
    assert.equal((await request("b","page",{...first,revision:1})).status,409);
    assert.equal((await request("b","delete",{id:first.id})).status,404);
    assert.equal((await request("a","page",{...first,revision:1},"first-key")).status,403);
    assert.equal((await request("a","delete",{id:first.id},"first-key")).status,403);
    assert.equal((await request("a","state",undefined,"first-key","other")).status,403);
    assert.equal((await request("a","page",{...first,revision:1})).status,200);
  } finally {db.close();}
});
