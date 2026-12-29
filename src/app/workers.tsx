import { useRouter } from 'expo-router';
import { useT } from '../i18n';
import { useFarm } from '../store';
import { Button, Card, Empty, Line, LinkText, Screen } from '../ui/kit';

export default function Workers() {
  const { farm, money } = useFarm();
  const { t } = useT();
  const router = useRouter();
  const rows = farm.workers();
  return (
    <Screen back title={t('workers')} action={<LinkText title={t('add')} onPress={() => router.push('/entry/worker')} />}>
      {rows.length ? <Card>{rows.map((w, i) => <Line key={w.id} first={i === 0} icon="account-hard-hat-outline" title={w.name} sub={`${t(`by_${w.pay_type}`)}${w.rate ? ` · ${money(w.rate)}` : ''}`} value={money(Math.abs(w.owed))} valueSub={t(w.owed < 0 ? 'advance' : 'still_owed')} tone={w.owed > 0 ? 'bad' : 'text'} onPress={() => router.push(`/worker/${w.id}`)} />)}</Card>
        : <Empty icon="account-hard-hat-outline" text={t('empty_workers')} action={<Button icon="plus" title={t('add_worker')} onPress={() => router.push('/entry/worker')} />} />}
    </Screen>
  );
}
