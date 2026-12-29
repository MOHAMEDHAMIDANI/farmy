import { Image } from 'expo-image';
import { useState } from 'react';
import { useT } from '../i18n';
import { View } from 'react-native';
import type { Lang } from '../i18n';
import { useApp } from '../store';
import { restoreFromGoogle } from '../sync/engine';
import { errorText } from '../sync/status';
import { Button, Card, Chips, Line, Screen, T } from './kit';
import { Input } from './inputs';
import { space } from './theme';
import { dateText } from '../format';
import type { RemoteFarm } from '../sync/provider';

const CURRENCIES: Record<string, number> = { DA: 0, MAD: 2, DT: 3, '€': 2 };

export default function Welcome() {
  const { t } = useT();
  const app = useApp();
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('DA');
  const [olives, setOlives] = useState<'yes' | 'no'>('yes');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<RemoteFarm[] | null>(null);
  const restore = async (pick?: RemoteFarm) => {
    setBusy(true); setError(null);
    try {
      const result = await restoreFromGoogle(app.db, pick);
      if (Array.isArray(result)) setFound(result); else app.adoptFarm(result);
    } catch (e) { setError(errorText(e, t)); }
    setBusy(false);
  };
  return (
    <Screen footer={<Button icon="check" title={t('start')} disabled={!name.trim() || busy} onPress={() => app.createFarm({ name: name.trim(), currency, decimals: CURRENCIES[currency] }, olives === 'yes' ? [{ name: t('item_olives'), category: 'product', unit: 'kg' }, { name: t('item_oil'), category: 'oil', unit: 'L' }] : [])} />}>
      <View style={{ alignItems: 'center', paddingTop: space.xl, gap: space.s }}>
        <Image source={require('../../assets/logo.png')} style={{ width: 112, height: 112 }} accessibilityLabel="Farmy" />
        <T bold size={30}>Farmy</T>
        <T tone="muted" style={{ textAlign: 'center' }}>{t('welcome_text')}</T>
      </View>
      <Chips<Lang> options={[{ value: 'fr', label: 'Français' }, { value: 'ar', label: 'العربية' }]} value={app.lang} onChange={(l) => void app.setLang(l)} />
      <View style={{ gap: 6 }}><T bold>{t('farm_name')}</T><Input label={t('farm_name')} value={name} onChange={setName} placeholder={t('farm_name_example')} /></View>
      <View style={{ gap: 6 }}><T bold>{t('currency')}</T><Chips options={Object.keys(CURRENCIES).map((c) => ({ value: c, label: c }))} value={currency} onChange={setCurrency} /></View>
      <View style={{ gap: 6 }}><T bold>{t('has_olives')}</T><Chips options={[{ value: 'yes', label: t('yes') }, { value: 'no', label: t('no') }]} value={olives} onChange={setOlives} /></View>
      <Card style={{ padding: space.l, gap: space.m }}>
        <T bold>{t('already_have_farm')}</T>
        <T tone="muted" size={14}>{t('restore_text')}</T>
        <Button kind="soft" icon="google" disabled={busy} title={t(busy ? 'restoring' : 'restore')} onPress={() => void restore()} />
        {found?.length === 0 && <T>{t('no_backup')}</T>}
        {found?.map((f, i) => <Line key={f.fileId} first={i === 0} icon="barn" title={f.name} sub={dateText(f.modified)} onPress={busy ? undefined : () => void restore(f)} />)}
        {error && <T tone="bad" bold>{error}</T>}
      </Card>
    </Screen>
  );
}
