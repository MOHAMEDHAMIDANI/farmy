import { useState } from 'react';
import { useT } from '../i18n';
import { Pressable, View } from 'react-native';
import { useFarm } from '../store';
import { T } from './kit';
import { space, useColors } from './theme';

/** Sales against costs, month by month. Tapping a month shows its figures. */
export function MonthChart({ data, year }: { data: { month: string; revenue: number; costs: number }[]; year: string }) {
  const c = useColors();
  const { t } = useT();
  const { money } = useFarm();
  const [open, setOpen] = useState<number | null>(null);
  const months = Array.from({ length: 12 }, (_, i) => data.find((d) => d.month === `${year}-${String(i + 1).padStart(2, '0')}`) ?? { month: '', revenue: 0, costs: 0 });
  const max = Math.max(1, ...months.flatMap((m) => [m.revenue, m.costs]));
  const H = 110;
  const picked = open == null ? null : months[open];
  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', gap: space.l, flexWrap: 'wrap' }}>
        {([['revenue', c.primary], ['costs', c.accent]] as const).map(([k, color]) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color }} />
            <T size={14}>{t(k)}{picked ? ` : ${money(picked[k])}` : ''}</T>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        {months.map((m, i) => (
          <Pressable key={i} onPress={() => setOpen(open === i ? null : i)} accessibilityRole="button" accessibilityLabel={`${i + 1}/${year}: ${t('revenue')} ${money(m.revenue)}, ${t('costs')} ${money(m.costs)}`} style={{ flex: 1, alignItems: 'center', gap: 4, borderRadius: 6, backgroundColor: open === i ? c.sunken : 'transparent' }}>
            <View style={{ height: H, flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
              <View style={{ width: 8, height: Math.max(m.revenue ? 3 : 0, (m.revenue / max) * H), backgroundColor: c.primary, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
              <View style={{ width: 8, height: Math.max(m.costs ? 3 : 0, (m.costs / max) * H), backgroundColor: c.accent, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
            </View>
            <View style={{ height: 1, alignSelf: 'stretch', backgroundColor: c.line }} />
            <T size={12} tone="muted">{i + 1}</T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Ranked bars with their amounts written out. */
export function CostBars({ rows, onPress }: { rows: { key: string; label: string; amount: number }[]; onPress?: (key: string) => void }) {
  const c = useColors();
  const { money } = useFarm();
  const max = Math.max(1, ...rows.map((r) => r.amount));
  return (
    <View style={{ gap: space.m }}>
      {rows.map((r) => (
        <Pressable key={r.key} disabled={!onPress} onPress={() => onPress?.(r.key)} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
            <T style={{ flexShrink: 1 }}>{r.label}</T><T bold>{money(r.amount)}</T>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: c.sunken }}>
            <View style={{ height: 8, borderRadius: 4, width: `${(r.amount / max) * 100}%`, backgroundColor: c.accent }} />
          </View>
        </Pressable>
      ))}
    </View>
  );
}
