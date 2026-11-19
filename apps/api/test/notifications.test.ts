import { createECDH } from "node:crypto";
import "reflect-metadata";
import { type INestApplication } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { withSpace } from "@velaq/db";
import { type TestDatabase, testDatabase } from "@velaq/db/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AuthGuard } from "../src/auth/auth.guard.js";
import type { Principal } from "../src/auth/principal.js";
import { CapabilityService, ENTITLEMENT_STORE } from "../src/capability.service.js";
import { PgEntitlementStore } from "../src/entitlements.js";
import { IdentityService } from "../src/identity/identity.service.js";
import { CalendarService } from "../src/calendar/calendar.service.js";
import { MAILER, type Email } from "../src/identity/mailer.js";
import { NotificationsController } from "../src/notifications/notifications.controller.js";
import { NotificationService } from "../src/notifications/notifications.service.js";
import { PERSONAL_DB, SpaceService } from "../src/space/space.service.js";

const ADA = "0192f2b4-7a1e-7a3c-9c1a-3f2b7c9d7e5a";
const TUNDE = "0192f2b4-7a1e-7a3c-9c1a-3f2b7c9d7e5b";
const inbox: Email[] = [];
const fakeIdentity = {
  accountName: async (id: string) => (id === ADA ? { firstName: "Ada", lastName: "Okafor", email: "ada@example.com" } : { firstName: "Tunde", lastName: "B", email: "tunde@example.com" }),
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
  del: (p: string, b: object) => http().delete(p).set("authorization", `Bearer ${who}`).send(b),
});
const ada = as(ADA);
const tunde = as(TUNDE);

beforeAll(async () => {
  db = await testDatabase("personal");
  const ref = await Test.createTestingModule({
    controllers: [NotificationsController],
    providers: [
      NotificationService,
      CalendarService,
      { provide: MAILER, useValue: { send: async (e: Email) => void inbox.push(e) } },
      { provide: PERSONAL_DB, useValue: db.app },
      { provide: SpaceService, useValue: new SpaceService(db.app) },
      { provide: IdentityService, useValue: fakeIdentity },
      { provide: ENTITLEMENT_STORE, useValue: new PgEntitlementStore(db.app) },
      { provide: CapabilityService, useFactory: (s: PgEntitlementStore) => new CapabilityService(s, new Set(["PER-030", "PER-032", "PER-002", "PER-020"])), inject: [ENTITLEMENT_STORE] },
      { provide: APP_GUARD, useClass: AuthGuard },
    ],
  }).compile();
  app = ref.createNestApplication();
  await app.init();
});
afterAll(async () => app?.close());

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
const inDays = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const device = (name: string) => {
  const e = createECDH("prime256v1");
  e.generateKeys();
  return { endpoint: `https://push.example.com/${name}`, keys: { p256dh: e.getPublicKey().toString("base64url"), auth: Buffer.from("0123456789abcdef").toString("base64url") }, device: "Chrome on Android" };
};
const KEY = "a-web-key-of-sufficient-length-123";
const run = () => http().post("/v1/notifications/run-daily").set("x-velaq-web-key", KEY).send({ origin: "https://velaq.example.com" });

