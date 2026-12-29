import { Tabs, useRouter } from 'expo-router';
import { useT } from '../../i18n';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../../ui/kit';
import { useColors } from '../../ui/theme';

const TABS: [string, string, IconName][] = [
  ['index', 'tab_home', 'home-variant-outline'], ['farm', 'tab_farm', 'tree-outline'], ['stock', 'tab_stock', 'warehouse'],
  ['money', 'tab_money', 'cash-multiple'], ['more', 'tab_more', 'dots-horizontal'],
];

export default function TabLayout() {
  const c = useColors();
  const { t } = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.primary, tabBarInactiveTintColor: c.muted, tabBarLabelStyle: { fontSize: 12, fontWeight: '600' }, tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line, height: 64 + insets.bottom, paddingTop: 6 }, sceneStyle: { backgroundColor: c.bg } }}>
        {TABS.map(([name, title, icon]) => <Tabs.Screen key={name} name={name} options={{ title: t(title), tabBarIcon: ({ color }) => <Icon name={icon} color={color as string} size={26} /> }} />)}
      </Tabs>
      <Pressable onPress={() => router.push('/add')} accessibilityRole="button" accessibilityLabel={t('add')}
        style={({ pressed }) => ({ position: 'absolute', end: 18, bottom: insets.bottom + 80, width: 64, height: 64, borderRadius: 32, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', elevation: 6, boxShadow: '0 4px 12px rgba(0,0,0,0.25)', opacity: pressed ? 0.8 : 1 })}>
        <Icon name="plus" size={34} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}
