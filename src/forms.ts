import type { TableName } from './db/schema';
import type { Row } from './db/types';
import { treatmentPlan, wage } from './domain/calc';
import type { Farm } from './domain/farm';
import { fromMinor, parseNumber, today, toMinor, type Currency } from './format';
import type { IconName, Tone } from './ui/kit';

/** What the user is typing: numbers stay text until saved. */
export type Values = Record<string, any>;
export type RefTable = 'items' | 'activities' | 'workers' | 'machines';
export interface Ctx { farm: Farm; info: Currency; t: (key: string, vars?: object) => string; money: (n: number) => string; qty: (n: number, unit?: string | null) => string }

export interface Field {
  name: string;
  label: string;
  type: 'text' | 'number' | 'money' | 'date' | 'choice' | 'ref' | 'lines' | 'toggle';
  required?: boolean;
  options?: string[];
  /** Prefix of the option labels in the translations. */
  prefix?: string;
  ref?: RefTable;
  filter?: (row: any) => boolean;
  newPreset?: Record<string, string>;
  show?: (v: Values, editing: boolean) => boolean;
  unit?: (v: Values, x: Ctx) => string | null | undefined;
  fields?: Field[];
  addLabel?: string;
  /** Not a column: helps typing only. */
  virtual?: boolean;
  /** Offered again next time. */
  remember?: boolean;
  hint?: string;
}
export interface Fact { label: string; value: string; tone?: Tone; strong?: boolean }
export interface Form {
  table: TableName;
  icon: IconName;
  title: string;
  fields: Field[];
  defaults?: (x: Ctx) => Values;
  /** Fills in related fields when one changes. */
  change?: (name: string, v: Values, x: Ctx) => Values;
  facts?: (v: Values, x: Ctx) => Fact[];
  /** Shows the facts right under this field instead of at the end. */
  factsAfter?: string;
  build?: (row: Row, v: Values, x: Ctx, editing: boolean) => { row: Row; children?: Partial<Record<TableName, Row[]>> };
  load?: (id: string, x: Ctx) => Values;
}

const n = (v: unknown) => parseNumber(v as string) ?? 0;
const itemOf = (v: Values, x: Ctx, key = 'item_id') => (v[key] ? x.farm.item(v[key]) : null);
const date: Field = { name: 'date', label: 'date', type: 'date', required: true };
const note: Field = { name: 'note', label: 'note', type: 'text' };
const group: Field = { name: 'activity_id', label: 'for_group', type: 'ref', ref: 'activities', hint: 'for_group_hint' };
const itemUnit = (v: Values, x: Ctx) => itemOf(v, x)?.unit;
const text = (minor: number, x: Ctx) => fromMinor(Math.round(minor), x.info);
const typed = (num: number) => String(Math.round(num * 1000) / 1000);
const countLabel = (v: Values, x: Ctx) => {
  const a = v.activity_id ? x.farm.activity(v.activity_id) : null;
  return a ? x.t(`unit_${a.kind}`) : null;
};

export const ITEM_CATEGORIES = ['fertilizer', 'medicine', 'seed', 'feed', 'part', 'fuel', 'product', 'oil', 'other'];
export const UNITS = ['kg', 'L', 'pcs', 'g', 'mL', 'sac', 'm'];

const unitsOf = (v: Values, x: Ctx) => {
  const a = v.activity_id ? x.farm.activity(v.activity_id) : null;
  return a ? (a.kind === 'crop' ? a.area ?? a.count : a.count) : 0;
};
export function planOf(v: Values, x: Ctx) {
  const item = itemOf(v, x);
  // While editing, this entry's own quantity is still available to it.
  const old = v.id ? x.farm.row('treatments', v.id) : null;
  const back = old && old.item_id === v.item_id ? Number(old.qty) : 0;
  const cost = item ? x.farm.lastUnitCost(item.id) : 0;
  const stock = (item?.stock ?? 0) + back;
  const avg = item && item.stock > 0 ? item.value / item.stock : cost;
  return treatmentPlan({ units: n(v.units), qty: n(v.qty), stock, stockValue: stock * avg, lastUnitCost: cost });
}

