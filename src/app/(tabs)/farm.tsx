import { useRouter } from 'expo-router';
import { useT } from '../../i18n';
import { useFarm } from '../../store';
import { activityIcon } from '../../ui/inputs';
import { Card, Empty, Line, LinkText, Screen, Section } from '../../ui/kit';

export default function FarmTab() {
  const { farm, money, qty } = useFarm();
  const { t } = useT();
  const router = useRouter();
  const groups = farm.activities();
  const machines = farm.machines();
  return (
    <Screen title={t('tab_farm')}>
      {(['trees', 'crop', 'animals'] as const).map((kind) => {
        const rows = groups.filter((g) => g.kind === kind);
        return (
          <Section key={kind} title={t(`section_${kind}`)} action={<LinkText title={t('add')} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'activity', kind } })} />}>
            {rows.length ? (
              <Card>{rows.map((g, i) => {
                const p = farm.profit({}, g.id);
                const size = g.count || !g.area ? `${qty(g.count)} ${t(`unit_${kind}`)}` : qty(g.area, 'ha');
                return <Line key={g.id} first={i === 0} icon={activityIcon(kind)} title={g.name} sub={[size, g.variety, g.end_date && t('finished')].filter(Boolean).join(' · ')} value={money(p.profit)} valueSub={t('profit')} tone={p.profit < 0 ? 'bad' : 'good'} onPress={() => router.push(`/activity/${g.id}`)} />;
              })}</Card>
            ) : <Empty icon={activityIcon(kind)} text={t(`empty_${kind}`)} />}
          </Section>
        );
      })}
      <Section title={t('machines')} action={<LinkText title={t('add')} onPress={() => router.push('/entry/machine')} />}>
        {machines.length ? (
          <Card>{machines.map((m, i) => <Line key={m.id} first={i === 0} icon="tractor" title={m.name} sub={m.model} badge={m.broken ? t('broken') : undefined} value={money(m.cost)} valueSub={t('repairs')} onPress={() => router.push(`/machine/${m.id}`)} />)}</Card>
        ) : <Empty icon="tractor" text={t('empty_machines')} />}
      </Section>
    </Screen>
  );
}
