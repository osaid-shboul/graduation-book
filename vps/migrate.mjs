// Applies drizzle/*.sql in order, once each, and remembers what it applied.
// On Cloudflare you would run these by hand with `wrangler d1 execute`; here the server does it at startup.
import {readdirSync, readFileSync} from "node:fs";
import path from "node:path";

export function migrate(db, dir, log = console.log) {
  const raw = db.raw;
  raw.exec("CREATE TABLE IF NOT EXISTS _migrations(name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)");
  const done = new Set(raw.prepare("SELECT name FROM _migrations").all().map(r => r.name));
  const files = readdirSync(dir).filter(f => /^\d+_.*\.sql$/.test(f)).sort();
  for (const file of files) {
    if (done.has(file)) continue;
    const statements = readFileSync(path.join(dir, file), "utf8")
      .split("--> statement-breakpoint").map(s => s.trim()).filter(Boolean);
    raw.exec("BEGIN");
    try {
      for (const s of statements) raw.exec(s);
      raw.prepare("INSERT INTO _migrations(name, applied_at) VALUES(?, ?)").run(file, Date.now());
      raw.exec("COMMIT");
      log("migration applied: " + file);
    } catch (e) {
      raw.exec("ROLLBACK");
      throw new Error("migration " + file + " failed: " + e.message);
    }
  }
}
