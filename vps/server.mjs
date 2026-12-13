// Graduation book on a normal server (no Cloudflare): Node http + SQLite file + files on disk.
// The business logic is the same lib/book-api.mjs the Cloudflare version uses.
// Run behind a reverse proxy (Caddy) that terminates HTTPS:  node vps/server.mjs
import http from "node:http";
import {createReadStream, readFileSync, statSync, mkdirSync, promises as fsp} from "node:fs";
import {createHash} from "node:crypto";
import zlib from "node:zlib";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {Readable} from "node:stream";
import {handleBook} from "../lib/book-api.mjs";
import {syncPending, pullChanges} from "../lib/airtable-book.mjs";
import {openDb} from "./d1-sqlite.mjs";
import {openBucket} from "./fs-bucket.mjs";
import {migrate} from "./migrate.mjs";

// sharp makes the screen-sized copies of uploaded photos. Without it (a plain local run) photos are sent full size.
let sharp = null;
try { sharp = (await import("sharp")).default; sharp.cache(false); sharp.concurrency(1); } catch { console.log("sharp not installed: photos are served at full size"); }

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const publicDir = path.join(root, "public");
const e = process.env;

const PORT = Number(e.PORT || 3000);
const HOST = e.HOST || "127.0.0.1";
const DATA_DIR = path.resolve(e.DATA_DIR || path.join(here, "data"));
// The public address users type. It decides the origin check and the Secure cookie flag.
const PUBLIC_URL = (e.PUBLIC_URL || "http://localhost:" + PORT).replace(/\/+$/, "");
const devLogin = e.DEV_LOGIN === "true";
if (devLogin && !/^https?:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(PUBLIC_URL)) {
  // DEV_LOGIN lets anyone sign in as any email. It must never be reachable from the internet.
  throw new Error("DEV_LOGIN=true is only allowed when PUBLIC_URL is localhost.");
}

mkdirSync(path.join(DATA_DIR, "files"), {recursive: true});
const VARIANTS = path.join(DATA_DIR, "variants");
mkdirSync(VARIANTS, {recursive: true});
const DB = openDb(path.join(DATA_DIR, "book.sqlite"));
migrate(DB, path.join(root, "drizzle"));
// One-time scrub: replace any legacy plaintext owner_key values with SHA-256 hashes (or clear if already claimed).
{
  const legacyRows = DB.raw.prepare("SELECT id, owner_key, owner_user FROM settings WHERE owner_key IS NOT NULL").all();
  if (legacyRows.length) {
    const clearClaimed = DB.raw.prepare("UPDATE settings SET owner_key=NULL, owner_key_hash=NULL WHERE id=?");
    const hashKey = DB.raw.prepare("UPDATE settings SET owner_key_hash=?, owner_key=NULL WHERE id=?");
    DB.raw.exec("BEGIN");
    try {
      for (const row of legacyRows) {
        if (row.owner_user || !row.owner_key) {
          clearClaimed.run(row.id);
        } else {
          const hash = createHash("sha256").update(String(row.owner_key), "utf8").digest("hex");
          hashKey.run(hash, row.id);
        }
      }
      DB.raw.exec("COMMIT");
    } catch (err) {
      DB.raw.exec("ROLLBACK");
      throw err;
    }
  }
  DB.raw.prepare("UPDATE settings SET owner_key_hash=NULL WHERE owner_user IS NOT NULL AND owner_key_hash IS NOT NULL").run();
}
const BUCKET = openBucket(path.join(DATA_DIR, "files"));

const env = {
  DB, BUCKET,
  OWNER_EMAIL: e.OWNER_EMAIL || "",
  ADMIN_EMAILS: e.ADMIN_EMAILS || "",
  GOOGLE_CLIENT_ID: e.GOOGLE_CLIENT_ID || "",
  AIRTABLE_TOKEN: e.AIRTABLE_TOKEN || "",
  AIRTABLE_HOOK_SECRET: e.AIRTABLE_HOOK_SECRET || "",
  DEV_LOGIN: devLogin,
  DEFAULT_PORTRAIT: readFileSync(path.join(root, "lib", "default-portrait.webp")).toString("base64"),
};

