import { TABLES, type TableName } from '../db/schema.ts';
import { transaction, type Db, type Row, type Value } from '../db/types.ts';
import { investorShare, round3 } from './calc.ts';
import { FarmError } from './errors.ts';

export interface Period { from?: string; to?: string }
export interface Entry { date: string; amount: number; kind: string; source_table: TableName; source_id: string; label: string | null }
export type Item = { id: string; name: string; category: string; unit: string; low_stock: number | null; note: string | null; stock: number; value: number };
export type Activity = { id: string; kind: 'trees' | 'crop' | 'animals'; name: string; variety: string | null; area: number | null; initial_count: number; start_date: string; end_date: string | null; note: string | null; count: number };
type Children = Partial<Record<TableName, Row[]>>;

/** Rows that belong to another row: replaced and deleted together with it. */
const OWNED: Partial<Record<TableName, [TableName, string][]>> = {
  sales: [['sale_payments', 'sale_id']],
  repairs: [['repair_parts', 'repair_id']],
  harvests: [['work_entries', 'harvest_id']],
};
/** A row with history cannot be deleted, or its past totals would change. */
const REFERENCED_BY: Partial<Record<TableName, [TableName, string][]>> = {
  activities: [['count_events', 'activity_id'], ['treatments', 'activity_id'], ['harvests', 'activity_id'], ['pressings', 'activity_id'], ['sales', 'activity_id'], ['money_entries', 'activity_id'], ['bills', 'activity_id'], ['work_entries', 'activity_id'], ['investors', 'activity_id']],
  items: [['purchases', 'item_id'], ['adjustments', 'item_id'], ['treatments', 'item_id'], ['harvests', 'item_id'], ['pressings', 'olive_item_id'], ['pressings', 'oil_item_id'], ['sales', 'item_id'], ['repair_parts', 'item_id']],
  machines: [['repairs', 'machine_id']],
  workers: [['work_entries', 'worker_id'], ['worker_payments', 'worker_id']],
  investors: [['investor_entries', 'investor_id']],
};

const num = (v: Value | undefined) => Number(v ?? 0);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The only door to the data. Screens call this; it never knows about screens or Google. */
export class Farm {
  readonly db: Db;
  readonly farmId: string;
  private newId: () => string;
  private now: () => string;

  constructor(db: Db, farmId: string, opts: { newId: () => string; now?: () => string }) {
    this.db = db;
    this.farmId = farmId;
    this.newId = opts.newId;
    this.now = opts.now ?? (() => new Date().toISOString());
  }

  static create(db: Db, info: { name: string; currency: string; decimals: number }, opts: { newId: () => string; now?: () => string }): Farm {
    const id = opts.newId();
    const farm = new Farm(db, id, opts);
    transaction(db, () => farm.write('farms', id, info));
    return farm;
  }

  // ---------- writing ----------

  /** Saves one entry and everything connected to it. Nothing is kept if any rule fails. */
  save(table: TableName, values: Row, children: Children = {}): string {
    return transaction(this.db, () => {
      const id = (values.id as string) || this.newId();
      const before = this.touched(table, id);
      this.write(table, id, values);
      for (const [childTable, fk] of OWNED[table] ?? []) {
        const rows = children[childTable];
        if (!rows) continue; // not part of this edit: leave as is
        const keep = new Set(rows.map((r) => r.id).filter(Boolean));
        for (const old of this.childRows(childTable, fk, id)) {
          if (!keep.has(old.id)) { this.clearMovements(old.id as string); this.mark(childTable, old.id as string, this.now()); }
        }
        for (const r of rows) this.write(childTable, (r.id as string) || this.newId(), { ...r, [fk]: id });
      }
      this.settle(table, id, before);
      return id;
    });
  }

  /** Returns a token that undo() accepts. */
  remove(table: TableName, id: string): { table: TableName; id: string; stamp: string } {
    return transaction(this.db, () => {
      for (const [t, fk] of REFERENCED_BY[table] ?? []) {
        if (this.childRows(t, fk, id).length) throw new FarmError('in_use');
      }
      // Unique, so undo restores exactly what this deletion hid and nothing deleted earlier.
      const stamp = `${this.now()}#${this.newId()}`;
      const before = this.touched(table, id);
      for (const [t, fk] of OWNED[table] ?? []) for (const r of this.childRows(t, fk, id)) this.mark(t, r.id as string, stamp);
      this.mark(table, id, stamp);
      this.settle(table, id, before);
      return { table, id, stamp };
    });
  }

