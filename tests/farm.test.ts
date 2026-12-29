import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { migrate } from '../src/db/migrate.ts';
import type { Db } from '../src/db/types.ts';
import { treatmentPlan, wage } from '../src/domain/calc.ts';
import { FarmError, type ErrorCode } from '../src/domain/errors.ts';
import { Farm } from '../src/domain/farm.ts';

export function memoryDb(): Db {
  const d = new DatabaseSync(':memory:');
  return {
    exec: (s) => d.exec(s),
    run: (s, p = []) => void d.prepare(s).run(...p),
    all: (s, p = []) => d.prepare(s).all(...p) as never,
    get: (s, p = []) => (d.prepare(s).get(...p) as never) ?? null,
  };
}
function setup() {
  const db = memoryDb();
  migrate(db);
  const f = Farm.create(db, { name: 'Test', currency: 'DZD', decimals: 0 }, { newId: randomUUID });
  const trees = f.save('activities', { kind: 'trees', name: 'Olives', initial_count: 400, start_date: '2026-01-01' });
  const fert = f.save('items', { name: 'NPK', category: 'fertilizer', unit: 'kg' });
  const olives = f.save('items', { name: 'Olives', category: 'product', unit: 'kg' });
  const oil = f.save('items', { name: 'Oil', category: 'oil', unit: 'L' });
  return { db, f, trees, fert, olives, oil };
}
const fails = (code: ErrorCode, fn: () => unknown) => assert.throws(fn, (e) => e instanceof FarmError && e.code === code);

test('calculator: 400 trees x 0.5 kg at 120', () => {
  const p = treatmentPlan({ units: 400, dose: 0.5, stock: 150, stockValue: 18000, lastUnitCost: 120 });
  assert.deepEqual([p.qty, p.cost, p.costPerUnit, p.toBuy], [200, 24000, 60, 50]);
  assert.equal(treatmentPlan({ units: 400, qty: 200, stock: 0, stockValue: 0, lastUnitCost: 120 }).dose, 0.5);
});

test('treating trees takes stock, adds cost to the group, and never counts twice', () => {
  const { f, trees, fert } = setup();
  f.save('purchases', { item_id: fert, date: '2026-01-02', qty: 100, total: 10000 });
  f.save('purchases', { item_id: fert, date: '2026-01-03', qty: 100, total: 14000 });
  assert.equal(f.profit().costs, 0, 'buying is not yet a running cost');
  f.save('treatments', { activity_id: trees, item_id: fert, date: '2026-01-04', qty: 50 });
  assert.equal(f.item(fert)!.stock, 150);
  assert.equal(f.profit({}, trees).costs, 6000);
  assert.equal(f.item(fert)!.value, 18000);
  assert.equal(f.cash().balance, -24000);
  assert.equal(f.entries('costs', {}, { activity_id: trees })[0].source_table, 'treatments');
});

test('too little stock is refused and nothing is saved', () => {
  const { f, trees, fert } = setup();
  f.save('purchases', { item_id: fert, date: '2026-01-05', qty: 10, total: 1000 });
  assert.throws(() => f.save('treatments', { activity_id: trees, item_id: fert, date: '2026-01-06', qty: 25 }), (e: FarmError) => e.code === 'stock' && e.info.missing === 15);
  fails('stock', () => f.save('treatments', { activity_id: trees, item_id: fert, date: '2026-01-04', qty: 5 }));
  assert.equal(f.list('treatments').length, 0);
  assert.equal(f.item(fert)!.stock, 10);
});

test('editing and deleting correct everything linked', () => {
  const { f, trees, fert } = setup();
  const buy = f.save('purchases', { item_id: fert, date: '2026-01-02', qty: 100, total: 10000 });
  const use = f.save('treatments', { activity_id: trees, item_id: fert, date: '2026-01-04', qty: 40 });
  f.save('purchases', { id: buy, total: 20000 });
  assert.equal(f.profit({}, trees).costs, 8000, 'a corrected price reaches past uses');
  f.save('treatments', { id: use, qty: 60 });
  assert.equal(f.item(fert)!.stock, 40);
  fails('stock', () => f.save('purchases', { id: buy, qty: 50 }));
  fails('stock', () => f.remove('purchases', buy));
  const token = f.remove('treatments', use);
  assert.equal(f.item(fert)!.stock, 100);
  assert.equal(f.profit().costs, 0);
  f.undo(token);
  assert.equal(f.item(fert)!.stock, 40);
  assert.equal(f.profit({}, trees).costs, 12000);
});

