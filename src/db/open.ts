import { migrate } from './migrate';
import type { Db } from './types';

// Loaded on use: in a browser, merely importing it takes hold of the database file.
const sqlite = () => require('expo-sqlite') as typeof import('expo-sqlite');

export function openDb(): Db {
  const d = sqlite().openDatabaseSync('farmy.db');
  if (process.env.EXPO_OS !== 'web') d.execSync('PRAGMA journal_mode = WAL');
  const db: Db = {
    exec: (sql) => d.execSync(sql),
    run: (sql, params = []) => void d.runSync(sql, params),
    all: (sql, params = []) => d.getAllSync(sql, params) as never,
    get: (sql, params = []) => d.getFirstSync(sql, params) as never,
  };
  migrate(db);
  return db;
}

/** In a browser preview SQLite loads in the background first; on the phone it is ready at once. */
export const needsLoading = process.env.EXPO_OS === 'web';

/** A browser lets one tab use the database at a time. The others wait here until it is closed. */
export async function loadDb(onWaiting: () => void) {
  const page = globalThis as typeof globalThis & { farmyTab?: Promise<void> };
  // Kept on the page, so a code refresh does not wait for its own lock.
  page.farmyTab ??= new Promise<void>((mine) => {
    const hold = () => { mine(); return new Promise<never>(() => {}); }; // released when the tab closes
    void navigator.locks.request('farmy-db', { ifAvailable: true }, (lock) => {
      if (lock) return hold();
      onWaiting();
      void navigator.locks.request('farmy-db', () => new Promise((r) => setTimeout(r, 500)).then(hold)); // the closed tab needs a moment to let go of the file
    });
  });
  await page.farmyTab;
  await sqlite().openDatabaseAsync('farmy.db');
}
