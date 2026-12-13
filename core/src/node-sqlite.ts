import type { DatabaseSync } from 'node:sqlite';
import type { VaultConnection } from './sqlite.ts';

/** Native SQLite executes the same statements as the browser engine. */
export function sqliteConnection(db: DatabaseSync): VaultConnection {
  return {
    run: (sql, parameters = []) =>
      parameters.length ? db.prepare(sql).run(...parameters) : db.exec(sql),
    exec: (sql, parameters = []) => {
      const rows = db.prepare(sql).all(...parameters);
      return [
        {
          values: rows.map((row) =>
            Object.values(row).map((value) => (typeof value === 'bigint' ? Number(value) : value)),
          ),
        },
      ];
    },
  };
}
