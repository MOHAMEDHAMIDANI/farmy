import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { migrate } from '../src/db/migrate.ts';
import { TABLE_NAMES } from '../src/db/schema.ts';
import type { Db } from '../src/db/types.ts';
import { Farm } from '../src/domain/farm.ts';
import { SyncError, type SyncErrorCode } from '../src/sync/provider.ts';
import { pending, pushChanges } from '../src/sync/push.ts';
import { restore } from '../src/sync/restore.ts';
import { SheetsProvider } from '../src/sync/sheets.ts';

function phone(): Db {
  const d = new DatabaseSync(':memory:');
  const db: Db = { exec: (s) => d.exec(s), run: (s, p = []) => void d.prepare(s).run(...p), all: (s, p = []) => d.prepare(s).all(...p) as never, get: (s, p = []) => (d.prepare(s).get(...p) as never) ?? null };
  migrate(db);
  return db;
}

/** Stands in for one person's Google account: keeps files and cells, and applies a batch whole or not at all. */
function fakeGoogle() {
  type Sheet = { title: string; cells: unknown[][] };
  const files = new Map<string, { name: string; appProperties: Record<string, string>; sheets: Map<number, Sheet> }>();
  const ctl = { files, fail: null as null | 'before' | 'after' };
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  const fetchFn = (async (input: string, init: RequestInit) => {
    const url = new URL(input);
    const body = init.body ? JSON.parse(String(init.body)) : null;
    if (url.pathname === '/drive/v3/files' && init.method === 'POST') {
      const id = randomUUID();
      files.set(id, { name: body.name, appProperties: body.appProperties, sheets: new Map([[0, { title: 'Sheet1', cells: [] }]]) });
      return ok({ id });
    }
    if (url.pathname === '/drive/v3/files') {
      const [, key, value] = /key='(\w+)' and value='([^']+)'/.exec(url.searchParams.get('q')!)!;
      return ok({ files: [...files].filter(([, f]) => f.appProperties[key] === value).map(([id, f]) => ({ id, name: f.name, modifiedTime: '2026-01-01T00:00:00Z', appProperties: f.appProperties })) });
    }
    const m = /spreadsheets\/([^/:]+)(.*)/.exec(url.pathname)!;
    const file = files.get(m[1])!;
    if (m[2] === '/values:batchGet') return ok({ valueRanges: url.searchParams.getAll('ranges').map((r) => ({ values: [...file.sheets.values()].find((s) => `'${s.title.replace(/'/g, "''")}'` === r)!.cells })) });
    if (m[2] === ':batchUpdate') {
      if (ctl.fail === 'before') throw new Error('network');
      const next = structuredClone(file.sheets);
      for (const r of body.requests) {
        if (r.addSheet) { const p = r.addSheet.properties; assert.ok(!next.has(p.sheetId)); assert.ok(![...next.values()].some((s) => s.title === p.title), `duplicate title ${p.title}`); next.set(p.sheetId, { title: p.title, cells: [] }); }
        if (r.updateSheetProperties) next.get(r.updateSheetProperties.properties.sheetId)!.title = r.updateSheetProperties.properties.title;
        if (r.deleteSheet) next.delete(r.deleteSheet.sheetId);
        if (r.updateCells?.range) next.get(r.updateCells.range.sheetId)!.cells = [];
        if (r.updateCells?.start) next.get(r.updateCells.start.sheetId)!.cells = r.updateCells.rows.map((x: { values: { userEnteredValue?: Record<string, unknown> }[] }) => x.values.map((c) => (c.userEnteredValue ? Object.values(c.userEnteredValue)[0] : '')));
      }
      file.sheets = next;
      if (ctl.fail === 'after') throw new Error('network');
      return ok({});
    }
    return ok({ sheets: [...file.sheets].map(([sheetId, s]) => ({ properties: { sheetId, title: s.title } })) });
  }) as unknown as typeof fetch;
  return { ctl, provider: new SheetsProvider({ token: async () => 'x', expire: async () => {} }, fetchFn) };
}

