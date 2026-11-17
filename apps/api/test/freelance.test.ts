import "reflect-metadata";
import { type INestApplication } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { withSpace } from "@velaq/db";
import { type TestDatabase, testDatabase } from "@velaq/db/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AuthGuard } from "../src/auth/auth.guard.js";
import type { Principal } from "../src/auth/principal.js";
import { CapabilityService, ENTITLEMENT_STORE } from "../src/capability.service.js";
import { PgEntitlementStore } from "../src/entitlements.js";
import { IdentityService } from "../src/identity/identity.service.js";
import { FreelanceController } from "../src/freelance/freelance.controller.js";
import { FreelanceService } from "../src/freelance/freelance.service.js";
import { lineAmount, totals } from "../src/freelance/money-math.js";
import { MoneyController } from "../src/money/money.controller.js";
import { MoneyService } from "../src/money/money.service.js";
import { BudgetService } from "../src/money/budgets.js";
import { GoalService } from "../src/money/goals.js";
import { PERSONAL_DB, SpaceService } from "../src/space/space.service.js";

const ADA = "0192f2b4-7a1e-7a3c-9c1a-3f2b7c9d7e4a";
const TUNDE = "0192f2b4-7a1e-7a3c-9c1a-3f2b7c9d7e4b";
const fakeIdentity = {
  verifySession: async (token: string): Promise<Principal | null> =>
    [ADA, TUNDE].includes(token) ? { accountId: token, sessionId: "s", email: "x@example.com", firstName: "A", lastName: "B", product: "personal", expiresAt: new Date().toISOString() } : null,
};

let db: TestDatabase;
let app: INestApplication;
const http = () => request(app.getHttpServer());
const as = (who: string) => ({
  get: (p: string) => http().get(p).set("authorization", `Bearer ${who}`),
  post: (p: string, b: object = {}) => http().post(p).set("authorization", `Bearer ${who}`).send(b),
  patch: (p: string, b: object) => http().patch(p).set("authorization", `Bearer ${who}`).send(b),
  put: (p: string, b: object) => http().put(p).set("authorization", `Bearer ${who}`).send(b),
  del: (p: string) => http().delete(p).set("authorization", `Bearer ${who}`),
});
const ada = as(ADA);
const tunde = as(TUNDE);

beforeAll(async () => {
  db = await testDatabase("personal");
  const ref = await Test.createTestingModule({
    controllers: [FreelanceController, MoneyController],
    providers: [
      FreelanceService,
      MoneyService,
      BudgetService,
      GoalService,
      { provide: PERSONAL_DB, useValue: db.app },
      { provide: SpaceService, useValue: new SpaceService(db.app) },
      { provide: IdentityService, useValue: fakeIdentity },
      { provide: ENTITLEMENT_STORE, useValue: new PgEntitlementStore(db.app) },
      { provide: CapabilityService, useFactory: (s: PgEntitlementStore) => new CapabilityService(s, new Set(["PER-010", "PER-020", "PER-021", "PER-022"])), inject: [ENTITLEMENT_STORE] },
      { provide: APP_GUARD, useClass: AuthGuard },
    ],
  }).compile();
  app = ref.createNestApplication();
  await app.init();
});
afterAll(async () => app?.close());

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
const year = Number(today.slice(0, 4));
const inDays = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
type I = { id: string; number: string; status: string; shown: string; total: string; subtotal: string; tax: string; paid: string; balance: string; shareToken: string | null; payments: { id: string; transactionId: string | null }[]; clientId: string };
const settings = { businessName: "Ada Designs", email: "hello@example.com", phone: "0803 000 0000", address: "12 Sample Street, Yaba, Lagos", bankName: "Sample Bank", accountName: "Ada Designs", accountNumber: "0123456789", payLink: "paystack.com/pay/ada-sample", invoicePrefix: "inv", nextNumber: 1, dueDays: 14, currency: "NGN", taxName: "VAT", taxRate: "7.5", terms: "Payment within 14 days." };
let clientId = "";
const draft = (over: Record<string, unknown> = {}) => ({ clientId, currency: "NGN", issueDate: today, dueDate: inDays(14), items: [{ id: "a", description: "Logo design", quantity: "1", unitPrice: "150,000" }, { id: "b", description: "Revisions (hours)", quantity: "1.5", unitPrice: "33333.33" }], taxRate: "7.5", ...over });
const make = async (over: Record<string, unknown> = {}) => (await ada.post("/v1/invoices", draft(over)).expect(201)).body as I;

