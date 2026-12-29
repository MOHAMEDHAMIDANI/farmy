import { useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useMemo, useState } from 'react';
import { useT } from '../../i18n';
import { View } from 'react-native';
import { FarmError } from '../../domain/errors';
import { form as getForm, planOf, toRow, toValues, validate, type Ctx, type FieldErrors, type FormName, type Values } from '../../forms';
import { parseNumber, today, toMinor } from '../../format';
import { useFarm } from '../../store';
import { announceCreated } from '../../ui/created';
import { confirmDelete } from '../../ui/confirm';
import { FieldInput } from '../../ui/inputs';
import { Button, Card, Facts, IconButton, Screen, T } from '../../ui/kit';
import { space, useColors } from '../../ui/theme';

export default function EntryScreen() {
  const { form: name, id, pick, ...preset } = useLocalSearchParams<{ form: FormName; id?: string; pick?: string }>();
  const f = getForm(name);
  const app = useFarm();
  const { farm, info, money, qty, setting, setSetting, save, remove, date } = app;
  const { t } = useT();
  const c = useColors();
  const router = useRouter();
  const ctx: Ctx = useMemo(() => ({ farm, info, t, money, qty }), [farm, info, t, money, qty]);
  const editing = !!id;

  const [values, setValues] = useState<Values>(() => {
    if (id) {
      const row = farm.row(f.table, id);
      return row ? { ...toValues(f, row, ctx), ...f.load?.(id, ctx) } : {};
    }
    const last = JSON.parse(setting(`last:${name}`) ?? '{}') as Values;
    // A remembered choice may have been deleted since.
    for (const d of f.fields) if (d.type === 'ref' && last[d.name] && !farm.row(d.ref!, last[d.name])) delete last[d.name];
    let v: Values = { ...f.defaults?.(ctx), ...(f.fields.some((d) => d.name === 'date') ? { date: today() } : {}), ...last, ...preset };
    for (const d of f.fields) if (d.type === 'ref' && v[d.name]) v = f.change?.(d.name, v, ctx) ?? v;
    return v;
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<FarmError | null>(null);

  const set = (path: string, value: unknown) => {
    setProblem(null);
    setErrors((e) => { const { [path]: _, ...rest } = e; return rest; });
    setValues((old) => {
      const [head, index, sub] = path.split('.');
      const next = sub ? { ...old, [head]: old[head].map((l: Values, i: number) => (i === Number(index) ? { ...l, [sub]: value } : l)) } : { ...old, [head]: value };
      return f.change?.(sub ? `${head}.${sub}` : head, next, ctx) ?? next;
    });
  };

  const submit = () => {
    const found = validate(f.fields, values, editing);
    setErrors(found);
    if (Object.keys(found).length) return;
    try {
      const { row, children } = toRow(f, values, ctx, editing);
      const saved = save(f.table, row, children);
      if (name === 'item' && !editing && (parseNumber(values.opening) ?? 0) > 0) {
        save('adjustments', { item_id: saved, type: 'opening', date: today(), qty: parseNumber(values.opening)!, value: toMinor(parseNumber(values.opening_value) ?? 0, info) });
      }
      if (!editing) setSetting(`last:${name}`, JSON.stringify(Object.fromEntries(f.fields.filter((d) => d.remember && values[d.name]).map((d) => [d.name, values[d.name]]))));
      if (pick) announceCreated(saved);
      if (router.canGoBack()) router.back(); else router.replace('/');
    } catch (e) {
      if (!(e instanceof FarmError)) throw e;
      setProblem(e);
    }
  };

  const facts = f.facts?.(values, ctx) ?? [];
  const short = name === 'treatment' && values.item_id && planOf(values, ctx).toBuy > 0 ? planOf(values, ctx).toBuy : 0;
  const buy = (item_id: string, amount?: number) => router.push({ pathname: '/entry/[form]', params: { form: 'purchase', item_id, ...(amount ? { qty: String(amount) } : {}) } });
  const message = problem && t(`fail_${problem.code}`, {
    ...problem.info,
    ...(problem.code === 'stock' && { missing: qty(Number(problem.info.missing), String(problem.info.unit)), available: qty(Number(problem.info.available), String(problem.info.unit)) }),
    ...(problem.info.date ? { date: date(String(problem.info.date)) } : {}),
    ...(problem.info.total != null ? { total: money(Number(problem.info.total)) } : {}),
  });

  const result = facts.length > 0 && (
    <Card style={{ padding: space.l, gap: space.m, backgroundColor: c.primarySoft, borderColor: c.primarySoft }}>
      <Facts rows={facts} />
      {short > 0 && <Button icon="cart-arrow-down" title={t('record_purchase')} onPress={() => buy(values.item_id, short)} />}
    </Card>
  );

  return (
    <Screen back title={editing ? t(`${f.title}`) : t(name === 'activity' ? `new_${values.kind}` : f.title)}
      action={editing ? <IconButton name="trash-can-outline" label={t('delete')} color={c.bad} onPress={() => confirmDelete(t, () => {
        try { remove(f.table, id!); router.back(); } catch (e) { if (!(e instanceof FarmError)) throw e; setProblem(e); }
      })} /> : undefined}
      footer={
        <View style={{ gap: space.m }}>
          {message ? (
            <View accessibilityLiveRegion="assertive" style={{ backgroundColor: c.badSoft, borderRadius: 12, padding: space.m, gap: space.s }}>
              <T color={c.bad} bold>{message}</T>
              {problem?.code === 'stock' && <Button kind="danger" icon="cart-arrow-down" title={t('record_purchase')} onPress={() => buy(String(problem.info.item_id), Number(problem.info.missing))} />}
            </View>
          ) : Object.keys(errors).length ? <T tone="bad" bold>{t('check_fields')}</T> : null}
          <Button icon="check" title={t('save')} onPress={submit} />
        </View>
      }>
      {f.fields.map((d) => (
        <Fragment key={`${d.name}-${d.label}`}>
          <FieldInput field={d} values={values} errors={errors} editing={editing} ctx={ctx} set={set} />
          {d.name === f.factsAfter && result}
        </Fragment>
      ))}
      {!f.factsAfter && result}
    </Screen>
  );
}