test('changing the product of an entry corrects both products', () => {
  const { f, trees, fert } = setup();
  const other = f.save('items', { name: 'Urea', category: 'fertilizer', unit: 'kg' });
  for (const i of [fert, other]) f.save('purchases', { item_id: i, date: '2026-01-02', qty: 10, total: 100 });
  const use = f.save('treatments', { activity_id: trees, item_id: fert, date: '2026-01-04', qty: 4 });
  f.save('treatments', { id: use, item_id: other });
  assert.deepEqual([f.item(fert)!.stock, f.item(other)!.stock], [10, 6]);
});

test('harvest pays pickers by kilo; pressing turns olives into oil', () => {
  const { f, trees, olives, oil } = setup();
  const w = f.save('workers', { name: 'Ali', pay_type: 'kilo', rate: 30 });
  const h = f.save('harvests', { activity_id: trees, item_id: olives, date: '2026-11-01', qty: 500 },
    { work_entries: [{ worker_id: w, date: '2026-11-01', pay_type: 'kilo', qty: 500, rate: 30, amount: wage(500, 30), activity_id: trees }] });
  assert.equal(f.item(olives)!.stock, 500);
  assert.equal(f.workers()[0].owed, 15000);
  assert.equal(f.profit({}, trees).costs, 15000);
  assert.equal(f.cash().balance, 0, 'owed, not yet paid');
  f.save('worker_payments', { worker_id: w, date: '2026-11-02', amount: 10000 });
  assert.equal(f.workers()[0].owed, 5000);
  assert.equal(f.cash().balance, -10000);
  const press = f.save('pressings', { date: '2026-11-03', olive_item_id: olives, qty_in: 500, oil_item_id: oil, qty_out: 90, mill_cost: 5000, activity_id: trees });
  assert.deepEqual([f.item(olives)!.stock, f.item(oil)!.stock], [0, 90]);
  assert.equal(f.profit().costs, 20000);
  fails('stock', () => f.remove('harvests', h));
  f.remove('pressings', press);
  const t = f.remove('harvests', h);
  assert.equal(f.workers()[0].earned, 0);
  f.undo(t);
  assert.equal(f.workers()[0].earned, 15000);
});

test('every pay type', () => {
  assert.deepEqual([wage(1, 45000), wage(6, 2000), wage(3, 5000), wage(120.5, 30)], [45000, 12000, 15000, 3615]);
});

test('sale on credit', () => {
  const { f, oil, trees } = setup();
  f.save('adjustments', { item_id: oil, date: '2026-01-01', type: 'opening', qty: 100 });
  const s = f.save('sales', { date: '2026-02-01', buyer: 'Omar', item_id: oil, activity_id: trees, qty: 20, total: 20000 }, { sale_payments: [{ date: '2026-02-01', amount: 5000 }] });
  assert.equal(f.item(oil)!.stock, 80);
  assert.equal(f.activity(trees)!.count, 400, 'selling oil does not sell trees');
  assert.equal(f.overview().buyersOwe, 15000);
  assert.equal(f.cash().received, 5000);
  assert.equal(f.profit().revenue, 20000);
  f.save('sale_payments', { sale_id: s, date: '2026-02-10', amount: 15000 });
  assert.equal(f.overview().buyersOwe, 0);
  fails('overpaid', () => f.save('sale_payments', { sale_id: s, date: '2026-02-11', amount: 1 }));
  fails('overpaid', () => f.save('sales', { id: s, total: 100 }));
  f.remove('sales', s);
  assert.equal(f.cash().received, 0);
  assert.equal(f.item(oil)!.stock, 100);
});

test('animals: born, died, sold, and never below zero', () => {
  const { f } = setup();
  const sheep = f.save('activities', { kind: 'animals', name: 'Sheep', initial_count: 20, start_date: '2026-01-01' });
  f.save('count_events', { activity_id: sheep, date: '2026-02-01', type: 'born', qty: 5 });
  f.save('count_events', { activity_id: sheep, date: '2026-02-02', type: 'died', qty: 1 });
  f.save('count_events', { activity_id: sheep, date: '2026-02-02', type: 'bought', qty: 2, amount: 90000 });
  f.save('sales', { date: '2026-03-01', activity_id: sheep, qty: 6, total: 300000 });
  assert.equal(f.activity(sheep)!.count, 20);
  assert.equal(f.profit({}, sheep).profit, 210000);
  fails('count', () => f.save('sales', { date: '2026-03-02', activity_id: sheep, qty: 21, total: 1 }));
  fails('in_use', () => f.remove('activities', sheep));
});

