/**
 * Freelance & Side Hustle: PER-021 Clients, PER-020 Invoicing & Payment Links, PER-022 Freelance Income Records.
 *
 * Invoices are numbered from the person's own prefix (INV-0001). Totals are worked out here in whole
 * kobo, never trusted from the browser. A client opens an invoice through a private link; they pay by
 * bank transfer or through the person's own payment link, and the person records the payment. A payment
 * can also be recorded as income in Income & Expense, in the same database transaction, so freelance
 * income reaches the Money Journal exactly once.
 */
import { randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { type Queryable, type TxRunner, withSpace } from "@velaq/db";
import { uuidv7 } from "../identity/uuid.js";
import { MoneyError, MoneyService } from "../money/money.service.js";
import { PERSONAL_DB } from "../space/space.service.js";
import { open, seal, vaultKey } from "../vault/vault.crypto.js";
import type { ClientInput, ClientPatch, InvoiceInput, PaymentInput, SettingsInput } from "./freelance.schemas.js";
import { type Line, dec2, fromMinor, toMinor, totals } from "./money-math.js";

export const INVOICING = "PER-020";
export const CLIENTS = "PER-021";
export const INCOME_RECORDS = "PER-022";
const MAX_CLIENTS = 1000;
const MAX_INVOICES = 5000;

export type InvoiceStatus = "draft" | "sent" | "paid" | "void";
/** What a person sees: the stored status, plus viewed, part paid and overdue. */
export type ShownStatus = "draft" | "sent" | "viewed" | "part_paid" | "overdue" | "paid" | "void";

export class FreelanceError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

export const lagosToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
const toDay = (v: string | Date) => (typeof v === "string" ? v.slice(0, 10) : v.toISOString().slice(0, 10));
const iso = (v: Date | string | null) => (v ? new Date(v).toISOString() : null);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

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
}

export interface Payment {
  id: string;
  paidOn: string;
  amount: string;
  method: string;
  note: string;
  transactionId: string | null;
}

export interface Invoice {
  id: string;
  number: string;
  clientId: string;
  clientName: string;
  status: InvoiceStatus;
  shown: ShownStatus;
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
  paidAt: string | null;
  createdAt: string;
  payments: Payment[];
}

interface InvoiceRow {
  id: string;
  number: string;
  client_id: string;
  client_name: string;
  status: InvoiceStatus;
  currency: string;
  issue_date: string | Date;
  due_date: string | Date;
  items: Line[] | string;
  tax_name: string;
  tax_rate: string | null;
  subtotal: string;
  tax: string;
  total: string;
  paid: string | null;
  notes: string;
  share_token: string | null;
  sent_at: Date | null;
  viewed_at: Date | null;
  paid_at: Date | null;
  created_at: Date;
}
const INVOICE_SELECT = `SELECT i.id, i.number, i.client_id, c.name AS client_name, i.status, i.currency, i.issue_date, i.due_date, i.items,
       i.tax_name, i.tax_rate, i.subtotal, i.tax, i.total, i.notes, i.share_token, i.sent_at, i.viewed_at, i.paid_at, i.created_at,
       (SELECT coalesce(sum(p.amount), 0) FROM invoice_payments p WHERE p.invoice_id = i.id) AS paid
  FROM invoices i JOIN clients c ON c.id = i.client_id`;

export function shownStatus(status: InvoiceStatus, dueDate: string, paid: string, viewed: boolean, today = lagosToday()): ShownStatus {
  if (status !== "sent") return status;
  if (dueDate < today) return "overdue";
  if (toMinor(paid) > 0n) return "part_paid";
  return viewed ? "viewed" : "sent";
}

