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
import { CalendarController } from "../src/calendar/calendar.controller.js";
import { CalendarService, nthOccurrence, occurrences } from "../src/calendar/calendar.service.js";
import { PERSONAL_DB, SpaceService } from "../src/space/space.service.js";

const ADA = "0192f2b4-7a1e-7a3c-9c1a-3f2b7c9d7e2a";
const TUNDE = "0192f2b4-7a1e-7a3c-9c1a-3f2b7c9d7e2b";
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
  del: (p: string) => http().delete(p).set("authorization", `Bearer ${who}`),
});
const ada = as(ADA);
const tunde = as(TUNDE);

beforeAll(async () => {
  db = await testDatabase("personal");
  const ref = await Test.createTestingModule({
    controllers: [CalendarController],
    providers: [
      CalendarService,
      { provide: PERSONAL_DB, useValue: db.app },
      { provide: SpaceService, useValue: new SpaceService(db.app) },
      { provide: IdentityService, useValue: fakeIdentity },
      { provide: ENTITLEMENT_STORE, useValue: new PgEntitlementStore(db.app) },
      { provide: CapabilityService, useFactory: (s: PgEntitlementStore) => new CapabilityService(s, new Set(["PER-032"])), inject: [ENTITLEMENT_STORE] },
      { provide: APP_GUARD, useClass: AuthGuard },
    ],
  }).compile();
  app = ref.createNestApplication();
  await app.init();
});
afterAll(async () => app?.close());

type E = { id: string; key: string; title: string; date: string; endDate: string; startsOn: string; endsOn: string; startTime: string | null; endTime: string | null; repeat: string | null };
type R = { today: string; events: E[]; tasks: { title: string; dueDate: string; done: boolean }[]; goals: { name: string; targetDate: string }[] };
const range = async (from: string, to: string, who = ada) => (await who.get(`/v1/calendar?from=${from}&to=${to}`).expect(200)).body as R;
const add = async (body: Record<string, unknown>, who = ada) => (await who.post("/v1/calendar/events", body).expect(201)).body as E;
const ev = (o: Partial<E> & { startsOn: string }) => ({ id: "x", title: "t", endsOn: o.startsOn, startTime: null, endTime: null, location: "", notes: "", repeat: null, color: null, ...o }) as never;

describe("Repeating events", () => {
  it("keeps month ends and leap days sensible, counting from the first date", () => {
    expect([0, 1, 2, 3].map((k) => nthOccurrence("2027-01-31", "monthly", k))).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
    expect([0, 1, 4].map((k) => nthOccurrence("2028-02-29", "yearly", k))).toEqual(["2028-02-29", "2029-02-28", "2032-02-29"]);
    expect(nthOccurrence("2027-12-30", "weekly", 1)).toBe("2028-01-06");
  });
  it("finds every appearance in a range, including one that started before it", () => {
    const weekly = occurrences(ev({ startsOn: "2027-01-04", repeat: "weekly" as never }), "2027-03-01", "2027-03-31").map((o) => o.date);
    expect(weekly).toEqual(["2027-03-01", "2027-03-08", "2027-03-15", "2027-03-22", "2027-03-29"]);
    const trip = occurrences(ev({ startsOn: "2027-02-27", endsOn: "2027-03-02" }), "2027-03-01", "2027-03-31");
    expect(trip.map((o) => [o.date, o.endDate])).toEqual([["2027-02-27", "2027-03-02"]]);
    const daily = occurrences(ev({ startsOn: "2020-01-01", repeat: "daily" as never }), "2027-03-01", "2027-03-03").map((o) => o.date);
    expect(daily).toEqual(["2027-03-01", "2027-03-02", "2027-03-03"]);
    const yearly = occurrences(ev({ startsOn: "1990-06-12", repeat: "yearly" as never }), "2027-06-01", "2027-06-30").map((o) => o.date);
    expect(yearly).toEqual(["2027-06-12"]);
    expect(occurrences(ev({ startsOn: "2027-04-01", repeat: "daily" as never }), "2027-03-01", "2027-03-31")).toEqual([]);
  });
});