test('repair: part from stock, bought part and mechanic', () => {
  const { f } = setup();
  const m = f.save('machines', { name: 'Tractor' });
  const belt = f.save('items', { name: 'Belt', category: 'part', unit: 'pc' });
  f.save('purchases', { item_id: belt, date: '2026-01-02', qty: 2, total: 6000 });
  const base = { machine_id: m, date: '2026-01-05', problem: 'Belt broke' };
  const r = f.save('repairs', base);
  assert.equal(f.overview().broken.length, 1);
  f.save('repairs', { id: r, ...base, fixed_date: '2026-01-06', labour_cost: 2000 }, { repair_parts: [
    { date: '2026-01-06', item_id: belt, qty: 1 }, { date: '2026-01-06', name: 'Filter', qty: 1, cost: 1500 }] });
  assert.equal(f.overview().broken.length, 0);
  assert.equal(f.machines()[0].cost, 6500);
  assert.equal(f.repairs(m)[0].cost, 6500);
  assert.equal(f.item(belt)!.stock, 1);
  assert.equal(f.cash().balance, -9500);
  f.save('repairs', { id: r, ...base, fixed_date: '2026-01-06', labour_cost: 2000 }, { repair_parts: [] });
  assert.equal(f.item(belt)!.stock, 2);
  assert.equal(f.machines()[0].cost, 2000);
});

test('bills, big purchases and investors', () => {
  const { f, oil } = setup();
  const v = f.save('investors', { name: 'Karim', share_pct: 25, start_date: '2026-01-01' });
  f.save('investor_entries', { investor_id: v, date: '2026-01-01', type: 'contribution', amount: 500000 });
  f.save('money_entries', { type: 'capital', date: '2026-01-02', amount: 300000, note: 'Well' });
  const b = f.save('bills', { type: 'electricity', date: '2026-02-01', amount: 20000 });
  assert.equal(f.overview().unpaidBills, 20000);
  assert.equal(f.cash().balance, 200000);
  f.save('bills', { id: b, paid_date: '2026-02-05' });
  assert.equal(f.overview().unpaidBills, 0);
  f.save('adjustments', { item_id: oil, date: '2026-01-01', type: 'opening', qty: 100 });
  f.save('sales', { date: '2026-03-01', item_id: oil, qty: 100, total: 120000 });
  f.save('investor_entries', { investor_id: v, date: '2026-04-01', type: 'payout', amount: 10000 });
  const p = f.profit();
  assert.deepEqual([p.revenue, p.costs, p.profit], [120000, 20000, 100000]);
  const i = f.investors('2026-12-31')[0];
  assert.deepEqual([i.invested, i.share, i.paid, i.remaining], [500000, 25000, 10000, 15000]);
  assert.equal(f.cash().balance, 170000);
});

test('totals always equal the entries behind them', () => {
  const { f, trees, fert } = setup();
  f.save('purchases', { item_id: fert, date: '2026-01-02', qty: 3, total: 100 });
  for (const d of ['03', '04', '05']) f.save('treatments', { activity_id: trees, item_id: fert, date: `2026-01-${d}`, qty: 1 });
  f.save('money_entries', { type: 'income', date: '2026-02-01', amount: 70 });
  const sum = (v: 'cash_flow' | 'costs' | 'revenue') => f.entries(v).reduce((n, e) => n + e.amount, 0);
  assert.equal(sum('costs'), 100, 'rounding loses nothing');
  assert.equal(f.item(fert)!.value, 0);
  assert.equal(sum('cash_flow'), f.cash().balance);
  assert.equal(sum('revenue'), f.profit().revenue);
  assert.deepEqual(f.byMonth().map((m) => [m.month, m.revenue, m.costs]), [['2026-01', 0, 100], ['2026-02', 70, 0]]);
});

test('an investor in the sheep shares only the profit of the sheep', () => {
  const { f, trees, oil } = setup();
  const sheep = f.save('activities', { kind: 'animals', name: 'Sheep', initial_count: 20, start_date: '2026-01-01' });
  f.save('investors', { name: 'Karim', share_pct: 50, start_date: '2026-01-01', activity_id: sheep });
  f.save('sales', { date: '2026-03-01', activity_id: sheep, qty: 2, total: 100000 });
  f.save('money_entries', { type: 'expense', date: '2026-03-01', amount: 20000, activity_id: sheep });
  f.save('money_entries', { type: 'expense', date: '2026-03-01', amount: 7000 });
  f.save('adjustments', { item_id: oil, date: '2026-01-01', type: 'opening', qty: 10 });
  f.save('sales', { date: '2026-03-01', item_id: oil, activity_id: trees, qty: 10, total: 900000 });
  const i = f.investors('2026-12-31')[0];
  assert.deepEqual([i.section, i.profit, i.share], ['Sheep', 80000, 40000]);
  fails('in_use', () => f.remove('activities', sheep));
});

test('a phone with the first version gets the new column and keeps its data', () => {
  const { db, f } = setup();
  f.save('investors', { name: 'Old', share_pct: 10, start_date: '2026-01-01' });
  db.exec('ALTER TABLE investors DROP COLUMN activity_id; PRAGMA user_version = 1');
  migrate(db);
  migrate(db);
  const i = f.investors('2026-12-31')[0];
  assert.deepEqual([i.name, i.activity_id], ['Old', null]);
});