function invoice(r: InvoiceRow, payments: Payment[] = []): Invoice {
  const paid = dec2(r.paid);
  const total = dec2(r.total);
  const due = toDay(r.due_date);
  const balance = toMinor(total) - toMinor(paid);
  return {
    id: r.id,
    number: r.number,
    clientId: r.client_id,
    clientName: r.client_name,
    status: r.status,
    shown: shownStatus(r.status, due, paid, !!r.viewed_at),
    currency: r.currency.trim(),
    issueDate: toDay(r.issue_date),
    dueDate: due,
    items: typeof r.items === "string" ? JSON.parse(r.items) : r.items,
    taxName: r.tax_name,
    taxRate: r.tax_rate === null ? null : String(Number(r.tax_rate)),
    subtotal: dec2(r.subtotal),
    tax: dec2(r.tax),
    total,
    paid,
    balance: fromMinor(balance > 0n ? balance : 0n),
    notes: r.notes,
    shareToken: r.share_token,
    sentAt: iso(r.sent_at),
    viewedAt: iso(r.viewed_at),
    paidAt: iso(r.paid_at),
    createdAt: iso(r.created_at)!,
    payments,
  };
}

const client = (r: Record<string, unknown>): Client => ({
  id: r.id as string,
  name: r.name as string,
  company: r.company as string,
  email: r.email as string,
  phone: r.phone as string,
  address: r.address as string,
  notes: r.notes as string,
  archived: r.archived as boolean,
  createdAt: iso(r.created_at as Date)!,
});

@Injectable()
export class FreelanceService {
  private readonly key = vaultKey();
  constructor(
    @Inject(PERSONAL_DB) private readonly db: TxRunner,
    @Inject(MoneyService) private readonly money: MoneyService,
  ) {}

  // ---- Business details ------------------------------------------------------------------------

  async settings(spaceId: string): Promise<Settings> {
    return withSpace(this.db, spaceId, (tx) => this.readSettings(tx, spaceId));
  }

  async saveSettings(spaceId: string, s: SettingsInput): Promise<Settings> {
    return withSpace(this.db, spaceId, async (tx) => {
      // Blank keeps the saved account number; "-" removes it.
      const sealed = s.accountNumber === "-" ? null : s.accountNumber ? seal(this.key, `freelance:${spaceId}`, Buffer.from(s.accountNumber)) : undefined;
      await tx.query(
        `INSERT INTO freelance_settings (business_name, email, phone, address, bank_name, account_name, account_number_sealed, pay_link, invoice_prefix, next_number, due_days, currency, tax_name, tax_rate, terms)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         ON CONFLICT (space_id) DO UPDATE SET business_name = $1, email = $2, phone = $3, address = $4, bank_name = $5, account_name = $6,
           account_number_sealed = CASE WHEN $16 THEN freelance_settings.account_number_sealed ELSE $7 END,
           pay_link = $8, invoice_prefix = $9, next_number = $10, due_days = $11, currency = $12, tax_name = $13, tax_rate = $14, terms = $15, updated_at = now()`,
        [s.businessName, s.email, s.phone, s.address, s.bankName, s.accountName, sealed ?? null, s.payLink, s.invoicePrefix, s.nextNumber, s.dueDays, s.currency, s.taxName, s.taxRate, s.terms, sealed === undefined],
      );
      return this.readSettings(tx, spaceId);
    });
  }

  private async readSettings(tx: Queryable, spaceId: string): Promise<Settings> {
    const r = (await tx.query<Record<string, unknown>>("SELECT * FROM freelance_settings")).rows[0];
    if (!r) {
      return { businessName: "", email: "", phone: "", address: "", bankName: "", accountName: "", accountNumber: "", payLink: "", invoicePrefix: "INV", nextNumber: 1, dueDays: 14, currency: await this.homeCurrency(tx), taxName: "VAT", taxRate: null, terms: "", saved: false };
    }
    const sealed = r.account_number_sealed as Buffer | Uint8Array | null;
    return {
      businessName: r.business_name as string,
      email: r.email as string,
      phone: r.phone as string,
      address: r.address as string,
      bankName: r.bank_name as string,
      accountName: r.account_name as string,
      accountNumber: sealed ? open(this.key, `freelance:${spaceId}`, Buffer.from(sealed)).toString() : "",
      payLink: r.pay_link as string,
      invoicePrefix: r.invoice_prefix as string,
      nextNumber: r.next_number as number,
      dueDays: r.due_days as number,
      currency: (r.currency as string).trim(),
      taxName: r.tax_name as string,
      taxRate: r.tax_rate === null ? null : String(Number(r.tax_rate)),
      terms: r.terms as string,
      saved: true,
    };
  }

