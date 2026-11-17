/**
 * PER-002 Document Vault: a private folder for IDs, certificates, contracts and receipts.
 *
 * The file's type is read from its first bytes, never trusted from the browser. Bytes are encrypted
 * before they are stored. Each person has a storage allowance (50 MB on the free database); removing a
 * document erases its bytes and frees the space.
 */
import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { type Queryable, type TxRunner, withSpace } from "@velaq/db";
import { uuidv7 } from "../identity/uuid.js";
import { PERSONAL_DB } from "../space/space.service.js";
import { KEY_VERSION, open, seal, vaultKey } from "./vault.crypto.js";
import type { FilePatch, UploadInput, VaultCategory } from "./vault.schemas.js";

export const VAULT = "PER-002";
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const ALLOWANCE_BYTES = 50 * 1024 * 1024;
const MAX_FILES = 500;
export const EXPIRY_WARN_DAYS = 60;

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const EXT: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", [DOCX]: "docx" };

/** The type from the file's first bytes, or null when it isn't one Velaq keeps. */
export function sniff(b: Buffer): string | null {
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  // A Word document is a zip whose first entry is [Content_Types].xml or a word/ part.
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) {
    const head = b.subarray(0, Math.min(b.length, 4096)).toString("latin1");
    if (head.includes("word/") || head.includes("[Content_Types].xml")) return DOCX;
  }
  return null;
}

