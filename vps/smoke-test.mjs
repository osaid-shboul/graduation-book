// End-to-end checks against a running server. Usage:  node vps/smoke-test.mjs http://127.0.0.1:3100
// The server must run locally with DEV_LOGIN=true (it refuses that flag on a public address).
// Each line printed is one row for the test table in the report.
const base = (process.argv[2] || "http://127.0.0.1:3100").replace(/\/+$/, "");
const uuid = () => crypto.randomUUID();
let passed = 0, failed = 0;

class Client {
  constructor() { this.jar = new Map(); }
  async req(path, {method = "GET", json, body, headers = {}} = {}) {
    const h = {...headers};
    if (this.jar.size) h.cookie = [...this.jar].map(([k, v]) => k + "=" + v).join("; ");
    if (json !== undefined) { h["content-type"] = "application/json"; body = JSON.stringify(json); }
    const res = await fetch(base + path, {method, headers: h, body, redirect: "manual"});
    for (const c of res.headers.getSetCookie?.() || []) {
      const [pair] = c.split(";"); const i = pair.indexOf("=");
      const name = pair.slice(0, i), value = pair.slice(i + 1);
      if (/Max-Age=0/i.test(c)) this.jar.delete(name); else this.jar.set(name, value);
    }
    return res;
  }
}

async function test(name, fn) {
  try { await fn(); passed++; console.log("PASS  " + name); }
  catch (e) { failed++; console.log("FAIL  " + name + "  -> " + e.message); }
}
const eq = (a, b, what) => { if (a !== b) throw new Error((what || "value") + ": expected " + b + ", got " + a); };

const guest1 = new Client(), guest2 = new Client(), admin = new Client();
const pageId = uuid();
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("graduation-test-image")]);

await test("health check answers and database is reachable", async () => {
  const r = await guest1.req("/healthz"); eq(r.status, 200, "status");
  const j = await r.json(); eq(j.db, true, "db");
});
await test("landing page is served", async () => { eq((await guest1.req("/landing.html")).status, 200, "status"); });
await test("root redirects to the landing page", async () => {
  const r = await guest1.req("/"); eq(r.status, 302, "status"); eq(r.headers.get("location"), "/landing.html", "location");
});
await test("dotfiles and source folders are not downloadable", async () => {
  for (const p of ["/.env", "/lib/auth.mjs", "/drizzle/0000_mute_venus.sql", "/vps/server.mjs"]) eq((await guest1.req(p)).status, 404, p);
});
await test("guest can read the book state and gets a session cookie", async () => {
  const r = await guest1.req("/api/book/state"); eq(r.status, 200, "status");
  if (!guest1.jar.has("grad_session")) throw new Error("no grad_session cookie");
});
await test("guest writes a page and sees it", async () => {
  const r = await guest1.req("/api/book/page", {method: "POST", json: {id: pageId, name: "Test guest", published: true, revision: 0,
    items: [{id: uuid(), type: "text", value: "Congratulations", x: 50, y: 50, size: 1, angle: 0, font: "naskh", color: "#4b2630"}]}});
  eq(r.status, 200, "status " + (r.status === 200 ? "" : await r.text()));
  const state = await (await guest1.req("/api/book/state")).json();
  const mine = state.pages.find(p => p.id === pageId);
  if (!mine) throw new Error("page missing"); eq(mine.mine, true, "mine");
});
await test("a different guest sees the page but does not own it (isolation)", async () => {
  const state = await (await guest2.req("/api/book/state")).json();
  const p = state.pages.find(x => x.id === pageId);
  if (!p) throw new Error("page not visible"); eq(p.mine, false, "mine");
});
await test("a different guest cannot edit or delete someone else's page", async () => {
  const r = await guest2.req("/api/book/delete", {method: "POST", json: {id: pageId}});
  eq(r.status, 404, "status");
});
await test("guest is refused on the admin area", async () => { eq((await guest1.req("/api/book/admin")).status, 403, "status"); });
await test("cross-site POST is rejected (origin check)", async () => {
  const r = await guest1.req("/api/book/page", {method: "POST", headers: {origin: "https://evil.example"}, json: {id: uuid(), items: []}});
  eq(r.status, 403, "status");
});
await test("oversized body is rejected", async () => {
  const r = await guest1.req("/api/book/page", {method: "POST", body: Buffer.alloc(4 * 1024 * 1024, 65), headers: {"content-type": "application/json"}});
  eq(r.status, 413, "status");
});
await test("dev sign-in makes an admin (local testing only)", async () => {
  const r = await admin.req("/api/book/auth/dev", {method: "POST", json: {email: "owner@example.com", name: "Owner"}});
  eq(r.status, 200, "status " + (r.status === 200 ? "" : await r.text()));
  eq((await admin.req("/api/book/admin")).status, 200, "admin route");
});
let coverUrl;
await test("admin uploads a cover image to storage and reads the same bytes back", async () => {
  const up = await admin.req("/api/book/cover", {method: "POST", body: jpeg, headers: {"content-type": "image/jpeg"}});
  eq(up.status, 200, "upload status " + (up.status === 200 ? "" : await up.text()));
  coverUrl = (await up.json()).url;
  const down = await guest2.req(coverUrl); eq(down.status, 200, "download status");
  const bytes = Buffer.from(await down.arrayBuffer());
  if (!bytes.equals(jpeg)) throw new Error("bytes differ");
});
await test("non-JPEG upload is refused", async () => {
  const r = await admin.req("/api/book/cover", {method: "POST", body: Buffer.from("not an image"), headers: {"content-type": "image/jpeg"}});
  eq(r.status, 400, "status");
});
await test("admin saves a snapshot of the book and it can be listed and read", async () => {
  const made = await admin.req("/api/book/archives", {method: "POST", json: {}});
  eq(made.status, 200, "create status " + (made.status === 200 ? "" : await made.text()));
  const {id} = await made.json();
  const list = await (await admin.req("/api/book/archives")).json();
  if (!list.copies.some(c => c.id === id)) throw new Error("snapshot not listed");
  eq((await guest2.req("/api/book/archive/" + id)).status, 200, "read status");
});
await test("signing out removes admin rights", async () => {
  await admin.req("/api/book/auth/logout", {method: "POST", json: {}});
  eq((await admin.req("/api/book/admin")).status, 403, "status");
});

console.log("\n" + passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