describe("Invoice arithmetic", () => {
  it("works in whole kobo and rounds half up", () => {
    expect(lineAmount({ quantity: "1.5", unitPrice: "33333.33" }).toString()).toBe("5000000");
    expect(totals([{ quantity: "1", unitPrice: "150000" }, { quantity: "1.5", unitPrice: "33333.33" }], "7.5")).toEqual({ subtotal: "200000.00", tax: "15000.00", total: "215000.00" });
    expect(totals([{ quantity: "3", unitPrice: "0.10" }], "7.5")).toEqual({ subtotal: "0.30", tax: "0.02", total: "0.32" });
    expect(totals([{ quantity: "0.333", unitPrice: "10.00" }], null)).toEqual({ subtotal: "3.33", tax: "0.00", total: "3.33" });
  });
});

describe("Freelance & Side Hustle", () => {
  it("saves business details, sealing the account number", async () => {
    const s = (await ada.put("/v1/freelance/settings", settings).expect(200)).body;
    expect(s).toMatchObject({ invoicePrefix: "INV", payLink: "https://paystack.com/pay/ada-sample", accountNumber: "0123456789", taxRate: "7.5", saved: true });
    const raw = await withSpace(db.app, ADA, (tx) => tx.query<{ account_number_sealed: Buffer }>("SELECT account_number_sealed FROM freelance_settings"));
    expect(Buffer.from(raw.rows[0]!.account_number_sealed).includes(Buffer.from("0123456789"))).toBe(false);
    expect((await ada.put("/v1/freelance/settings", { ...settings, accountNumber: "" }).expect(200)).body.accountNumber).toBe("0123456789");
    expect((await ada.put("/v1/freelance/settings", { ...settings, accountNumber: "12ab" }).expect(400)).body.fields.accountNumber).toMatch(/digits/);
    expect((await ada.put("/v1/freelance/settings", { ...settings, payLink: "http://pay.example.com" }).expect(400)).body.fields.payLink).toMatch(/https/);
  });

  it("adds clients and checks their details", async () => {
    const c = (await ada.post("/v1/clients", { name: "  Kemi   Bello ", company: "Sample Foods Ltd", email: "KEMI@EXAMPLE.COM", phone: "+234 803 111 2222" }).expect(201)).body;
    expect(c).toMatchObject({ name: "Kemi Bello", email: "kemi@example.com" });
    clientId = c.id;
    expect((await ada.post("/v1/clients", { name: "", email: "nope" }).expect(400)).body.fields).toMatchObject({ name: "Enter the client's name.", email: expect.stringMatching(/email/) });
    expect((await ada.post("/v1/clients", { name: "X", phone: "call me" }).expect(400)).body.fields.phone).toMatch(/phone number/);
  });

  it("numbers invoices from the prefix and works out totals itself", async () => {
    const a = await make();
    expect(a).toMatchObject({ number: "INV-0001", status: "draft", subtotal: "200000.00", tax: "15000.00", total: "215000.00", balance: "215000.00" });
    const b = await make({ taxRate: null, items: [{ id: "x", description: "Website", quantity: 2, unitPrice: 50000 }] });
    expect(b).toMatchObject({ number: "INV-0002", total: "100000.00" });
    expect((await ada.post("/v1/invoices", draft({ dueDate: inDays(-1) })).expect(400)).body.fields.dueDate).toMatch(/before the invoice date/);
    expect((await ada.post("/v1/invoices", draft({ items: [] })).expect(400)).body.fields.items).toBe("Add at least one line.");
    expect((await ada.post("/v1/invoices", draft({ items: [{ id: "z", description: "Free", quantity: "1", unitPrice: "0" }] })).expect(400)).body.fields.items).toMatch(/above zero/);
    // Changing the prefix or next number never reuses a number.
    await ada.put("/v1/freelance/settings", { ...settings, nextNumber: 2 }).expect(200);
    expect((await make()).number).toBe("INV-0003");
    await ada.del(`/v1/invoices/${b.id}`).expect(200);
  });

  it("sends an invoice through a private link the client can open without signing in", async () => {
    const inv = (await ada.get("/v1/invoices?status=draft").expect(200)).body.invoices.find((i: I) => i.number === "INV-0001") as I;
    expect((await http().get("/v1/shared-invoices/not-a-real-token-123").expect(404)).body.message).toMatch(/isn't valid/);
    const sent = (await ada.post(`/v1/invoices/${inv.id}/send`).expect(200)).body as I;
    expect(sent).toMatchObject({ status: "sent", shown: "sent" });
    const pub = (await http().get(`/v1/shared-invoices/${sent.shareToken}`).expect(200)).body;
    expect(pub.invoice).toMatchObject({ number: "INV-0001", total: "215000.00", balance: "215000.00", clientName: "Kemi Bello" });
    expect(pub.invoice.id).toBeUndefined();
    expect(pub.business).toMatchObject({ name: "Ada Designs", accountNumber: "0123456789", payLink: "https://paystack.com/pay/ada-sample" });
    expect((await ada.get(`/v1/invoices/${inv.id}`).expect(200)).body.shown).toBe("viewed");
    const pdf = await http().get(`/v1/shared-invoices/${sent.shareToken}/pdf`).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on("data", (x: Buffer) => c.push(x)); res.on("end", () => cb(null, Buffer.concat(c))); }).expect(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(String(pdf.headers["content-disposition"])).toMatch(/Invoice-INV-0001.pdf/);
    // One page for a short invoice: the footer mustn't spill onto blank pages.
    expect((String(pdf.body.toString("latin1")).match(/\/Type \/Page\b/g) ?? []).length).toBe(1);
    // Sending again keeps the same link.
    expect(((await ada.post(`/v1/invoices/${inv.id}/send`).expect(200)).body as I).shareToken).toBe(sent.shareToken);
  });

  it("records payments, also as income in Income & Expense, and marks the invoice paid", async () => {
    const inv = (await ada.get("/v1/invoices?status=unpaid").expect(200)).body.invoices[0] as I;
    const setup = (await ada.get("/v1/money/setup").expect(200)).body;
    const cash = setup.accounts.find((a: { name: string }) => a.name === "Cash");
    expect((await ada.post(`/v1/invoices/${inv.id}/payments`, { paidOn: today, amount: "300000" }).expect(400)).body.fields.amount).toMatch(/more than/);
    expect((await ada.post(`/v1/invoices/${inv.id}/payments`, { paidOn: inDays(2), amount: "1" }).expect(400)).body.fields.paidOn).toMatch(/future/);
    const part = (await ada.post(`/v1/invoices/${inv.id}/payments`, { paidOn: today, amount: "100,000", accountId: cash.id }).expect(201)).body as I;
    expect(part).toMatchObject({ shown: "part_paid", paid: "100000.00", balance: "115000.00" });
    const txns = (await ada.get(`/v1/money/transactions?month=${today.slice(0, 7)}`).expect(200)).body;
    const income = (txns.transactions ?? txns).find((t: { id: string }) => t.id === part.payments[0]!.transactionId);
    expect(income).toMatchObject({ kind: "income", amount: "100000.0000", tags: ["business", "invoice"], note: "INV-0001 · Kemi Bello" });
    const full = (await ada.post(`/v1/invoices/${inv.id}/payments`, { paidOn: today, amount: "115000", method: "cash" }).expect(201)).body as I;
    expect(full).toMatchObject({ status: "paid", shown: "paid", balance: "0.00" });
    expect((await ada.post(`/v1/invoices/${inv.id}/payments`, { paidOn: today, amount: "1" }).expect(409)).body.message).toMatch(/already paid/);
    expect((await ada.put(`/v1/invoices/${inv.id}`, draft()).expect(409)).body.message).toMatch(/paid invoice/);
    // Removing the first payment takes its income entry out of Income & Expense too.
    const back = (await ada.del(`/v1/invoices/payments/${part.payments[0]!.id}`).expect(200)).body as I;
    expect(back).toMatchObject({ status: "sent", paid: "115000.00", balance: "100000.00" });
    const after = (await ada.get(`/v1/money/transactions?month=${today.slice(0, 7)}`).expect(200)).body;
    expect((after.transactions ?? after).some((t: { id: string }) => t.id === part.payments[0]!.transactionId)).toBe(false);
  });

  it("voids, duplicates, and only deletes drafts", async () => {
    const d = await make();
    await ada.post(`/v1/invoices/${d.id}/void`).expect(409);
    await ada.post(`/v1/invoices/${d.id}/send`).expect(200);
    await ada.del(`/v1/invoices/${d.id}`).expect(409);
    expect(((await ada.post(`/v1/invoices/${d.id}/void`).expect(200)).body as I).status).toBe("void");
    const copy = (await ada.post(`/v1/invoices/${d.id}/duplicate`).expect(201)).body as I;
    expect(copy).toMatchObject({ status: "draft", total: d.total });
    expect(copy.number).not.toBe(d.number);
  });

  it("shows what each client owes, and the year's freelance records", async () => {
    const list = (await ada.get("/v1/clients").expect(200)).body.clients;
    expect(list[0].totals).toEqual([{ currency: "NGN", invoiced: "215000.00", paid: "115000.00", owed: "100000.00", open: 1 }]);
    const setup = (await ada.get("/v1/money/setup").expect(200)).body;
    const cash = setup.accounts.find((a: { name: string }) => a.name === "Cash");
    const cat = setup.categories.find((c: { direction: string }) => c.direction === "out");
    await ada.post("/v1/money/transactions", { kind: "expense", date: today, amount: "20000", accountId: cash.id, categoryId: cat.id, note: "Design software", tags: ["business"] }).expect(201);
    await ada.post("/v1/money/transactions", { kind: "expense", date: today, amount: "5000", accountId: cash.id, categoryId: cat.id, note: "Lunch" }).expect(201);
    const inc = setup.categories.find((c: { direction: string }) => c.direction === "in");
    await ada.post("/v1/money/transactions", { kind: "income", date: today, amount: "10000", accountId: cash.id, categoryId: inc.id, note: "Cash job, no invoice", tags: ["business"] }).expect(201);
    const r = (await ada.get(`/v1/freelance/records?year=${year}`).expect(200)).body;
    expect(r.byCurrency).toEqual([{ currency: "NGN", invoiced: "215000.00", invoices: 1, received: "125000.00", outstanding: "100000.00" }]);
    expect([r.costs, r.profit]).toEqual(["20000.00", "105000.00"]);
    expect(r.clients).toEqual([{ clientId, name: "Kemi Bello", currency: "NGN", received: "115000.00", payments: 1 }]);
    const csv = await ada.get(`/v1/freelance/records.csv?year=${year}`).expect(200);
    expect(csv.text).toContain("Payment received,Kemi Bello,INV-0001,NGN,115000.00");
    expect(csv.text).toContain("Business cost");
    expect(csv.text).toMatch(/Design software,NGN,-20000\.00/);
    expect(csv.text).toContain("Other business income,,\"Cash job, no invoice\",NGN,10000.00");
    expect(csv.text).not.toContain("Lunch");
  });

  it("keeps CSV cells from being read as formulas", async () => {
    await ada.post("/v1/clients", { name: "=HYPERLINK(1)" }).expect(201);
    const c = (await ada.get("/v1/clients").expect(200)).body.clients.find((x: { name: string }) => x.name.startsWith("="));
    const i = (await ada.post("/v1/invoices", draft({ clientId: c.id })).expect(201)).body as I;
    await ada.post(`/v1/invoices/${i.id}/send`).expect(200);
    await ada.post(`/v1/invoices/${i.id}/payments`, { paidOn: today, amount: "1000" }).expect(201);
    expect((await ada.get(`/v1/freelance/records.csv?year=${year}`).expect(200)).text).toContain(`"'=HYPERLINK(1)"`);
  });

  it("keeps each person's clients and invoices to themselves", async () => {
    expect((await tunde.get("/v1/clients").expect(200)).body.clients).toEqual([]);
    expect((await tunde.get("/v1/invoices").expect(200)).body.invoices).toEqual([]);
    const mine = (await ada.get("/v1/invoices").expect(200)).body.invoices[0] as I;
    await tunde.get(`/v1/invoices/${mine.id}`).expect(404);
    await tunde.post(`/v1/invoices/${mine.id}/send`).expect(404);
    expect((await tunde.post("/v1/invoices", draft()).expect(400)).body.fields.clientId).toMatch(/your clients/);
    expect((await tunde.get("/v1/freelance/settings").expect(200)).body.saved).toBe(false);
  });

  it("is open to everyone while plans aren't enforced, and closed to Free once they are", async () => {
    process.env.ENFORCE_PLAN_LIMITS = "on";
    try {
      expect((await tunde.get("/v1/clients").expect(403)).body.error).toBe("feature_off");
    } finally {
      delete process.env.ENFORCE_PLAN_LIMITS;
    }
    await tunde.get("/v1/clients").expect(200);
  });
});
