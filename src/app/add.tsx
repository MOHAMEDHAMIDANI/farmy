import { useRouter } from 'expo-router';
import { useT } from '../i18n';
import { Pressable, View } from 'react-native';
import { FORMS, type FormName } from '../forms';
import { Icon, Screen, Section, T } from '../ui/kit';
import { radius, space, useColors } from '../ui/theme';

const GROUPS: [string, FormName[]][] = [
  ['add_money', ['sale', 'income', 'expense', 'bill', 'purchase', 'capital']],
  ['add_farm', ['treatment', 'harvest', 'pressing', 'count']],
  ['add_people', ['work', 'wage_payment', 'repair']],
];
export default function Add() {
  const { t } = useT();
  const c = useColors();
  const router = useRouter();
  return (
    <Screen title={t('what_to_record')} back>
      {GROUPS.map(([title, forms]) => (
        <Section key={title} title={t(title)}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {forms.map((f) => (
              <Pressable key={f} accessibilityRole="button" onPress={() => router.replace(`/entry/${f}`)} style={({ pressed }) => ({ width: '31.5%', minHeight: 104, padding: space.s, borderRadius: radius.m, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center', gap: space.s, opacity: pressed ? 0.7 : 1 })}>
                <Icon name={FORMS[f].icon} size={30} color={c.primary} />
                <T size={14} bold lines={2} style={{ textAlign: 'center' }}>{t(FORMS[f].title)}</T>
              </Pressable>
            ))}
          </View>
        </Section>
      ))}
    </Screen>
  );
}
