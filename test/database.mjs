import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export const schema = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');

// Exercise real SQL, with only the asynchronous D1 envelope adapted for SQLite.
export function openDb() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(schema);
  function prepare(source, args = []) {
    const query = sql.prepare(source);
    const execute = () => {
      const results = query.all(...args).map(row => ({ ...row }));
      return { results, success: true, meta: { changes: sql.prepare('SELECT changes() AS n').get().n } };
    };
    return {
      bind: (...values) => prepare(source, values),
      first: async key => { const row = execute().results[0]; return key ? row?.[key] ?? null : row ?? null; },
      all: async () => execute(),
      run: async () => execute(),
      execute
    };
  }
  const DB = {
    prepare,
    async batch(statements) {
      sql.exec('BEGIN');
      try {
        const result = statements.map(s => s.execute());
        sql.exec('COMMIT');
        return result;
      } catch (err) {
        sql.exec('ROLLBACK');
        throw err;
      }
    }
  };
  return { sql, DB };
}
