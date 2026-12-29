import { randomUUID } from 'expo-crypto';
import { TABLE_NAMES } from '../db/schema';
import type { Db } from '../db/types';
import type { Farm } from '../domain/farm';
import { money, qty, today } from '../format';
import i18n from '../i18n';
import { googleAuth, signIn, signOut } from './google';
import { SyncError, type RemoteFarm, type SyncProvider } from './provider';
import { lastSync, pending, pushChanges, resetSync } from './push';
import { restore } from './restore';
import { SheetsProvider } from './sheets';
import { getStatus, setStatus } from './status';

/** Swap this line to sync with a backend instead. */
const provider: SyncProvider = new SheetsProvider(googleAuth);

const setting = (db: Db, key: string) => db.get<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key])?.value ?? null;
const setSetting = (db: Db, key: string, value: string | null) => db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [key, value]);

export const connected = (db: Db) => !!setting(db, 'google_email');
export function readStatus(db: Db) { setStatus({ last: lastSync(db), pending: pending(db), ...(!connected(db) ? { state: 'off', error: undefined } : getStatus().state === 'off' ? { state: 'idle' } : {}) }); }

export async function connectGoogle(db: Db) {
  const email = await signIn();
  if (!email) throw new SyncError('auth');
  if (setting(db, 'google_last') !== email) resetSync(db); // another account starts with a full copy
  setSetting(db, 'google_email', email);
  setSetting(db, 'google_last', email);
}
export async function disconnectGoogle(db: Db) { await signOut(); setSetting(db, 'google_email', null); readStatus(db); }

function summary(farm: Farm): string[][] {
  const t = i18n.t.bind(i18n) as unknown as (k: string, v?: object) => string;
  const info = farm.info();
  const m = (n: number) => money(n, info).replace(/[\u2066\u2069]/g, '');
  const q = (n: number, u: string) => qty(n, u).replace(/[\u2066\u2069]/g, '');
  const o = farm.overview();
  const year = today().slice(0, 4);
  const p = farm.profit({ from: `${year}-01-01`, to: `${year}-12-31` });
  return [
    [info.name, today()], [],
    [t('cash_balance'), m(o.cash.balance)], [t('money_in'), m(o.cash.received)], [t('money_out'), m(o.cash.spent)], [t('big_purchases'), m(o.cash.capital)], [t('from_investors'), m(o.cash.contributed)], [t('to_investors'), m(o.cash.paidOut)], [],
    [t('profit_year', { year }), m(p.profit)], [t('revenue'), m(p.revenue)], [t('costs'), m(p.costs)], [],
    [t('unpaid_bills'), m(o.unpaidBills)], [t('wages_owed'), m(o.wagesOwed)], [t('buyers_owe'), m(o.buyersOwe)], [],
    [t('tab_stock')], ...farm.items().map((i) => [i.name, q(i.stock, t(`u_${i.unit}`))]), [],
    [t('tab_farm'), t('starting_count'), t('profit')], ...farm.activities().map((a) => [a.name, q(a.count, ''), m(farm.profit({}, a.id).profit)]),
  ];
}

let running: Promise<void> | null = null;
/** One sync at a time; a second request joins the first. */
export function syncNow(db: Db, farm: Farm): Promise<void> {
  running ??= (async () => {
    setStatus({ state: 'busy', error: undefined });
    try {
      const titles = Object.fromEntries([...TABLE_NAMES, 'summary', 'meta'].map((k) => [k, i18n.t(`sheet_${k}`)]));
      const info = farm.info();
      await pushChanges(db, provider, { farmId: farm.farmId, farmName: info.name, summary: summary(farm), titles, notice: i18n.t('sheet_notice') }, randomUUID);
      setStatus({ state: 'idle' });
    } catch (e) {
      setStatus({ state: 'error', error: e instanceof SyncError ? e.code : 'server' });
      throw e;
    } finally {
      running = null;
      readStatus(db);
    }
  })();
  return running;
}

/** Without a choice, lists the farms found; a single one is restored straight away. */
export async function restoreFromGoogle(db: Db, pick?: RemoteFarm): Promise<string | RemoteFarm[]> {
  if (!connected(db)) await connectGoogle(db);
  const farms = pick ? [pick] : await provider.list();
  return farms.length === 1 ? restore(db, provider, farms[0]) : farms;
}
