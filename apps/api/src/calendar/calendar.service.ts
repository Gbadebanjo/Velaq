/**
 * PER-032 Calendar: personal events, plus the dates other features already know about: tasks due and
 * savings goals' target dates. Dates and times are Lagos wall-clock times.
 *
 * A repeating event is stored once. Its occurrences are worked out from the first one each time the
 * calendar is read, so the 31st of a month becomes the last day of shorter months without drifting.
 */
import { Inject, Injectable } from "@nestjs/common";
import { type Queryable, type TxRunner, withSpace } from "@velaq/db";
import { uuidv7 } from "../identity/uuid.js";
import { PERSONAL_DB } from "../space/space.service.js";
import { type EventInput, type EventPatch, checkEvent } from "./calendar.schemas.js";

export const CALENDAR = "PER-032";
const MAX_EVENTS = 3000;

export type EventRepeat = "daily" | "weekly" | "monthly" | "yearly";

export interface CalendarEvent {
  id: string;
  title: string;
  startsOn: string;
  endsOn: string;
  startTime: string | null;
  endTime: string | null;
  location: string;
  notes: string;
  repeat: EventRepeat | null;
  color: string | null;
}
/** One appearance of an event in the calendar: the event itself, or one of its repeats. */
export interface Occurrence extends CalendarEvent {
  key: string;
  date: string;
  endDate: string;
}

export class CalendarError extends Error {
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
const toClock = (v: string | null) => (v === null ? null : v.slice(0, 5));
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
export const addDays = (d: string, n: number) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / 864e5);

/** The k-th occurrence (0 is the first) of an event that started on `start`. */
export function nthOccurrence(start: string, repeat: EventRepeat, k: number): string {
  if (repeat === "daily") return addDays(start, k);
  if (repeat === "weekly") return addDays(start, 7 * k);
  const [y, m, d] = start.split("-").map(Number) as [number, number, number];
  const months = repeat === "monthly" ? k : 12 * k;
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, last));
  return first.toISOString().slice(0, 10);
}

/** Every appearance of the event that overlaps [from, to]. */
export function occurrences(e: CalendarEvent, from: string, to: string): Occurrence[] {
  const span = daysBetween(e.startsOn, e.endsOn);
  const at = (date: string): Occurrence => ({ ...e, key: `${e.id}:${date}`, date, endDate: addDays(date, span) });
  if (!e.repeat) return e.startsOn <= to && e.endsOn >= from ? [at(e.startsOn)] : [];
  const out: Occurrence[] = [];
  // Start a little before the range so an occurrence that began earlier but runs into it is kept.
  const lead = Math.max(0, daysBetween(e.startsOn, from) - span);
  let k = e.repeat === "daily" ? lead : e.repeat === "weekly" ? Math.floor(lead / 7) : e.repeat === "monthly" ? Math.max(0, Math.floor(lead / 31) - 1) : Math.max(0, Math.floor(lead / 366) - 1);
  for (let guard = 0; guard < 500; guard++, k++) {
    const date = nthOccurrence(e.startsOn, e.repeat, k);
    if (date > to) break;
    if (addDays(date, span) >= from) out.push(at(date));
  }
  return out;
}

interface Row {
  id: string;
  title: string;
  starts_on: string | Date;
  ends_on: string | Date;
  start_time: string | null;
  end_time: string | null;
  location: string;
  notes: string;
  repeat: EventRepeat | null;
  color: string | null;
}
const COLUMNS = "id, title, starts_on, ends_on, start_time, end_time, location, notes, repeat, color";
const event = (r: Row): CalendarEvent => ({
  id: r.id,
  title: r.title,
  startsOn: toDay(r.starts_on),
  endsOn: toDay(r.ends_on),
  startTime: toClock(r.start_time),
  endTime: toClock(r.end_time),
  location: r.location,
  notes: r.notes,
  repeat: r.repeat,
  color: r.color,
});

@Injectable()
export class CalendarService {
  constructor(@Inject(PERSONAL_DB) private readonly db: TxRunner) {}

