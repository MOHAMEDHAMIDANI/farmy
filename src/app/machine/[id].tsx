import { useLocalSearchParams, useRouter } from 'expo-router';
import { useT } from '../../i18n';
import { useFarm } from '../../store';
import { useOpenEntry } from '../../ui/entries';
import { Button, Card, Empty, Figure, IconButton, Line, Screen, Section, T } from '../../ui/kit';
import { space } from '../../ui/theme';

export default function MachineScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { farm, money, qty, date } = useFarm();
  const { t } = useT();
  const router = useRouter();
  const open = useOpenEntry();
  const m = farm.machines().find((k) => k.id === id);
  if (!m) return <Screen back title="">{null}</Screen>;
  const repairs = farm.repairs(id);
  return (
    <Screen back title={m.name} action={<IconButton name="pencil-outline" label={t('edit')} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'machine', id } })} />}>
      <Card style={{ padding: space.l, gap: space.s }}>
        {!!m.model && <T tone="muted">{m.model}</T>}
        <T bold size={20} tone={m.broken ? 'bad' : 'good'}>{t(m.broken ? 'broken' : 'working')}</T>
        <T tone="muted">{t('spent_on_repairs')}</T>
        <Figure>{money(m.cost)}</Figure>
      </Card>
      <Button icon="wrench-outline" title={t('record_repair')} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'repair', machine_id: id } })} />
      <Section title={t('repairs')}>
        {repairs.length ? <Card>{repairs.map((r, i) => (
          <Line key={r.id} first={i === 0} icon="wrench-outline" title={r.problem} badge={r.fixed_date ? undefined : t('not_fixed')}
            sub={[date(r.date), r.fixed_date && t('fixed', { date: date(r.fixed_date) }), r.parts.map((p) => `${p.name} × ${qty(p.qty, p.unit)}`).join(', ')].filter(Boolean).join(' · ')}
            value={money(r.cost)} onPress={() => open('repairs', r.id)} />
        ))}</Card> : <Empty icon="wrench-outline" text={t('empty_repairs')} />}
      </Section>
    </Screen>
  );
}
