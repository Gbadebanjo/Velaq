/**
 * Invoice arithmetic in whole kobo (or cents) with BigInt, so no amount is ever off by a fraction.
 * Quantities may have up to 3 decimal places (1.5 hours); line amounts are rounded half up to 2 places.
 */
export const toMinor = (amount: string): bigint => {
  const [w, f = ""] = amount.split(".");
  return BigInt(w!) * 100n + BigInt((f + "00").slice(0, 2));
};
export const fromMinor = (m: bigint): string => {
  const neg = m < 0n;
  const a = neg ? -m : m;
  return `${neg ? "-" : ""}${a / 100n}.${String(a % 100n).padStart(2, "0")}`;
};
const toMilli = (q: string): bigint => {
  const [w, f = ""] = q.split(".");
  return BigInt(w!) * 1000n + BigInt((f + "000").slice(0, 3));
};
/** a / b rounded half up, for non-negative values. */
const div = (a: bigint, b: bigint) => (a * 2n + b) / (2n * b);

export interface Line {
  id: string;
  description: string;
  quantity: string;
  unitPrice: string;
}

export function lineAmount(l: Pick<Line, "quantity" | "unitPrice">): bigint {
  return div(toMilli(l.quantity) * toMinor(l.unitPrice), 1000n);
}

/** Subtotal, tax and total for some lines and a tax rate in percent ("7.5"), as decimal strings. */
export function totals(lines: Pick<Line, "quantity" | "unitPrice">[], taxRate: string | null) {
  const subtotal = lines.reduce((s, l) => s + lineAmount(l), 0n);
  const tax = taxRate ? div(subtotal * toMinor(taxRate), 10000n) : 0n;
  return { subtotal: fromMinor(subtotal), tax: fromMinor(tax), total: fromMinor(subtotal + tax) };
}

/** Normalises a stored numeric ("12500.0000" or 12500) to two decimal places. */
export const dec2 = (v: string | number | null): string => {
  if (v === null) return "0.00";
  const s = String(v);
  const [w, f = ""] = s.split(".");
  return `${w}.${(f + "00").slice(0, 2)}`;
};