describe("Reminders", () => {
  const pushes: { url: string; headers: Record<string, string>; bytes: number }[] = [];
  beforeAll(() => {
    process.env.WEB_API_KEY = KEY;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      pushes.push({ url: String(url), headers: init?.headers as Record<string, string>, bytes: (init?.body as Uint8Array).length });
      return new Response(null, { status: String(url).endsWith("/old-phone") ? 410 : 201 });
    });
  });

  it("starts with phone reminders on (once a device is added) and email off", async () => {
    const s = (await ada.get("/v1/notifications").expect(200)).body;
    expect(s).toMatchObject({ pushDigest: true, emailDigest: false, devices: 0 });
    expect(Buffer.from(s.vapidPublicKey, "base64url")).toHaveLength(65);
    expect((await ada.post("/v1/notifications/test").expect(409)).body.message).toMatch(/Turn on phone notifications/);
  });

  it("adds and removes devices, checking what the browser sends", async () => {
    expect((await ada.post("/v1/notifications/devices", { ...device("x"), endpoint: "http://insecure.example.com/x" }).expect(400)).body.fields.endpoint).toBeTruthy();
    expect((await ada.post("/v1/notifications/devices", { ...device("x"), keys: { p256dh: "short", auth: "x" } }).expect(400)).body.fields).toBeTruthy();
    expect((await ada.post("/v1/notifications/devices", device("phone")).expect(201)).body.devices).toBe(1);
    expect((await ada.post("/v1/notifications/devices", device("phone")).expect(201)).body.devices).toBe(1);
    expect((await ada.post("/v1/notifications/devices", device("old-phone")).expect(201)).body.devices).toBe(2);
    expect((await ada.post("/v1/notifications/devices", device("laptop")).expect(201)).body.devices).toBe(3);
    expect((await ada.del("/v1/notifications/devices", { endpoint: "https://push.example.com/laptop" }).expect(200)).body.devices).toBe(2);
    const t = (await ada.post("/v1/notifications/test").expect(200)).body;
    expect(t.sent).toBe(1);
    // The push service said the old phone is gone, so it was forgotten.
    expect((await ada.get("/v1/notifications").expect(200)).body.devices).toBe(1);
    const p = pushes.find((x) => x.url.endsWith("/phone"))!;
    expect(p.headers["content-encoding"]).toBe("aes128gcm");
    expect(p.headers.authorization).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/);
  });

  it("sends one morning summary of what needs attention, by phone and email", async () => {
    await ada.put("/v1/notifications", { emailDigest: true }).expect(200);
    await withSpace(db.app, ADA, async (tx) => {
      await tx.query("INSERT INTO tasks (id, title, due_date) VALUES (gen_random_uuid(), 'Pay rent', $1), (gen_random_uuid(), 'Call the plumber', $1), (gen_random_uuid(), 'Renew licence', $2)", [today, inDays(-3)]);
      await tx.query("INSERT INTO tasks (id, title, due_date, completed_at) VALUES (gen_random_uuid(), 'Done already', $1, now())", [today]);
      await tx.query("INSERT INTO calendar_events (id, title, starts_on, ends_on, start_time, end_time) VALUES (gen_random_uuid(), 'Dentist', $1, $1, '09:30', '10:15')", [today]);
      await tx.query("INSERT INTO vault_files (id, name, content_type, size_bytes, sha256, expires_on) VALUES (gen_random_uuid(), 'Passport.pdf', 'application/pdf', 10, repeat('a', 64), $1), (gen_random_uuid(), 'Licence.pdf', 'application/pdf', 10, repeat('b', 64), $2)", [inDays(7), inDays(12)]);
      await tx.query("INSERT INTO clients (id, name) VALUES ('0192f2b4-7a1e-7a3c-9c1a-3f2b7c9d7e5c', 'Kemi Bello')");
      await tx.query("INSERT INTO invoices (id, client_id, number, status, currency, issue_date, due_date, items, subtotal, tax, total) VALUES ('0192f2b4-7a1e-7a3c-9c1a-3f2b7c9d7e5d', '0192f2b4-7a1e-7a3c-9c1a-3f2b7c9d7e5c', 'INV-0001', 'sent', 'NGN', $1, $2, '[{\"id\":\"a\",\"description\":\"x\",\"quantity\":\"1\",\"unitPrice\":\"10\"}]', 10, 0, 10)", [inDays(-10), inDays(-1)]);
    });
    // Tunde has reminders on but nothing due: a quiet day sends nothing.
    await tunde.post("/v1/notifications/devices", device("tunde-phone")).expect(201);
    pushes.length = 0;
    inbox.length = 0;
    await http().post("/v1/notifications/run-daily").send({ origin: "https://velaq.example.com" }).expect(401);
    await http().post("/v1/notifications/run-daily").set("x-velaq-web-key", "wrong-key-of-the-same-length-1234").send({ origin: "https://velaq.example.com" }).expect(401);
    const r = (await run().expect(200)).body;
    expect(r).toMatchObject({ people: 2, pushes: 1, emails: 1, quiet: 1 });
    expect(pushes.map((p) => p.url)).toEqual(["https://push.example.com/phone"]);
    expect(inbox).toHaveLength(1);
    const mail = inbox[0]!;
    expect(mail.to).toBe("ada@example.com");
    expect(mail.subject).toMatch(/^Your \w+day: 2 tasks due today, starting with Pay rent \(\+4 more\)$/);
    expect(mail.text).toContain("Good morning, Ada");
    expect(mail.text).toContain("2 tasks due today, starting with Pay rent");
    expect(mail.text).toContain("1 task running late");
    expect(mail.text).toContain("9:30am: Dentist");
    expect(mail.text).toContain("Passport.pdf expires in 7 days");
    expect(mail.text).not.toContain("Licence.pdf");
    expect(mail.text).toContain("INV-0001 for Kemi Bello is 1 day overdue");
    expect(mail.text).toContain("https://velaq.example.com/app/invoicing-payment-links/0192f2b4-7a1e-7a3c-9c1a-3f2b7c9d7e5d");
    expect(mail.text).not.toContain("Done already");
    expect(mail.html).not.toMatch(/<script/i);
    // Once a day: running again sends nothing.
    expect((await run().expect(200)).body).toMatchObject({ people: 0, pushes: 0, emails: 0 });
  });

  it("respects turning phone and email reminders off", async () => {
    await ada.put("/v1/notifications", { pushDigest: false, emailDigest: false }).expect(200);
    await withSpace(db.app, ADA, (tx) => tx.query("UPDATE notification_settings SET last_digest_on = NULL"));
    pushes.length = 0;
    inbox.length = 0;
    await run().expect(200);
    expect(pushes.filter((p) => p.url.endsWith("/phone"))).toEqual([]);
    expect(inbox).toEqual([]);
  });

  it("keeps devices to their owner", async () => {
    expect((await tunde.get("/v1/notifications").expect(200)).body.devices).toBe(1);
    await tunde.del("/v1/notifications/devices", { endpoint: "https://push.example.com/phone" }).expect(200);
    await withSpace(db.app, ADA, async (tx) => expect((await tx.query("SELECT 1 FROM push_subscriptions WHERE endpoint = 'https://push.example.com/phone'")).rows).toHaveLength(1));
  });
});