  private async homeCurrency(tx: Queryable) {
    return (await tx.query<{ home_currency: string }>("SELECT home_currency FROM money_settings")).rows[0]?.home_currency ?? "NGN";
  }

  // ---- Clients -----------------------------------------------------------------------------------

  /** Clients with what each has been invoiced, has paid and still owes (per currency). */
  async clients(spaceId: string) {
    return withSpace(this.db, spaceId, async (tx) => {
      const rows = (await tx.query<Record<string, unknown>>("SELECT * FROM clients ORDER BY archived, lower(name)")).rows.map(client);
      const sums = (await tx.query<{ client_id: string; currency: string; invoiced: string; paid: string; open: number }>(
        `SELECT i.client_id, i.currency, sum(i.total) AS invoiced,
                coalesce(sum((SELECT sum(p.amount) FROM invoice_payments p WHERE p.invoice_id = i.id)), 0) AS paid,
                count(*) FILTER (WHERE i.status = 'sent')::int AS open
           FROM invoices i WHERE i.status IN ('sent', 'paid') GROUP BY i.client_id, i.currency`,
      )).rows;
      return rows.map((c) => ({
        ...c,
        totals: sums.filter((s) => s.client_id === c.id).map((s) => {
          const owed = toMinor(dec2(s.invoiced)) - toMinor(dec2(s.paid));
          return { currency: s.currency.trim(), invoiced: dec2(s.invoiced), paid: dec2(s.paid), owed: fromMinor(owed > 0n ? owed : 0n), open: s.open };
        }),
      }));
    });
  }

  async addClient(spaceId: string, c: ClientInput) {
    return withSpace(this.db, spaceId, async (tx) => {
      const n = (await tx.query<{ n: number }>("SELECT count(*)::int AS n FROM clients WHERE NOT archived")).rows[0]!.n;
      if (n >= MAX_CLIENTS) throw new FreelanceError(409, `You can keep up to ${MAX_CLIENTS} clients. Archive some first.`);
      const r = await tx.query<Record<string, unknown>>(
        "INSERT INTO clients (id, name, company, email, phone, address, notes) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *",
        [uuidv7(), c.name, c.company, c.email, c.phone, c.address, c.notes],
      );
      return client(r.rows[0]!);
    });
  }

  async updateClient(spaceId: string, id: string, p: ClientPatch) {
    return withSpace(this.db, spaceId, async (tx) => {
      const cur = (await tx.query<Record<string, unknown>>("SELECT * FROM clients WHERE id = $1", [id])).rows[0];
      if (!cur) throw new FreelanceError(404, "That client doesn't exist.");
      const n = { ...client(cur), ...p };
      const r = await tx.query<Record<string, unknown>>(
        "UPDATE clients SET name = $2, company = $3, email = $4, phone = $5, address = $6, notes = $7, archived = $8, updated_at = now() WHERE id = $1 RETURNING *",
        [id, n.name, n.company, n.email, n.phone, n.address, n.notes, n.archived],
      );
      return client(r.rows[0]!);
    });
  }

  // ---- Invoices ----------------------------------------------------------------------------------

  async invoices(spaceId: string, filter: { status: string; clientId: string }) {
    const today = lagosToday();
    return withSpace(this.db, spaceId, async (tx) => {
      const rows = (await tx.query<InvoiceRow>(`${INVOICE_SELECT} ORDER BY i.issue_date DESC, i.number DESC LIMIT 1000`)).rows.map((r) => invoice(r));
      const pick = rows.filter((i) => {
        if (filter.clientId && i.clientId !== filter.clientId) return false;
        if (filter.status === "all") return true;
        if (filter.status === "unpaid") return i.status === "sent";
        if (filter.status === "overdue") return i.shown === "overdue";
        return i.status === filter.status;
      });
      // What's owed, per currency, across every sent invoice.
      const owed = new Map<string, { owed: bigint; overdue: bigint; count: number }>();
      for (const i of rows.filter((x) => x.status === "sent")) {
        const o = owed.get(i.currency) ?? { owed: 0n, overdue: 0n, count: 0 };
        o.owed += toMinor(i.balance);
        if (i.shown === "overdue") o.overdue += toMinor(i.balance);
        o.count += 1;
        owed.set(i.currency, o);
      }
      const counts = {
        all: rows.length,
        draft: rows.filter((i) => i.status === "draft").length,
        unpaid: rows.filter((i) => i.status === "sent").length,
        overdue: rows.filter((i) => i.shown === "overdue").length,
        paid: rows.filter((i) => i.status === "paid").length,
        void: rows.filter((i) => i.status === "void").length,
      };
      return {
        today,
        invoices: pick,
        counts,
        owed: [...owed].map(([currency, o]) => ({ currency, owed: fromMinor(o.owed), overdue: fromMinor(o.overdue), count: o.count })),
      };
    });
  }

