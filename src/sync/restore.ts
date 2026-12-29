import { MIGRATIONS, TABLE_NAMES } from '../db/schema.ts';
import { transaction, type Db } from '../db/types.ts';
import { SyncError, type RemoteFarm, type SyncProvider } from './provider.ts';

/** Fills an empty phone from the copy. Either everything arrives or nothing does. Returns the farm's id. */
export async function restore(db: Db, provider: SyncProvider, remote: RemoteFarm): Promise<string> {
  const { schemaVersion, tables } = await provider.pull(remote);
  if (schemaVersion > MIGRATIONS.length) throw new SyncError('newer');
  if (!tables.farms?.some((f) => f.id === remote.farmId)) throw new SyncError('damaged', 'farm');
  if (db.get('SELECT id FROM farms LIMIT 1')) throw new Error('This phone already has a farm');
  try {
    transaction(db, () => {
      for (const t of TABLE_NAMES) for (const row of tables[t] ?? []) {
        const cols = Object.keys(row).filter((c) => row[c] !== null);
        db.run(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c]));
      }
      db.run("INSERT INTO sync_state (key, value) VALUES ('take_over', '1') ON CONFLICT (key) DO UPDATE SET value = '1'");
    });
  } catch (e) { throw new SyncError('damaged', String(e)); }
  return remote.farmId;
}
