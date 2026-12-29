import { useState } from 'react';
import { useT } from '../i18n';
import { View } from 'react-native';
import type { Lang } from '../i18n';
import { useFarm, type ThemeChoice } from '../store';
import { connectGoogle, disconnectGoogle, syncNow } from '../sync/engine';
import { errorText, syncText, useSyncStatus } from '../sync/status';
import { Button, Card, Chips, Screen, Section, T } from '../ui/kit';
import { Input } from '../ui/inputs';
import { space } from '../ui/theme';

export default function Settings() {
  const app = useFarm();
  const { t } = useT();
  const sync = useSyncStatus();
  const [name, setName] = useState(app.info.name);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => { setError(null); try { await fn(); app.refresh(); } catch (e) { setError(errorText(e, t)); } };
  const email = app.setting('google_email');
  return (
    <Screen back title={t('settings')}>
      <Section title={t('google_copy')}>
        <Card style={{ padding: space.l, gap: space.m }}>
          <T>{email ? t('connected_as', { email: `\u2066${email}\u2069` }) : t('google_text')}</T>
          {email && <T tone="muted">{syncText(sync, t)}</T>}
          {email ? (
            <>
              <Button icon="cloud-sync-outline" title={t(sync.state === 'busy' ? 'syncing' : 'sync_now')} disabled={sync.state === 'busy'} onPress={() => void run(() => syncNow(app.db, app.farm))} />
              <Button kind="soft" title={t('disconnect')} onPress={() => void run(() => disconnectGoogle(app.db))} />
            </>
          ) : <Button icon="google" title={t('connect_google')} onPress={() => void run(async () => { await connectGoogle(app.db); await syncNow(app.db, app.farm); })} />}
          {error && <T tone="bad" bold>{error}</T>}
        </Card>
      </Section>
      <Section title={t('language')}><Chips<Lang> options={[{ value: 'fr', label: 'Français' }, { value: 'ar', label: 'العربية' }]} value={app.lang} onChange={(l) => void app.setLang(l)} /><T size={14} tone="muted">{t('language_restart')}</T></Section>
      <Section title={t('appearance')}><Chips<ThemeChoice> options={(['auto', 'light', 'dark'] as const).map((v) => ({ value: v, label: t(`theme_${v}`) }))} value={app.theme} onChange={(v) => app.setSetting('theme', v)} /></Section>
      <Section title={t('farm_name')}>
        <View style={{ gap: space.s }}>
          <Input label={t('farm_name')} value={name} onChange={setName} />
          {name.trim() !== app.info.name && !!name.trim() && <Button title={t('save')} onPress={() => app.save('farms', { id: app.info.id, name: name.trim() })} />}
        </View>
      </Section>
    </Screen>
  );
}
