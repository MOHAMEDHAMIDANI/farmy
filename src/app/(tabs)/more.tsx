import { useRouter, type Href } from 'expo-router';
import { useT } from '../../i18n';
import { Card, Line, Screen, type IconName } from '../../ui/kit';

const LINKS: [string, IconName, Href][] = [
  ['workers', 'account-hard-hat-outline', '/workers'], ['reports', 'chart-bar', '/reports'],
  ['calculator', 'calculator-variant-outline', '/entry/treatment'], ['settings', 'cog-outline', '/settings'],
];
export default function More() {
  const { t } = useT();
  const router = useRouter();
  return (
    <Screen title={t('tab_more')}>
      <Card>{LINKS.map(([k, icon, href], i) => <Line key={k} first={i === 0} icon={icon} title={t(k)} sub={t(`${k}_sub`)} onPress={() => router.push(href)} />)}</Card>
    </Screen>
  );
}