function farmOn(db: Db, name = 'Test') {
  const f = Farm.create(db, { name, currency: 'DA', decimals: 0 }, { newId: randomUUID });
  const trees = f.save('activities', { kind: 'trees', name: '=1+1', initial_count: 400, start_date: '2026-01-01' });
  const npk = f.save('items', { name: 'NPK', category: 'fertilizer', unit: 'kg' });
  f.save('purchases', { item_id: npk, date: '2026-01-02', qty: 300, total: 36000, note: '00123' });
  const use = f.save('treatments', { activity_id: trees, item_id: npk, date: '2026-01-03', qty: 200.5 });
  return { f, trees, npk, use };
}
const info = (f: Farm) => ({ farmId: f.farmId, farmName: f.info().name, summary: [['a', 'b']], titles: Object.fromEntries([...TABLE_NAMES, 'summary', 'meta'].map((t) => [t, `T ${t}`])), notice: 'n' });
const push = (db: Db, f: Farm, p: SheetsProvider) => pushChanges(db, p, info(f), randomUUID);
const fails = (code: SyncErrorCode, p: Promise<unknown>) => assert.rejects(p, (e) => e instanceof SyncError && e.code === code);
const totals = (f: Farm) => JSON.stringify([f.cash(), f.profit(), f.items().map((i) => [i.name, i.stock, i.value]), f.activities().map((a) => [a.name, a.count]), f.entries('cash_flow'), f.entries('costs')]);

test('a restored phone has identical totals, including text that looks like numbers or formulas', async () => {
  const { provider } = fakeGoogle();
  const a = phone();
  const { f, use, npk } = farmOn(a);
  f.remove('treatments', use);
  f.save('treatments', { activity_id: f.activities()[0].id, item_id: npk, date: '2026-01-04', qty: 10 });
  await push(a, f, provider);
  const b = phone();
  const id = await restore(b, provider, (await provider.list())[0]);
  const g = new Farm(b, id, { newId: randomUUID });
  assert.equal(totals(g), totals(f));
  assert.equal(g.list('purchases')[0].note, '00123');
  g.save('treatments', { activity_id: g.activities()[0].id, item_id: npk, date: '2026-01-05', qty: 5 });
  assert.equal(g.item(npk)!.stock, 285);
});

test('a lost connection never loses or duplicates anything', async () => {
  const { ctl, provider } = fakeGoogle();
  const db = phone();
  const { f, npk } = farmOn(db);
  for (const when of ['before', 'after'] as const) {
    ctl.fail = when;
    await fails('offline', push(db, f, provider));
    assert.ok(pending(db) > 0, 'changes still waiting');
  }
  ctl.fail = null;
  await push(db, f, provider);
  assert.equal(ctl.files.size, 1);
  assert.equal(pending(db), 0);
  assert.equal(await push(db, f, provider), false, 'nothing left to send');
  f.save('purchases', { item_id: npk, date: '2026-02-01', qty: 1, total: 5 });
  await push(db, f, provider);
  const b = phone();
  assert.equal(totals(new Farm(b, await restore(b, provider, (await provider.list())[0]), { newId: randomUUID })), totals(f));
});

test('entries made while sending wait for the next sync', async () => {
  const { provider } = fakeGoogle();
  const db = phone();
  const { f, npk } = farmOn(db);
  const sending = push(db, f, provider);
  f.save('purchases', { item_id: npk, date: '2026-02-01', qty: 1, total: 5 });
  await sending;
  assert.ok(pending(db) > 0);
});

test('after moving to a new phone, the old one stops', async () => {
  const { provider } = fakeGoogle();
  const a = phone();
  const { f, npk } = farmOn(a);
  await push(a, f, provider);
  const b = phone();
  const g = new Farm(b, await restore(b, provider, (await provider.list())[0]), { newId: randomUUID });
  await push(b, g, provider);
  f.save('purchases', { item_id: npk, date: '2026-02-01', qty: 1, total: 5 });
  await fails('moved', push(a, f, provider));
});

test('a new farm never touches an existing copy, and customers stay separate', async () => {
  const google = fakeGoogle();
  const a = phone();
  const one = farmOn(a, 'One').f;
  await push(a, one, google.provider);
  const b = phone();
  const two = Farm.create(b, { name: 'Two', currency: 'DA', decimals: 0 }, { newId: randomUUID });
  await push(b, two, google.provider);
  assert.equal(google.ctl.files.size, 2);
  const c = phone();
  const back = (await google.provider.list()).find((r) => r.farmId === one.farmId)!;
  assert.equal(totals(new Farm(c, await restore(c, google.provider, back), { newId: randomUUID })), totals(one));
  assert.equal((await fakeGoogle().provider.list()).length, 0, 'another account sees nothing');
});

test('a damaged copy is refused and leaves the phone empty', async () => {
  const { ctl, provider } = fakeGoogle();
  const a = phone();
  await push(a, farmOn(a).f, provider);
  const file = [...ctl.files.values()][0];
  const tab = [...file.sheets.values()].find((s) => s.title === 'T purchases')!;
  tab.cells[1][tab.cells[0].indexOf('qty')] = 'oops';
  const b = phone();
  await fails('damaged', restore(b, provider, (await provider.list())[0]));
  assert.equal(b.get('SELECT id FROM farms'), null);
});