  async invoice(spaceId: string, id: string) {
    return withSpace(this.db, spaceId, (tx) => this.one(tx, id));
  }

  /** A new draft numbered from the person's prefix, with the next number taken in the same transaction. */
  async create(spaceId: string, input: InvoiceInput) {
    return withSpace(this.db, spaceId, async (tx) => {
      await this.check(tx, input);
      const n = (await tx.query<{ n: number }>("SELECT count(*)::int AS n FROM invoices")).rows[0]!.n;
      if (n >= MAX_INVOICES) throw new FreelanceError(409, `You can keep up to ${MAX_INVOICES} invoices.`);
      await tx.query("INSERT INTO freelance_settings DEFAULT VALUES ON CONFLICT DO NOTHING");
      // Locks the settings row, so two invoices made at once never get the same number.
      const s = (await tx.query<{ invoice_prefix: string; next_number: number }>("SELECT invoice_prefix, next_number FROM freelance_settings FOR UPDATE")).rows[0]!;
      let next = s.next_number;
      let number = "";
      for (;;) {
        number = `${s.invoice_prefix}-${String(next).padStart(4, "0")}`;
        // A number already used (after the prefix or next number changed) is skipped.
        if (!(await tx.query("SELECT 1 FROM invoices WHERE number = $1", [number])).rows.length) break;
        next += 1;
      }
      await tx.query("UPDATE freelance_settings SET next_number = $1", [next + 1]);
      const t = totals(input.items, input.taxRate);
      const id = uuidv7();
      await tx.query(
        `INSERT INTO invoices (id, client_id, number, currency, issue_date, due_date, items, tax_name, tax_rate, subtotal, tax, total, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, $13)`,
        [id, input.clientId, number, input.currency, input.issueDate, input.dueDate, JSON.stringify(input.items), input.taxName, input.taxRate, t.subtotal, t.tax, t.total, input.notes],
      );
      return this.one(tx, id);
    });
  }

  /** Changes an invoice. Only drafts and sent invoices with no payments can change. */
  async update(spaceId: string, id: string, input: InvoiceInput) {
    return withSpace(this.db, spaceId, async (tx) => {
      const cur = await this.one(tx, id);
      if (cur.status === "paid" || cur.status === "void") throw new FreelanceError(409, `A ${cur.status} invoice can't be changed.`);
      if (cur.payments.length) throw new FreelanceError(409, "This invoice has payments, so it can't be changed. Remove the payments first, or make a new invoice.");
      await this.check(tx, input);
      const t = totals(input.items, input.taxRate);
      await tx.query(
        `UPDATE invoices SET client_id = $2, currency = $3, issue_date = $4, due_date = $5, items = $6::jsonb, tax_name = $7, tax_rate = $8,
                subtotal = $9, tax = $10, total = $11, notes = $12, updated_at = now() WHERE id = $1`,
        [id, input.clientId, input.currency, input.issueDate, input.dueDate, JSON.stringify(input.items), input.taxName, input.taxRate, t.subtotal, t.tax, t.total, input.notes],
      );
      return this.one(tx, id);
    });
  }

  /** Makes the private link (once) and marks a draft as sent. */
  async send(spaceId: string, id: string) {
    return withSpace(this.db, spaceId, async (tx) => {
      const cur = await this.one(tx, id);
      if (cur.status === "void") throw new FreelanceError(409, "A void invoice can't be sent.");
      const token = cur.shareToken ?? randomBytes(18).toString("base64url");
      await tx.query(
        `UPDATE invoices SET share_token = $2, status = CASE WHEN status = 'draft' THEN 'sent' ELSE status END, sent_at = coalesce(sent_at, now()), updated_at = now() WHERE id = $1`,
        [id, token],
      );
      return this.one(tx, id);
    });
  }

