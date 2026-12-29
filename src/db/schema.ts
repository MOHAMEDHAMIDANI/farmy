import type { Db } from './types.ts';

/**
 * Every farm table, with its columns. This one list creates the database,
 * validates what is saved, and names the tabs in the Google Sheet.
 *
 * Conventions: money is INTEGER minor units; dates are 'YYYY-MM-DD';
 * quantities are REAL, rounded to 3 decimals.
 */
export const TABLES = {
  farms: { name: 'TEXT NOT NULL', currency: 'TEXT NOT NULL', decimals: 'INTEGER NOT NULL DEFAULT 0' },
  activities: {
    kind: "TEXT NOT NULL CHECK (kind IN ('trees','crop','animals'))",
    name: 'TEXT NOT NULL', variety: 'TEXT', initial_count: 'REAL NOT NULL DEFAULT 0', area: 'REAL',
    start_date: 'TEXT NOT NULL', end_date: 'TEXT', note: 'TEXT',
  },
  count_events: {
    activity_id: 'TEXT NOT NULL', date: 'TEXT NOT NULL',
    type: "TEXT NOT NULL CHECK (type IN ('planted','born','bought','died','lost'))",
    qty: 'REAL NOT NULL CHECK (qty > 0)', amount: 'INTEGER NOT NULL DEFAULT 0 CHECK (amount >= 0)', note: 'TEXT',
  },
  items: {
    name: 'TEXT NOT NULL',
    category: "TEXT NOT NULL CHECK (category IN ('fertilizer','medicine','seed','feed','part','fuel','product','oil','other'))",
    unit: 'TEXT NOT NULL', low_stock: 'REAL', note: 'TEXT',
  },
  purchases: {
    item_id: 'TEXT NOT NULL', date: 'TEXT NOT NULL', qty: 'REAL NOT NULL CHECK (qty > 0)',
    total: 'INTEGER NOT NULL CHECK (total >= 0)', supplier: 'TEXT', note: 'TEXT',
  },
  adjustments: {
    item_id: 'TEXT NOT NULL', date: 'TEXT NOT NULL',
    type: "TEXT NOT NULL CHECK (type IN ('opening','found','lost'))",
    qty: 'REAL NOT NULL CHECK (qty > 0)', value: 'INTEGER NOT NULL DEFAULT 0 CHECK (value >= 0)', note: 'TEXT',
  },
  treatments: {
    activity_id: 'TEXT NOT NULL', item_id: 'TEXT NOT NULL', date: 'TEXT NOT NULL',
    dose: 'REAL', units: 'REAL', qty: 'REAL NOT NULL CHECK (qty > 0)', reason: 'TEXT', note: 'TEXT',
  },
  harvests: {
    activity_id: 'TEXT NOT NULL', item_id: 'TEXT NOT NULL', date: 'TEXT NOT NULL',
    qty: 'REAL NOT NULL CHECK (qty > 0)', note: 'TEXT',
  },
  pressings: {
    date: 'TEXT NOT NULL', olive_item_id: 'TEXT NOT NULL', qty_in: 'REAL NOT NULL CHECK (qty_in > 0)',
    oil_item_id: 'TEXT NOT NULL', qty_out: 'REAL NOT NULL CHECK (qty_out > 0)',
    mill_cost: 'INTEGER NOT NULL DEFAULT 0 CHECK (mill_cost >= 0)', activity_id: 'TEXT', note: 'TEXT',
  },
  sales: {
    date: 'TEXT NOT NULL', buyer: 'TEXT', item_id: 'TEXT', activity_id: 'TEXT',
    qty: 'REAL NOT NULL CHECK (qty > 0)', total: 'INTEGER NOT NULL CHECK (total >= 0)', note: 'TEXT',
  },
  sale_payments: { sale_id: 'TEXT NOT NULL', date: 'TEXT NOT NULL', amount: 'INTEGER NOT NULL CHECK (amount > 0)', note: 'TEXT' },
  money_entries: {
    type: "TEXT NOT NULL CHECK (type IN ('income','expense','capital'))", date: 'TEXT NOT NULL',
    category: 'TEXT', amount: 'INTEGER NOT NULL CHECK (amount > 0)', activity_id: 'TEXT', note: 'TEXT',
  },
  bills: {
    type: "TEXT NOT NULL CHECK (type IN ('electricity','water','fuel','rent','phone','other'))",
    period: 'TEXT', date: 'TEXT NOT NULL', due_date: 'TEXT',
    amount: 'INTEGER NOT NULL CHECK (amount > 0)', paid_date: 'TEXT', activity_id: 'TEXT', note: 'TEXT',
  },
  machines: { name: 'TEXT NOT NULL', model: 'TEXT', note: 'TEXT' },
  repairs: {
    machine_id: 'TEXT NOT NULL', date: 'TEXT NOT NULL', problem: 'TEXT NOT NULL', fixed_date: 'TEXT',
    mechanic: 'TEXT', labour_cost: 'INTEGER NOT NULL DEFAULT 0 CHECK (labour_cost >= 0)', note: 'TEXT',
  },
  repair_parts: {
    repair_id: 'TEXT NOT NULL', date: 'TEXT NOT NULL', item_id: 'TEXT', name: 'TEXT',
    qty: 'REAL NOT NULL CHECK (qty > 0)', cost: 'INTEGER NOT NULL DEFAULT 0 CHECK (cost >= 0)',
  },
  investors: { name: 'TEXT NOT NULL', share_pct: 'REAL NOT NULL CHECK (share_pct >= 0 AND share_pct <= 100)', start_date: 'TEXT NOT NULL', /** The section invested in; empty means the whole farm. */ activity_id: 'TEXT', note: 'TEXT' },
  investor_entries: {
    investor_id: 'TEXT NOT NULL', date: 'TEXT NOT NULL', type: "TEXT NOT NULL CHECK (type IN ('contribution','payout'))",
    amount: 'INTEGER NOT NULL CHECK (amount > 0)', note: 'TEXT',
  },
  workers: {
    name: 'TEXT NOT NULL', phone: 'TEXT', pay_type: "TEXT NOT NULL CHECK (pay_type IN ('month','day','task','kilo'))",
    rate: 'INTEGER NOT NULL DEFAULT 0 CHECK (rate >= 0)', note: 'TEXT',
  },
  work_entries: {
    worker_id: 'TEXT NOT NULL', date: 'TEXT NOT NULL', pay_type: "TEXT NOT NULL CHECK (pay_type IN ('month','day','task','kilo'))",
    qty: 'REAL NOT NULL CHECK (qty > 0)', rate: 'INTEGER NOT NULL CHECK (rate >= 0)', amount: 'INTEGER NOT NULL CHECK (amount >= 0)',
    activity_id: 'TEXT', harvest_id: 'TEXT', note: 'TEXT',
  },
  worker_payments: { worker_id: 'TEXT NOT NULL', date: 'TEXT NOT NULL', amount: 'INTEGER NOT NULL CHECK (amount > 0)', note: 'TEXT' },
  /** Written only by the app: the stock effect of every entry above. */
  stock_movements: {
    item_id: 'TEXT NOT NULL', date: 'TEXT NOT NULL', qty: 'REAL NOT NULL', cost: 'INTEGER NOT NULL DEFAULT 0',
    source_table: 'TEXT NOT NULL', source_id: 'TEXT NOT NULL', activity_id: 'TEXT', machine_id: 'TEXT',
  },
} as const satisfies Record<string, Record<string, string>>;

