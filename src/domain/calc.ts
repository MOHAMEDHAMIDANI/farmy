export const round3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;

export interface TreatmentInput { units: number; dose?: number | null; qty?: number | null; stock: number; stockValue: number; lastUnitCost: number }

/** 400 trees x 0.5 kg = 200 kg. Works from the dose per tree, or back from the total. */
export function treatmentPlan({ units, dose, qty, stock, stockValue, lastUnitCost }: TreatmentInput) {
  const total = round3(qty ?? (dose ?? 0) * units);
  const perUnitDose = units > 0 ? round3(total / units) : 0;
  const unitCost = stock > 0 ? stockValue / stock : lastUnitCost;
  const toBuy = round3(Math.max(0, total - stock));
  // What is in stock costs its average price; what is missing is estimated at the last price paid.
  const cost = Math.round((total - toBuy) * unitCost + toBuy * lastUnitCost);
  return { qty: total, dose: perUnitDose, unitCost, cost, costPerUnit: units > 0 ? cost / units : 0, toBuy };
}

export const wage = (qty: number, rate: number) => Math.round(qty * rate);

export const investorShare = (profit: number, pct: number) => Math.max(0, Math.round((profit * pct) / 100));
