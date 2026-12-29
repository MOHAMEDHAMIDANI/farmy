import { columnsOf, TABLE_NAMES, TABLES, type TableName } from '../db/schema.ts';
import type { Row, Value } from '../db/types.ts';
import { SyncError, type RemoteFarm, type Snapshot, type SyncProvider } from './provider.ts';

const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
/** Tabs are found by these fixed ids, so their titles can be in the farmer's language. Never reorder TABLES' ids: append only. */
const SUMMARY_ID = 1;
const META_ID = 2;
const tabId = (t: TableName) => 100 + TABLE_NAMES.indexOf(t);

type Cell = { userEnteredValue?: { stringValue?: string; numberValue?: number } };
type Tab = { properties: { sheetId: number; title: string; gridProperties?: { rowCount: number; columnCount: number } } };
// Text is always sent as text, so a note starting with "=" can never become a formula.
const cell = (v: Value): Cell => (v == null ? {} : { userEnteredValue: typeof v === 'number' ? { numberValue: v } : { stringValue: v } });
const quote = (title: string) => `'${title.replace(/'/g, "''")}'`;

export interface Auth { token(): Promise<string>; expire(token: string): Promise<void> }

export class SheetsProvider implements SyncProvider {
  private auth: Auth;
  private fetch: typeof fetch;
  constructor(auth: Auth, fetchFn: typeof fetch = (...a) => fetch(...a)) { this.auth = auth; this.fetch = fetchFn; }

  private async call<T>(url: string, init: { method?: string; body?: unknown } = {}, retry = true): Promise<T> {
    const token = await this.auth.token();
    let res: Response;
    try {
      res = await this.fetch(url, { method: init.method ?? 'GET', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: init.body ? JSON.stringify(init.body) : undefined });
    } catch { throw new SyncError('offline'); }
    if (res.status === 401 && retry) { await this.auth.expire(token); return this.call(url, init, false); }
    if (res.status === 401) throw new SyncError('auth');
    if (!res.ok) {
      const text = await res.text();
      if (res.status === 403 && /SERVICE_DISABLED|accessNotConfigured/.test(text)) throw new SyncError('setup', text);
      throw new SyncError(res.status === 403 && /insufficient|PERMISSION_DENIED/i.test(text) ? 'auth' : 'server', `${res.status} ${text.slice(0, 300)}`);
    }
    return res.json() as Promise<T>;
  }

  private async find(query: string): Promise<RemoteFarm[]> {
    const q = encodeURIComponent(`${query} and trashed = false`);
    const r = await this.call<{ files: { id: string; name: string; modifiedTime: string; appProperties: { farmId: string; farmName?: string } }[] }>(`${DRIVE}?q=${q}&orderBy=modifiedTime%20desc&fields=files(id,name,modifiedTime,appProperties)`);
    return r.files.map((f) => ({ fileId: f.id, farmId: f.appProperties.farmId, name: f.name, modified: f.modifiedTime }));
  }

  list() { return this.find("appProperties has { key='farmy' and value='1' }"); }

  private async tabs(fileId: string) {
    const r = await this.call<{ sheets: Tab[] }>(`${SHEETS}/${fileId}?fields=sheets.properties(sheetId,title,gridProperties)`);
    return new Map(r.sheets.map((s) => [s.properties.sheetId, s.properties]));
  }

  private async read(fileId: string, titles: string[]): Promise<Value[][][]> {
    if (!titles.length) return [];
    const ranges = titles.map((t) => `ranges=${encodeURIComponent(quote(t))}`).join('&');
    const r = await this.call<{ valueRanges: { values?: Value[][] }[] }>(`${SHEETS}/${fileId}/values:batchGet?${ranges}&valueRenderOption=UNFORMATTED_VALUE`);
    return r.valueRanges.map((v) => v.values ?? []);
  }

  private async meta(fileId: string, tabs: Awaited<ReturnType<SheetsProvider['tabs']>>) {
    const tab = tabs.get(META_ID);
    if (!tab) return null;
    const [rows] = await this.read(fileId, [tab.title]);
    return Object.fromEntries(rows.filter((r) => r.length > 1).map((r) => [String(r[0]), String(r[1])])) as Record<string, string>;
  }