  undo({ table, id, stamp }: { table: TableName; id: string; stamp: string }) {
    transaction(this.db, () => {
      this.mark(table, id, null);
      for (const [t, fk] of OWNED[table] ?? []) {
        for (const r of this.db.all(`SELECT id FROM ${t} WHERE ${fk} = ? AND deleted_at = ?`, [id, stamp])) this.mark(t, r.id as string, null);
      }
      this.settle(table, id, this.touched(table, id));
    });
  }

  private write(table: TableName, id: string, values: Row) {
    const cols = Object.keys(TABLES[table]).filter((c) => values[c] !== undefined);
    for (const c of cols) {
      const v = values[c];
      if (typeof v === 'number' && !Number.isFinite(v)) throw new FarmError('invalid', { field: c });
      if ((c === 'date' || c.endsWith('_date')) && v !== null && !DATE.test(String(v))) throw new FarmError('invalid', { field: c });
    }
    const vals = cols.map((c) => {
      const v = values[c]!;
      return (TABLES[table] as Record<string, string>)[c].startsWith('REAL') && typeof v === 'number' ? round3(v) : v;
    });
    const at = this.now();
    const exists = this.db.get(`SELECT id FROM ${table} WHERE id = ?`, [id]);
    if (exists) {
      this.db.run(`UPDATE ${table} SET ${[...cols, 'updated_at'].map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...vals, at, id]);
    } else {
      const all = ['id', 'farm_id', 'created_at', 'updated_at', ...cols];
      this.db.run(`INSERT INTO ${table} (${all.join(', ')}) VALUES (${all.map(() => '?').join(', ')})`, [id, this.farmId, at, at, ...vals]);
    }
    this.log(table, id);
  }

  private mark(table: TableName, id: string, deletedAt: string | null) {
    this.db.run(`UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ?`, [deletedAt, this.now(), id]);
    this.log(table, id);
  }

  private log(table: TableName, id: string) {
    this.db.run('INSERT INTO change_log (table_name, row_id, at) VALUES (?, ?, ?)', [table, id, this.now()]);
  }

  private childRows(table: TableName, fk: string, id: string) {
    return this.db.all(`SELECT * FROM ${table} WHERE ${fk} = ? AND deleted_at IS NULL`, [id]);
  }

  // ---------- keeping everything connected ----------

  /** Items and groups an entry affected before it changed, so moving it elsewhere corrects the old place too. */
  private touched(table: TableName, id: string) {
    const sources = [id, ...(OWNED[table] ?? []).flatMap(([t, fk]) => this.childRows(t, fk, id).map((r) => r.id as string))];
    const items = new Set<string>();
    for (const s of sources) for (const m of this.db.all('SELECT item_id FROM stock_movements WHERE source_id = ? AND deleted_at IS NULL', [s])) items.add(m.item_id as string);
    const row = this.db.get(`SELECT * FROM ${table} WHERE id = ?`, [id]);
    const groups = new Set<string>();
    if (row?.activity_id) groups.add(row.activity_id as string);
    return { items, groups };
  }

  private settle(table: TableName, id: string, before: { items: Set<string>; groups: Set<string> }) {
    this.rebuildMovements(table, id);
    for (const [t, fk] of OWNED[table] ?? []) for (const c of this.db.all(`SELECT id FROM ${t} WHERE ${fk} = ?`, [id])) this.rebuildMovements(t, c.id as string);
    const after = this.touched(table, id);
    for (const item of new Set([...before.items, ...after.items])) this.recost(item);
    const groups = new Set([...before.groups, ...after.groups]);
    if (table === 'activities') groups.add(id);
    if (table === 'count_events' || table === 'sales' || table === 'activities') for (const g of groups) this.checkCount(g);
    this.checkRules(table, id);
  }

  private clearMovements(sourceId: string) {
    for (const m of this.db.all('SELECT id FROM stock_movements WHERE source_id = ? AND deleted_at IS NULL', [sourceId])) this.mark('stock_movements', m.id as string, this.now());
  }

  private rebuildMovements(table: TableName, id: string) {
    const wanted = this.movementsFor(table, id);
    const existing = this.db.all('SELECT id FROM stock_movements WHERE source_id = ? ORDER BY rowid', [id]);
    // Reuse rows, so editing an entry keeps its place in the order and does not pile up dead rows.
    wanted.forEach((m, i) => {
      const mid = (existing[i]?.id as string) ?? this.newId();
      this.write('stock_movements', mid, { activity_id: null, machine_id: null, ...m, source_table: table, source_id: id });
      if (existing[i]) this.db.run('UPDATE stock_movements SET deleted_at = NULL WHERE id = ?', [mid]);
    });
    for (const m of existing.slice(wanted.length)) this.mark('stock_movements', m.id as string, this.now());
  }

  private movementsFor(table: TableName, id: string): Row[] {
    const r = this.db.get(`SELECT * FROM ${table} WHERE id = ? AND deleted_at IS NULL`, [id]);
    if (!r) return [];
    switch (table) {
      case 'purchases': return [{ item_id: r.item_id, date: r.date, qty: r.qty, cost: r.total }];
      case 'adjustments': return [{ item_id: r.item_id, date: r.date, qty: r.type === 'lost' ? -num(r.qty) : r.qty, cost: r.type === 'lost' ? 0 : r.value }];
      case 'treatments': return [{ item_id: r.item_id, date: r.date, qty: -num(r.qty), activity_id: r.activity_id }];
      // Harvests enter at no cost: their fertilizer and labour are already counted when used.
      case 'harvests': return [{ item_id: r.item_id, date: r.date, qty: r.qty, cost: 0, activity_id: r.activity_id }];
      case 'pressings': return [
        { item_id: r.olive_item_id, date: r.date, qty: -num(r.qty_in), activity_id: r.activity_id },
        { item_id: r.oil_item_id, date: r.date, qty: r.qty_out, cost: 0, activity_id: r.activity_id },
      ];
      case 'sales': return r.item_id ? [{ item_id: r.item_id, date: r.date, qty: -num(r.qty), activity_id: r.activity_id }] : [];
      case 'repair_parts': {
        if (!r.item_id) return [];
        const repair = this.db.get('SELECT machine_id FROM repairs WHERE id = ?', [r.repair_id]);
        return [{ item_id: r.item_id, date: r.date, qty: -num(r.qty), machine_id: repair!.machine_id }];
      }
      default: return [];
    }
  }

  /** Replays an item's whole history: prices each use at the average cost, and refuses stock below zero. */
  private recost(itemId: string) {
    const moves = this.db.all<{ id: string; date: string; qty: number; cost: number }>(
      `SELECT id, date, qty, cost FROM stock_movements m WHERE item_id = ? AND deleted_at IS NULL
       ORDER BY NOT EXISTS (SELECT 1 FROM adjustments a WHERE a.id = m.source_id AND a.type = 'opening'), date, qty < 0, created_at, rowid`, [itemId]); // opening stock was there before anything else
    let stock = 0;
    let value = 0;
    for (const m of moves) {
      if (m.qty >= 0) { stock = round3(stock + m.qty); value += m.cost; continue; }
      const out = -m.qty;
      if (out > stock) {
        const item = this.db.get('SELECT name, unit FROM items WHERE id = ?', [itemId])!;
        throw new FarmError('stock', { item_id: itemId, item: item.name as string, unit: item.unit as string, missing: round3(out - stock), available: stock, date: m.date });
      }
      const cost = out === stock ? value : Math.round((value * out) / stock);
      stock = round3(stock - out);
      value -= cost;
      if (cost !== m.cost) {
        this.db.run('UPDATE stock_movements SET cost = ?, updated_at = ? WHERE id = ?', [cost, this.now(), m.id]);
        this.log('stock_movements', m.id);
      }
    }
  }

  private checkCount(activityId: string) {
    const a = this.db.get('SELECT name, kind, initial_count FROM activities WHERE id = ?', [activityId]);
    if (!a) return;
    let count = num(a.initial_count);
    for (const e of this.countHistory(activityId)) {
      count = round3(count + e.qty);
      if (count < 0) throw new FarmError('count', { name: a.name as string, missing: -count, date: e.date });
    }
  }

  private checkRules(table: TableName, id: string) {
    const r = this.db.get(`SELECT * FROM ${table} WHERE id = ? AND deleted_at IS NULL`, [id]);
    if (!r) return;
    const saleId = table === 'sales' ? id : table === 'sale_payments' ? (r.sale_id as string) : null;
    if (saleId) {
      const s = this.sale(saleId)!;
      if (s.paid > s.total) throw new FarmError('overpaid', { total: s.total });
    }
    if (table === 'sales') {
      if (!r.item_id && !r.activity_id) throw new FarmError('invalid', { field: 'item_id' });
    }
    if (table === 'repairs' && r.fixed_date && r.fixed_date < r.date!) throw new FarmError('dates');
    if (table === 'activities' && r.end_date && r.end_date < r.start_date!) throw new FarmError('dates');
    if (table === 'pressings' && r.olive_item_id === r.oil_item_id) throw new FarmError('invalid', { field: 'oil_item_id' });
  }

  // ---------- reading ----------

  row<T = Row>(table: TableName, id: string): T | null {
    return this.db.get<T>(`SELECT * FROM ${table} WHERE id = ? AND deleted_at IS NULL`, [id]);
  }

  list<T = Row>(table: TableName, where: Row = {}, order = 'created_at DESC'): T[] {
    const keys = Object.keys(where);
    return this.db.all<T>(`SELECT * FROM ${table} WHERE farm_id = ? AND deleted_at IS NULL ${keys.map((k) => `AND ${k} = ?`).join(' ')} ORDER BY ${order}`, [this.farmId, ...keys.map((k) => where[k])]);
  }

  info() { return this.row<{ id: string; name: string; currency: string; decimals: number }>('farms', this.farmId)!; }

  items(): Item[] {
    return this.db.all<Item>(`SELECT i.*, ROUND(COALESCE(SUM(m.qty), 0), 3) AS stock,
      COALESCE(SUM(CASE WHEN m.qty < 0 THEN -m.cost ELSE m.cost END), 0) AS value
      FROM items i LEFT JOIN stock_movements m ON m.item_id = i.id AND m.deleted_at IS NULL
      WHERE i.farm_id = ? AND i.deleted_at IS NULL GROUP BY i.id ORDER BY i.name`, [this.farmId]);
  }
  item(id: string) { return this.items().find((i) => i.id === id) ?? null; }

  lastUnitCost(itemId: string): number {
    const p = this.db.get<{ total: number; qty: number }>('SELECT total, qty FROM purchases WHERE item_id = ? AND deleted_at IS NULL ORDER BY date DESC, created_at DESC LIMIT 1', [itemId]);
    if (p) return p.total / p.qty;
    const i = this.item(itemId);
    return i && i.stock > 0 ? i.value / i.stock : 0;
  }

  movements(itemId: string) {
    return this.db.all<{ id: string; date: string; qty: number; cost: number; source_table: TableName; source_id: string; target: string | null }>(
      `SELECT m.id, m.date, m.qty, m.cost, CASE m.source_table WHEN 'repair_parts' THEN 'repairs' ELSE m.source_table END AS source_table,
        COALESCE((SELECT repair_id FROM repair_parts p WHERE p.id = m.source_id), m.source_id) AS source_id, COALESCE(a.name, k.name) AS target
       FROM stock_movements m LEFT JOIN activities a ON a.id = m.activity_id LEFT JOIN machines k ON k.id = m.machine_id
       WHERE m.item_id = ? AND m.deleted_at IS NULL ORDER BY m.date DESC, m.created_at DESC, m.rowid DESC`, [itemId]);
  }

  activities(): Activity[] {
    return this.list<Activity>('activities', {}, 'end_date IS NOT NULL, name').map((a) => ({ ...a, count: this.countOf(a) }));
  }
  activity(id: string): Activity | null {
    const a = this.row<Activity>('activities', id);
    return a && { ...a, count: this.countOf(a) };
  }
  private countOf(a: Activity) { return round3(this.countHistory(a.id).reduce((n, e) => n + e.qty, num(a.initial_count))); }

  countHistory(activityId: string) {
    return this.db.all<{ date: string; qty: number; type: string; source_table: TableName; source_id: string }>(
      `SELECT * FROM (
        SELECT date, CASE WHEN type IN ('died','lost') THEN -qty ELSE qty END AS qty, type, 'count_events' AS source_table, id AS source_id FROM count_events WHERE activity_id = ?1 AND deleted_at IS NULL
        UNION ALL SELECT date, -qty, 'sold', 'sales', id FROM sales WHERE activity_id = ?1 AND item_id IS NULL AND deleted_at IS NULL
      ) ORDER BY date, qty < 0`, [activityId]);
  }

  /** The group's yield, by product. */
  yields(activityId: string) {
    return this.db.all<{ name: string; unit: string; qty: number }>(
      `SELECT i.name, i.unit, ROUND(SUM(h.qty), 3) AS qty FROM harvests h JOIN items i ON i.id = h.item_id WHERE h.activity_id = ? AND h.deleted_at IS NULL GROUP BY i.id`, [activityId]);
  }

  sales() {
    return this.db.all<{ id: string; date: string; buyer: string | null; item_id: string | null; activity_id: string | null; qty: number; total: number; note: string | null; label: string; unit: string | null; paid: number }>(
      `SELECT s.*, COALESCE(i.name, a.name) AS label, i.unit, COALESCE((SELECT SUM(amount) FROM sale_payments p WHERE p.sale_id = s.id AND p.deleted_at IS NULL), 0) AS paid
       FROM sales s LEFT JOIN items i ON i.id = s.item_id LEFT JOIN activities a ON a.id = s.activity_id
       WHERE s.farm_id = ? AND s.deleted_at IS NULL ORDER BY s.date DESC, s.created_at DESC`, [this.farmId]);
  }
  sale(id: string) { return this.sales().find((s) => s.id === id) ?? null; }

  machines() {
    return this.db.all<{ id: string; name: string; model: string | null; note: string | null; broken: number; cost: number }>(
      `SELECT m.*, EXISTS (SELECT 1 FROM repairs r WHERE r.machine_id = m.id AND r.deleted_at IS NULL AND r.fixed_date IS NULL) AS broken,
        COALESCE((SELECT SUM(amount) FROM costs c WHERE c.machine_id = m.id), 0) AS cost
       FROM machines m WHERE m.farm_id = ? AND m.deleted_at IS NULL ORDER BY broken DESC, m.name`, [this.farmId]);
  }
  repairs(machineId: string) {
    return this.list<{ id: string; date: string; problem: string; fixed_date: string | null; mechanic: string | null; labour_cost: number; note: string | null }>('repairs', { machine_id: machineId }, 'date DESC')
      .map((r) => ({ ...r, cost: this.db.get<{ n: number }>("SELECT COALESCE(SUM(amount), 0) AS n FROM costs WHERE source_table = 'repairs' AND source_id = ?", [r.id])!.n, parts: this.repairParts(r.id) }));
  }
  repairParts(repairId: string) {
    return this.db.all<{ id: string; item_id: string | null; name: string; qty: number; cost: number; unit: string | null }>(
      `SELECT p.id, p.item_id, COALESCE(i.name, p.name) AS name, p.qty, i.unit, CASE WHEN p.item_id IS NULL THEN p.cost ELSE COALESCE((SELECT cost FROM stock_movements m WHERE m.source_id = p.id AND m.deleted_at IS NULL), 0) END AS cost
       FROM repair_parts p LEFT JOIN items i ON i.id = p.item_id WHERE p.repair_id = ? AND p.deleted_at IS NULL ORDER BY p.created_at, p.rowid`, [repairId]);
  }

  workers() {
    return this.db.all<{ id: string; name: string; phone: string | null; pay_type: string; rate: number; note: string | null; earned: number; paid: number }>(
      `SELECT w.*, COALESCE((SELECT SUM(amount) FROM work_entries e WHERE e.worker_id = w.id AND e.deleted_at IS NULL), 0) AS earned,
        COALESCE((SELECT SUM(amount) FROM worker_payments p WHERE p.worker_id = w.id AND p.deleted_at IS NULL), 0) AS paid
       FROM workers w WHERE w.farm_id = ? AND w.deleted_at IS NULL ORDER BY w.name`, [this.farmId]).map((w) => ({ ...w, owed: w.earned - w.paid }));
  }

  /** Share of the profit of the section they invested in (or the whole farm), from the day they joined. */
  investors(today: string) {
    return this.list<{ id: string; name: string; share_pct: number; start_date: string; activity_id: string | null; note: string | null }>('investors', {}, 'name').map((v) => {
      const sum = (type: string) => this.db.get<{ n: number }>('SELECT COALESCE(SUM(amount), 0) AS n FROM investor_entries WHERE investor_id = ? AND type = ? AND deleted_at IS NULL', [v.id, type])!.n;
      const profit = this.profit({ from: v.start_date, to: today }, v.activity_id ?? undefined).profit;
      const share = investorShare(profit, v.share_pct);
      const paid = sum('payout');
      const section = v.activity_id ? (this.row('activities', v.activity_id)?.name as string) : null;
      return { ...v, section, invested: sum('contribution'), profit, share, paid, remaining: share - paid };
    });
  }

  // ---------- totals ----------

  private range(p: Period, extra = '') {
    return { sql: `farm_id = ? AND date >= ? AND date <= ?${extra}`, args: [this.farmId, p.from ?? '0000-00-00', p.to ?? '9999-99-99'] as Value[] };
  }

  cash(p: Period = {}) {
    const r = this.range(p);
    const c = this.db.get<Record<string, number>>(`SELECT COALESCE(SUM(CASE WHEN amount > 0 AND kind <> 'contribution' THEN amount END), 0) AS received,
      COALESCE(-SUM(CASE WHEN amount < 0 AND kind NOT IN ('capital','payout') THEN amount END), 0) AS spent,
      COALESCE(-SUM(CASE WHEN kind = 'capital' THEN amount END), 0) AS capital,
      COALESCE(SUM(CASE WHEN kind = 'contribution' THEN amount END), 0) AS contributed,
      COALESCE(-SUM(CASE WHEN kind = 'payout' THEN amount END), 0) AS paidOut,
      COALESCE(SUM(amount), 0) AS balance FROM cash_flow WHERE ${r.sql}`, r.args)!;
    return c as { received: number; spent: number; capital: number; contributed: number; paidOut: number; balance: number };
  }

  profit(p: Period = {}, activityId?: string) {
    const r = this.range(p, activityId ? ' AND activity_id = ?' : '');
    const args = activityId ? [...r.args, activityId] : r.args;
    const revenue = this.db.get<{ n: number }>(`SELECT COALESCE(SUM(amount), 0) AS n FROM revenue WHERE ${r.sql}`, args)!.n;
    const byCategory = this.db.all<{ category: string; amount: number }>(`SELECT category, SUM(amount) AS amount FROM costs WHERE ${r.sql} GROUP BY category ORDER BY amount DESC`, args);
    const costs = byCategory.reduce((n, c) => n + c.amount, 0);
    return { revenue, costs, profit: revenue - costs, byCategory };
  }

  byMonth(p: Period = {}) {
    const r = this.range(p);
    return this.db.all<{ month: string; revenue: number; costs: number }>(
      `SELECT month, SUM(revenue) AS revenue, SUM(costs) AS costs FROM (
        SELECT substr(date, 1, 7) AS month, amount AS revenue, 0 AS costs FROM revenue WHERE ${r.sql}
        UNION ALL SELECT substr(date, 1, 7), 0, amount FROM costs WHERE ${r.sql}) GROUP BY month ORDER BY month`, [...r.args, ...r.args]);
  }

  /** The entries behind a total. */
  entries(view: 'cash_flow' | 'costs' | 'revenue', p: Period = {}, filter: { activity_id?: string; machine_id?: string; kind?: string } = {}): Entry[] {
    const kind = view === 'cash_flow' ? 'kind' : 'category';
    const cond: string[] = [];
    const args: Value[] = [];
    if (filter.activity_id && view !== 'cash_flow') { cond.push('activity_id = ?'); args.push(filter.activity_id); }
    if (filter.machine_id && view === 'costs') { cond.push('machine_id = ?'); args.push(filter.machine_id); }
    if (filter.kind) { cond.push(`${kind} = ?`); args.push(filter.kind); }
    const r = this.range(p, cond.map((c) => ` AND ${c}`).join(''));
    return this.db.all<Entry>(`SELECT date, amount, ${kind} AS kind, source_table, source_id, label FROM ${view} WHERE ${r.sql} ORDER BY date DESC`, [...r.args, ...args]);
  }

  overview() {
    const sum = (sql: string) => this.db.get<{ n: number }>(sql, [this.farmId])!.n;
    return {
      cash: this.cash(),
      lowStock: this.items().filter((i) => i.low_stock != null && i.stock <= i.low_stock),
      unpaidBills: sum('SELECT COALESCE(SUM(amount), 0) AS n FROM bills WHERE farm_id = ? AND deleted_at IS NULL AND paid_date IS NULL'),
      wagesOwed: this.workers().reduce((n, w) => n + Math.max(0, w.owed), 0),
      buyersOwe: this.sales().reduce((n, s) => n + s.total - s.paid, 0),
      broken: this.machines().filter((m) => m.broken),
    };
  }
}
