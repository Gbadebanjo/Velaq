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
import { VaultController } from "../src/vault/vault.controller.js";
import { VaultService, sniff, withExtension } from "../src/vault/vault.service.js";
import { PERSONAL_DB, SpaceService } from "../src/space/space.service.js";

const ADA = "0192f2b4-7a1e-7a3c-9c1a-3f2b7c9d7e3a";
const TUNDE = "0192f2b4-7a1e-7a3c-9c1a-3f2b7c9d7e3b";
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
  upload: (qs: string, data: Buffer) => http().post(`/v1/vault/files?${qs}`).set("authorization", `Bearer ${who}`).set("content-type", "application/octet-stream").send(data),
});
const ada = as(ADA);
const tunde = as(TUNDE);

beforeAll(async () => {
  db = await testDatabase("personal");
  const ref = await Test.createTestingModule({
    controllers: [VaultController],
    providers: [
      VaultService,
      { provide: PERSONAL_DB, useValue: db.app },
      { provide: SpaceService, useValue: new SpaceService(db.app) },
      { provide: IdentityService, useValue: fakeIdentity },
      { provide: ENTITLEMENT_STORE, useValue: new PgEntitlementStore(db.app) },
      { provide: CapabilityService, useFactory: (s: PgEntitlementStore) => new CapabilityService(s, new Set(["PER-002"])), inject: [ENTITLEMENT_STORE] },
      { provide: APP_GUARD, useClass: AuthGuard },
    ],
  }).compile();
  app = ref.createNestApplication();
  await app.init();
});
afterAll(async () => app?.close());

const pdf = (text: string) => Buffer.from(`%PDF-1.4\n1 0 obj << >> endobj\n% ${text}\n%%EOF\n`, "latin1");
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("rest-of-a-png")]);
type F = { id: string; name: string; category: string; contentType: string; sizeBytes: number; expiresOn: string | null; notes: string };
type L = { today: string; files: F[]; expiring: F[]; usage: { bytes: number; count: number; allowance: number; byCategory: Record<string, number> } };
const list = async (qs = "", who = ada) => (await who.get(`/v1/vault${qs}`).expect(200)).body as L;
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
const inDays = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

describe("File checks", () => {
  it("knows file types by their first bytes, not their names", () => {
    expect(sniff(pdf("x"))).toBe("application/pdf");
    expect(sniff(png)).toBe("image/png");
    expect(sniff(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]))).toBe("image/jpeg");
    expect(sniff(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 ")]))).toBe("image/webp");
    expect(sniff(Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("....[Content_Types].xml...word/document.xml")]))).toMatch(/wordprocessingml/);
    expect(sniff(Buffer.from("<html><script>alert(1)</script>"))).toBeNull();
    expect(sniff(Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("not-a-word-file.exe")]))).toBeNull();
  });
  it("gives names the right extension", () => {
    expect(withExtension("Passport", "application/pdf")).toBe("Passport.pdf");
    expect(withExtension("Receipt.JPEG", "image/jpeg")).toBe("Receipt.JPEG");
    expect(withExtension("scan.png", "application/pdf")).toBe("scan.pdf");
  });
});

