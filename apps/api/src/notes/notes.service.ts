/**
 * PER-031 Notes: quick notes with text and/or a checklist, a colour, tags and pinning.
 *
 * Search looks in the title, the text, checklist items and tags. Removing a note moves it to the
 * Trash, where it can be brought back for 30 days; nothing is ever deleted from the database.
 */
import { Inject, Injectable } from "@nestjs/common";
import { type Queryable, type TxRunner, withSpace } from "@velaq/db";
import { uuidv7 } from "../identity/uuid.js";
import { PERSONAL_DB } from "../space/space.service.js";
import type { NoteInput, NotePatch, NotesQuery } from "./notes.schemas.js";

export const NOTES = "PER-031";
const MAX_NOTES = 2000;
export const TRASH_DAYS = 30;

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}
export interface Note {
  id: string;
  title: string;
  body: string;
  items: ChecklistItem[];
  color: string | null;
  pinned: boolean;
  tags: string[];
  archived: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export class NoteError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

interface Row {
  id: string;
  title: string;
  body: string;
  items: ChecklistItem[] | string;
  color: string | null;
  pinned: boolean;
  tags: string[];
  archived: boolean;
  deleted_at: Date | null;
  created_at: Date;
  updated_at: Date;
}
const COLUMNS = "id, title, body, items, color, pinned, tags, archived, deleted_at, created_at, updated_at";
const note = (r: Row): Note => ({
  id: r.id,
  title: r.title,
  body: r.body,
  items: typeof r.items === "string" ? JSON.parse(r.items) : r.items,
  color: r.color,
  pinned: r.pinned,
  tags: r.tags ?? [],
  archived: r.archived,
  deletedAt: r.deleted_at ? new Date(r.deleted_at).toISOString() : null,
  createdAt: new Date(r.created_at).toISOString(),
  updatedAt: new Date(r.updated_at).toISOString(),
});
/** Escapes % and _ so a search for "50%" looks for those characters. */
const like = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

@Injectable()
export class NoteService {
  constructor(@Inject(PERSONAL_DB) private readonly db: TxRunner) {}

  async list(spaceId: string, q: NotesQuery) {
    return withSpace(this.db, spaceId, async (tx) => {
      const where: string[] = [];
      const params: unknown[] = [];
      if (q.view === "trash") {
        params.push(TRASH_DAYS);
        where.push(`deleted_at > now() - make_interval(days => $${params.length})`);
      } else where.push("deleted_at IS NULL", q.view === "archived" ? "archived" : "NOT archived");
      if (q.q) {
        params.push(like(q.q));
        const p = `$${params.length}`;
        where.push(`(title ILIKE ${p} OR body ILIKE ${p} OR items::text ILIKE ${p} OR array_to_string(tags, ' ') ILIKE ${p})`);
      }
      if (q.tag) {
        params.push(q.tag);
        where.push(`$${params.length} = ANY(tags)`);
      }
      const order = q.view === "trash" ? "deleted_at DESC" : "pinned DESC, updated_at DESC";
      const rows = (await tx.query<Row>(`SELECT ${COLUMNS} FROM notes WHERE ${where.join(" AND ")} ORDER BY ${order} LIMIT 500`, params)).rows;
      const tags = (await tx.query<{ tag: string; count: number }>(
        `SELECT tag, count(*)::int AS count FROM notes, unnest(tags) AS tag WHERE deleted_at IS NULL AND NOT archived GROUP BY tag ORDER BY tag`,
      )).rows;
      const counts = (await tx.query<{ notes: number; archived: number; trash: number }>(
        `SELECT count(*) FILTER (WHERE deleted_at IS NULL AND NOT archived)::int AS notes,
                count(*) FILTER (WHERE deleted_at IS NULL AND archived)::int AS archived,
                count(*) FILTER (WHERE deleted_at > now() - make_interval(days => $1))::int AS trash
           FROM notes`,
        [TRASH_DAYS],
      )).rows[0]!;
      return { view: q.view, q: q.q, tag: q.tag, notes: rows.map(note), tags, counts, trashDays: TRASH_DAYS };
    });
  }

  async create(spaceId: string, n: NoteInput) {
    return withSpace(this.db, spaceId, async (tx) => {
      const live = (await tx.query<{ n: number }>("SELECT count(*)::int AS n FROM notes WHERE deleted_at IS NULL")).rows[0]!.n;
      if (live >= MAX_NOTES) throw new NoteError(409, `You can keep up to ${MAX_NOTES.toLocaleString("en-GB")} notes. Move some to the Trash first.`);
      const r = await tx.query<Row>(
        `INSERT INTO notes (id, title, body, items, color, pinned, tags) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7) RETURNING ${COLUMNS}`,
        [uuidv7(), n.title, n.body, JSON.stringify(n.items), n.color, n.pinned, n.tags],
      );
      return note(r.rows[0]!);
    });
  }

  async update(spaceId: string, id: string, p: NotePatch) {
    return withSpace(this.db, spaceId, async (tx) => {
      const cur = await this.one(tx, id);
      if (cur.deletedAt) throw new NoteError(409, "This note is in the Trash. Bring it back to change it.");
      const next = { ...cur, ...p };
      if (!next.title && !next.body && !next.items.length) throw new NoteError(400, "A note can't be empty. Move it to the Trash instead.", "body");
      const r = await tx.query<Row>(
        `UPDATE notes SET title = $2, body = $3, items = $4::jsonb, color = $5, pinned = $6, tags = $7, archived = $8, updated_at = now()
          WHERE id = $1 RETURNING ${COLUMNS}`,
        [id, next.title, next.body, JSON.stringify(next.items), next.color, next.archived ? false : next.pinned, next.tags, next.archived],
      );
      return note(r.rows[0]!);
    });
  }

  /** Moves a note to the Trash, or brings it back. */
  async trash(spaceId: string, id: string, trashed: boolean) {
    return withSpace(this.db, spaceId, async (tx) => {
      const cur = await this.one(tx, id);
      if (!trashed && cur.deletedAt && Date.now() - Date.parse(cur.deletedAt) > TRASH_DAYS * 864e5) throw new NoteError(404, "That note is no longer in the Trash.");
      const r = await tx.query<Row>(
        `UPDATE notes SET deleted_at = ${trashed ? "now()" : "NULL"}, pinned = ${trashed ? "false" : "pinned"}, updated_at = now() WHERE id = $1 RETURNING ${COLUMNS}`,
        [id],
      );
      return note(r.rows[0]!);
    });
  }

  private async one(tx: Queryable, id: string): Promise<Note> {
    const r = await tx.query<Row>(`SELECT ${COLUMNS} FROM notes WHERE id = $1`, [id]);
    if (!r.rows.length) throw new NoteError(404, "That note doesn't exist.");
    return note(r.rows[0]!);
  }
}