  async void(spaceId: string, id: string) {
    return withSpace(this.db, spaceId, async (tx) => {
      const cur = await this.one(tx, id);
      if (cur.status === "draft") throw new FreelanceError(409, "A draft can be deleted instead.");
      if (cur.payments.length) throw new FreelanceError(409, "This invoice has payments. Remove them before voiding it.");
      await tx.query("UPDATE invoices SET status = 'void', updated_at = now() WHERE id = $1", [id]);
      return this.one(tx, id);
    });
  }

  /** Deletes a draft. Sent invoices are voided instead, so their numbers stay accounted for. */
  async remove(spaceId: string, id: string) {
    return withSpace(this.db, spaceId, async (tx) => {
      const cur = await this.one(tx, id);
      if (cur.status !== "draft") throw new FreelanceError(409, "Only drafts can be deleted. Void a sent invoice instead.");
      await tx.query("DELETE FROM invoices WHERE id = $1", [id]);
    });
  }

  /** A new draft with the same client and lines, dated today. */
  async duplicate(spaceId: string, id: string) {
    const cur = await this.invoice(spaceId, id);
    const s = await this.settings(spaceId);
    const today = lagosToday();
    return this.create(spaceId, {
      clientId: cur.clientId,
      currency: cur.currency as InvoiceInput["currency"],
      issueDate: today,
      dueDate: addDays(today, s.dueDays),
      items: cur.items.map((l) => ({ ...l, id: randomBytes(4).toString("hex") })),
      taxName: cur.taxName,
      taxRate: cur.taxRate,
      notes: cur.notes,
    });
  }

  // ---- Payments ----------------------------------------------------------------------------------

  /**
   * Records a payment. With an account, it is also recorded as income in Income & Expense, in the same
   * transaction. The invoice becomes paid once payments reach its total.
   */
  async addPayment(spaceId: string, actorId: string, id: string, p: PaymentInput) {
    const cur = await this.invoice(spaceId, id);
    if (cur.status === "draft") throw new FreelanceError(409, "Send the invoice before recording a payment.");
    if (cur.status === "void") throw new FreelanceError(409, "A void invoice can't take payments.");
    if (cur.status === "paid") throw new FreelanceError(409, "This invoice is already paid in full.");
    if (toMinor(p.amount) > toMinor(cur.balance)) throw new FreelanceError(400, `That's more than the ${cur.currency} ${cur.balance} still owed.`, "amount");
    if (p.paidOn > lagosToday()) throw new FreelanceError(400, "A payment can't be in the future.", "paidOn");
    const record = async (tx: Queryable, transactionId: string | null) => {
      // Re-checked under a lock, so two payments at once can't overpay.
      await tx.query("SELECT id FROM invoices WHERE id = $1 FOR UPDATE", [id]);
      const paid = (await tx.query<{ paid: string }>("SELECT coalesce(sum(amount), 0) AS paid FROM invoice_payments WHERE invoice_id = $1", [id])).rows[0]!.paid;
      const after = toMinor(dec2(paid)) + toMinor(p.amount);
      if (after > toMinor(cur.total)) throw new FreelanceError(400, "That's more than is still owed.", "amount");
      await tx.query("INSERT INTO invoice_payments (id, invoice_id, paid_on, amount, method, note, transaction_id) VALUES ($1, $2, $3, $4, $5, $6, $7)", [uuidv7(), id, p.paidOn, p.amount, p.method, p.note, transactionId]);
      if (after === toMinor(cur.total)) await tx.query("UPDATE invoices SET status = 'paid', paid_at = now(), updated_at = now() WHERE id = $1", [id]);
    };
    if (!p.accountId) {
      await withSpace(this.db, spaceId, (tx) => record(tx, null));
      return this.invoice(spaceId, id);
    }
    // Income & Expense needs its starter categories; "Business & freelance" is the income category used.
    const setup = await this.money.setup(spaceId);
    const account = setup.accounts.find((a) => a.id === p.accountId && !a.archived);
    if (!account) throw new FreelanceError(400, "Choose one of your accounts.", "accountId");
    if (account.currency !== cur.currency) throw new FreelanceError(400, `Choose an account in ${cur.currency}, the invoice's currency, or don't add it to Income & Expense.`, "accountId");
    const category = setup.categories.find((c) => c.direction === "in" && !c.archived && c.name === "Business & freelance") ?? setup.categories.find((c) => c.direction === "in" && !c.archived);
    if (!category) throw new FreelanceError(400, "Add an income category in Income & Expense first.", "accountId");
    await this.money
      .add(
        spaceId,
        actorId,
        {
          kind: "income",
          date: p.paidOn,
          amount: p.amount,
          accountId: account.id,
          categoryId: category.id,
          toAccountId: null,
          toAmount: null,
          fxRate: p.fxRate,
          note: `${cur.number} · ${cur.clientName}`.slice(0, 200),
          tags: ["business", "invoice"],
        },
        "manual",
        null,
        async (tx, saved) => record(tx, saved!.id),
      )
      .catch((e: unknown) => {
        // Money's own checks (such as a rate for a foreign-currency account) come back on the form.
        if (e instanceof MoneyError) throw new FreelanceError(400, e.message, e.field === "fxRate" ? "fxRate" : "accountId");
        throw e;
      });
    return this.invoice(spaceId, id);
  }

