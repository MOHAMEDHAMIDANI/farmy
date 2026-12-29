import DateTimePicker from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import { createElement, useState } from 'react';
import { useT } from '../i18n';
import { FlatList, Modal, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Ctx, Field, FieldErrors, RefTable, Values } from '../forms';
import { isoDate } from '../format';
import { useApp, useFarm } from '../store';
import { onceCreated } from './created';
import { Button, Chips, Icon, IconButton, Line, T, type IconName } from './kit';
import { radius, space, useColors } from './theme';

const KIND_ICONS: Record<string, IconName> = { trees: 'tree-outline', crop: 'sprout-outline', animals: 'sheep' };
const CATEGORY_ICONS: Record<string, IconName> = { fertilizer: 'sack', medicine: 'spray-bottle', seed: 'seed-outline', feed: 'barley', part: 'cog-outline', fuel: 'gas-station-outline', product: 'basket-outline', oil: 'water-outline', other: 'package-variant-closed' };
export const activityIcon = (kind: string) => KIND_ICONS[kind] ?? 'tree-outline';
export const itemIcon = (category: string) => CATEGORY_ICONS[category] ?? 'package-variant-closed';

const NEW_FORM: Record<RefTable, string> = { items: 'item', activities: 'activity', workers: 'worker', machines: 'machine' };

type FieldProps = { field: Field; values: Values; errors: FieldErrors; path?: string; editing: boolean; ctx: Ctx; set: (name: string, value: unknown) => void };

export function FieldInput(props: FieldProps) {
  const { field: f, values, errors, path = '', editing, ctx } = props;
  const { t } = useT();
  if (f.show && !f.show(values, editing)) return null;
  const error = errors[path + f.name];
  if (f.type === 'toggle') return <Toggle label={t(f.label)} value={!!values[f.name]} onChange={(v) => props.set(f.name, v)} />;
  return (
    <View style={{ gap: 6 }}>
      <T bold size={15}>{t(f.label)}{f.required || f.type === 'lines' || f.type === 'choice' ? '' : ` (${t('optional')})`}</T>
      <Control {...props} error={!!error} />
      {error ? <T size={14} tone="bad">{t(error)}</T> : f.hint ? <T size={14} tone="muted">{t(f.hint)}</T> : null}
    </View>
  );
}

function Control({ field: f, values, errors, path = '', editing, ctx, set, error }: FieldProps & { error: boolean }) {
  const { t } = useT();
  const c = useColors();
  const value = values[f.name];
  switch (f.type) {
    case 'choice': return <Chips options={f.options!.map((o) => ({ value: o, label: t(f.prefix + o) }))} value={value ?? null} onChange={(v) => set(f.name, v)} />;
    case 'date': return <DateInput label={t(f.label)} value={value ?? null} clearable={!f.required} onChange={(v) => set(f.name, v)} />;
    case 'ref': return <RefInput field={f} value={value ?? null} onChange={(v) => set(f.name, v)} error={error} />;
    case 'lines': return (
      <View style={{ gap: space.m }}>
        {(value ?? []).map((line: Values, i: number) => (
          <View key={line.key ?? line.id ?? i} style={{ backgroundColor: c.sunken, borderRadius: radius.m, padding: space.m, gap: space.m }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <T bold style={{ flex: 1 }}>{`${t(f.label)} ${i + 1}`}</T>
              <IconButton name="close" label={t('remove')} color={c.muted} onPress={() => set(f.name, value.filter((_: Values, k: number) => k !== i))} />
            </View>
            {f.fields!.map((d) => <FieldInput key={d.name} field={d} values={line} errors={errors} path={`${path}${f.name}.${i}.`} editing={editing} ctx={ctx} set={(name, v) => set(`${f.name}.${i}.${name}`, v)} />)}
          </View>
        ))}
        <Button kind="soft" icon="plus" title={t(f.addLabel!)} onPress={() => set(f.name, [...(value ?? []), { key: String(Date.now()), from: 'bought', pay_type: 'kilo' }])} />
      </View>
    );
    default: {
      const unit = f.type === 'money' ? (ctx.info.currency) : f.unit?.(values, ctx);
      return <Input value={value ?? ''} onChange={(v) => set(f.name, v)} numeric={f.type !== 'text'} unit={unit} error={error} label={t(f.label)} />;
    }
  }
}

export function Input({ value, onChange, numeric, unit, error, label, placeholder }: { value: string; onChange: (v: string) => void; numeric?: boolean; unit?: string | null; error?: boolean; label: string; placeholder?: string }) {
  const c = useColors();
  const { lang } = useApp();
  const [focus, setFocus] = useState(false);
  return (
    <View style={[styles.box, { backgroundColor: c.card, borderColor: error ? c.bad : focus ? c.primary : c.line, borderWidth: focus || error ? 2 : 1 }]}>
      <TextInput value={String(value)} onChangeText={onChange} accessibilityLabel={label} placeholder={placeholder} placeholderTextColor={c.muted}
        keyboardType={numeric ? 'decimal-pad' : 'default'} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} selectTextOnFocus={numeric}
        style={[{ flex: 1, minWidth: 0, color: c.text, fontSize: numeric ? 20 : 17, fontWeight: numeric ? '700' : '400', paddingVertical: 12, textAlign: lang === 'ar' ? 'right' : 'left' }, process.env.EXPO_OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
      {!!unit && <T tone="muted">{unit}</T>}
    </View>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const c = useColors();
  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityState={{ checked: value }} style={[styles.box, { backgroundColor: c.card, borderColor: c.line, borderWidth: 1 }]}>
      <T style={{ flex: 1 }}>{label}</T>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.primary, false: c.line }} thumbColor="#FFFFFF" />
    </Pressable>
  );
}