export interface VaultFile {
  id: string;
  name: string;
  category: VaultCategory;
  contentType: string;
  sizeBytes: number;
  expiresOn: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export class VaultError extends Error {
  constructor(
    readonly status: 400 | 404 | 409 | 413 | 415,
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

interface Row {
  id: string;
  name: string;
  category: VaultCategory;
  content_type: string;
  size_bytes: number;
  expires_on: string | Date | null;
  notes: string;
  created_at: Date;
  updated_at: Date;
}
const COLUMNS = "id, name, category, content_type, size_bytes, expires_on, notes, created_at, updated_at";
const file = (r: Row): VaultFile => ({
  id: r.id,
  name: r.name,
  category: r.category,
  contentType: r.content_type,
  sizeBytes: Number(r.size_bytes),
  expiresOn: r.expires_on === null ? null : typeof r.expires_on === "string" ? r.expires_on.slice(0, 10) : r.expires_on.toISOString().slice(0, 10),
  notes: r.notes,
  createdAt: new Date(r.created_at).toISOString(),
  updatedAt: new Date(r.updated_at).toISOString(),
});
const like = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
export const lagosToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

@Injectable()
export class VaultService {
  private readonly key = vaultKey();
  constructor(@Inject(PERSONAL_DB) private readonly db: TxRunner) {}

  async list(spaceId: string, category: VaultCategory | "", q: string) {
    const today = lagosToday();
    return withSpace(this.db, spaceId, async (tx) => {
      const where = ["NOT deleted"];
      const params: unknown[] = [];
      if (category) {
        params.push(category);
        where.push(`category = $${params.length}`);
      }
      if (q) {
        params.push(like(q));
        where.push(`(name ILIKE $${params.length} OR notes ILIKE $${params.length})`);
      }
      const files = (await tx.query<Row>(`SELECT ${COLUMNS} FROM vault_files WHERE ${where.join(" AND ")} ORDER BY created_at DESC LIMIT 500`, params)).rows.map(file);
      const expiring = (await tx.query<Row>(
        `SELECT ${COLUMNS} FROM vault_files WHERE NOT deleted AND expires_on <= ($1::date + $2::int) ORDER BY expires_on LIMIT 20`,
        [today, EXPIRY_WARN_DAYS],
      )).rows.map(file);
      const usage = (await tx.query<{ bytes: string; count: number; by: Record<string, number> | string | null }>(
        `SELECT coalesce(sum(size_bytes), 0)::text AS bytes, count(*)::int AS count,
                (SELECT jsonb_object_agg(category, n) FROM (SELECT category, count(*)::int AS n FROM vault_files WHERE NOT deleted GROUP BY category) c) AS by
           FROM vault_files WHERE NOT deleted`,
      )).rows[0]!;
      const by = typeof usage.by === "string" ? JSON.parse(usage.by) : usage.by ?? {};
      return { today, files, expiring, usage: { bytes: Number(usage.bytes), count: usage.count, allowance: ALLOWANCE_BYTES, maxFileBytes: MAX_FILE_BYTES, byCategory: by }, expiryWarnDays: EXPIRY_WARN_DAYS };
    });
  }

  async upload(spaceId: string, meta: UploadInput, data: Buffer) {
    if (!data.length) throw new VaultError(400, "That file is empty.");
    if (data.length > MAX_FILE_BYTES) throw new VaultError(413, "That file is over 4 MB. Use a smaller file, or a lower-quality photo or scan.");
    const type = sniff(data);
    if (!type) throw new VaultError(415, "Upload a PDF, a photo (JPG, PNG or WebP) or a Word document (.docx).");
    const sha = createHash("sha256").update(data).digest("hex");
    return withSpace(this.db, spaceId, async (tx) => {
      // One upload at a time per person, so two at once can't both slip under the allowance.
      await tx.query("SELECT pg_advisory_xact_lock(hashtext('vault:' || $1))", [spaceId]);
      const u = (await tx.query<{ bytes: string; count: number }>("SELECT coalesce(sum(size_bytes), 0)::text AS bytes, count(*)::int AS count FROM vault_files WHERE NOT deleted")).rows[0]!;
      if (u.count >= MAX_FILES) throw new VaultError(409, `You can keep up to ${MAX_FILES} documents. Remove some you no longer need first.`);
      if (Number(u.bytes) + data.length > ALLOWANCE_BYTES) throw new VaultError(409, `That would take you over your ${ALLOWANCE_BYTES / 1024 / 1024} MB of storage. Remove some documents you no longer need first.`);
      const dup = await tx.query<{ name: string }>("SELECT name FROM vault_files WHERE NOT deleted AND sha256 = $1 LIMIT 1", [sha]);
      if (dup.rows.length) throw new VaultError(409, `You've already added this file, as “${dup.rows[0]!.name}”.`);
      const id = uuidv7();
      const name = withExtension(meta.name, type);
      const r = await tx.query<Row>(
        `INSERT INTO vault_files (id, name, category, content_type, size_bytes, sha256, expires_on, key_version) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${COLUMNS}`,
        [id, name, meta.category, type, data.length, sha, meta.expiresOn, KEY_VERSION],
      );
      await tx.query("INSERT INTO vault_blobs (file_id, data) VALUES ($1, $2)", [id, seal(this.key, id, data)]);
      return file(r.rows[0]!);
    });
  }

  /** The file's details and its bytes, opened. */
  async read(spaceId: string, id: string) {
    return withSpace(this.db, spaceId, async (tx) => {
      const f = await this.one(tx, id);
      const b = await tx.query<{ data: Buffer | Uint8Array }>("SELECT data FROM vault_blobs WHERE file_id = $1", [id]);
      if (!b.rows.length) throw new VaultError(404, "That document's file is missing.");
      return { file: f, data: open(this.key, id, Buffer.from(b.rows[0]!.data)) };
    });
  }

  async update(spaceId: string, id: string, p: FilePatch) {
    return withSpace(this.db, spaceId, async (tx) => {
      const cur = await this.one(tx, id);
      const next = { ...cur, ...p };
      if (p.name) next.name = withExtension(p.name, cur.contentType);
      const r = await tx.query<Row>(
        `UPDATE vault_files SET name = $2, category = $3, expires_on = $4, notes = $5, updated_at = now() WHERE id = $1 RETURNING ${COLUMNS}`,
        [id, next.name, next.category, next.expiresOn, next.notes],
      );
      return file(r.rows[0]!);
    });
  }

  /** Marks the document deleted and erases its bytes. */
  async remove(spaceId: string, id: string) {
    return withSpace(this.db, spaceId, async (tx) => {
      await this.one(tx, id);
      await tx.query("DELETE FROM vault_blobs WHERE file_id = $1", [id]);
      await tx.query("UPDATE vault_files SET deleted = true, updated_at = now() WHERE id = $1", [id]);
    });
  }

  private async one(tx: Queryable, id: string): Promise<VaultFile> {
    const r = await tx.query<Row>(`SELECT ${COLUMNS} FROM vault_files WHERE id = $1 AND NOT deleted`, [id]);
    if (!r.rows.length) throw new VaultError(404, "That document doesn't exist.");
    return file(r.rows[0]!);
  }
}

/** "Passport" + PDF → "Passport.pdf"; a name that already ends in the right extension is kept. */
export function withExtension(name: string, type: string): string {
  const ext = EXT[type] ?? "";
  const lower = name.toLowerCase();
  const same = ext === "jpg" ? /\.(jpe?g)$/.test(lower) : lower.endsWith(`.${ext}`);
  if (!ext || same) return name;
  return `${name.replace(/\.[a-z0-9]{1,5}$/i, "").slice(0, 120 - ext.length - 1)}.${ext}`;
}