  /** Events (with repeats), tasks due and goal target dates between two dates, inclusive. */
  async range(spaceId: string, from: string, to: string) {
    return withSpace(this.db, spaceId, async (tx) => {
      const rows = (await tx.query<Row>(
        `SELECT ${COLUMNS} FROM calendar_events
          WHERE NOT deleted AND starts_on <= $2 AND (repeat IS NOT NULL OR ends_on >= $1)`,
        [from, to],
      )).rows;
      const events = rows
        .map(event)
        .flatMap((e) => occurrences(e, from, to))
        .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? "").localeCompare(b.startTime ?? "") || a.title.localeCompare(b.title));
      const tasks = (await tx.query<{ id: string; title: string; due_date: string | Date; priority: number; completed_at: Date | null }>(
        `SELECT id, title, due_date, priority, completed_at FROM tasks
          WHERE NOT deleted AND due_date BETWEEN $1 AND $2 ORDER BY due_date, completed_at NULLS FIRST, priority DESC, created_at LIMIT 500`,
        [from, to],
      )).rows.map((t) => ({ id: t.id, title: t.title, dueDate: toDay(t.due_date), priority: t.priority, done: t.completed_at !== null }));
      const goals = (await tx.query<{ id: string; name: string; target_date: string | Date }>(
        `SELECT id, name, target_date FROM money_goals WHERE NOT archived AND target_date BETWEEN $1 AND $2 ORDER BY target_date`,
        [from, to],
      )).rows.map((g) => ({ id: g.id, name: g.name, targetDate: toDay(g.target_date) }));
      return { from, to, today: lagosToday(), events, tasks, goals };
    });
  }

  async create(spaceId: string, e: EventInput) {
    const bad = checkEvent(e);
    if (bad) throw new CalendarError(400, bad[1], bad[0]);
    return withSpace(this.db, spaceId, async (tx) => {
      const n = (await tx.query<{ n: number }>("SELECT count(*)::int AS n FROM calendar_events WHERE NOT deleted")).rows[0]!.n;
      if (n >= MAX_EVENTS) throw new CalendarError(409, `You can keep up to ${MAX_EVENTS.toLocaleString("en-GB")} events. Delete some old ones first.`);
      const r = await tx.query<Row>(
        `INSERT INTO calendar_events (id, title, starts_on, ends_on, start_time, end_time, location, notes, repeat, color)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING ${COLUMNS}`,
        [uuidv7(), e.title, e.startsOn, e.endsOn, e.startTime, e.endTime, e.location, e.notes, e.repeat, e.color],
      );
      return event(r.rows[0]!);
    });
  }

  /** Changes an event. For a repeating event, the change applies to every repeat. */
  async update(spaceId: string, id: string, p: EventPatch) {
    return withSpace(this.db, spaceId, async (tx) => {
      const cur = await this.one(tx, id);
      const next = { ...cur, ...p };
      // Moving the start keeps the event's length unless a new end is given.
      if (p.startsOn && !p.endsOn) next.endsOn = addDays(p.startsOn, daysBetween(cur.startsOn, cur.endsOn));
      const bad = checkEvent(next);
      if (bad) throw new CalendarError(400, bad[1], bad[0]);
      const r = await tx.query<Row>(
        `UPDATE calendar_events SET title = $2, starts_on = $3, ends_on = $4, start_time = $5, end_time = $6, location = $7, notes = $8, repeat = $9, color = $10, updated_at = now()
          WHERE id = $1 RETURNING ${COLUMNS}`,
        [id, next.title, next.startsOn, next.endsOn, next.startTime, next.endTime, next.location, next.notes, next.repeat, next.color],
      );
      return event(r.rows[0]!);
    });
  }

  async remove(spaceId: string, id: string) {
    return withSpace(this.db, spaceId, async (tx) => {
      await this.one(tx, id);
      await tx.query("UPDATE calendar_events SET deleted = true, updated_at = now() WHERE id = $1", [id]);
    });
  }

  private async one(tx: Queryable, id: string) {
    const r = await tx.query<Row>(`SELECT ${COLUMNS} FROM calendar_events WHERE id = $1 AND NOT deleted`, [id]);
    if (!r.rows.length) throw new CalendarError(404, "That event doesn't exist.");
    return event(r.rows[0]!);
  }
}