// ---- Node request/response <-> Web Request/Response (what lib/book-api.mjs speaks) ----
const MAX_BODY = 3 * 1024 * 1024;
const SKIP_HEADERS = new Set([
  "host", "connection", "transfer-encoding", "content-length", "keep-alive", "upgrade",
  "oai-authenticated-user-id", "oai-authenticated-user-email",
]);

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", c => { size += c.length; if (size <= MAX_BODY) chunks.push(c); });
    req.on("end", () => size > MAX_BODY ? reject(Object.assign(new Error("too large"), {status: 413})) : resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function toRequest(req) {
  const url = new URL(req.url, PUBLIC_URL);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (!SKIP_HEADERS.has(k.toLowerCase()) && v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
  }
  let body;
  if (req.method !== "GET" && req.method !== "HEAD") {
    body = await readBody(req);
    headers.set("content-length", String(body.length));
  }
  return new Request(url, {method: req.method, headers, body: body && body.length ? body : undefined});
}

// Which compression the browser accepts: Brotli first (smaller), then gzip.
function pickEncoding(req) {
  const ae = String(req.headers["accept-encoding"] || "");
  return /\bbr\b/.test(ae) ? "br" : /\bgzip\b/.test(ae) ? "gzip" : null;
}
const compress = (buf, enc, fast) => enc === "br"
  ? zlib.brotliCompressSync(buf, {params: {[zlib.constants.BROTLI_PARAM_QUALITY]: fast ? 5 : 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length}})
  : zlib.gzipSync(buf, {level: fast ? 6 : 9});

async function sendWeb(res, webRes, method, req) {
  const headers = {};
  webRes.headers.forEach((v, k) => { if (k !== "set-cookie") headers[k] = v; });
  if (!headers["x-content-type-options"]) headers["x-content-type-options"] = "nosniff";
  if (!headers["referrer-policy"]) headers["referrer-policy"] = "no-referrer";
  if (!headers["x-frame-options"]) headers["x-frame-options"] = "SAMEORIGIN";
  const cookies = webRes.headers.getSetCookie?.() || [];
  if (cookies.length) headers["set-cookie"] = cookies;
  // JSON answers (the book's pages) shrink to a fraction when compressed; photos are already compressed.
  const enc = req && pickEncoding(req);
  if (enc && method !== "HEAD" && webRes.body && /json/.test(headers["content-type"] || "") && !headers["content-encoding"]) {
    const buf = Buffer.from(await webRes.arrayBuffer());
    if (buf.length > 1024) {
      const body = compress(buf, enc, true);
      Object.assign(headers, {"content-encoding": enc, "content-length": body.length, vary: "Accept-Encoding"});
      res.writeHead(webRes.status, headers).end(body);
    } else {
      headers["content-length"] = buf.length;
      res.writeHead(webRes.status, headers).end(buf);
    }
    return;
  }
  res.writeHead(webRes.status, headers);
  if (method === "HEAD" || !webRes.body) { res.end(); return; }
  Readable.fromWeb(webRes.body).on("error", () => res.destroy()).pipe(res);
}

// ---- screen-sized copies of uploaded photos ----
// A phone showing a cover 300 px wide was sent the full 1450 px photo and had to decode all of it.
// /api/book/image/cover/<id>?w=960 sends a WebP copy at most 960 px wide, made once and kept on disk.
// Photos never change (every upload gets a new id), so the copy never goes stale and browsers may keep it a year.
const WIDTHS = [320, 640, 960, 1280, 1600];
const making = new Map();
async function serveVariant(req, res, url) {
  const asked = Number(url.searchParams.get("w")) || 960;
  const w = WIDTHS.find(x => x >= asked) || WIDTHS.at(-1);
  const original = new URL(url); original.searchParams.delete("w");
  const key = createHash("sha256").update(original.pathname + "?" + (original.searchParams.get("book") || "")).digest("hex").slice(0, 32);
  const file = path.join(VARIANTS, key.slice(0, 2), key + "-" + w + ".webp");
  const headers = {"content-type": "image/webp", "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff"};
  try {
    const st = await fsp.stat(file);
    res.writeHead(200, {...headers, "content-length": st.size});
    if (req.method === "HEAD") { res.end(); return; }
    createReadStream(file).on("error", () => res.destroy()).pipe(res);
    return;
  } catch {}
  // Not made yet: get the original through the normal route (same checks as always), then shrink it.
  const origRes = await handleBook(new Request(original, {headers: {"x-forwarded-for": "internal"}}), env, false);
  if (origRes.status !== 200 || !sharp) { await sendWeb(res, origRes, req.method, req); return; }
  const input = Buffer.from(await origRes.arrayBuffer());
  let job = making.get(file);
  if (!job) {
    job = (async () => {
      const out = await sharp(input, {failOn: "none"}).rotate().resize({width: w, height: w, fit: "inside", withoutEnlargement: true}).webp({quality: 78, effort: 4}).toBuffer();
      await fsp.mkdir(path.dirname(file), {recursive: true});
      const tmp = file + "." + process.pid + ".tmp";
      await fsp.writeFile(tmp, out);
      await fsp.rename(tmp, file);
      return out;
    })().finally(() => making.delete(file));
    making.set(file, job);
  }
  let out;
  try { out = await job; } catch (err) {
    console.error("photo resize failed:", err.message);
    res.writeHead(200, {"content-type": "image/jpeg", "cache-control": "public, max-age=86400", "content-length": input.length}).end(input);
    return;
  }
  res.writeHead(200, {...headers, "content-length": out.length});
  res.end(req.method === "HEAD" ? undefined : out);
}

// ---- static files from public/ ----
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json",
};
const REVALIDATE = new Set([".html", ".js", ".css", ".json"]);
const COMPRESSIBLE = new Set([".html", ".css", ".js", ".mjs", ".json", ".svg", ".txt", ".webmanifest"]);
const packedCache = new Map(); // compressed copies made on the fly (only when the build step did not make them)