  /** Removes a payment recorded by mistake, and its income entry in Income & Expense if there was one. */
  async removePayment(spaceId: string, actorId: string, paymentId: string) {
    const p = await withSpace(this.db, spaceId, async (tx) => (await tx.query<{ invoice_id: string; transaction_id: string | null }>("SELECT invoice_id, transaction_id FROM invoice_payments WHERE id = $1", [paymentId])).rows[0]);
    if (!p) throw new FreelanceError(404, "That payment doesn't exist.");
    const drop = async (tx: Queryable) => {
      await tx.query("DELETE FROM invoice_payments WHERE id = $1", [paymentId]);
      await tx.query("UPDATE invoices SET status = 'sent', paid_at = NULL, updated_at = now() WHERE id = $1 AND status = 'paid'", [p.invoice_id]);
    };
    const live = p.transaction_id
      ? await withSpace(this.db, spaceId, async (tx) => (await tx.query("SELECT 1 FROM money_transactions WHERE id = $1 AND NOT deleted", [p.transaction_id])).rows.length > 0)
      : false;
    if (live) await this.money.remove(spaceId, actorId, p.transaction_id!, async (tx) => drop(tx));
    else await withSpace(this.db, spaceId, drop);
    return this.invoice(spaceId, p.invoice_id);
  }

  // ---- The client's view -------------------------------------------------------------------------

  /** The space and invoice a private link opens, or null. Opening it the first time marks it viewed. */
  async forToken(token: string, markViewed: boolean): Promise<{ invoice: Invoice; business: Settings } | null> {
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
    const hit = await this.db.transaction(async (tx) => {
      await tx.query("SELECT set_config('app.share_token', $1, true)", [token]);
      return (await tx.query<{ space_id: string; id: string }>("SELECT space_id, id FROM invoices WHERE share_token = $1", [token])).rows[0];
    });
    if (!hit) return null;
    return withSpace(this.db, hit.space_id, async (tx) => {
      if (markViewed) await tx.query("UPDATE invoices SET viewed_at = now() WHERE id = $1 AND viewed_at IS NULL", [hit.id]);
      const inv = await this.one(tx, hit.id);
      if (inv.status === "draft") return null;
      return { invoice: inv, business: await this.readSettings(tx, hit.space_id) };
    });
  }

  // ---- Freelance Income Records ------------------------------------------------------------------

