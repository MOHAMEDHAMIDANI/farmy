import { useLocalSearchParams, useRouter } from 'expo-router';
import { useT } from '../../i18n';
import { View } from 'react-native';
import { today } from '../../format';
import { useFarm } from '../../store';
import { useOpenEntry } from '../../ui/entries';
import { Button, Card, Empty, Facts, IconButton, Line, Screen, Section, T } from '../../ui/kit';
import { space } from '../../ui/theme';

export default function InvestorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { farm, money, qty, date } = useFarm();
  const { t } = useT();
  const router = useRouter();
  const open = useOpenEntry();
  const v = farm.investors(today()).find((k) => k.id === id);
  if (!v) return <Screen back title="">{null}</Screen>;
  const rows = farm.list<{ id: string; date: string; type: string; amount: number; note: string | null }>('investor_entries', { investor_id: id }, 'date DESC');
  const add = (type: string) => router.push({ pathname: '/entry/[form]', params: { form: 'investor_entry', investor_id: id, type } });
  return (
    <Screen back title={v.name} action={<IconButton name="pencil-outline" label={t('edit')} onPress={() => router.push({ pathname: '/entry/[form]', params: { form: 'investor', id } })} />}>
      <Card style={{ padding: space.l }}><Facts rows={[{ label: t('invests_in'), value: v.section ?? t('general_farm') }, { label: t('total_invested'), value: money(v.invested), strong: true }]} /></Card>
      <Section title={t('how_share_calculated')}>
        <Card style={{ padding: space.l, gap: space.m }}>
          <Facts rows={[
            { label: t('profit_since', { date: date(v.start_date) }), value: money(v.profit) }, { label: t('share_pct'), value: qty(v.share_pct, '%') },
            { label: t('their_share'), value: money(v.share), strong: true }, { label: t('already_paid_out'), value: money(-v.paid) },
            { label: t('share_remaining'), value: money(v.remaining), strong: true, tone: 'accent' },
          ]} />
          <T size={14} tone="muted">{v.section ? t('share_note_section', { name: v.section }) : t('share_note')}</T>
        </Card>
      </Section>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <View style={{ flex: 1 }}><Button kind="soft" icon="bank-transfer-in" title={t('inv_contribution')} onPress={() => add('contribution')} /></View>
        <View style={{ flex: 1 }}><Button icon="bank-transfer-out" title={t('inv_payout')} onPress={() => add('payout')} /></View>
      </View>
      <Section title={t('history')}>
        {rows.length ? <Card>{rows.map((r, i) => <Line key={r.id} first={i === 0} icon={r.type === 'payout' ? 'bank-transfer-out' : 'bank-transfer-in'} title={t(`inv_${r.type}`)} sub={[date(r.date), r.note].filter(Boolean).join(' · ')} value={money(r.amount)} onPress={() => open('investor_entries', r.id)} />)}</Card> : <Empty icon="bank-transfer" text={t('nothing_yet')} />}
      </Section>
    </Screen>
  );
}
