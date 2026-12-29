export type Value = string | number | null;
export type Row = Record<string, Value>;

/** The small slice of SQLite the app needs. Implemented by expo-sqlite on the phone and node:sqlite in tests. */
export interface Db {
  exec(sql: string): void;
  run(sql: string, params?: Value[]): void;
  all<T = Row>(sql: string, params?: Value[]): T[];
  get<T = Row>(sql: string, params?: Value[]): T | null;
}

/** Runs fn in one transaction: everything is saved, or nothing is. */
export function transaction<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
