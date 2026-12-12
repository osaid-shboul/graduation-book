// R2-compatible object storage on the local disk.
// lib/book-api.mjs calls bucket.get / put / delete / list the way it would on Cloudflare R2.
// Objects are plain files under one root folder, so backing up = copying that folder.
import {promises as fs, createReadStream} from "node:fs";
import path from "node:path";
import {Readable} from "node:stream";

export function openBucket(rootDir) {
  const root = path.resolve(rootDir);

  // Keys come from validated slugs and UUIDs, but never trust a key to stay inside the folder.
  const safe = key => {
    if (typeof key !== "string" || !key || key.includes("\0")) throw new Error("invalid key");
    const p = path.resolve(root, key);
    if (!p.startsWith(root + path.sep)) throw new Error("invalid key");
    return p;
  };

  return {
    async get(key) {
      const p = safe(key);
      let st;
      try { st = await fs.stat(p); } catch { return null; }
      if (!st.isFile()) return null;
      return {
        key, size: st.size, uploaded: st.mtime,
        get body() { return Readable.toWeb(createReadStream(p)); },
        async arrayBuffer() { const b = await fs.readFile(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); },
        async text() { return fs.readFile(p, "utf8"); },
        async json() { return JSON.parse(await fs.readFile(p, "utf8")); },
      };
    },

    async put(key, value) {
      const p = safe(key);
      await fs.mkdir(path.dirname(p), {recursive: true});
      const data = typeof value === "string" ? value : Buffer.from(await new Response(value).arrayBuffer());
      // Write to a temp file then rename, so a crash never leaves a half-written image.
      const tmp = p + "." + process.pid + ".tmp";
      await fs.writeFile(tmp, data);
      await fs.rename(tmp, p);
      return {key};
    },

    async delete(key) { await fs.rm(safe(key), {force: true}); },

    async list({prefix = ""} = {}) {
      const objects = [];
      const start = prefix.includes("/") ? safe(prefix.slice(0, prefix.lastIndexOf("/"))) : root;
      let entries = [];
      try { entries = await fs.readdir(start, {recursive: true, withFileTypes: true}); } catch { return {objects, truncated: false}; }
      for (const e of entries) {
        if (!e.isFile() || e.name.endsWith(".tmp")) continue;
        const full = path.join(e.parentPath ?? e.path, e.name);
        const key = path.relative(root, full).split(path.sep).join("/");
        if (!key.startsWith(prefix)) continue;
        const st = await fs.stat(full);
        objects.push({key, size: st.size, uploaded: st.mtime});
      }
      return {objects, truncated: false};
    },
  };
}