  async push(s: Snapshot, takeOver: boolean) {
    // The farm id is on the file from its first moment, so a retry after a lost reply finds it instead of making another.
    const existing = (await this.find(`appProperties has { key='farmId' and value='${s.farmId}' }`))[0];
    const fileId = existing?.fileId ?? (await this.call<{ id: string }>(DRIVE, { method: 'POST', body: { name: `Farmy – ${s.farmName}`, mimeType: 'application/vnd.google-apps.spreadsheet', appProperties: { farmy: '1', farmId: s.farmId } } })).id;
    const tabs = await this.tabs(fileId);
    const meta = await this.meta(fileId, tabs);
    if (meta?.device_id && meta.device_id !== s.deviceId && !takeOver) throw new SyncError('moved');
    if (meta && Number(meta.schema_version) > s.schemaVersion) throw new SyncError('newer');

    const requests: object[] = [];
    const put = (id: number, title: string, rows: Value[][], header: boolean, index?: number) => {
      const cols = Math.max(1, ...rows.map((r) => r.length));
      const grid = { rowCount: Math.max(rows.length + 20, 50), columnCount: Math.max(cols, 6), frozenRowCount: header ? 1 : 0 };
      const properties = { sheetId: id, title, gridProperties: grid, ...(index != null ? { index } : {}) };
      if (tabs.has(id)) requests.push({ updateSheetProperties: { properties, fields: 'title,gridProperties(rowCount,columnCount,frozenRowCount)' } });
      else requests.push({ addSheet: { properties } });
      requests.push({ updateCells: { range: { sheetId: id }, fields: 'userEnteredValue' } }); // clear, in the same all-or-nothing request
      requests.push({ updateCells: { start: { sheetId: id, rowIndex: 0, columnIndex: 0 }, rows: rows.map((r) => ({ values: r.map(cell) })), fields: 'userEnteredValue' } });
      if (header) requests.push({ repeatCell: { range: { sheetId: id, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } });
    };
    put(SUMMARY_ID, s.titles.summary, [[s.notice], [], ...s.summary], false, 0);
    for (const t of TABLE_NAMES) {
      const rows = s.tables[t];
      if (!rows && tabs.has(tabId(t))) continue;
      const cols = columnsOf(t);
      put(tabId(t), s.titles[t], [cols, ...(rows ?? []).map((r) => cols.map((c) => r[c]))], true);
    }
    put(META_ID, s.titles.meta, [['schema_version', String(s.schemaVersion)], ['farm_id', s.farmId], ['device_id', s.deviceId], ['synced_at', new Date().toISOString()]], false);
    if (!existing && !tabs.has(SUMMARY_ID)) for (const id of tabs.keys()) requests.push({ deleteSheet: { sheetId: id } }); // the blank "Sheet1"
    await this.call(`${SHEETS}/${fileId}:batchUpdate`, { method: 'POST', body: { requests } });
  }

  async pull(farm: RemoteFarm) {
    const tabs = await this.tabs(farm.fileId);
    const meta = await this.meta(farm.fileId, tabs);
    if (!meta?.schema_version) throw new SyncError('damaged');
    const present = TABLE_NAMES.filter((t) => tabs.has(tabId(t)));
    const data = await this.read(farm.fileId, present.map((t) => tabs.get(tabId(t))!.title));
    const tables: Partial<Record<TableName, Row[]>> = {};
    present.forEach((t, i) => {
      const [head = [], ...rows] = data[i];
      const known = new Set(columnsOf(t));
      if (!head.includes('id')) throw new SyncError('damaged', t);
      tables[t] = rows.filter((r) => r[head.indexOf('id')]).map((r) => {
        const row: Row = {};
        head.forEach((h, k) => {
          const col = String(h);
          if (!known.has(col)) return;
          const v = r[k];
          const type = (TABLES[t] as Record<string, string>)[col] ?? 'TEXT';
          row[col] = v == null || v === '' ? null : type.startsWith('TEXT') ? String(v) : Number(v);
        });
        return row;
      });
    });
    return { schemaVersion: Number(meta.schema_version), tables };
  }
}