/** Olives and oil usually come from one group: suggest it, so sales and costs reach the right profit. */
function onlySource(itemId: string, x: Ctx): string | null {
  const made = x.farm.movements(itemId).filter((m) => m.source_table === 'harvests' || (m.source_table === 'pressings' && m.qty > 0));
  const from = new Set(made.map((m) => x.farm.row(m.source_table, m.source_id)?.activity_id ?? null));
  return from.size === 1 ? ([...from][0] as string | null) : null;
}

const saleTotal = (v: Values, x: Ctx) => ({ ...v, total: v.qty && v.unit_price ? text(toMinor(n(v.qty) * n(v.unit_price), x.info), x) : v.total });
const workTotal = (v: Values, x: Ctx) => wage(n(v.qty), toMinor(n(v.rate), x.info));

export const FORMS = {
  sale: {
    table: 'sales', icon: 'cash-plus', title: 'sale',
    defaults: () => ({ what: 'product', pay: 'full' }),
    fields: [
      { name: 'what', label: 'what_sold', type: 'choice', options: ['product', 'animals'], prefix: 'sell_', virtual: true, remember: true },
      { name: 'item_id', label: 'product', type: 'ref', ref: 'items', required: true, show: (v) => v.what === 'product', remember: true, filter: (i) => i.stock > 0, newPreset: { category: 'product' } },
      { name: 'activity_id', label: 'animals', type: 'ref', ref: 'activities', required: true, show: (v) => v.what === 'animals', filter: (a) => a.kind === 'animals', newPreset: { kind: 'animals' } },
      { name: 'qty', label: 'quantity', type: 'number', required: true, unit: (v, x) => (v.what === 'product' ? itemUnit(v, x) : null) },
      { name: 'unit_price', label: 'unit_price', type: 'money', virtual: true },
      { name: 'total', label: 'total', type: 'money', required: true },
      { name: 'pay', label: 'payment', type: 'choice', options: ['full', 'part', 'later'], prefix: 'pay_', virtual: true, show: (_, editing) => !editing },
      { name: 'paid_now', label: 'paid_now', type: 'money', virtual: true, required: true, show: (v, editing) => !editing && v.pay === 'part' },
      { name: 'buyer', label: 'buyer', type: 'text' },
      { ...group, label: 'from_group', show: (v) => v.what === 'product' },
      date, note,
    ],
    change(name, v, x) {
      if (name === 'item_id' && v.item_id) {
        const from = onlySource(v.item_id, x);
        if (from) return { ...v, activity_id: from };
      }
      if (name === 'what') return { ...v, item_id: null, activity_id: null };
      return name === 'qty' || name === 'unit_price' ? saleTotal(v, x) : v;
    },
    facts(v, x) {
      const i = v.what === 'product' ? itemOf(v, x) : null;
      const a = v.what === 'animals' && v.activity_id ? x.farm.activity(v.activity_id) : null;
      const out: Fact[] = [];
      if (i) out.push({ label: x.t('in_stock'), value: x.qty(i.stock, i.unit) });
      if (a) out.push({ label: x.t('count_now'), value: x.qty(a.count) });
      if (!v.id && v.pay !== 'full' && v.total) out.push({ label: x.t('buyer_will_owe'), value: x.money(toMinor(n(v.total) - (v.pay === 'part' ? n(v.paid_now) : 0), x.info)), tone: 'accent' });
      return out;
    },
    build(row, v, x, editing) {
      if (v.what === 'animals') row.item_id = null;
      if (editing) return { row };
      const paid = v.pay === 'full' ? Number(row.total) : v.pay === 'part' ? toMinor(n(v.paid_now), x.info) : 0;
      return { row, children: { sale_payments: paid > 0 ? [{ date: row.date, amount: paid }] : [] } };
    },
    load: (id, x) => ({ what: x.farm.row('sales', id)?.item_id ? 'product' : 'animals' }),
  },
  sale_payment: {
    table: 'sale_payments', icon: 'cash-check', title: 'buyer_payment',
    fields: [{ name: 'amount', label: 'amount', type: 'money', required: true }, date, note],
    facts(v, x) {
      const s = v.sale_id ? x.farm.sale(v.sale_id) : null;
      return s ? [{ label: x.t('still_owed'), value: x.money(s.total - s.paid), strong: true }] : [];
    },
  },
  income: {
    table: 'money_entries', icon: 'arrow-down-bold-circle-outline', title: 'other_income', defaults: () => ({ type: 'income' }),
    fields: [{ name: 'amount', label: 'amount', type: 'money', required: true }, { ...note, label: 'what_for', required: true }, group, date],
  },
  expense: {
    table: 'money_entries', icon: 'cash-minus', title: 'expense', defaults: () => ({ type: 'expense', category: 'general' }),
    fields: [
      { name: 'amount', label: 'amount', type: 'money', required: true },
      { name: 'category', label: 'category', type: 'choice', options: ['general', 'transport', 'tools', 'services', 'taxes'], prefix: 'exp_', remember: true },
      { ...note, label: 'what_for' }, group, date,
    ],
  },
  capital: {
    table: 'money_entries', icon: 'tractor-variant', title: 'big_purchase', defaults: () => ({ type: 'capital', category: 'equipment' }),
    fields: [
      { name: 'amount', label: 'amount', type: 'money', required: true },
      { name: 'category', label: 'category', type: 'choice', options: ['equipment', 'trees', 'water', 'building', 'land'], prefix: 'cap_' },
      { ...note, label: 'what_for' }, date,
    ],
  },
  bill: {
    table: 'bills', icon: 'file-document-outline', title: 'bill', defaults: () => ({ type: 'electricity', paid: false }),
    fields: [
      { name: 'type', label: 'bill_type', type: 'choice', options: ['electricity', 'water', 'fuel', 'rent', 'phone', 'other'], prefix: 'bill_', required: true, remember: true },
      { name: 'amount', label: 'amount', type: 'money', required: true },
      { name: 'period', label: 'period', type: 'text', hint: 'period_hint' },
      { ...date, label: 'bill_date' },
      { name: 'paid', label: 'already_paid', type: 'toggle', virtual: true },
      { name: 'paid_date', label: 'paid_on', type: 'date', required: true, show: (v) => v.paid },
      { name: 'due_date', label: 'due_date', type: 'date', show: (v) => !v.paid },
      group, note,
    ],
    change: (name, v) => (name === 'paid' && v.paid && !v.paid_date ? { ...v, paid_date: today() } : v),
    build: (row, v) => ({ row: { ...row, paid_date: v.paid ? v.paid_date : null } }),
    load: (id, x) => ({ paid: !!x.farm.row('bills', id)?.paid_date }),
  },
  purchase: {
    table: 'purchases', icon: 'cart-arrow-down', title: 'purchase',
    fields: [
      { name: 'item_id', label: 'product', type: 'ref', ref: 'items', required: true, remember: true },
      { name: 'qty', label: 'quantity', type: 'number', required: true, unit: itemUnit },
      { name: 'total', label: 'total_price', type: 'money', required: true },
      { name: 'supplier', label: 'supplier', type: 'text', remember: true }, date, note,
    ],
    facts(v, x) {
      const i = itemOf(v, x);
      if (!i) return [];
      const old = v.id ? x.farm.row('purchases', v.id) : null;
      const out: Fact[] = [];
      if (n(v.qty) > 0 && v.total) out.push({ label: x.t('price_per', { unit: i.unit }), value: x.money(toMinor(n(v.total), x.info) / n(v.qty)) });
      out.push({ label: x.t('stock_after'), value: x.qty(i.stock + n(v.qty) - (old && old.item_id === i.id ? Number(old.qty) : 0), i.unit), strong: true });
      return out;
    },
  },
  treatment: {
    table: 'treatments', icon: 'spray', title: 'treatment', factsAfter: 'qty',
    fields: [
      { name: 'activity_id', label: 'on_what', type: 'ref', ref: 'activities', required: true, remember: true, filter: (a) => !a.end_date },
      { name: 'item_id', label: 'product_used', type: 'ref', ref: 'items', required: true, remember: true, filter: (i) => ['fertilizer', 'medicine', 'seed', 'feed', 'fuel', 'other'].includes(i.category), newPreset: { category: 'fertilizer' } },
      { name: 'units', label: 'units_treated', type: 'number', unit: countLabel },
      { name: 'dose', label: 'dose_each', type: 'number', unit: itemUnit, hint: 'dose_hint' },
      { name: 'qty', label: 'total_used', type: 'number', required: true, unit: itemUnit },
      { name: 'reason', label: 'reason', type: 'text' }, date, note,
    ],
    change(name, v, x) {
      if (name === 'activity_id') v = { ...v, units: unitsOf(v, x) ? typed(unitsOf(v, x)) : '' };
      if (name === 'qty') return { ...v, dose: n(v.units) > 0 && v.qty ? typed(n(v.qty) / n(v.units)) : v.dose };
      if (['activity_id', 'units', 'dose'].includes(name) && v.dose && v.units) return { ...v, qty: typed(n(v.dose) * n(v.units)) };
      return v;
    },
    facts(v, x) {
      const i = itemOf(v, x);
      if (!i || !n(v.qty)) return i ? [{ label: x.t('in_stock'), value: x.qty(i.stock, i.unit) }] : [];
      const p = planOf(v, x);
      const out: Fact[] = [];
      if (n(v.units) && n(v.dose)) out.push({ label: `${x.qty(n(v.units))} × ${x.qty(n(v.dose), i.unit)}`, value: x.qty(p.qty, i.unit) });
      out.push({ label: x.t('total_cost'), value: x.money(p.cost), strong: true });
      if (n(v.units)) out.push({ label: x.t('cost_each'), value: x.money(p.costPerUnit) });
      out.push(p.toBuy > 0 ? { label: x.t('to_buy'), value: x.qty(p.toBuy, i.unit), tone: 'bad' } : { label: x.t('stock_after'), value: x.qty(planStock(v, x) - p.qty, i.unit) });
      return out;
    },
  },
  harvest: {
    table: 'harvests', icon: 'basket-outline', title: 'harvest',
    fields: [
      { name: 'activity_id', label: 'from_group', type: 'ref', ref: 'activities', required: true, remember: true },
      { name: 'item_id', label: 'product', type: 'ref', ref: 'items', required: true, remember: true, filter: (i) => ['product', 'other', 'feed', 'seed'].includes(i.category), newPreset: { category: 'product' } },
      { name: 'qty', label: 'quantity', type: 'number', required: true, unit: itemUnit }, date,
      { name: 'work_entries', label: 'pickers', type: 'lines', addLabel: 'add_picker', hint: 'pickers_hint', fields: [
        { name: 'worker_id', label: 'worker', type: 'ref', ref: 'workers', required: true, newPreset: { pay_type: 'kilo' } },
        { name: 'pay_type', label: 'paid_by', type: 'choice', options: ['kilo', 'day', 'task'], prefix: 'by_', required: true },
        { name: 'qty', label: 'quantity', type: 'number', required: true, unit: (v, x) => (v.pay_type ? x.t(`payunit_${v.pay_type}`) : null) },
        { name: 'rate', label: 'rate', type: 'money', required: true },
      ] },
      note,
    ],
    change(name, v, x) {
      if (name !== 'work_entries.worker_id') return v;
      return { ...v, work_entries: v.work_entries.map((w: Values) => {
        if (w.rate || !w.worker_id) return w;
        const k = x.farm.row('workers', w.worker_id)!;
        return { ...w, rate: text(Number(k.rate), x), pay_type: k.pay_type === 'month' ? 'day' : k.pay_type };
      }) };
    },
    facts(v, x) {
      const labour = (v.work_entries ?? []).reduce((s: number, w: Values) => s + workTotal(w, x), 0);
      return labour ? [{ label: x.t('labour_cost'), value: x.money(labour), strong: true }] : [];
    },
    build: (row, v, x) => ({ row, children: { work_entries: (v.work_entries ?? []).map((w: Values) => ({
      id: w.id ?? null, worker_id: w.worker_id, pay_type: w.pay_type, qty: n(w.qty), rate: toMinor(n(w.rate), x.info), amount: workTotal(w, x), date: row.date, activity_id: row.activity_id,
    })) } }),
    load: (id, x) => ({ work_entries: x.farm.list('work_entries', { harvest_id: id }, 'created_at').map((w) => ({ ...w, qty: String(w.qty), rate: text(Number(w.rate), x) })) }),
  },
  pressing: {
    table: 'pressings', icon: 'water-outline', title: 'pressing',
    fields: [
      { name: 'olive_item_id', label: 'olives_used', type: 'ref', ref: 'items', required: true, remember: true, filter: (i) => i.category === 'product', newPreset: { category: 'product' } },
      { name: 'qty_in', label: 'olives_qty', type: 'number', required: true, unit: (v, x) => itemOf(v, x, 'olive_item_id')?.unit },
      { name: 'oil_item_id', label: 'oil_made', type: 'ref', ref: 'items', required: true, remember: true, filter: (i) => i.category === 'oil', newPreset: { category: 'oil', unit: 'L' } },
      { name: 'qty_out', label: 'oil_qty', type: 'number', required: true, unit: (v, x) => itemOf(v, x, 'oil_item_id')?.unit },
      { name: 'mill_cost', label: 'mill_cost', type: 'money' }, { ...group, label: 'from_group' }, date, note,
    ],
    change(name, v, x) {
      const from = name === 'olive_item_id' && v.olive_item_id && !v.activity_id ? onlySource(v.olive_item_id, x) : null;
      return from ? { ...v, activity_id: from } : v;
    },
    facts(v, x) {
      const olives = itemOf(v, x, 'olive_item_id');
      const oil = itemOf(v, x, 'oil_item_id');
      const out: Fact[] = [];
      if (olives) out.push({ label: x.t('in_stock'), value: x.qty(olives.stock, olives.unit) });
      if (olives && oil && n(v.qty_in) && n(v.qty_out)) out.push({ label: x.t('oil_yield', { unit: olives.unit }), value: x.qty((n(v.qty_out) / n(v.qty_in)) * 100, oil.unit), strong: true });
      return out;
    },
  },
  activity: {
    table: 'activities', icon: 'tree-outline', title: 'group', defaults: () => ({ kind: 'trees', start_date: today() }),
    fields: [
      { name: 'kind', label: 'kind', type: 'choice', options: ['trees', 'crop', 'animals'], prefix: 'kind_', required: true },
      { name: 'name', label: 'name', type: 'text', required: true, hint: 'group_name_hint' },
      { name: 'variety', label: 'variety', type: 'text' },
      { name: 'initial_count', label: 'starting_count', type: 'number', unit: (v, x) => x.t(`unit_${v.kind}`) },
      { name: 'area', label: 'area', type: 'number', unit: () => 'ha', show: (v) => v.kind !== 'animals' },
      { name: 'start_date', label: 'start_date', type: 'date', required: true },
      { name: 'end_date', label: 'end_date', type: 'date', show: (v, editing) => editing, hint: 'end_date_hint' }, note,
    ],
  },
  count: {
    table: 'count_events', icon: 'counter', title: 'count_change', defaults: () => ({ type: 'died' }),
    fields: [
      { name: 'activity_id', label: 'group', type: 'ref', ref: 'activities', required: true },
      { name: 'type', label: 'what_happened', type: 'choice', options: ['planted', 'born', 'bought', 'died', 'lost'], prefix: 'count_', required: true },
      { name: 'qty', label: 'how_many', type: 'number', required: true },
      { name: 'amount', label: 'total_price', type: 'money', show: (v) => v.type === 'bought' || v.type === 'planted' }, date, note,
    ],
    build: (row) => ({ row: { ...row, amount: row.type === 'bought' || row.type === 'planted' ? row.amount ?? 0 : 0 } }),
  },
  item: {
    table: 'items', icon: 'package-variant-closed', title: 'stock_item', defaults: () => ({ category: 'fertilizer', unit: 'kg' }),
    fields: [
      { name: 'name', label: 'name', type: 'text', required: true },
      { name: 'category', label: 'category', type: 'choice', options: ITEM_CATEGORIES, prefix: 'cat_', required: true },
      { name: 'unit', label: 'unit', type: 'choice', options: UNITS, prefix: 'u_', required: true },
      { name: 'opening', label: 'opening_stock', type: 'number', virtual: true, show: (_, editing) => !editing, unit: (v) => v.unit },
      { name: 'opening_value', label: 'opening_value', type: 'money', virtual: true, show: (v, editing) => !editing && n(v.opening) > 0, hint: 'opening_value_hint' },
      { name: 'low_stock', label: 'low_stock_alert', type: 'number', unit: (v) => v.unit, hint: 'low_stock_hint' }, note,
    ],
  },
  adjustment: {
    table: 'adjustments', icon: 'scale-balance', title: 'stock_correction', defaults: () => ({ type: 'lost' }),
    fields: [
      { name: 'item_id', label: 'product', type: 'ref', ref: 'items', required: true },
      { name: 'type', label: 'what_happened', type: 'choice', options: ['lost', 'found', 'opening'], prefix: 'adj_', required: true },
      { name: 'qty', label: 'quantity', type: 'number', required: true, unit: itemUnit },
      { name: 'value', label: 'opening_value', type: 'money', show: (v) => v.type !== 'lost', hint: 'opening_value_hint' }, date, note,
    ],
    facts: (v, x) => { const i = itemOf(v, x); return i ? [{ label: x.t('in_stock'), value: x.qty(i.stock, i.unit) }] : []; },
    build: (row) => ({ row: { ...row, value: row.type === 'lost' ? 0 : row.value ?? 0 } }),
  },
  machine: {
    table: 'machines', icon: 'tractor', title: 'machine',
    fields: [{ name: 'name', label: 'name', type: 'text', required: true }, { name: 'model', label: 'model', type: 'text' }, note],
  },
  repair: {
    table: 'repairs', icon: 'wrench-outline', title: 'repair', defaults: () => ({ fixed: false }),
    fields: [
      { name: 'machine_id', label: 'machine', type: 'ref', ref: 'machines', required: true },
      { name: 'problem', label: 'what_broke', type: 'text', required: true },
      { ...date, label: 'broke_on' },
      { name: 'repair_parts', label: 'parts_used', type: 'lines', addLabel: 'add_part', fields: [
        { name: 'from', label: 'part_from', type: 'choice', options: ['bought', 'stock'], prefix: 'part_', virtual: true },
        { name: 'item_id', label: 'product', type: 'ref', ref: 'items', required: true, show: (v) => v.from === 'stock', filter: (i) => ['part', 'fuel', 'other'].includes(i.category), newPreset: { category: 'part', unit: 'pcs' } },
        { name: 'name', label: 'part_name', type: 'text', required: true, show: (v) => v.from !== 'stock' },
        { name: 'qty', label: 'quantity', type: 'number', required: true, unit: (v, x) => (v.from === 'stock' ? itemUnit(v, x) : null) },
        { name: 'cost', label: 'total_price', type: 'money', required: true, show: (v) => v.from !== 'stock' },
      ] },
      { name: 'labour_cost', label: 'mechanic_cost', type: 'money' },
      { name: 'mechanic', label: 'mechanic', type: 'text', remember: true },
      { name: 'fixed', label: 'is_fixed', type: 'toggle', virtual: true },
      { name: 'fixed_date', label: 'fixed_on', type: 'date', required: true, show: (v) => v.fixed }, note,
    ],
    change: (name, v) => (name === 'fixed' && v.fixed && !v.fixed_date ? { ...v, fixed_date: today() } : v),
    facts(v, x) {
      const parts = (v.repair_parts ?? []).reduce((s: number, p: Values) => {
        if (p.from !== 'stock') return s + toMinor(n(p.cost), x.info);
        const i = itemOf(p, x);
        return s + (i ? Math.round(n(p.qty) * (i.stock > 0 ? i.value / i.stock : x.farm.lastUnitCost(i.id))) : 0);
      }, 0);
      const total = parts + toMinor(n(v.labour_cost), x.info);
      return total ? [{ label: x.t('repair_total'), value: x.money(total), strong: true }] : [];
    },
    build: (row, v, x) => ({ row: { ...row, labour_cost: row.labour_cost ?? 0, fixed_date: v.fixed ? v.fixed_date : null }, children: { repair_parts: (v.repair_parts ?? []).map((p: Values) => ({
      id: p.id ?? null, date: row.date, qty: n(p.qty), item_id: p.from === 'stock' ? p.item_id : null, name: p.from === 'stock' ? null : p.name, cost: p.from === 'stock' ? 0 : toMinor(n(p.cost), x.info),
    })) } }),
    load: (id, x) => ({ fixed: !!x.farm.row('repairs', id)?.fixed_date, repair_parts: x.farm.repairParts(id).map((p) => ({ ...p, from: p.item_id ? 'stock' : 'bought', qty: String(p.qty), cost: text(p.cost, x) })) }),
  },
  worker: {
    table: 'workers', icon: 'account-hard-hat-outline', title: 'worker', defaults: () => ({ pay_type: 'day' }),
    fields: [
      { name: 'name', label: 'name', type: 'text', required: true },
      { name: 'pay_type', label: 'usual_pay', type: 'choice', options: ['month', 'day', 'task', 'kilo'], prefix: 'by_', required: true },
      { name: 'rate', label: 'usual_rate', type: 'money' }, { name: 'phone', label: 'phone', type: 'text' }, note,
    ],
  },
  work: {
    table: 'work_entries', icon: 'shovel', title: 'work_done', defaults: () => ({ qty: '1' }),
    fields: [
      { name: 'worker_id', label: 'worker', type: 'ref', ref: 'workers', required: true },
      { name: 'pay_type', label: 'paid_by', type: 'choice', options: ['month', 'day', 'task', 'kilo'], prefix: 'by_', required: true },
      { name: 'qty', label: 'quantity', type: 'number', required: true, unit: (v, x) => (v.pay_type ? x.t(`payunit_${v.pay_type}`) : null) },
      { name: 'rate', label: 'rate', type: 'money', required: true }, { ...group, remember: true }, date, { ...note, label: 'what_work' },
    ],
    change(name, v, x) {
      const w = name === 'worker_id' && v.worker_id ? x.farm.row('workers', v.worker_id) : null;
      return w ? { ...v, pay_type: w.pay_type, rate: Number(w.rate) ? text(Number(w.rate), x) : '' } : v;
    },
    facts: (v, x) => (workTotal(v, x) ? [{ label: x.t('earned'), value: x.money(workTotal(v, x)), strong: true }] : []),
    build: (row, v, x) => ({ row: { ...row, amount: workTotal(v, x) } }),
  },
  wage_payment: {
    table: 'worker_payments', icon: 'account-cash-outline', title: 'pay_worker',
    fields: [{ name: 'worker_id', label: 'worker', type: 'ref', ref: 'workers', required: true }, { name: 'amount', label: 'amount', type: 'money', required: true }, date, note],
    facts(v, x) {
      const w = x.farm.workers().find((k) => k.id === v.worker_id);
      return w ? [{ label: x.t(w.owed < 0 ? 'advance' : 'still_owed'), value: x.money(Math.abs(w.owed)), strong: true }] : [];
    },
  },
  investor: {
    table: 'investors', icon: 'handshake-outline', title: 'investor', defaults: () => ({ start_date: today() }),
    fields: [
      { name: 'name', label: 'name', type: 'text', required: true },
      { ...group, label: 'invests_in', hint: 'invests_in_hint' },
      { name: 'share_pct', label: 'share_pct', type: 'number', required: true, unit: () => '%', hint: 'share_hint' },
      { name: 'start_date', label: 'since', type: 'date', required: true }, note,
    ],
  },
  investor_entry: {
    table: 'investor_entries', icon: 'bank-transfer', title: 'investor_money', defaults: () => ({ type: 'contribution' }),
    fields: [
      { name: 'type', label: 'what_happened', type: 'choice', options: ['contribution', 'payout'], prefix: 'inv_', required: true },
      { name: 'amount', label: 'amount', type: 'money', required: true }, date, note,
    ],
    facts(v, x) {
      const i = v.type === 'payout' && v.investor_id ? x.farm.investors(today()).find((k) => k.id === v.investor_id) : null;
      return i ? [{ label: x.t('share_remaining'), value: x.money(i.remaining), strong: true }] : [];
    },
  },
} satisfies Record<string, Form>;

