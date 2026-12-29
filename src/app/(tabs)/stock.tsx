import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useT } from '../../i18n';
import { useFarm } from '../../store';
import { itemIcon } from '../../ui/inputs';
import { Button, Card, Chips, Empty, Line, LinkText, Screen, T } from '../../ui/kit';

const GROUPS: Record<string, string[] | null> = { all: null, harvest: ['product', 'oil'], inputs: ['fertilizer', 'medicine', 'seed', 'feed'], parts: ['part', 'fuel', 'other'] };

export default function Stock() {
  const { farm, money, qty } = useFarm();
  const { t } = useT();
  const router = useRouter();
  const [show, setShow] = useState('all');
  const items = farm.items().filter((i) => GROUPS[show]?.includes(i.category) ?? true);
  const value = items.reduce((n, i) => n + i.value, 0);
  return (
    <Screen title={t('tab_stock')} action={<LinkText title={t('add')} onPress={() => router.push('/entry/item')} />}>
      <Chips options={Object.keys(GROUPS).map((g) => ({ value: g, label: t(`stock_${g}`) }))} value={show} onChange={setShow} />
      {items.length ? (
        <>
          <Card>{items.map((i, k) => {
            const low = i.low_stock != null && i.stock <= i.low_stock;
            return <Line key={i.id} first={k === 0} icon={itemIcon(i.category)} title={i.name} sub={t(`cat_${i.category}`)} badge={low ? t('low_stock') : undefined} value={qty(i.stock, t(`u_${i.unit}`))} valueSub={i.value ? money(i.value) : null} tone={low ? 'bad' : 'text'} onPress={() => router.push(`/item/${i.id}`)} />;
          })}</Card>
          {value > 0 && <T tone="muted" size={14}>{t('stock_value', { value: money(value) })}</T>}
        </>
      ) : <Empty icon="warehouse" text={t('empty_stock')} action={<Button icon="plus" title={t('add_item')} onPress={() => router.push('/entry/item')} />} />}
    </Screen>
  );
}
