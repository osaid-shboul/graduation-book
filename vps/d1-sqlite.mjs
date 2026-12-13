// D1-compatible wrapper over Node's built-in SQLite (node:sqlite).
// The application code (lib/*.mjs) was written for Cloudflare D1: db.prepare(sql).bind(...).first()/all()/run().
// This file gives it the same shape on a normal Linux server, so lib/ runs unchanged.
// D1 itself is SQLite, so the SQL (and the drizzle migrations) behave the same.
import {DatabaseSync} from "node:sqlite";

const clean = v => v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : v;

export function openDb(file) {
  const raw = new DatabaseSync(file);
  // WAL = readers don't block the writer; foreign_keys=ON matches D1, which enforces them.
  raw.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");

  const make = (sql, args) => ({
    bind: (...a) => make(sql, a),
    async first(column) {
      const row = raw.prepare(sql).get(...args.map(clean));
      if (!row) return null;
      return column === undefined ? {...row} : row[column];
    },
    async all() {
      const results = raw.prepare(sql).all(...args.map(clean)).map(r => ({...r}));
      return {results, success: true, meta: {changes: 0, rows_read: results.length}};
    },
    async run() {
      const r = raw.prepare(sql).run(...args.map(clean));
      return {results: [], success: true, meta: {changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid)}};
    },
  });

  return {
    prepare: sql => make(sql, []),
    async exec(sql) { raw.exec(sql); },
    async batch(statements) {
      raw.exec("BEGIN IMMEDIATE");
      try {
        const out = [];
        for (const s of statements) out.push(await s.run());
        raw.exec("COMMIT");
        return out;
      } catch (e) {
        raw.exec("ROLLBACK");
        throw e;
      }
    },
    raw,
    close() { raw.close(); },
  };
}