function cacheControl(pathname, search, ext) {
  // build/ files carry their content hash in the name, and ?v= stamps change with the content: keep for a year.
  if (pathname.startsWith("/build/") || /(^|&)v=/.test(search)) return "public, max-age=31536000, immutable";
  // the OCR engine for receipts changes only with a new library version
  if (pathname.startsWith("/vendor/")) return "public, max-age=31536000, immutable";
  if (REVALIDATE.has(ext)) return "no-cache";
  // pictures, fonts, the OCR engine: a week, then quietly refreshed in the background
  return "public, max-age=604800, stale-while-revalidate=2592000";
}

function parseShortRoute(pathname, prefix) {
  const m = pathname.match(new RegExp("^/" + prefix + "/([^/]+)/?$"));
  if (!m) return null;
  let slug;
  try { slug = decodeURIComponent(m[1]); } catch { return null; }
  return /^[\p{L}\p{N}-]{1,60}$/u.test(slug) ? slug : null;
}

// The shared link is /b/<name> (or legacy book.html?book=<name>). Its biggest picture, the owner's cover photo, is only known after
// the script has run and fetched the book, so the phone sat idle meanwhile. Naming it in the page lets the
// download start together with the stylesheet.
async function serveBookPage(req, res, url, bookSlug = null) {
  const file = path.join(publicDir, "book.html");
  let html;
  try { html = readFileSync(file, "utf8"); } catch { return false; }
  const book = bookSlug || url.searchParams.get("book") || "book";
  let photo = "";
  try {
    const row = await DB.prepare("SELECT content FROM settings WHERE slug=? AND deleted_at IS NULL").bind(book).first();
    photo = JSON.parse(row?.content || "{}").photo || "";
  } catch {}
  if (/^\/api\/book\/image\/cover\/[a-f0-9-]{36}(\?book=[^"&<>\s]*)?$/.test(photo)) {
    const href = photo + (photo.includes("?") ? "&" : "?") + "w=960";
    html = html.replace("</head>", '<link rel="preload" as="image" href="' + href.replace(/&/g, "&amp;") + '" fetchpriority="high"></head>');
  }
  const buf = Buffer.from(html);
  const enc = pickEncoding(req);
  const etag = 'W/"' + createHash("sha1").update(buf).digest("base64url").slice(0, 16) + (enc ? "-" + enc : "") + '"';
  const headers = {
    "content-type": MIME[".html"],
    "cache-control": "no-cache",
    etag,
    vary: "Accept-Encoding",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-frame-options": "SAMEORIGIN",
  };
  if (req.headers["if-none-match"] === etag) { res.writeHead(304, headers).end(); return true; }
  const body = enc ? compress(buf, enc, true) : buf;
  if (enc) headers["content-encoding"] = enc;
  headers["content-length"] = body.length;
  res.writeHead(200, headers).end(req.method === "HEAD" ? undefined : body);
  return true;
}

function serveOwnerPage(req, res, url) {
  return serveStatic(req, res, "/owner.html", url.search.slice(1));
}

function serveStatic(req, res, pathname, search = "") {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return false; }
  const parts = rel.split("/");
  if (rel.includes("\0") || parts.some(s => s === ".." || (s.startsWith(".") && s !== ""))) return false;
  const file = path.join(publicDir, rel);
  if (!file.startsWith(publicDir + path.sep)) return false;
  let st;
  try { st = statSync(file); } catch { return false; }
  if (!st.isFile()) return false;
  const ext = path.extname(file).toLowerCase();
  const enc = COMPRESSIBLE.has(ext) && st.size >= 1024 ? pickEncoding(req) : null;
  const etag = 'W/"' + st.size + "-" + Math.floor(st.mtimeMs) + (enc ? "-" + enc : "") + '"';
  const headers = {
    "content-type": MIME[ext] || "application/octet-stream",
    "cache-control": cacheControl(pathname, search, ext),
    etag, "x-content-type-options": "nosniff",
  };
  if (ext === ".html") {
    headers["referrer-policy"] = "no-referrer";
    headers["x-frame-options"] = "SAMEORIGIN";
  }
  if (COMPRESSIBLE.has(ext)) headers.vary = "Accept-Encoding";
  if (req.headers["if-none-match"] === etag) { res.writeHead(304, headers).end(); return true; }
  if (enc) {
    headers["content-encoding"] = enc;
    // the copy made by the build step, else one made now and kept in memory
    const sibling = file + (enc === "br" ? ".br" : ".gz");
    let packed = null;
    try { const s2 = statSync(sibling); if (s2.mtimeMs >= st.mtimeMs - 1000) packed = readFileSync(sibling); } catch {}
    if (!packed) {
      const k = file + "|" + enc + "|" + st.size + "|" + st.mtimeMs;
      packed = packedCache.get(k);
      if (!packed) { packed = compress(readFileSync(file), enc, st.size > 300000); packedCache.set(k, packed); }
    }
    headers["content-length"] = packed.length;
    res.writeHead(200, headers);
    res.end(req.method === "HEAD" ? undefined : packed);
    return true;
  }
  headers["content-length"] = st.size;
  res.writeHead(200, headers);
  if (req.method === "HEAD") { res.end(); return true; }
  createReadStream(file).on("error", () => res.destroy()).pipe(res);
  return true;
}

// ---- the server ----
const server = http.createServer(async (req, res) => {
  const started = Date.now();
  const quiet = req.url === "/healthz";
  res.on("finish", () => { if (!quiet) console.log(new Date().toISOString() + " " + req.method + " " + (req.url || "").split("?")[0] + " " + res.statusCode + " " + (Date.now() - started) + "ms"); });
  try {
    if (!req.url || !req.url.startsWith("/")) { res.writeHead(400).end(); return; }
    const url = new URL(req.url, PUBLIC_URL), {pathname} = url;

    if (pathname === "/healthz") {
      const row = await DB.prepare("SELECT 1 AS ok").first();
      res.writeHead(200, {"content-type": "application/json", "cache-control": "no-store"});
      res.end(JSON.stringify({status: "ok", db: row?.ok === 1, uptimeSeconds: Math.round(process.uptime())}));
      return;
    }
    if (pathname === "/") { res.writeHead(302, {location: "/landing.html"}).end(); return; }
    if ((req.method === "GET" || req.method === "HEAD") && pathname.startsWith("/api/book/image/cover/") && url.searchParams.has("w")) {
      await serveVariant(req, res, url);
      return;
    }
    if (pathname === "/api/book" || pathname.startsWith("/api/book/")) {
      await sendWeb(res, await handleBook(await toRequest(req), env, false), req.method, req);
      return;
    }
    if (req.method === "GET" || req.method === "HEAD") {
      if (pathname === "/book.html" && await serveBookPage(req, res, url)) return;
      const shortBook = parseShortRoute(pathname, "b");
      if (shortBook && await serveBookPage(req, res, url, shortBook)) return;
      const shortOwner = parseShortRoute(pathname, "o");
      if (shortOwner && serveOwnerPage(req, res, url)) return;
      if (serveStatic(req, res, pathname, url.search.slice(1))) return;
    }
    res.writeHead(404, {"content-type": "text/plain; charset=utf-8"}).end("Not found");
  } catch (err) {
    const status = err.status || 500;
    if (!err.status) console.error("request error:", err);
    if (!res.headersSent) res.writeHead(status, {"content-type": "text/plain; charset=utf-8"});
    res.end(status === 413 ? "Too large" : "Server error");
  }
});

// ---- Airtable sync every 2 minutes (what the Cloudflare cron trigger did) ----
let syncing = false;
async function tick() {
  if (syncing || !env.AIRTABLE_TOKEN) return;
  syncing = true;
  try {
    try { await pullChanges(env); } catch (err) { console.error("Airtable pull:", err.message); }
    await syncPending(env, 8);
  } catch (err) { console.error("Airtable sync:", err.message); }
  finally { syncing = false; }
}
if (env.AIRTABLE_TOKEN) setInterval(tick, 120000).unref();

server.listen(PORT, HOST, () => console.log("graduation book listening on http://" + HOST + ":" + PORT + " (public " + PUBLIC_URL + ", data " + DATA_DIR + ")"));

function shutdown() {
  console.log("shutting down");
  server.close(() => { DB.close(); process.exit(0); });
  setTimeout(() => process.exit(1), 8000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
