/** Digits stay in Western form in both languages, and are isolated so Arabic text cannot reorder them. */
const isolate = (s: string) => `\u2066${s}\u2069`;
const group = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');

export interface Currency { currency: string; decimals: number }

export function money(minor: number, c: Currency, opts: { sign?: boolean } = {}): string {
  const abs = Math.abs(Math.round(minor));
  const div = 10 ** c.decimals;
  const frac = abs % div;
  const text = group(String(Math.floor(abs / div))) + (frac ? `,${String(frac).padStart(c.decimals, '0')}` : '');
  const sign = minor < 0 ? '−' : opts.sign && minor > 0 ? '+' : '';
  return isolate(`${sign}${text}\u00A0${c.currency}`);
}

export function qty(n: number, unit?: string | null): string {
  const [a, b] = String(Math.abs(Math.round(n * 1000) / 1000)).split('.');
  return isolate(`${n < 0 ? '−' : ''}${group(a)}${b ? `,${b}` : ''}`) + (unit ? `\u00A0${unit}` : '');
}

/** Reads what a farmer types: "1 200,5", "1200.5" and Arabic digits all work. */
export function parseNumber(text: string | number | null | undefined): number | null {
  if (text == null) return null;
  const s = String(text)
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/٫/g, '.').replace(/[\s\u00A0\u202F٬]/g, '').replace(',', '.');
  if (s === '' || !/^-?\d*\.?\d*$/.test(s) || !/\d/.test(s)) return null;
  return Number(s);
}

export const toMinor = (n: number, c: Currency) => Math.round(n * 10 ** c.decimals);
export const fromMinor = (n: number, c: Currency) => String(n / 10 ** c.decimals);

export const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => isoDate(new Date());
export const dateText = (iso: string) => isolate(iso.slice(0, 10).split('-').reverse().join('/'));
