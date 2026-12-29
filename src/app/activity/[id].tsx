import { useLocalSearchParams, useRouter } from 'expo-router';
import { useT } from '../../i18n';
import { View } from 'react-native';
import { today } from '../../format';
import { useFarm } from '../../store';
import { CostBars } from '../../ui/chart';
import { useOpenEntry } from '../../ui/entries';
import { Button, Card, Facts, Figure, IconButton, Line, LinkText, Screen, Section, T } from '../../ui/kit';
import { space } from '../../ui/theme';
import { catLabel } from '../../ui/labels';

export default function ActivityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { farm, money, qty, date } = useFarm();
  const { t } = useT();
  const router = useRouter();
  const open = useOpenEntry();
  const a = farm.activity(id);
  if (!a) return <Screen back title="">{null}</Screen>;
  const p = farm.profit({}, id);
  const yields = farm.yields(id);
  const treatments = farm.list<{ id: string; item_id: string; date: string; qty: number; reason: string | null }>('treatments', { activity_id: id }, 'date DESC');
  const harvests = farm.list<{ id: string; item_id: string; date: string; qty: number }>('harvests', { activity_id: id }, 'date DESC');
  const counts = farm.countHistory(id).reverse();
  const investors = farm.investors(today()).filter((v) => v.activity_id === id);
  const add = (form: string) => router.push({ pathname: '/entry/[form]', params: { form, activity_id: id } });
  const trace = (view: string, title: string, kind?: string) => router.push({ pathname: '/trace', params: { view, title, activity_id: id, ...(kind ? { kind } : {}) } });
  const item = (iid: string) => farm.item(iid)!;
  return (
    <Screen back title={a.name} action={<IconButton name="pencil-outline" label={t('edit')} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'activity', id } })} />}>
      <Card style={{ padding: space.l, gap: space.m }}>
        <T tone="muted">{[t(`kind_${a.kind}`), a.variety, `${t('since')} ${date(a.start_date)}`, a.end_date && `${t('finished')} ${date(a.end_date)}`].filter(Boolean).join(' · ')}</T>
        <Figure>{`${qty(a.count)} ${t(`unit_${a.kind}`)}`}</Figure>
        {(a.area != null || yields.length > 0) && <Facts rows={[
          ...(a.area != null ? [{ label: t('area'), value: qty(a.area, 'ha') }] : []),
          ...yields.map((y) => ({ label: `${t('harvested')} · ${y.name}`, value: qty(y.qty, y.unit) })),
        ]} />}
      </Card>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <View style={{ flex: 1 }}><Button kind="soft" icon="spray" title={t('treatment')} onPress={() => add('treatment')} /></View>
        <View style={{ flex: 1 }}>{a.kind === 'animals' ? <Button kind="soft" icon="cash-plus" title={t('sale')} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'sale', what: 'animals', activity_id: id } })} /> : <Button kind="soft" icon="basket-outline" title={t('harvest')} onPress={() => add('harvest')} />}</View>
      </View>
      <Section title={t('profit')} action={<LinkText title={t('see_entries')} onPress={() => trace('costs', 'costs')} />}>
        <Card style={{ padding: space.l, gap: space.l }}>
          <Facts rows={[
            { label: t('revenue'), value: money(p.revenue) }, { label: t('costs'), value: money(-p.costs) },
            { label: t('profit'), value: money(p.profit), strong: true, tone: p.profit < 0 ? 'bad' : 'good' },
            ...(a.count > 0 && p.costs > 0 ? [{ label: t(`cost_per_${a.kind}`), value: money(p.costs / a.count) }] : []),
          ]} />
          {p.byCategory.length > 0 && <CostBars rows={p.byCategory.map((r) => ({ key: r.category, label: catLabel(t, r.category), amount: r.amount }))} onPress={(k) => trace('costs', catLabel(t, k), k)} />}
        </Card>
      </Section>
      {investors.length > 0 && <Section title={t('money_investors')}><Card>{investors.map((v, i) => <Line key={v.id} first={i === 0} icon="handshake-outline" title={v.name} sub={t('invested_share', { value: money(v.invested), pct: v.share_pct })} value={money(v.remaining)} valueSub={t('share_remaining')} onPress={() => router.push(`/investor/${v.id}`)} />)}</Card></Section>}
      {treatments.length > 0 && <Section title={t('treatments')}><Card>{treatments.map((r, i) => <Line key={r.id} first={i === 0} icon="spray" title={item(r.item_id).name} sub={[date(r.date), r.reason].filter(Boolean).join(' · ')} value={qty(r.qty, item(r.item_id).unit)} onPress={() => open('treatments', r.id)} />)}</Card></Section>}
      {harvests.length > 0 && <Section title={t('harvests')}><Card>{harvests.map((r, i) => <Line key={r.id} first={i === 0} icon="basket-outline" title={item(r.item_id).name} sub={date(r.date)} value={qty(r.qty, item(r.item_id).unit)} onPress={() => open('harvests', r.id)} />)}</Card></Section>}
      <Section title={t('count_history')} action={<LinkText title={t('add')} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'count', activity_id: id, type: a.kind === 'animals' ? 'born' : 'planted' } })} />}>
        <Card>
          {counts.map((r, i) => <Line key={`${r.source_id}`} first={i === 0} icon="counter" title={t(`count_${r.type}`)} sub={date(r.date)} value={`${r.qty > 0 ? '+' : ''}${qty(r.qty)}`} onPress={() => open(r.source_table, r.source_id)} />)}
          <Line first={!counts.length} icon="flag-outline" title={t('starting_count')} sub={date(a.start_date)} value={qty(a.initial_count)} />
        </Card>
      </Section>
    </Screen>
  );
}
