import { reloadAppAsync } from 'expo';
import { randomUUID } from 'expo-crypto';
import { getLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { I18nManager, useColorScheme } from 'react-native';
import { openDb } from './db/open';
import type { TableName } from './db/schema';
import type { Db, Row } from './db/types';
import { Farm } from './domain/farm';
import * as format from './format';
import { initI18n, isRTL, type Lang } from './i18n';

export type ThemeChoice = 'auto' | 'light' | 'dark';
type UndoToken = ReturnType<Farm['remove']>;

interface AppState {
  db: Db;
  farm: Farm | null;
  /** Goes up on every change; screens re-read when it does. */
  version: number;
  scheme: 'light' | 'dark';
  lang: Lang;
  theme: ThemeChoice;
  setting(key: string): string | null;
  setSetting(key: string, value: string | null): void;
  setLang(lang: Lang): Promise<void>;
  createFarm(info: { name: string; currency: string; decimals: number }, items: Row[]): void;
  /** After a restore from Google, point the app at the restored farm. */
  adoptFarm(id: string): void;
  save(table: TableName, values: Row, children?: Partial<Record<TableName, Row[]>>): string;
  remove(table: TableName, id: string): void;
  undoToken: UndoToken | null;
  undo(): void;
  dismissUndo(): void;
  refresh(): void;
}
const Ctx = createContext<AppState | null>(null);
export const useApp = () => useContext(Ctx)!;

const ids = { newId: randomUUID };

function boot() {
  const db = openDb();
  const get = (k: string) => db.get<{ value: string }>('SELECT value FROM settings WHERE key = ?', [k])?.value ?? null;
  const lang = (get('lang') as Lang | null) ?? (getLocales()[0]?.languageCode === 'ar' ? 'ar' : 'fr');
  initI18n(lang);
  return { db, get, lang };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const booted = useRef<ReturnType<typeof boot> | null>(null);
  const { db, get } = (booted.current ??= boot());
  const [lang, setLangState] = useState(booted.current.lang);
  const [theme, setTheme] = useState((get('theme') as ThemeChoice | null) ?? 'auto');
  const [farmId, setFarmId] = useState(get('farm_id'));
  const [version, setVersion] = useState(0);
  const [undoToken, setUndo] = useState<UndoToken | null>(null);
  const system = useColorScheme();
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const farm = useMemo(() => (farmId ? new Farm(db, farmId, ids) : null), [db, farmId]);

  const setSetting = (key: string, value: string | null) => {
    db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [key, value]);
    if (key === 'theme') setTheme((value as ThemeChoice) ?? 'auto');
  };

  const state: AppState = {
    db, farm, version, lang, theme, undoToken, refresh, setting: get, setSetting,
    scheme: theme === 'auto' ? (system === 'dark' ? 'dark' : 'light') : theme,
    async setLang(next) {
      setSetting('lang', next);
      initI18n(next);
      setLangState(next);
      await applyDirection(next);
    },
    createFarm(info, items) {
      const f = Farm.create(db, info, ids);
      for (const i of items) f.save('items', i);
      setSetting('farm_id', f.farmId);
      setFarmId(f.farmId);
      refresh();
    },
    adoptFarm(id) { setSetting('farm_id', id); setFarmId(id); refresh(); },
    save(table, values, kids) {
      const id = farm!.save(table, values, kids);
      refresh();
      return id;
    },
    remove(table, id) { setUndo(farm!.remove(table, id)); refresh(); },
    undo() { if (undoToken) farm!.undo(undoToken); setUndo(null); refresh(); },
    dismissUndo: useCallback(() => setUndo(null), []),
  };
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

/** Android mirrors the layout only at start-up, so a change of direction restarts the app. */
export async function applyDirection(lang: Lang) {
  const rtl = isRTL(lang);
  if (process.env.EXPO_OS === 'web') { document.documentElement.dir = rtl ? 'rtl' : 'ltr'; document.documentElement.lang = lang; return; }
  if (I18nManager.isRTL === rtl) return;
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  await reloadAppAsync('language');
}

/** The farm, plus formatters that know its currency. */
export function useFarm() {
  const app = useApp();
  const farm = app.farm!;
  const info = farm.info();
  return {
    ...app, farm, info,
    money: (n: number, opts?: { sign?: boolean }) => format.money(n, info, opts),
    qty: format.qty,
    date: format.dateText,
  };
}
