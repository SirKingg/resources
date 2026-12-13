// A stand-in for the Worker's bindings in tests: D1 over node:sqlite (schema.sql applied), R2 in memory.
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

class Stmt {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...args) { return new Stmt(this.db, this.sql, args); }
  async first() { return this.db.prepare(this.sql).get(...this.args) ?? null; }
  async all() { return { results: this.db.prepare(this.sql).all(...this.args) }; }
  async run() { this.db.prepare(this.sql).run(...this.args); return { success: true }; }
}

export function fakeEnv(vars = {}) {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  const files = new Map();
  return {
    DB: {
      prepare: (sql) => new Stmt(db, sql),
      batch: async (stmts) => {
        db.exec("BEGIN");
        try {
          for (const s of stmts) await s.run();
          db.exec("COMMIT");
        } catch (e) {
          db.exec("ROLLBACK");
          throw e;
        }
      },
    },
    FILES: {
      put: async (key, bytes) => { files.set(key, new Uint8Array(bytes)); },
      get: async (key) => (files.has(key) ? { body: files.get(key) } : null),
    },
    files,
    sql: db,
    ...vars,
  };
}