function planStock(v: Values, x: Ctx) {
  const i = itemOf(v, x)!;
  const old = v.id ? x.farm.row('treatments', v.id) : null;
  return i.stock + (old && old.item_id === i.id ? Number(old.qty) : 0);
}

export type FormName = keyof typeof FORMS;
export const form = (name: FormName): Form => FORMS[name];

/** Opens an entry from any list with the right form. */
export function formFor(table: TableName, row?: Row | null): FormName {
  if (table === 'money_entries') return (row?.type as FormName) ?? 'expense';
  return (Object.keys(FORMS) as FormName[]).find((k) => FORMS[k].table === table)!;
}

/** Row in the database -> text in the form. */
export function toValues(f: Form, row: Row, x: Ctx): Values {
  const v: Values = { ...row };
  for (const d of f.fields) {
    if (d.virtual || row[d.name] == null) continue;
    if (d.type === 'money') v[d.name] = text(Number(row[d.name]), x);
    if (d.type === 'number') v[d.name] = String(row[d.name]);
  }
  return v;
}

export type FieldErrors = Record<string, string>;

export function validate(fields: Field[], v: Values, editing: boolean, at = ''): FieldErrors {
  const errors: FieldErrors = {};
  for (const d of fields) {
    if (d.show && !d.show(v, editing)) continue;
    const key = at + d.name;
    const val = v[d.name];
    if (d.type === 'lines') { (val ?? []).forEach((l: Values, i: number) => Object.assign(errors, validate(d.fields!, l, editing, `${key}.${i}.`))); continue; }
    const empty = val == null || String(val).trim() === '';
    if (empty) { if (d.required) errors[key] = 'err_required'; continue; }
    if (d.type !== 'number' && d.type !== 'money') continue;
    const num = parseNumber(val);
    if (num == null || num < 0) errors[key] = 'err_number';
    else if (num === 0 && d.required && d.name !== 'rate' && d.name !== 'total' && d.name !== 'cost' && d.name !== 'share_pct') errors[key] = 'err_zero';
  }
  return errors;
}

