import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { TABLE_NAMES } from '../src/db/schema.ts';

const load = (l: string) => JSON.parse(readFileSync(new URL(`../src/i18n/${l}.json`, import.meta.url), 'utf8')) as Record<string, string>;
const fr = load('fr');
const ar = load('ar');
const src = readdirSync(new URL('../src/', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(new URL(`../src/${f.replace(/\\/g, '/')}`, import.meta.url), 'utf8')).join('\n');

test('French and Arabic have the same keys and the same blanks', () => {
  assert.deepEqual(Object.keys(fr), Object.keys(ar));
  const blanks = (s: string) => (s.match(/{{\w+}}/g) ?? []).sort();
  for (const k of Object.keys(fr)) assert.deepEqual(blanks(fr[k]), blanks(ar[k]), k);
});

test('every text the app asks for exists', () => {
  const used = new Set<string>();
  for (const m of src.matchAll(/\bt\('([\w]+)'/g)) used.add(m[1]);
  for (const m of src.matchAll(/\b(?:label|hint|addLabel|title): '([\w]+)'/g)) used.add(m[1]);
  for (const m of src.matchAll(/options: \[([^\]]+)\], prefix: '(\w+)'/g)) for (const o of m[1].matchAll(/'(\w+)'/g)) used.add(m[2] + o[1]);
  for (const m of src.matchAll(/\bt\([^()']*\? '(\w+)' : '(\w+)'/g)) { used.add(m[1]); used.add(m[2]); }
  for (const t of TABLE_NAMES) used.add(`sheet_${t}`);
  for (const m of src.matchAll(/export type (?:ErrorCode|SyncErrorCode) = ([^;]+);/g)) for (const o of m[1].matchAll(/'(\w+)'/g)) used.add((m[0].includes('Sync') ? 'sync_err_' : 'fail_') + o[1]);
  const skip = new Set(['Farmy']);
  assert.deepEqual([...used].filter((k) => !(k in fr) && !skip.has(k)), []);
});
