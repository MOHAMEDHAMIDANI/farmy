import { useLocalSearchParams, useRouter } from 'expo-router';
import { useT } from '../../i18n';
import { today } from '../../format';
import { useFarm } from '../../store';
import { EntryList } from '../../ui/entries';
import { Button, Card, Chips, Empty, Facts, Line, Screen } from '../../ui/kit';
import { space } from '../../ui/theme';

export default function Money() {
  const { farm, money, date, qty } = useFarm();
  const { t } = useT();
  const router = useRouter();
  const { tab = 'all' } = useLocalSearchParams<{ tab?: string }>();
  const cash = farm.cash();
  const setTab = (v: string) => router.setParams({ tab: v });
  return (
    <Screen title={t('tab_money')}>
      <Chips options={['all', 'sales', 'bills', 'investors'].map((v) => ({ value: v, label: t(`money_${v}`) }))} value={tab} onChange={setTab} />
      {tab === 'all' && (
        <>
          <Card style={{ padding: space.l }}>
            <Facts rows={[
              { label: t('money_in'), value: money(cash.received) }, { label: t('money_out'), value: money(-cash.spent) }, { label: t('big_purchases'), value: money(-cash.capital) },
              ...(cash.contributed || cash.paidOut ? [{ label: t('from_investors'), value: money(cash.contributed) }, { label: t('to_investors'), value: money(-cash.paidOut) }] : []),
              { label: t('cash_balance'), value: money(cash.balance), strong: true, tone: cash.balance < 0 ? 'bad' as const : 'good' as const },
            ]} />
          </Card>
          <EntryList entries={farm.entries('cash_flow')} />
        </>
      )}
      {tab === 'sales' && <Sales />}
      {tab === 'bills' && <Bills />}
      {tab === 'investors' && <Investors />}
    </Screen>
  );

  function Sales() {
    const rows = farm.sales().sort((a, b) => Number(b.total > b.paid) - Number(a.total > a.paid));
    return rows.length ? (
      <Card>{rows.map((s, i) => <Line key={s.id} first={i === 0} icon="cash-plus" title={s.buyer || s.label} sub={`${s.label} · ${qty(s.qty, s.unit)} · ${date(s.date)}`} value={money(s.total)} valueSub={s.total > s.paid ? t('owes', { value: money(s.total - s.paid) }) : t('paid')} tone={s.total > s.paid ? 'accent' : 'text'} onPress={() => router.push(`/sale/${s.id}`)} />)}</Card>
    ) : <Empty icon="cash-plus" text={t('empty_sales')} action={<Button icon="plus" title={t('sale')} onPress={() => router.push('/entry/sale')} />} />;
  }
  function Bills() {
    const rows = farm.list<{ id: string; type: string; period: string | null; date: string; due_date: string | null; amount: number; paid_date: string | null }>('bills', {}, 'paid_date IS NOT NULL, date DESC');
    return (
      <>
        <Button kind="soft" icon="plus" title={t('add_bill')} onPress={() => router.push('/entry/bill')} />
        {rows.length ? (
          <Card>{rows.map((b, i) => <Line key={b.id} first={i === 0} icon="file-document-outline" title={t(`bill_${b.type}`)} sub={[b.period, date(b.date)].filter(Boolean).join(' · ')} badge={!b.paid_date && b.due_date && b.due_date < today() ? t('overdue') : undefined} value={money(b.amount)} valueSub={b.paid_date ? t('paid') : b.due_date ? t('due', { date: date(b.due_date) }) : t('unpaid')} tone={b.paid_date ? 'text' : 'bad'} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'bill', id: b.id } })} />)}</Card>
        ) : <Empty icon="file-document-outline" text={t('empty_bills')} />}
      </>
    );
  }
  function Investors() {
    const rows = farm.investors(today());
    return (
      <>
        <Button kind="soft" icon="plus" title={t('add_investor')} onPress={() => router.push('/entry/investor')} />
        {rows.length ? (
          <Card>{rows.map((v, i) => <Line key={v.id} first={i === 0} icon="handshake-outline" title={v.name} sub={`${v.section ?? t('general_farm')} · ${t('invested_share', { value: money(v.invested), pct: v.share_pct })}`} value={money(v.remaining)} valueSub={t('share_remaining')} onPress={() => router.push(`/investor/${v.id}`)} />)}</Card>
        ) : <Empty icon="handshake-outline" text={t('empty_investors')} />}
      </>
    );
  }
}
