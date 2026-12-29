import { MIGRATIONS, TABLE_NAMES, type TableName } from '../db/schema.ts';
import type { Db, Row } from '../db/types.ts';
import type { Snapshot, SyncProvider } from './provider.ts';

const state = (db: Db, key: string) => db.get<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', [key])?.value ?? null;
const setState = (db: Db, key: string, value: string | null) => db.run('INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [key, value]);

export const lastSync = (db: Db) => state(db, 'last_sync');
export const pending = (db: Db) => db.get<{ n: number }>('SELECT COUNT(*) AS n FROM change_log')!.n;
/** Forces the next sync to send everything, for example to another Google account. */
export function resetSync(db: Db) { setState(db, 'first_done', null); setState(db, 'last_sync', null); }

/** Sends changed tables. Safe to repeat: a table is always replaced whole, and changes are forgotten only after success. */
export async function pushChanges(db: Db, provider: SyncProvider, info: Omit<Snapshot, 'tables' | 'schemaVersion' | 'deviceId'>, newId: () => string): Promise<boolean> {
  const first = !state(db, 'first_done');
  const takeOver = state(db, 'take_over') === '1';
  if (!first && !takeOver && !pending(db)) return false;
  let deviceId = state(db, 'device_id');
  if (!deviceId) { deviceId = newId(); setState(db, 'device_id', deviceId); }
  const upTo = db.get<{ n: number }>('SELECT COALESCE(MAX(seq), 0) AS n FROM change_log')!.n;
  const changed: TableName[] = first ? TABLE_NAMES : db.all<{ table_name: TableName }>('SELECT DISTINCT table_name FROM change_log').map((r) => r.table_name);
  const tables: Partial<Record<TableName, Row[]>> = {};
  for (const t of changed) tables[t] = db.all(`SELECT * FROM ${t} WHERE farm_id = ? ORDER BY rowid`, [info.farmId]);
  await provider.push({ ...info, tables, deviceId, schemaVersion: MIGRATIONS.length }, takeOver);
  db.run('DELETE FROM change_log WHERE seq <= ?', [upTo]); // entries made while sending stay for next time
  setState(db, 'first_done', '1');
  setState(db, 'take_over', null);
  setState(db, 'last_sync', new Date().toISOString());
  return true;
}