export type TableName = keyof typeof TABLES;
export const TABLE_NAMES = Object.keys(TABLES) as TableName[];
export const BASE_COLUMNS = ['id', 'farm_id', 'created_at', 'updated_at', 'deleted_at'] as const;
export const columnsOf = (t: TableName): string[] => [...BASE_COLUMNS, ...Object.keys(TABLES[t])];

const createTable = (t: TableName) => `CREATE TABLE ${t} (
  id TEXT PRIMARY KEY NOT NULL, farm_id TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT,
  ${Object.entries(TABLES[t]).map(([c, d]) => `${c} ${d}`).join(',\n  ')}
);`;

/**
 * cash_flow: money that really moved. costs: what running the farm cost, when it was used or earned.
 * Both read the original entries, so a total can never disagree with the entry behind it.
 */
const VIEWS = `
CREATE VIEW cash_flow AS
  SELECT farm_id, date, amount, 'sale' AS kind, 'sales' AS source_table, sale_id AS source_id, NULL AS label FROM sale_payments WHERE deleted_at IS NULL
  UNION ALL SELECT farm_id, date, CASE type WHEN 'income' THEN amount ELSE -amount END, type, 'money_entries', id, COALESCE(NULLIF(note,''), category) FROM money_entries WHERE deleted_at IS NULL
  UNION ALL SELECT p.farm_id, p.date, -p.total, 'purchase', 'purchases', p.id, i.name FROM purchases p JOIN items i ON i.id = p.item_id WHERE p.deleted_at IS NULL AND p.total > 0
  UNION ALL SELECT farm_id, paid_date, -amount, 'bill', 'bills', id, type FROM bills WHERE deleted_at IS NULL AND paid_date IS NOT NULL
  UNION ALL SELECT farm_id, date, -mill_cost, 'pressing', 'pressings', id, NULL FROM pressings WHERE deleted_at IS NULL AND mill_cost > 0
  UNION ALL SELECT r.farm_id, COALESCE(r.fixed_date, r.date), -r.labour_cost, 'repair', 'repairs', r.id, r.problem FROM repairs r WHERE r.deleted_at IS NULL AND r.labour_cost > 0
  UNION ALL SELECT farm_id, date, -cost, 'repair', 'repairs', repair_id, name FROM repair_parts WHERE deleted_at IS NULL AND item_id IS NULL AND cost > 0
  UNION ALL SELECT w.farm_id, w.date, -w.amount, 'wages', 'worker_payments', w.id, k.name FROM worker_payments w JOIN workers k ON k.id = w.worker_id WHERE w.deleted_at IS NULL
  UNION ALL SELECT c.farm_id, c.date, -c.amount, CASE a.kind WHEN 'trees' THEN 'capital' ELSE 'livestock' END, 'count_events', c.id, a.name FROM count_events c JOIN activities a ON a.id = c.activity_id WHERE c.deleted_at IS NULL AND c.amount > 0
  UNION ALL SELECT e.farm_id, e.date, CASE e.type WHEN 'contribution' THEN e.amount ELSE -e.amount END, e.type, 'investor_entries', e.id, v.name FROM investor_entries e JOIN investors v ON v.id = e.investor_id WHERE e.deleted_at IS NULL;

CREATE VIEW costs AS
  SELECT m.farm_id, m.date, m.cost AS amount, CASE WHEN m.source_table = 'repair_parts' THEN 'repair' ELSE i.category END AS category, m.activity_id, m.machine_id,
    CASE m.source_table WHEN 'repair_parts' THEN 'repairs' ELSE m.source_table END AS source_table,
    CASE m.source_table WHEN 'repair_parts' THEN (SELECT repair_id FROM repair_parts x WHERE x.id = m.source_id) ELSE m.source_id END AS source_id, i.name AS label
    FROM stock_movements m JOIN items i ON i.id = m.item_id WHERE m.deleted_at IS NULL AND m.qty < 0 AND m.cost > 0
  UNION ALL SELECT w.farm_id, w.date, w.amount, 'labour', w.activity_id, NULL, CASE WHEN w.harvest_id IS NULL THEN 'work_entries' ELSE 'harvests' END, COALESCE(w.harvest_id, w.id), k.name FROM work_entries w JOIN workers k ON k.id = w.worker_id WHERE w.deleted_at IS NULL AND w.amount > 0
  UNION ALL SELECT farm_id, date, amount, 'bills', activity_id, NULL, 'bills', id, type FROM bills WHERE deleted_at IS NULL
  UNION ALL SELECT farm_id, date, amount, 'expense', activity_id, NULL, 'money_entries', id, COALESCE(NULLIF(note,''), category) FROM money_entries WHERE deleted_at IS NULL AND type = 'expense'
  UNION ALL SELECT farm_id, date, mill_cost, 'pressing', activity_id, NULL, 'pressings', id, NULL FROM pressings WHERE deleted_at IS NULL AND mill_cost > 0
  UNION ALL SELECT farm_id, COALESCE(fixed_date, date), labour_cost, 'repair', NULL, machine_id, 'repairs', id, problem FROM repairs WHERE deleted_at IS NULL AND labour_cost > 0
  UNION ALL SELECT p.farm_id, p.date, p.cost, 'repair', NULL, r.machine_id, 'repairs', r.id, p.name FROM repair_parts p JOIN repairs r ON r.id = p.repair_id WHERE p.deleted_at IS NULL AND p.item_id IS NULL AND p.cost > 0
  UNION ALL SELECT c.farm_id, c.date, c.amount, 'livestock', c.activity_id, NULL, 'count_events', c.id, a.name FROM count_events c JOIN activities a ON a.id = c.activity_id WHERE c.deleted_at IS NULL AND c.amount > 0 AND a.kind <> 'trees';

CREATE VIEW revenue AS
  SELECT s.farm_id, s.date, s.total AS amount, 'sale' AS category, s.activity_id, 'sales' AS source_table, s.id AS source_id, COALESCE(i.name, a.name) AS label
    FROM sales s LEFT JOIN items i ON i.id = s.item_id LEFT JOIN activities a ON a.id = s.activity_id WHERE s.deleted_at IS NULL
  UNION ALL SELECT farm_id, date, amount, 'income', activity_id, 'money_entries', id, COALESCE(NULLIF(note,''), category) FROM money_entries WHERE deleted_at IS NULL AND type = 'income';
`;

/** Append new steps; never edit one that has shipped. */
type Migration = string | ((db: Db) => void);
/** Does nothing on a new phone, where the first step already creates the column from TABLES. */
const addColumn = (table: TableName, column: string): Migration => (db) => {
  if (db.all<{ name: string }>(`PRAGMA table_info(${table})`).some((c) => c.name === column)) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${(TABLES[table] as Record<string, string>)[column]}`);
};

export const MIGRATIONS: Migration[] = [
  `${TABLE_NAMES.map(createTable).join('\n')}
  CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT);
  CREATE TABLE change_log (seq INTEGER PRIMARY KEY AUTOINCREMENT, table_name TEXT NOT NULL, row_id TEXT NOT NULL, at TEXT NOT NULL);
  CREATE TABLE sync_state (key TEXT PRIMARY KEY NOT NULL, value TEXT);
  CREATE INDEX idx_movements_item ON stock_movements (item_id, date);
  CREATE INDEX idx_movements_source ON stock_movements (source_id);
  CREATE INDEX idx_work_worker ON work_entries (worker_id);
  CREATE INDEX idx_payments_sale ON sale_payments (sale_id);
  ${VIEWS}`,
  addColumn('investors', 'activity_id'),
];
