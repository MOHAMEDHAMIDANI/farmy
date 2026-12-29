import { useLocalSearchParams, useRouter } from 'expo-router';
import { useT } from '../../i18n';
import { useFarm } from '../../store';
import { useOpenEntry } from '../../ui/entries';
import { Button, Card, Empty, Facts, IconButton, Line, Screen, Section, T } from '../../ui/kit';
import { space } from '../../ui/theme';

export default function SaleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { farm, money, qty, date } = useFarm();
  const { t } = useT();
  const router = useRouter();
  const open = useOpenEntry();
  const s = farm.sale(id);
  if (!s) return <Screen back title={t('sale')}><Empty icon="cash-plus" text={t('sale_deleted')} /></Screen>;
  const owed = s.total - s.paid;
  const payments = farm.list<{ id: string; date: string; amount: number }>('sale_payments', { sale_id: id }, 'date DESC');
  return (
    <Screen back title={t('sale')} action={<IconButton name="pencil-outline" label={t('edit')} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'sale', id } })} />}>
      <Card style={{ padding: space.l, gap: space.m }}>
        <T bold size={20}>{`${s.label} · ${qty(s.qty, s.unit)}`}</T>
        <T tone="muted">{[s.buyer, date(s.date), s.note].filter(Boolean).join(' · ')}</T>
        <Facts rows={[{ label: t('total'), value: money(s.total) }, { label: t('paid'), value: money(s.paid) }, { label: t('still_owed'), value: money(owed), strong: true, tone: owed ? 'accent' : 'good' }]} />
      </Card>
      {owed > 0 && <Button icon="cash-check" title={t('buyer_payment')} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'sale_payment', sale_id: id } })} />}
      <Section title={t('payments')}>
        {payments.length ? <Card>{payments.map((p, i) => <Line key={p.id} first={i === 0} icon="cash-check" title={t('payment')} sub={date(p.date)} value={money(p.amount)} onPress={() => open('sale_payments', p.id)} />)}</Card> : <Empty icon="cash-check" text={t('nothing_yet')} />}
      </Section>
    </Screen>
  );
}