describe("Calendar", () => {
  it("adds events, tidying input, and checks times and dates", async () => {
    const e = await add({ title: "  Dentist  ", startsOn: "2027-03-10", startTime: "09:30", endTime: "10:15", location: " Lekki  Phase 1 " });
    expect(e).toMatchObject({ title: "Dentist", startsOn: "2027-03-10", endsOn: "2027-03-10", startTime: "09:30", endTime: "10:15", location: "Lekki Phase 1" });
    expect((await ada.post("/v1/calendar/events", { title: "x", startsOn: "2027-03-10", endsOn: "2027-03-09" }).expect(400)).body.fields.endsOn).toMatch(/before the start/);
    expect((await ada.post("/v1/calendar/events", { title: "x", startsOn: "2027-03-10", startTime: "09:00" }).expect(400)).body.fields.endTime).toMatch(/both/);
    expect((await ada.post("/v1/calendar/events", { title: "x", startsOn: "2027-03-10", startTime: "11:00", endTime: "10:00" }).expect(400)).body.fields.endTime).toMatch(/end time/);
    expect((await ada.post("/v1/calendar/events", { title: " ", startsOn: "2027-02-30" }).expect(400)).body.fields).toMatchObject({ title: "Give the event a name.", startsOn: "Choose a real date." });
    expect((await ada.post("/v1/calendar/events", { title: "x", startsOn: "2027-03-10", startTime: "25:00", endTime: "26:00" }).expect(400)).body.fields.startTime).toBe("Choose a time.");
    // An overnight event ends on the next day, so its end time can be earlier.
    await add({ title: "Night shift", startsOn: "2027-03-11", endsOn: "2027-03-12", startTime: "22:00", endTime: "06:00" });
  });

  it("shows repeats, tasks due and goal dates in a range, in order", async () => {
    await add({ title: "Rent due", startsOn: "2027-01-31", repeat: "monthly" });
    await add({ title: "Team call", startsOn: "2027-03-01", startTime: "08:00", endTime: "08:30", repeat: "weekly" });
    await withSpace(db.app, ADA, async (tx) => {
      await tx.query("INSERT INTO tasks (id, title, due_date) VALUES (gen_random_uuid(), 'Renew licence', '2027-03-10')");
      await tx.query("INSERT INTO tasks (id, title, due_date, completed_at) VALUES (gen_random_uuid(), 'Pay DSTV', '2027-03-02', now())");
      await tx.query("INSERT INTO money_goals (id, name, target, target_date) VALUES (gen_random_uuid(), 'New laptop', 900000, '2027-03-31')");
    });
    const r = await range("2027-02-01", "2027-03-31");
    expect(r.events.filter((e) => e.title === "Rent due").map((e) => e.date)).toEqual(["2027-02-28", "2027-03-31"]);
    expect(r.events.filter((e) => e.title === "Team call").length).toBe(5);
    const march10 = r.events.filter((e) => e.date === "2027-03-10").map((e) => e.title);
    expect(march10).toEqual(["Dentist"]);
    expect(r.tasks).toEqual([{ id: expect.any(String), title: "Pay DSTV", dueDate: "2027-03-02", priority: 0, done: true }, { id: expect.any(String), title: "Renew licence", dueDate: "2027-03-10", priority: 0, done: false }]);
    expect(r.goals).toEqual([{ id: expect.any(String), name: "New laptop", targetDate: "2027-03-31" }]);
    expect((await ada.get("/v1/calendar?from=2027-01-01&to=2027-06-30").expect(400)).body.fields.to).toMatch(/92 days/);
  });

  it("changes and removes events; moving the start keeps the length", async () => {
    const e = await add({ title: "Conference", startsOn: "2027-05-10", endsOn: "2027-05-12" });
    const moved = (await ada.patch(`/v1/calendar/events/${e.id}`, { startsOn: "2027-05-20" }).expect(200)).body as E;
    expect([moved.startsOn, moved.endsOn]).toEqual(["2027-05-20", "2027-05-22"]);
    expect((await ada.patch(`/v1/calendar/events/${e.id}`, { endsOn: "2027-05-01" }).expect(400)).body.fields.endsOn).toBeTruthy();
    await ada.del(`/v1/calendar/events/${e.id}`).expect(200);
    expect((await range("2027-05-01", "2027-05-31")).events.filter((x) => x.title === "Conference")).toEqual([]);
    await ada.patch(`/v1/calendar/events/${e.id}`, { title: "again" }).expect(404);
  });

  it("keeps each person's calendar to themselves, and the app can never delete an event", async () => {
    const mine = await add({ title: "Ada's appointment", startsOn: "2027-07-01" });
    expect((await range("2027-07-01", "2027-07-31", tunde)).events).toEqual([]);
    await tunde.patch(`/v1/calendar/events/${mine.id}`, { title: "x" }).expect(404);
    await tunde.del(`/v1/calendar/events/${mine.id}`).expect(404);
    await expect(withSpace(db.app, ADA, (tx) => tx.query("DELETE FROM calendar_events WHERE id = $1", [mine.id]))).rejects.toThrow(/permission denied/);
  });
});
