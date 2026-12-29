import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useT } from '../../i18n';
import { Pressable, View } from 'react-native';
import { today } from '../../format';
import { useFarm } from '../../store';
import { syncText, useSyncStatus } from '../../sync/status';
import { MonthChart } from '../../ui/chart';
import { Card, Figure, Icon, Line, Screen, Section, T, type IconName } from '../../ui/kit';
import { itemIcon } from '../../ui/inputs';
import { radius, space, useColors } from '../../ui/theme';

const QUICK: [string, string, IconName][] = [['sale', 'sale', 'cash-plus'], ['purchase', 'purchase', 'cart-arrow-down'], ['treatment', 'treatment', 'spray'], ['harvest', 'harvest', 'basket-outline']];

export default function Home() {
  const { farm, info, money, qty } = useFarm();
  const c = useColors();
  const { t } = useT();
  const router = useRouter();
  const sync = useSyncStatus();
  const o = farm.overview();
  const year = today().slice(0, 4);
  const p = farm.profit({ from: `${year}-01-01`, to: `${year}-12-31` });
  const months = farm.byMonth({ from: `${year}-01-01`, to: `${year}-12-31` });
  const trace = (view: string, title: string) => router.push({ pathname: '/trace', params: { view, title } });
  const alerts = [
    ...o.broken.map((m) => <Line key={m.id} icon="wrench-outline" title={m.name} badge={t('broken')} onPress={() => router.push(`/machine/${m.id}`)} />),
    ...o.lowStock.map((i) => <Line key={i.id} icon={itemIcon(i.category)} title={i.name} badge={t('low_stock')} value={qty(i.stock, i.unit)} onPress={() => router.push(`/item/${i.id}`)} />),
  ];
  const dues: [string, IconName, number, () => void][] = [
    ['unpaid_bills', 'file-document-outline', o.unpaidBills, () => router.push({ pathname: '/money', params: { tab: 'bills' } })],
    ['wages_owed', 'account-hard-hat-outline', o.wagesOwed, () => router.push('/workers')],
    ['buyers_owe', 'account-cash-outline', o.buyersOwe, () => router.push({ pathname: '/money', params: { tab: 'sales' } })],
  ];
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingTop: space.s }}>
        <Image source={require('../../../assets/logo.png')} style={{ width: 44, height: 44 }} accessibilityLabel="Farmy" />
        <View style={{ flex: 1 }}>
          <T bold size={22} lines={1}>{info.name}</T>
          <Pressable onPress={() => router.push('/settings')} hitSlop={10}><T size={13} tone="muted" lines={1}>{syncText(sync, t)}</T></Pressable>
        </View>
      </View>

      <View style={{ backgroundColor: c.hero, borderRadius: radius.l, padding: space.l + 4, gap: space.l }}>
        <Pressable onPress={() => trace('cash_flow', 'cash_balance')} accessibilityRole="button">
          <T color={c.heroMuted}>{t('cash_balance')}</T>
          <Figure size={38} color={c.onHero}>{money(o.cash.balance)}</Figure>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: space.l }}>
          {([['money_in', o.cash.received], ['money_out', o.cash.spent], ['invested', o.cash.capital]] as const).map(([k, v]) => (
            <View key={k} style={{ flex: 1, minWidth: 0 }}>
              <T size={13} color={c.heroMuted}>{t(k)}</T>
              <Figure size={17} color={c.onHero}>{money(v)}</Figure>
            </View>
          ))}
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: space.s }}>
        {QUICK.map(([form, label, icon]) => (
          <Pressable key={form} accessibilityRole="button" onPress={() => router.push(`/entry/${form}`)} style={({ pressed }) => ({ flex: 1, minWidth: 0, alignItems: 'center', gap: 6, paddingVertical: space.m, borderRadius: radius.m, backgroundColor: c.primarySoft, opacity: pressed ? 0.7 : 1 })}>
            <Icon name={icon} size={28} color={c.primary} />
            <T size={13} bold lines={1} style={{ textAlign: 'center' }}>{t(label)}</T>
          </Pressable>
        ))}
      </View>

      {alerts.length > 0 && <Section title={t('needs_attention')}><Card>{alerts}</Card></Section>}

      <Section title={t('to_settle')}>
        <Card>{dues.map(([k, icon, v, go], i) => <Line key={k} first={i === 0} icon={icon} title={t(k)} value={money(v)} tone={v > 0 && k !== 'buyers_owe' ? 'bad' : 'text'} onPress={go} />)}</Card>
      </Section>

      <Section title={t('profit_year', { year })}>
        <Card style={{ padding: space.l, gap: space.m }}>
          <Pressable onPress={() => router.push('/reports')} accessibilityRole="button" style={{ gap: space.s }}>
            <Figure tone={p.profit < 0 ? 'bad' : 'good'}>{money(p.profit)}</Figure>
            <T size={14} tone="muted">{t('profit_explained')}</T>
          </Pressable>
          <MonthChart data={months} year={year} />
        </Card>
      </Section>
    </Screen>
  );
}
