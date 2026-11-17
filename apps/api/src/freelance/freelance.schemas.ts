import { z } from "zod";
import { CURRENCIES } from "../money/money.schemas.js";

const tidy = (max: number, what: string) =>
  z.string().transform((s) => s.replace(/\s+/g, " ").trim()).pipe(z.string().max(max, `Use at most ${max} characters for ${what}.`));
const block = (max: number, what: string) => z.string().transform((s) => s.trim()).pipe(z.string().max(max, `Use at most ${max} characters for ${what}.`));
const email = z
  .string()
  .transform((s) => s.trim().toLowerCase())
  .pipe(z.union([z.literal(""), z.string().max(200).email("Enter an email address like name@example.com.")]));
const phone = z
  .string()
  .transform((s) => s.replace(/\s+/g, " ").trim())
  .pipe(z.union([z.literal(""), z.string().regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a phone number like 0803 123 4567 or +234 803 123 4567.")]));
const link = z
  .string()
  .trim()
  .transform((s) => (s && !/^https?:\/\//i.test(s) ? `https://${s}` : s))
  .pipe(z.union([z.literal(""), z.string().max(300, "Use a shorter link.").url("Enter a web link, like paystack.com/pay/yourname.").refine((u) => /^https:\/\//i.test(u), "Use a link that starts with https://.")]));
export const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && s >= "2000-01-01" && s <= "2099-12-31";
  }, "Choose a real date.");
/** An amount as typed ("12,500.50", "₦12500"), kept as a decimal string. */
const amount = (what: string, allowZero = false) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => String(v).replace(/[₦$£€,\s]/g, ""))
    .refine((s) => /^\d{1,13}(\.\d{1,2})?$/.test(s), `Enter ${what} as a number, like 12500 or 12,500.50.`)
    .refine((s) => allowZero || Number(s) > 0, `Enter ${what} above zero.`);
const rate = z
  .union([z.string(), z.number(), z.null()])
  .transform((v) => (v === null || String(v).trim() === "" ? null : String(v).replace(/[%\s]/g, "")))
  .refine((v) => v === null || (/^\d{1,3}(\.\d{1,2})?$/.test(v) && Number(v) <= 100), "Enter a rate between 0 and 100, like 7.5.");

export const settingsSchema = z.object({
  businessName: tidy(120, "your business name"),
  email,
  phone,
  address: block(300, "the address"),
  bankName: tidy(80, "the bank name"),
  accountName: tidy(120, "the account name"),
  // Blank keeps the saved number; "-" removes it.
  accountNumber: z.string().transform((s) => s.replace(/\s+/g, "")).pipe(z.union([z.literal(""), z.literal("-"), z.string().regex(/^\d{6,20}$/, "Enter the account number as digits, like 0123456789.")])),
  payLink: link,
  invoicePrefix: z.string().transform((s) => s.trim().toUpperCase()).pipe(z.string().regex(/^[A-Z0-9-]{1,10}$/, "Use up to 10 letters, numbers or dashes, like INV.")),
  nextNumber: z.number().int("Use a whole number.").min(1).max(999999),
  dueDays: z.number().int().min(0, "Use 0 to 365 days.").max(365, "Use 0 to 365 days."),
  currency: z.enum(CURRENCIES, { message: "Choose a currency." }),
  taxName: tidy(20, "the tax name").pipe(z.string().min(1, "Name the tax, like VAT.")),
  taxRate: rate,
  terms: block(1000, "the payment terms"),
});
export type SettingsInput = z.infer<typeof settingsSchema>;

export const clientSchema = z.object({
  name: tidy(120, "the name").pipe(z.string().min(1, "Enter the client's name.")),
  company: tidy(120, "the company").default(""),
  email: email.default(""),
  phone: phone.default(""),
  address: block(300, "the address").default(""),
  notes: block(2000, "notes").default(""),
});
export type ClientInput = z.infer<typeof clientSchema>;
export const clientPatchSchema = clientSchema.partial().extend({ archived: z.boolean().optional() }).refine((p) => Object.keys(p).length > 0, { message: "Nothing to change." });
export type ClientPatch = z.infer<typeof clientPatchSchema>;

const line = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/i, "Unknown line."),
  description: tidy(300, "a line").pipe(z.string().min(1, "Describe each line, like \"Logo design\".")),
  quantity: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).replace(/[,\s]/g, ""))
    .refine((s) => /^\d{1,7}(\.\d{1,3})?$/.test(s) && Number(s) > 0, "Enter a quantity above zero, like 1 or 2.5."),
  unitPrice: amount("the price", true),
});

export const invoiceSchema = z.object({
  clientId: z.string().uuid("Choose a client."),
  currency: z.enum(CURRENCIES, { message: "Choose a currency." }),
  issueDate: day,
  dueDate: day,
  items: z.array(line).min(1, "Add at least one line.").max(50, "Use at most 50 lines."),
  taxName: tidy(20, "the tax name").pipe(z.string().min(1)).default("VAT"),
  taxRate: rate.default(null),
  notes: block(1000, "notes").default(""),
});
export type InvoiceInput = z.infer<typeof invoiceSchema>;

export const PAYMENT_METHODS = ["transfer", "cash", "card", "paystack", "other"] as const;
export const paymentSchema = z.object({
  paidOn: day,
  amount: amount("the amount"),
  method: z.enum(PAYMENT_METHODS).default("transfer"),
  note: tidy(200, "the note").default(""),
  // Also record it as income in Income & Expense, in this account.
  accountId: z.string().uuid("Choose an account.").nullable().default(null),
  fxRate: z.string().trim().regex(/^\d{1,9}(\.\d{1,6})?$/, "Enter the rate as a number, like 1550.").nullable().default(null),
});
export type PaymentInput = z.infer<typeof paymentSchema>;

export const invoiceListSchema = z.object({
  status: z.enum(["all", "draft", "unpaid", "overdue", "paid", "void"]).default("all"),
  clientId: z.union([z.string().uuid(), z.literal("")]).default(""),
});
export const yearSchema = z.object({ year: z.coerce.number().int().min(2000).max(2099) });
