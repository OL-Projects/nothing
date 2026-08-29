// D1 shim over node:sqlite — implements the subset of the D1 API the worker uses:
// env.DB.prepare(sql).bind(...).first() / .all() / .run()
import { DatabaseSync } from 'node:sqlite';

export function makeD1(schemaSql){
  const db = new DatabaseSync(':memory:');
  db.exec(schemaSql);
  return {
    prepare(sql){
      // node:sqlite uses ? placeholders positionally, same as D1.
      let params = [];
      const api = {
        bind(...args){ params = args; return api; },
        first(){
          const stmt = db.prepare(sql);
          const row = stmt.get(...params);
          return row ?? null;
        },
        all(){
          const stmt = db.prepare(sql);
          const results = stmt.all(...params);
          return { results };
        },
        run(){
          const stmt = db.prepare(sql);
          const info = stmt.run(...params);
          return { meta: { last_row_id: Number(info.lastInsertRowid), changes: Number(info.changes) } };
        },
      };
      return api;
    },
  };
}
