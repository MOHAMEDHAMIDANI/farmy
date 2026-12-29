import type { Farm, Period } from './domain/farm';
import { dateText, money, qty, today } from './format';
import { catLabel } from './ui/labels';

type T = (k: string, v?: object) => string;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A printable report. Everything comes from the phone, so it works offline. */
export function reportHtml(farm: Farm, p: Period, period: string, t: T, lang: string): string {
  const info = farm.info();
  const m = (n: number) => money(n, info);
  const pr = farm.profit(p);
  const cash = farm.cash(p);
  const table = (head: string[], rows: string[][], total?: string[]) => rows.length ? `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}${total ? `<tr class="total">${total.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>` : ''}</table>` : `<p class="muted">${esc(t('nothing_yet'))}</p>`;
  const groups = farm.activities().map((a) => ({ a, p: farm.profit(p, a.id) })).filter((g) => g.p.revenue || g.p.costs);
  const investors = farm.investors(today());
  return `<!doctype html><html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><style>
    @page { margin: 18mm 15mm } body { font-family: sans-serif; color: #1D2A20; font-size: 12px; line-height: 1.5 }
    header { border-bottom: 3px solid #2A6239; padding-bottom: 10px; margin-bottom: 18px } h1 { margin: 0; font-size: 24px; color: #2A6239 } h2 { font-size: 15px; margin: 22px 0 6px }
    table { width: 100%; border-collapse: collapse } th, td { text-align: start; padding: 6px 8px; border-bottom: 1px solid #DEDACA } th { background: #F5F3EA } th:last-child, td:last-child { text-align: end }
    tr { page-break-inside: avoid } .total td { font-weight: bold; border-top: 2px solid #2A6239 } .muted { color: #5F6B5F }
  </style></head><body>
  <header><h1>${esc(info.name)}</h1><div class="muted">${esc(`${t('report')} · ${period} · ${dateText(today())}`)}</div></header>
  <h2>${esc(t('profit'))}</h2>${table([t('category'), t('amount')], [[t('revenue'), m(pr.revenue)], ...pr.byCategory.map((c) => [catLabel(t, c.category), m(-c.amount)])], [t('profit'), m(pr.profit)])}
  <p class="muted">${esc(t('profit_explained'))}</p>
  <h2>${esc(t('cash'))}</h2>${table([t('category'), t('amount')], [[t('money_in'), m(cash.received)], [t('money_out'), m(-cash.spent)], [t('big_purchases'), m(-cash.capital)], [t('from_investors'), m(cash.contributed)], [t('to_investors'), m(-cash.paidOut)]], [t('cash_change'), m(cash.balance)])}
  <h2>${esc(t('by_group'))}</h2>${table([t('name'), t('revenue'), t('costs'), t('profit')], groups.map((g) => [g.a.name, m(g.p.revenue), m(g.p.costs), m(g.p.profit)]))}
  <h2>${esc(t('stock_today'))}</h2>${table([t('name'), t('category'), t('quantity')], farm.items().filter((i) => i.stock > 0).map((i) => [i.name, t(`cat_${i.category}`), qty(i.stock, t(`u_${i.unit}`))]))}
  ${investors.length ? `<h2>${esc(t('money_investors'))}</h2>${table([t('name'), t('invests_in'), t('total_invested'), t('share_pct'), t('their_share'), t('share_remaining')], investors.map((v) => [v.name, v.section ?? t('general_farm'), m(v.invested), `${v.share_pct} %`, m(v.share), m(v.remaining)]))}` : ''}
  </body></html>`;
}