export function DateInput({ value, onChange, clearable, label }: { value: string | null; onChange: (v: string | null) => void; clearable: boolean; label: string }) {
  const c = useColors();
  const { t } = useT();
  const { date } = useFarm();
  const [open, setOpen] = useState(false);
  const current = value ? new Date(`${value}T12:00:00`) : new Date();
  if (process.env.EXPO_OS === 'web') {
    return createElement('input', { type: 'date', 'aria-label': label, value: value ?? '', onChange: (e: { target: { value: string } }) => onChange(e.target.value || null), style: { height: 52, borderRadius: radius.s, border: `1px solid ${c.line}`, background: c.card, color: c.text, fontSize: 17, padding: '0 14px', fontFamily: 'inherit' } });
  }
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${label} ${value ? date(value) : ''}`} style={[styles.box, { backgroundColor: c.card, borderColor: c.line, borderWidth: 1 }]}>
        <Icon name="calendar-blank-outline" color={c.primary} />
        <T style={{ flex: 1 }} tone={value ? 'text' : 'muted'}>{value ? (value === isoDate(new Date()) ? `${t('today')} · ${date(value)}` : date(value)) : t('choose')}</T>
        {clearable && value && <IconButton name="close" label={t('remove')} color={c.muted} onPress={() => onChange(null)} />}
      </Pressable>
      {open && <DateTimePicker value={current} mode="date" onChange={(e, d) => { setOpen(false); if (e.type === 'set' && d) onChange(isoDate(d)); }} />}
    </>
  );
}

function RefInput({ field, value, onChange, error }: { field: Field; value: string | null; onChange: (v: string | null) => void; error: boolean }) {
  const { t } = useT();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { farm, qty } = useFarm();
  const [open, setOpen] = useState(false);
  const all: any[] = field.ref === 'items' ? farm.items() : field.ref === 'activities' ? farm.activities() : field.ref === 'workers' ? farm.workers() : farm.machines();
  const rows = field.filter ? all.filter(field.filter) : all;
  const chosen = all.find((r) => r.id === value);
  const describe = (r: any) => (field.ref === 'items' ? `${t(`cat_${r.category}`)} · ${qty(r.stock, r.unit)}` : field.ref === 'activities' ? `${t(`kind_${r.kind}`)} · ${qty(r.count)}` : field.ref === 'workers' ? t(`by_${r.pay_type}`) : r.model);
  const icon = (r: any): IconName => (field.ref === 'items' ? itemIcon(r.category) : field.ref === 'activities' ? activityIcon(r.kind) : field.ref === 'workers' ? 'account-hard-hat-outline' : 'tractor');
  const pick = (id: string | null) => { onChange(id); setOpen(false); };
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={t(field.label)} style={[styles.box, { backgroundColor: c.card, borderColor: error ? c.bad : c.line, borderWidth: error ? 2 : 1 }]}>
        {chosen && <Icon name={icon(chosen)} color={c.primary} />}
        <T style={{ flex: 1 }} bold={!!chosen} tone={chosen ? 'text' : 'muted'} lines={1}>{chosen?.name ?? (field.required ? t('choose') : t('general_farm'))}</T>
        <Icon name="chevron-down" color={c.muted} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: '#00000066' }} onPress={() => setOpen(false)} accessibilityLabel={t('close')} />
        <View style={{ backgroundColor: c.card, maxHeight: '75%', paddingBottom: insets.bottom + space.l, borderTopLeftRadius: radius.l, borderTopRightRadius: radius.l }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', padding: space.l, paddingBottom: space.s }}>
            <T bold size={20} style={{ flex: 1 }}>{t(field.label)}</T>
            <IconButton name="close" label={t('close')} onPress={() => setOpen(false)} />
          </View>
          <FlatList data={rows} keyExtractor={(r) => r.id} keyboardShouldPersistTaps="handled"
            ListHeaderComponent={field.required ? undefined : <Line first icon="barn" title={t('general_farm')} onPress={() => pick(null)} />}
            ListEmptyComponent={<T tone="muted" style={{ padding: space.l, textAlign: 'center' }}>{t('nothing_yet')}</T>}
            renderItem={({ item: r, index }) => <Line first={index === 0 && field.required} icon={icon(r)} title={r.name} sub={describe(r)} onPress={() => pick(r.id)} />} />
          <View style={{ paddingHorizontal: space.l, paddingTop: space.m }}>
            <Button kind="soft" icon="plus" title={t('add_new')} onPress={() => {
              setOpen(false);
              onceCreated(onChange);
              router.push({ pathname: '/entry/[form]', params: { form: NEW_FORM[field.ref!], pick: '1', ...field.newPreset } });
            }} />
          </View>
        </View>
      </Modal>
    </>
  );
}


const styles = StyleSheet.create({
  box: { minHeight: 54, borderRadius: radius.s, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: space.s },
});
