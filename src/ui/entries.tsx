import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useT } from '../i18n';
import type { TableName } from '../db/schema';
import type { Entry } from '../domain/farm';
import { formFor } from '../forms';
import { useFarm } from '../store';
import { Button, Card, Empty, Line, type IconName } from './kit';

const ICONS: Record<string, IconName> = {
  sales: 'cash-plus', purchases: 'cart-arrow-down', treatments: 'spray', harvests: 'basket-outline', pressings: 'water-outline', bills: 'file-document-outline', repairs: 'wrench-outline',
  worker_payments: 'account-cash-outline', work_entries: 'shovel', investor_entries: 'bank-transfer', count_events: 'counter', adjustments: 'scale-balance', money_entries: 'cash',
};
const LABELS: Record<string, string> = {
  sales: 'sale', purchases: 'purchase', treatments: 'treatment', harvests: 'harvest', pressings: 'pressing', bills: 'bill', repairs: 'repair',
  worker_payments: 'pay_worker', work_entries: 'work_done', investor_entries: 'investor_money', count_events: 'count_change', adjustments: 'stock_correction',
};
export const entryIcon = (table: string) => ICONS[table] ?? 'cash';

export function useOpenEntry() {
  const router = useRouter();
  const { farm } = useFarm();
  return (table: TableName, id: string) => {
    if (table === 'sales') return router.push(`/sale/${id}`);
    router.push({ pathname: '/entry/[form]', params: { form: formFor(table, farm.row(table, id)), id } });
  };
}

/** The entries behind a total; each one opens. */
export function EntryList({ entries }: { entries: Entry[] }) {
  const { money, date } = useFarm();
  const { t, i18n } = useT();
  const open = useOpenEntry();
  const [limit, setLimit] = useState(50);
  if (!entries.length) return <Empty icon="notebook-outline" text={t('nothing_yet')} />;
  const name = (e: Entry) => t(e.source_table === 'money_entries' ? { income: 'other_income', capital: 'big_purchase' }[e.kind] ?? 'expense' : LABELS[e.source_table]);
  const detail = (e: Entry) => {
    if (!e.label) return null;
    for (const p of ['bill_', 'exp_', 'cap_']) if ((e.source_table === 'bills') === (p === 'bill_') && ['bills', 'money_entries'].includes(e.source_table) && i18n.exists(p + e.label)) return t(p + e.label);
    return e.label;
  };
  return (
    <>
      <Card>{entries.slice(0, limit).map((e, i) => <Line key={`${e.source_id}-${i}`} first={i === 0} icon={entryIcon(e.source_table)} title={detail(e) ?? name(e)} sub={`${detail(e) ? `${name(e)} · ` : ''}${date(e.date)}`} value={money(e.amount)} tone={e.amount < 0 ? 'text' : 'good'} onPress={() => open(e.source_table, e.source_id)} />)}</Card>
      {entries.length > limit && <Button kind="soft" title={t('show_more')} onPress={() => setLimit(limit + 100)} />}
    </>
  );
}
