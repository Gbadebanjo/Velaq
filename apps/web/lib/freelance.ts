/** Freelance & Side Hustle: shared types and words for Invoices, Clients and Freelance Income Records. */
export const INVOICES_PATH = "/app/invoicing-payment-links";
export const CLIENTS_PATH = "/app/clients";
export const RECORDS_PATH = "/app/freelance-income-records";

export interface Line {
  id: string;
  description: string;
  quantity: string;
  unitPrice: string;
}
export interface Payment {
  id: string;
  paidOn: string;
  amount: string;
  method: string;
  note: string;
  transactionId: string | null;
}
export type Shown = "draft" | "sent" | "viewed" | "part_paid" | "overdue" | "paid" | "void";
export interface Invoice {
  id: string;
  number: string;
  clientId: string;
  clientName: string;
  status: "draft" | "sent" | "paid" | "void";
  shown: Shown;
  currency: string;
  issueDate: string;
  dueDate: string;
  items: Line[];
  taxName: string;
  taxRate: string | null;
  subtotal: string;
  tax: string;
  total: string;
  paid: string;
  balance: string;
  notes: string;
  shareToken: string | null;
  sentAt: string | null;
  viewedAt: string | null;
  createdAt: string;
  payments: Payment[];
}
export interface InvoiceList {
  today: string;
  invoices: Invoice[];
  counts: Record<"all" | "draft" | "unpaid" | "overdue" | "paid" | "void", number>;
  owed: { currency: string; owed: string; overdue: string; count: number }[];
}
export interface Settings {
  businessName: string;
  email: string;
  phone: string;
  address: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  payLink: string;
  invoicePrefix: string;
  nextNumber: number;
  dueDays: number;
  currency: string;
  taxName: string;
  taxRate: string | null;
  terms: string;
  saved: boolean;
}
export interface Client {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  archived: boolean;
  createdAt: string;
  totals: { currency: string; invoiced: string; paid: string; owed: string; open: number }[];
}

export const SHOWN: Record<Shown, string> = { draft: "Draft", sent: "Sent", viewed: "Viewed", part_paid: "Part paid", overdue: "Overdue", paid: "Paid", void: "Void" };
export const METHODS = [
  { id: "transfer", name: "Bank transfer" },
  { id: "cash", name: "Cash" },
  { id: "card", name: "Card" },
  { id: "paystack", name: "Paystack" },
  { id: "other", name: "Other" },
] as const;

const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
export const addDays = (d: string, n: number) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
export const longDate = (d: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(ms(d)));
export const shortDate = (d: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(ms(d)));

/** "Due in 5 days", "Due today", "3 days overdue". */
export function dueWords(inv: Pick<Invoice, "status" | "dueDate">, today: string): string {
  if (inv.status === "paid") return "Paid";
  if (inv.status === "void") return "Void";
  const days = Math.round((ms(inv.dueDate) - ms(today)) / 864e5);
  if (days < 0) return days === -1 ? "1 day overdue" : `${-days} days overdue`;
  if (days === 0) return "Due today";
  return days === 1 ? "Due tomorrow" : `Due in ${days} days`;
}

/** Line amount in kobo with half-up rounding, the same sum the server does (for the live preview). */
export function lineMinor(q: string, p: string): bigint | null {
  const qs = q.replace(/[,\s]/g, "");
  const ps = p.replace(/[₦$£€,\s]/g, "");
  if (!/^\d{1,7}(\.\d{1,3})?$/.test(qs) || !/^\d{1,13}(\.\d{1,2})?$/.test(ps)) return null;
  const [qw, qf = ""] = qs.split(".");
  const [pw, pf = ""] = ps.split(".");
  const milli = BigInt(qw!) * 1000n + BigInt((qf + "000").slice(0, 3));
  const minor = BigInt(pw!) * 100n + BigInt((pf + "00").slice(0, 2));
  return (milli * minor * 2n + 1000n) / 2000n;
}
export function previewTotals(lines: { quantity: string; unitPrice: string }[], taxRate: string | null) {
  let sub = 0n;
  for (const l of lines) sub += lineMinor(l.quantity, l.unitPrice) ?? 0n;
  const r = taxRate && /^\d{1,3}(\.\d{1,2})?$/.test(taxRate) ? BigInt(Math.round(Number(taxRate) * 100)) : 0n;
  const tax = r ? (sub * r * 2n + 10000n) / 20000n : 0n;
  const s = (m: bigint) => `${m / 100n}.${String(m % 100n).padStart(2, "0")}`;
  return { subtotal: s(sub), tax: s(tax), total: s(sub + tax) };
}

/** The message sent with the invoice link, for WhatsApp or anywhere else. */
export function shareText(inv: Pick<Invoice, "number" | "clientName" | "total" | "currency" | "dueDate">, from: string, url: string, amount: string) {
  return `Hello ${inv.clientName.split(" ")[0]}, here is invoice ${inv.number}${from ? ` from ${from}` : ""} for ${amount}, due ${longDate(inv.dueDate)}. You can view, download and pay it here: ${url}`;
}