/** Text in the form -> what is saved. */
export function toRow(f: Form, v: Values, x: Ctx, editing: boolean): { row: Row; children?: Partial<Record<TableName, Row[]>> } {
  const row: Row = {};
  if (editing) row.id = v.id;
  // Context that has no field of its own, such as the sale a payment belongs to.
  for (const k of ['sale_id', 'investor_id', 'type', 'category', 'activity_id']) if (typeof v[k] === 'string') row[k] = v[k];
  for (const d of f.fields) {
    if (d.virtual || d.type === 'lines') continue;
    const val = v[d.name];
    const hidden = d.show && !d.show(v, editing);
    if (hidden) { if (!f.fields.some((o) => o !== d && o.name === d.name)) row[d.name] = undefined as never; continue; }
    if (d.type === 'number' || d.type === 'money') {
      const num = parseNumber(val);
      row[d.name] = num == null ? null : d.type === 'money' ? toMinor(num, x.info) : num;
    } else row[d.name] = val == null || String(val).trim() === '' ? null : typeof val === 'string' ? val.trim() : val;
  }
  // Columns that may not be empty fall back to their database default.
  for (const k of ['initial_count', 'mill_cost', 'labour_cost', 'rate', 'value']) if (k in row && row[k] === null) row[k] = 0;
  return f.build ? f.build(row, v, x, editing) : { row };
}
