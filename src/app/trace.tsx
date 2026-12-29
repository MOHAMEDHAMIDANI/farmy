import { useLocalSearchParams } from 'expo-router';
import { useT } from '../i18n';
import { useFarm } from '../store';
import { EntryList } from '../ui/entries';
import { Card, Facts, Screen } from '../ui/kit';
import { space } from '../ui/theme';

/** The entries that add up to a total. */
export default function Trace() {
  const { view, title, from, to, activity_id, kind } = useLocalSearchParams<{ view: 'cash_flow' | 'costs' | 'revenue'; title: string; from?: string; to?: string; activity_id?: string; kind?: string }>();
  const { farm, money } = useFarm();
  const { t } = useT();
  const rows = farm.entries(view, { from, to }, { activity_id, kind });
  return (
    <Screen back title={t(title)}>
      <Card style={{ padding: space.l }}><Facts rows={[{ label: t('total'), value: money(rows.reduce((n, r) => n + r.amount, 0)), strong: true }]} /></Card>
      <EntryList entries={rows} />
    </Screen>
  );
}
