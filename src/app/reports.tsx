import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import { useRouter } from 'expo-router';
import { shareAsync } from 'expo-sharing';
import { useState } from 'react';
import { useT } from '../i18n';
import { Pressable, View } from 'react-native';
import type { Period } from '../domain/farm';
import { dateText, isoDate, today } from '../format';
import { reportHtml } from '../report';
import { useFarm } from '../store';
import { CostBars, MonthChart } from '../ui/chart';
import { activityIcon, DateInput } from '../ui/inputs';
import { Button, Card, Chips, Empty, Facts, Icon, Line, Screen, Section, T } from '../ui/kit';
import { catLabel } from '../ui/labels';
import { space } from '../ui/theme';

type Kind = 'month' | 'season' | 'year' | 'all' | 'custom';
type Range = { from: string; to: string };
/** The season runs September to August, around the olive harvest. */
function periodOf(kind: Kind, offset: number, range: Range): Period {
  if (kind === 'custom') return range;
  const d = new Date();
  if (kind === 'all') return {};
  if (kind === 'month') return { from: isoDate(new Date(d.getFullYear(), d.getMonth() + offset, 1)), to: isoDate(new Date(d.getFullYear(), d.getMonth() + offset + 1, 0)) };
  if (kind === 'year') return { from: `${d.getFullYear() + offset}-01-01`, to: `${d.getFullYear() + offset}-12-31` };
  const start = d.getFullYear() - (d.getMonth() < 8 ? 1 : 0) + offset;
  return { from: `${start}-09-01`, to: `${start + 1}-08-31` };
}

export default function Reports() {
  const { farm, money, lang } = useFarm();
  const { t } = useT();
  const router = useRouter();
  const [kind, setKind] = useState<Kind>('year');
  const [offset, setOffset] = useState(0);
  const [failed, setFailed] = useState(false);
  const [range, setRange] = useState<Range>(() => ({ from: `${today().slice(0, 7)}-01`, to: today() }));
  const p = periodOf(kind, offset, range);
  const label = kind === 'all' ? t('per_all') : `${dateText(p.from!)} – ${dateText(p.to!)}`;
  const pr = farm.profit(p);
  const groups = farm.activities().map((a) => ({ a, p: farm.profit(p, a.id) })).filter((g) => g.p.revenue || g.p.costs);
  const trace = (view: string, title: string, k?: string) => router.push({ pathname: '/trace', params: { view, title, ...(p.from ? { from: p.from, to: p.to! } : {}), ...(k ? { kind: k } : {}) } });
  const pdf = async (action: 'save' | 'share') => {
    setFailed(false);
    try {
      const html = reportHtml(farm, p, label, t, lang);
      if (process.env.EXPO_OS === 'web') { const w = window.open('', '_blank'); w?.document.write(html); return; }
      // Android's own screen: a preview, then "Save as PDF" to any folder, or a printer.
      if (action === 'save') return await Print.printAsync({ html });
      const { uri } = await Print.printToFileAsync({ html });
      const named = new File(Paths.cache, `Farmy ${p.from ? `${p.from} - ${p.to}` : today()}.pdf`);
      await new File(uri).copy(named, { overwrite: true });
      await shareAsync(named.uri, { mimeType: 'application/pdf', dialogTitle: t('report') });
    } catch { setFailed(true); }
  };
  return (
    <Screen back title={t('reports')}>
      <Chips options={(['month', 'season', 'year', 'all', 'custom'] as Kind[]).map((k) => ({ value: k, label: t(`per_${k}`) }))} value={kind} onChange={(k) => { setKind(k); setOffset(0); }} />
      {kind === 'custom' && (
        <View style={{ flexDirection: 'row', gap: space.s }}>
          {(['from', 'to'] as const).map((k) => (
            <View key={k} style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <T bold size={15}>{t(`date_${k}`)}</T>
              {/* The two ends can never cross: moving one past the other brings it along. */}
              <DateInput label={t(`date_${k}`)} clearable={false} value={range[k]} onChange={(d) => { if (d) setRange((r) => (k === 'from' ? { from: d, to: d > r.to ? d : r.to } : { from: d < r.from ? d : r.from, to: d })); }} />
            </View>
          ))}
        </View>
      )}
      {kind !== 'all' && kind !== 'custom' && (
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('previous')} onPress={() => setOffset(offset - 1)} style={{ padding: 12 }}><Icon name={lang === 'ar' ? 'chevron-right' : 'chevron-left'} size={30} /></Pressable>
          <T bold style={{ flex: 1, textAlign: 'center' }}>{label}</T>
          <Pressable accessibilityRole="button" accessibilityLabel={t('next')} disabled={offset >= 0} onPress={() => setOffset(offset + 1)} style={{ padding: 12, opacity: offset >= 0 ? 0.3 : 1 }}><Icon name={lang === 'ar' ? 'chevron-left' : 'chevron-right'} size={30} /></Pressable>
        </View>
      )}
      <Card style={{ padding: space.l, gap: space.m }}>
        <Facts rows={[{ label: t('revenue'), value: money(pr.revenue) }, { label: t('costs'), value: money(-pr.costs) }, { label: t('profit'), value: money(pr.profit), strong: true, tone: pr.profit < 0 ? 'bad' : 'good' }]} />
        <T size={14} tone="muted">{t('profit_explained')}</T>
        {kind === 'year' && <MonthChart data={farm.byMonth(p)} year={p.from!.slice(0, 4)} />}
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <View style={{ flex: 1 }}><Button kind="soft" title={t('see_sales')} onPress={() => trace('revenue', 'revenue')} /></View>
          <View style={{ flex: 1 }}><Button kind="soft" title={t('see_costs')} onPress={() => trace('costs', 'costs')} /></View>
        </View>
      </Card>
      <Section title={t('costs_by_category')}>
        {pr.byCategory.length ? <Card style={{ padding: space.l }}><CostBars rows={pr.byCategory.map((c) => ({ key: c.category, label: catLabel(t, c.category), amount: c.amount }))} onPress={(k) => trace('costs', catLabel(t, k), k)} /></Card> : <Empty icon="chart-bar" text={t('nothing_yet')} />}
      </Section>
      {groups.length > 0 && <Section title={t('by_group')}><Card>{groups.map((g, i) => <Line key={g.a.id} first={i === 0} icon={activityIcon(g.a.kind)} title={g.a.name} sub={`${t('revenue')} ${money(g.p.revenue)} · ${t('costs')} ${money(g.p.costs)}`} value={money(g.p.profit)} tone={g.p.profit < 0 ? 'bad' : 'good'} onPress={() => router.push(`/activity/${g.a.id}`)} />)}</Card></Section>}
      <Section title={t('pdf_report')}>
        <Button icon="download" title={t('save_pdf')} onPress={() => void pdf('save')} />
        <T size={14} tone="muted">{t('save_pdf_hint')}</T>
        <Button kind="soft" icon="share-variant" title={t('share_pdf')} onPress={() => void pdf('share')} />
      </Section>
      {failed && <T tone="bad" bold>{t('pdf_failed')}</T>}
    </Screen>
  );
}
