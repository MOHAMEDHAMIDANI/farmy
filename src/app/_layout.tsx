import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { isRTL, useT } from '../i18n';
import { loadDb, needsLoading } from '../db/open';
import { AppProvider, applyDirection, useApp } from '../store';
import { SyncRunner } from '../sync/runner';
import { T } from '../ui/kit';
import { useColors } from '../ui/theme';
import Welcome from '../ui/welcome';

// Browser preview only, and shown before the language is known.
const OTHER_TAB = 'Farmy est déjà ouvert dans un autre onglet. Fermez-le pour continuer ici.\n\nFarmy مفتوح في علامة تبويب أخرى. أغلقها للمتابعة هنا.';

export default function Root() {
  const [ready, setReady] = useState(!needsLoading);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => { if (needsLoading) void loadDb(() => setWaiting(true)).then(() => setReady(true)); }, []);
  if (!ready) return waiting ? <Text style={{ padding: 32, fontSize: 18, textAlign: 'center' }}>{OTHER_TAB}</Text> : null;
  return <SafeAreaProvider><AppProvider><Navigation /></AppProvider></SafeAreaProvider>;
}

function Navigation() {
  const c = useColors();
  const { farm, scheme, lang } = useApp();
  useEffect(() => { if (process.env.EXPO_OS === 'web') void applyDirection(lang); }, [lang]);
  return (
    // `dir` is for the browser preview; Android takes its direction from applyDirection.
    <View {...(process.env.EXPO_OS === 'web' ? { dir: isRTL(lang) ? 'rtl' : 'ltr' } : null)} style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {farm ? (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'fade' }}>
          <Stack.Screen name="(tabs)" />
        </Stack>
      ) : <Welcome />}
      {farm && <SyncRunner />}
      <UndoBar />
    </View>
  );
}

function UndoBar() {
  const { undoToken, undo, dismissUndo } = useApp();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!undoToken) return;
    const timer = setTimeout(dismissUndo, 8000);
    return () => clearTimeout(timer);
  }, [undoToken, dismissUndo]);
  if (!undoToken) return null;
  return (
    <View accessibilityLiveRegion="polite" style={{ position: 'absolute', start: 16, end: 16, bottom: insets.bottom + 84, backgroundColor: '#1D2A20', borderRadius: 14, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 }}>
      <T color="#FFFFFF" style={{ flex: 1 }}>{t('deleted')}</T>
      <Pressable onPress={undo} accessibilityRole="button" style={{ padding: 16 }}><T bold color="#E3AE52">{t('undo')}</T></Pressable>
    </View>
  );
}
