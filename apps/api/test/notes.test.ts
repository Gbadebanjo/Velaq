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
import { NotesController } from "../src/notes/notes.controller.js";
import { NoteService } from "../src/notes/notes.service.js";
import { PERSONAL_DB, SpaceService } from "../src/space/space.service.js";

const ADA = "0192f2b4-7a1e-7a3c-9c1a-3f2b7c9d7e1a";
const TUNDE = "0192f2b4-7a1e-7a3c-9c1a-3f2b7c9d7e1b";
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
});
const ada = as(ADA);
const tunde = as(TUNDE);

beforeAll(async () => {
  db = await testDatabase("personal");
  const ref = await Test.createTestingModule({
    controllers: [NotesController],
    providers: [
      NoteService,
      { provide: PERSONAL_DB, useValue: db.app },
      { provide: SpaceService, useValue: new SpaceService(db.app) },
      { provide: IdentityService, useValue: fakeIdentity },
      { provide: ENTITLEMENT_STORE, useValue: new PgEntitlementStore(db.app) },
      { provide: CapabilityService, useFactory: (s: PgEntitlementStore) => new CapabilityService(s, new Set(["PER-031"])), inject: [ENTITLEMENT_STORE] },
      { provide: APP_GUARD, useClass: AuthGuard },
    ],
  }).compile();
  app = ref.createNestApplication();
  await app.init();
});
afterAll(async () => app?.close());

type N = { id: string; title: string; body: string; items: { id: string; text: string; done: boolean }[]; color: string | null; pinned: boolean; tags: string[]; archived: boolean; deletedAt: string | null };
type L = { notes: N[]; tags: { tag: string; count: number }[]; counts: { notes: number; archived: number; trash: number } };
const list = async (qs = "", who = ada) => (await who.get(`/v1/notes${qs}`).expect(200)).body as L;
const add = async (body: Record<string, unknown>, who = ada) => (await who.post("/v1/notes", body).expect(201)).body as N;
const titles = (l: L) => l.notes.map((n) => n.title || n.body);

describe("Notes", () => {
  it("adds text and checklist notes, tidying what's typed", async () => {
    const n = await add({ title: "  Shopping   list ", body: "\n\nFor Saturday\nat Shoprite  \n\n", tags: ["#Home", "home", " Errands "], color: "yellow" });
    expect(n).toMatchObject({ title: "Shopping list", body: "For Saturday\nat Shoprite", tags: ["home", "errands"], color: "yellow", pinned: false, archived: false });
    const c = await add({ items: [{ id: "a", text: " Rice ", done: false }, { id: "b", text: "   " }, { id: "c", text: "Plantain", done: true }] });
    expect(c.items).toEqual([{ id: "a", text: "Rice", done: false }, { id: "c", text: "Plantain", done: true }]);
  });

  it("refuses empty notes and bad input", async () => {
    const r = await ada.post("/v1/notes", { title: " ", body: "  ", items: [{ id: "x", text: " " }] }).expect(400);
    expect(r.body.fields.body).toBe("Write something first.");
    expect((await ada.post("/v1/notes", { body: "x", color: "red" }).expect(400)).body.fields.color).toBeTruthy();
    expect((await ada.post("/v1/notes", { body: "x", tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }).expect(400)).body.fields.tags).toMatch(/10 tags/);
    expect((await ada.post("/v1/notes", { body: "x".repeat(20001) }).expect(400)).body.fields.body).toMatch(/20,000/);
  });

  it("lists pinned notes first, then the most recently changed, and searches everything", async () => {
    const a = await add({ title: "Ideas for the shop", body: "Sell zobo by the litre" });
    const b = await add({ title: "Gate code", body: "4471 — 50% off on Fridays", tags: ["estate"] });
    await ada.patch(`/v1/notes/${b.id}`, { pinned: true }).expect(200);
    await ada.patch(`/v1/notes/${a.id}`, { body: "Sell zobo and chapman by the litre" }).expect(200);
    const all = await list();
    expect(titles(all).slice(0, 2)).toEqual(["Gate code", "Ideas for the shop"]);
    expect(titles(await list("?q=CHAPMAN"))).toEqual(["Ideas for the shop"]);
    expect((await list("?q=plantain")).notes.map((n) => n.items.map((i) => i.text).join(","))).toEqual(["Rice,Plantain"]);
    expect(titles(await list(`?q=${encodeURIComponent("50%")}`))).toEqual(["Gate code"]);
    expect(titles(await list(`?q=${encodeURIComponent("%")}`))).toEqual(["Gate code"]);
    expect(titles(await list("?tag=estate"))).toEqual(["Gate code"]);
    expect(all.tags).toEqual([{ tag: "errands", count: 1 }, { tag: "estate", count: 1 }, { tag: "home", count: 1 }]);
  });

  it("archives, trashes and brings notes back", async () => {
    const n = await add({ body: "Old wifi password", pinned: true });
    const archived = (await ada.patch(`/v1/notes/${n.id}`, { archived: true }).expect(200)).body as N;
    expect(archived).toMatchObject({ archived: true, pinned: false });
    expect(titles(await list("?view=archived"))).toEqual(["Old wifi password"]);
    expect(titles(await list())).not.toContain("Old wifi password");
    await ada.post(`/v1/notes/${n.id}/trash`, { trashed: true }).expect(201);
    expect(titles(await list("?view=trash"))).toEqual(["Old wifi password"]);
    expect(titles(await list("?view=archived"))).toEqual([]);
    expect((await ada.patch(`/v1/notes/${n.id}`, { body: "new" }).expect(409)).body.message).toMatch(/Trash/);
    await ada.post(`/v1/notes/${n.id}/trash`, { trashed: false }).expect(201);
    expect(titles(await list("?view=archived"))).toEqual(["Old wifi password"]);
    const counts = (await list()).counts;
    expect(counts).toMatchObject({ archived: 1, trash: 0 });
  });

  it("won't let a change leave a note empty", async () => {
    const n = await add({ title: "Temp" });
    expect((await ada.patch(`/v1/notes/${n.id}`, { title: "" }).expect(400)).body.fields.body).toMatch(/can't be empty/);
  });

  it("keeps each person's notes to themselves, and the app can never delete one", async () => {
    const mine = await add({ body: "Ada's secret" });
    expect(titles(await list("", tunde))).toEqual([]);
    await tunde.patch(`/v1/notes/${mine.id}`, { body: "hacked" }).expect(404);
    await tunde.post(`/v1/notes/${mine.id}/trash`, { trashed: true }).expect(404);
    await expect(withSpace(db.app, ADA, (tx) => tx.query("DELETE FROM notes WHERE id = $1", [mine.id]))).rejects.toThrow(/permission denied/);
  });
});