  /**
   * One tax year (January to December): what was invoiced, what was received, what's still owed, and
   * business costs (Income & Expense entries tagged "business"). Money is kept per currency; costs are
   * in the home currency.
   */
  async records(spaceId: string, year: number) {
    const from = `${year}-01-01`;
    const to = `${year}-12-31`;
    return withSpace(this.db, spaceId, async (tx) => {
      const home = await this.homeCurrency(tx);
      const invoiced = (await tx.query<{ currency: string; total: string; n: number }>(
        "SELECT currency, sum(total) AS total, count(*)::int AS n FROM invoices WHERE status IN ('sent','paid') AND issue_date BETWEEN $1 AND $2 GROUP BY currency",
        [from, to],
      )).rows;
      const payments = (await tx.query<{ paid_on: string | Date; amount: string; currency: string; client_id: string; client_name: string; number: string; method: string }>(
        `SELECT p.paid_on, p.amount, i.currency, i.client_id, c.name AS client_name, i.number, p.method
           FROM invoice_payments p JOIN invoices i ON i.id = p.invoice_id JOIN clients c ON c.id = i.client_id
          WHERE p.paid_on BETWEEN $1 AND $2 ORDER BY p.paid_on`,
        [from, to],
      )).rows;
      const costs = (await tx.query<{ txn_date: string | Date; base_amount: string; note: string; category: string | null }>(
        `SELECT t.txn_date, t.base_amount, t.note, c.name AS category
           FROM money_transactions t LEFT JOIN money_categories c ON c.id = t.category_id
          WHERE NOT t.deleted AND t.kind = 'expense' AND 'business' = ANY(t.tags) AND t.txn_date BETWEEN $1 AND $2 ORDER BY t.txn_date`,
        [from, to],
      )).rows;
      // Business income recorded straight in Income & Expense (a cash job with no invoice). Invoice
      // payments recorded there carry the "invoice" tag too, so they aren't counted twice.
      const other = (await tx.query<{ txn_date: string | Date; base_amount: string; note: string }>(
        `SELECT t.txn_date, t.base_amount, t.note FROM money_transactions t
          WHERE NOT t.deleted AND t.kind = 'income' AND 'business' = ANY(t.tags) AND NOT 'invoice' = ANY(t.tags) AND t.txn_date BETWEEN $1 AND $2 ORDER BY t.txn_date`,
        [from, to],
      )).rows;
      const outstanding = (await tx.query<{ currency: string; owed: string }>(
        `SELECT i.currency, sum(i.total - coalesce((SELECT sum(p.amount) FROM invoice_payments p WHERE p.invoice_id = i.id), 0)) AS owed
           FROM invoices i WHERE i.status = 'sent' GROUP BY i.currency`,
      )).rows;

      const currencies = [...new Set([home, ...invoiced.map((r) => r.currency.trim()), ...payments.map((r) => r.currency.trim())])];
      const byCurrency = currencies.map((cur) => {
        const received = payments.filter((p) => p.currency.trim() === cur).reduce((s, p) => s + toMinor(dec2(p.amount)), 0n);
        const inv = invoiced.find((r) => r.currency.trim() === cur);
        return {
          currency: cur,
          invoiced: dec2(inv?.total ?? "0"),
          invoices: inv?.n ?? 0,
          received: fromMinor(received),
          outstanding: dec2(outstanding.find((r) => r.currency.trim() === cur)?.owed ?? "0"),
        };
      }).filter((c) => c.currency === home || c.invoices || toMinor(c.received) > 0n);
      const costTotal = costs.reduce((s, c) => s + toMinor(dec2(c.base_amount)), 0n);
      const otherTotal = other.reduce((s, o) => s + toMinor(dec2(o.base_amount)), 0n);
      const homeRow = byCurrency.find((c) => c.currency === home);
      if (homeRow) homeRow.received = fromMinor(toMinor(homeRow.received) + otherTotal);
      const homeReceived = toMinor(homeRow?.received ?? "0.00");
      const months = Array.from({ length: 12 }, (_, m) => {
        const key = `${year}-${String(m + 1).padStart(2, "0")}`;
        const inMonth = (d: string | Date) => toDay(d).startsWith(key);
        return {
          month: key,
          received: fromMinor(
            payments.filter((p) => p.currency.trim() === home && inMonth(p.paid_on)).reduce((s, p) => s + toMinor(dec2(p.amount)), 0n) +
              other.filter((o) => inMonth(o.txn_date)).reduce((s, o) => s + toMinor(dec2(o.base_amount)), 0n),
          ),
          costs: fromMinor(costs.filter((c) => inMonth(c.txn_date)).reduce((s, c) => s + toMinor(dec2(c.base_amount)), 0n)),
        };
      });
      const clientMap = new Map<string, { clientId: string; name: string; currency: string; received: bigint; payments: number }>();
      for (const p of payments) {
        const k = `${p.client_id}:${p.currency.trim()}`;
        const c = clientMap.get(k) ?? { clientId: p.client_id, name: p.client_name, currency: p.currency.trim(), received: 0n, payments: 0 };
        c.received += toMinor(dec2(p.amount));
        c.payments += 1;
        clientMap.set(k, c);
      }
      return {
        year,
        homeCurrency: home,
        byCurrency,
        costs: fromMinor(costTotal),
        profit: fromMinor(homeReceived - costTotal),
        months,
        clients: [...clientMap.values()].sort((a, b) => (b.received > a.received ? 1 : -1)).map((c) => ({ ...c, received: fromMinor(c.received) })),
        payments: payments.map((p) => ({ date: toDay(p.paid_on), client: p.client_name, number: p.number, currency: p.currency.trim(), amount: dec2(p.amount), method: p.method })),
        otherIncome: other.map((o) => ({ date: toDay(o.txn_date), note: o.note, amount: dec2(o.base_amount) })),
        costEntries: costs.map((c) => ({ date: toDay(c.txn_date), category: c.category ?? "", note: c.note, amount: dec2(c.base_amount) })),
      };
    });
  }

