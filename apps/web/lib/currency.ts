/** Plan prices are set in US dollars and shown in the currency of the country someone joins from (as on the website). */
export const COUNTRIES: [code: string, name: string, currency: string, symbol: string, rate: number, locale: string, step: number][] = [
  ["NG", "Nigeria", "NGN", "₦", 1358, "en-NG", 50], ["GH", "Ghana", "GHS", "GH₵", 11, "en-GH", 0.5], ["KE", "Kenya", "KES", "KSh", 129, "en-KE", 5], ["ZA", "South Africa", "ZAR", "R", 17.6, "en-ZA", 1],
  ["GB", "United Kingdom", "GBP", "£", 0.76, "en-GB", 0.01], ["EU", "Eurozone", "EUR", "€", 0.87, "en-IE", 0.01], ["CA", "Canada", "CAD", "CA$", 1.38, "en-CA", 0.01], ["US", "United States", "USD", "$", 1, "en-US", 0.01],
];
export const country = (cc: string) => COUNTRIES.find((c) => c[0] === cc) ?? COUNTRIES[0]!;
export function fmtUsd(usd: number, cc: string): string {
  const c = country(cc);
  if (usd === 0) return `${c[3]}0`;
  const step = c[6];
  const v = Math.max(step, Math.round((usd * c[4]) / step) * step);
  const dec = step < 1 ? 2 : 0;
  return c[3] + v.toLocaleString(c[5], { minimumFractionDigits: dec, maximumFractionDigits: dec });
}
