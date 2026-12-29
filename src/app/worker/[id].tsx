import { useLocalSearchParams, useRouter } from 'expo-router';
import { useT } from '../../i18n';
import { View } from 'react-native';
import { useFarm } from '../../store';
import { useOpenEntry } from '../../ui/entries';
import { Button, Card, Empty, Facts, IconButton, Line, Screen, Section, T } from '../../ui/kit';
import { space } from '../../ui/theme';

export default function WorkerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { farm, money, qty, date } = useFarm();
  const { t } = useT();
  const router = useRouter();
  const open = useOpenEntry();
  const w = farm.workers().find((k) => k.id === id);
  if (!w) return <Screen back title="">{null}</Screen>;
  const work = farm.list<{ id: string; date: string; pay_type: string; qty: number; amount: number; note: string | null; harvest_id: string | null }>('work_entries', { worker_id: id }, 'date DESC');
  const paid = farm.list<{ id: string; date: string; amount: number; note: string | null }>('worker_payments', { worker_id: id }, 'date DESC');
  return (
    <Screen back title={w.name} action={<IconButton name="pencil-outline" label={t('edit')} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'worker', id } })} />}>
      <Card style={{ padding: space.l, gap: space.m }}>
        {!!w.phone && <T tone="muted">{`\u2066${w.phone}\u2069`}</T>}
        <Facts rows={[{ label: t('earned'), value: money(w.earned) }, { label: t('paid'), value: money(w.paid) }, { label: t(w.owed < 0 ? 'advance' : 'still_owed'), value: money(Math.abs(w.owed)), strong: true, tone: w.owed > 0 ? 'bad' : 'text' }]} />
      </Card>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <View style={{ flex: 1 }}><Button kind="soft" icon="shovel" title={t('work_done')} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'work', worker_id: id } })} /></View>
        <View style={{ flex: 1 }}><Button icon="account-cash-outline" title={t('pay_worker')} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'wage_payment', worker_id: id } })} /></View>
      </View>
      <Section title={t('work_done')}>
        {work.length ? <Card>{work.map((r, i) => <Line key={r.id} first={i === 0} icon="shovel" title={r.note || t(r.harvest_id ? 'harvest' : `by_${r.pay_type}`)} sub={`${date(r.date)} · ${qty(r.qty, t(`payunit_${r.pay_type}`))}`} value={money(r.amount)} onPress={() => (r.harvest_id ? open('harvests', r.harvest_id) : open('work_entries', r.id))} />)}</Card> : <Empty icon="shovel" text={t('nothing_yet')} />}
      </Section>
      {paid.length > 0 && <Section title={t('payments')}><Card>{paid.map((r, i) => <Line key={r.id} first={i === 0} icon="account-cash-outline" title={r.note || t('payment')} sub={date(r.date)} value={money(r.amount)} onPress={() => open('worker_payments', r.id)} />)}</Card></Section>}
    </Screen>
  );
}
