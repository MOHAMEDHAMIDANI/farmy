import { useLocalSearchParams, useRouter } from 'expo-router';
import { useT } from '../../i18n';
import { View } from 'react-native';
import { useFarm } from '../../store';
import { entryIcon, useOpenEntry } from '../../ui/entries';
import { Button, Card, Empty, Facts, Figure, IconButton, Line, LinkText, Screen, Section, T } from '../../ui/kit';
import { space } from '../../ui/theme';

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { farm, money, qty, date } = useFarm();
  const { t } = useT();
  const router = useRouter();
  const open = useOpenEntry();
  const i = farm.item(id);
  if (!i) return <Screen back title="">{null}</Screen>;
  const moves = farm.movements(id);
  const low = i.low_stock != null && i.stock <= i.low_stock;
  const go = (form: string) => router.push({ pathname: '/entry/[form]', params: { form, item_id: id } });
  const made = i.category === 'product' || i.category === 'oil';
  return (
    <Screen back title={i.name} action={<IconButton name="pencil-outline" label={t('edit')} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'item', id } })} />}>
      <Card style={{ padding: space.l, gap: space.m }}>
        <T tone="muted">{t(`cat_${i.category}`)}</T>
        <Figure size={36} tone={low ? 'bad' : 'text'}>{qty(i.stock, t(`u_${i.unit}`))}</Figure>
        {low && <T bold tone="bad">{t('low_stock')}</T>}
        {i.value > 0 && <Facts rows={[{ label: t('average_price', { unit: t(`u_${i.unit}`) }), value: money(i.value / i.stock) }, { label: t('value'), value: money(i.value) }]} />}
      </Card>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <View style={{ flex: 1 }}>{made ? <Button icon="cash-plus" title={t('sale')} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'sale', what: 'product', item_id: id } })} /> : <Button icon="cart-arrow-down" title={t('purchase')} onPress={() => go('purchase')} />}</View>
        <View style={{ flex: 1 }}>{i.category === 'oil' ? <Button kind="soft" icon="water-outline" title={t('pressing')} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'pressing', oil_item_id: id } })} /> : made ? <Button kind="soft" icon="basket-outline" title={t('harvest')} onPress={() => go('harvest')} /> : i.category === 'part' ? <Button kind="soft" icon="wrench-outline" title={t('repair')} onPress={() => router.push('/entry/repair')} /> : <Button kind="soft" icon="spray" title={t('treatment')} onPress={() => go('treatment')} />}</View>
      </View>
      <Section title={t('history')} action={<LinkText title={t('stock_correction')} onPress={() => go('adjustment')} />}>
        {moves.length ? <Card>{moves.map((m, k) => <Line key={m.id} first={k === 0} icon={entryIcon(m.source_table)} title={t(`move_${m.source_table}`)} sub={[date(m.date), m.target].filter(Boolean).join(' · ')} value={`${m.qty > 0 ? '+' : ''}${qty(m.qty, t(`u_${i.unit}`))}`} valueSub={m.cost ? money(m.cost) : null} tone={m.qty > 0 ? 'good' : 'text'} onPress={() => open(m.source_table, m.source_id)} />)}</Card> : <Empty icon="notebook-outline" text={t('nothing_yet')} />}
      </Section>
    </Screen>
  );
}