  /** The year's records as CSV, for an accountant or the tax office. */
  async recordsCsv(spaceId: string, year: number): Promise<string> {
    const r = await this.records(spaceId, year);
    // Text that a spreadsheet would read as a formula gets a leading apostrophe; plain numbers stay numbers.
    const cell = (v: string) => {
      if (/^-?\d+(\.\d+)?$/.test(v)) return v;
      const safe = /^[=+\-@]/.test(v) ? `'${v}` : v;
      return /[",\n']/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const lines = [["Date", "Type", "Client or category", "Reference", "Currency", "Amount"].join(",")];
    for (const p of r.payments) lines.push([p.date, "Payment received", p.client, p.number, p.currency, p.amount].map(cell).join(","));
    for (const o of r.otherIncome) lines.push([o.date, "Other business income", "", o.note, r.homeCurrency, o.amount].map(cell).join(","));
    for (const c of r.costEntries) lines.push([c.date, "Business cost", c.category, c.note, r.homeCurrency, `-${c.amount}`].map(cell).join(","));
    return `${lines.join("\n")}\n`;
  }

  // ---- Helpers -----------------------------------------------------------------------------------

  private async check(tx: Queryable, input: InvoiceInput) {
    if (input.dueDate < input.issueDate) throw new FreelanceError(400, "The due date can't be before the invoice date.", "dueDate");
    const c = (await tx.query<{ archived: boolean }>("SELECT archived FROM clients WHERE id = $1", [input.clientId])).rows[0];
    if (!c) throw new FreelanceError(400, "Choose one of your clients.", "clientId");
    if (c.archived) throw new FreelanceError(400, "That client is archived. Bring them back first.", "clientId");
    const t = totals(input.items, input.taxRate);
    if (toMinor(t.total) <= 0n) throw new FreelanceError(400, "The invoice total must be above zero.", "items");
    if (t.total.length > 16) throw new FreelanceError(400, "That total is too large.", "items");
  }

  private async one(tx: Queryable, id: string): Promise<Invoice> {
    const r = (await tx.query<InvoiceRow>(`${INVOICE_SELECT} WHERE i.id = $1`, [id])).rows[0];
    if (!r) throw new FreelanceError(404, "That invoice doesn't exist.");
    const payments = (await tx.query<{ id: string; paid_on: string | Date; amount: string; method: string; note: string; transaction_id: string | null }>(
      "SELECT id, paid_on, amount, method, note, transaction_id FROM invoice_payments WHERE invoice_id = $1 ORDER BY paid_on, created_at",
      [id],
    )).rows.map((p) => ({ id: p.id, paidOn: toDay(p.paid_on), amount: dec2(p.amount), method: p.method, note: p.note, transactionId: p.transaction_id }));
    return invoice(r, payments);
  }
}