describe("Document Vault", () => {
  it("uploads, lists and returns a document exactly, stored encrypted", async () => {
    const r = await ada.upload(`name=${encodeURIComponent("International passport")}&category=id&expiresOn=${inDays(30)}`, pdf("PASSPORT-A12345678")).expect(201);
    const f = r.body as F;
    expect(f).toMatchObject({ name: "International passport.pdf", category: "id", contentType: "application/pdf", expiresOn: inDays(30) });
    const got = await ada.get(`/v1/vault/files/${f.id}/content`).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on("data", (x: Buffer) => c.push(x)); res.on("end", () => cb(null, Buffer.concat(c))); }).expect(200);
    expect(Buffer.compare(got.body as Buffer, pdf("PASSPORT-A12345678"))).toBe(0);
    expect(got.headers["content-type"]).toBe("application/pdf");
    expect(got.headers["content-disposition"]).toMatch(/^inline; filename="International passport.pdf"/);
    expect(got.headers["content-security-policy"]).toMatch(/^default-src 'none'/);
    expect(got.headers["x-content-type-options"]).toBe("nosniff");
    const dl = await ada.get(`/v1/vault/files/${f.id}/content?download=1`).expect(200);
    expect(dl.headers["content-disposition"]).toMatch(/^attachment/);
    const raw = await withSpace(db.app, ADA, (tx) => tx.query<{ data: Buffer }>("SELECT data FROM vault_blobs WHERE file_id = $1", [f.id]));
    expect(Buffer.from(raw.rows[0]!.data).includes(Buffer.from("PASSPORT-A12345678"))).toBe(false);
    const l = await list();
    expect(l.files.map((x) => x.name)).toEqual(["International passport.pdf"]);
    expect(l.expiring.map((x) => x.name)).toEqual(["International passport.pdf"]);
    expect(l.usage).toMatchObject({ count: 1, byCategory: { id: 1 } });
  });

  it("refuses the wrong kind of file, empty files, big files and repeats", async () => {
    expect((await ada.upload("name=page", Buffer.from("<html><script>alert(1)</script></html>")).expect(415)).body.message).toMatch(/PDF, a photo/);
    expect((await ada.upload("name=empty", Buffer.alloc(0)).expect(400)).body.message).toMatch(/empty/);
    const big = Buffer.concat([pdf("x"), Buffer.alloc(4 * 1024 * 1024)]);
    expect((await ada.upload("name=big", big).expect(413)).body.message).toMatch(/over 4 MB/);
    expect((await ada.upload("name=again", pdf("PASSPORT-A12345678")).expect(409)).body.message).toMatch(/already added this file, as “International passport.pdf”/);
    expect((await ada.upload("name=x&category=secret", png).expect(400)).body.fields.category).toBeTruthy();
    expect((await ada.upload("name=%20%20", png).expect(400)).body.fields.name).toBe("Give the document a name.");
  });

  it("keeps to the storage allowance", async () => {
    await withSpace(db.app, ADA, (tx) =>
      tx.query("INSERT INTO vault_files (id, name, content_type, size_bytes, sha256) SELECT gen_random_uuid(), 'filler', 'application/pdf', 4194304, lpad(g::text, 64, 'a') FROM generate_series(1, 12) g"),
    );
    const r = await ada.upload("name=one+more", Buffer.concat([png, Buffer.alloc(9 * 1024 * 1024 - 30)]).subarray(0, 4 * 1024 * 1024));
    expect(r.status).toBe(409);
    expect(r.body.message).toMatch(/over your 50 MB/);
    await withSpace(db.app, ADA, (tx) => tx.query("UPDATE vault_files SET deleted = true WHERE name = 'filler'"));
  });

  it("changes details, searches, filters, and erases on delete", async () => {
    const f = (await ada.upload("name=Tenancy+agreement&category=contract", pdf("lease")).expect(201)).body as F;
    const r = (await ada.patch(`/v1/vault/files/${f.id}`, { name: "Flat lease 2027", notes: "Landlord: Mr Bello", expiresOn: inDays(-3) }).expect(200)).body as F;
    expect(r).toMatchObject({ name: "Flat lease 2027.pdf", notes: "Landlord: Mr Bello", expiresOn: inDays(-3) });
    expect((await list("?q=bello")).files.map((x) => x.name)).toEqual(["Flat lease 2027.pdf"]);
    expect((await list("?category=contract")).files.map((x) => x.name)).toEqual(["Flat lease 2027.pdf"]);
    expect((await list()).expiring.map((x) => x.name)).toEqual(["Flat lease 2027.pdf", "International passport.pdf"]);
    await ada.del(`/v1/vault/files/${f.id}`).expect(200);
    await ada.get(`/v1/vault/files/${f.id}/content`).expect(404);
    const blob = await withSpace(db.app, ADA, (tx) => tx.query("SELECT 1 FROM vault_blobs WHERE file_id = $1", [f.id]));
    expect(blob.rows.length).toBe(0);
    // The same file can be added again once removed.
    await ada.upload("name=Tenancy+agreement", pdf("lease")).expect(201);
  });

  it("keeps each person's documents to themselves", async () => {
    const mine = (await list()).files[0]!;
    expect((await list("", tunde)).files).toEqual([]);
    await tunde.get(`/v1/vault/files/${mine.id}/content`).expect(404);
    await tunde.patch(`/v1/vault/files/${mine.id}`, { name: "x" }).expect(404);
    await tunde.del(`/v1/vault/files/${mine.id}`).expect(404);
    await expect(withSpace(db.app, ADA, (tx) => tx.query("DELETE FROM vault_files WHERE id = $1", [mine.id]))).rejects.toThrow(/permission denied/);
  });
});
