/**
 * Reminders (the first slice of FND-016 Notifications): a short morning summary of the day.
 *
 * Once a day the website's scheduled job calls run(). For each person who turned reminders on, it
 * gathers what needs attention today from the features they use (tasks due, today's events, documents
 * about to expire, invoices due or overdue), and sends it as a phone notification to each of their
 * devices and/or by email. Nothing is sent on a quiet day. last_digest_on makes it at most once a day.
 */
import { Inject, Injectable } from "@nestjs/common";
import { type Queryable, type TxRunner, withSpace } from "@velaq/db";
import { CalendarService } from "../calendar/calendar.service.js";
import { CapabilityService } from "../capability.service.js";
import { IdentityService } from "../identity/identity.service.js";
import { MAILER, type Mailer } from "../identity/mailer.js";
import { uuidv7 } from "../identity/uuid.js";
import { PERSONAL_DB } from "../space/space.service.js";
import { type PushTarget, type VapidKeys, sendPush, vapidKeys } from "./webpush.js";

export const lagosToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
const MAX_DEVICES = 10;

export interface ReminderSettings {
  pushDigest: boolean;
  emailDigest: boolean;
  devices: number;
  vapidPublicKey: string;
}
export interface DigestItem {
  kind: "task" | "event" | "document" | "invoice";
  text: string;
  path: string;
}
export interface Digest {
  title: string;
  items: DigestItem[];
}

export class NotificationError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

const clock = (t: string) => {
  const [h, m] = t.split(":").map(Number) as [number, number];
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};
const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

@Injectable()
export class NotificationService {
  private readonly keys: VapidKeys = vapidKeys();
  private readonly subject = `mailto:${(process.env.EMAIL_FROM ?? "").match(/[^<\s]+@[^>\s]+/)?.[0] ?? "no-reply@velaq.com"}`;

  constructor(
    @Inject(PERSONAL_DB) private readonly db: TxRunner,
    @Inject(CapabilityService) private readonly caps: CapabilityService,
    @Inject(CalendarService) private readonly calendar: CalendarService,
    @Inject(IdentityService) private readonly identity: IdentityService,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}

  // ---- The person's own settings and devices ------------------------------------------------------

  async settings(spaceId: string): Promise<ReminderSettings> {
    return withSpace(this.db, spaceId, async (tx) => {
      const s = (await tx.query<{ push_digest: boolean; email_digest: boolean }>("SELECT push_digest, email_digest FROM notification_settings")).rows[0];
      const n = (await tx.query<{ n: number }>("SELECT count(*)::int AS n FROM push_subscriptions")).rows[0]!.n;
      return { pushDigest: s?.push_digest ?? true, emailDigest: s?.email_digest ?? false, devices: n, vapidPublicKey: this.keys.publicKey };
    });
  }

  async save(spaceId: string, p: { pushDigest?: boolean; emailDigest?: boolean }) {
    await withSpace(this.db, spaceId, async (tx) => {
      await tx.query(
        `INSERT INTO notification_settings (push_digest, email_digest) VALUES (coalesce($1, true), coalesce($2, false))
         ON CONFLICT (space_id) DO UPDATE SET push_digest = coalesce($1, notification_settings.push_digest), email_digest = coalesce($2, notification_settings.email_digest), updated_at = now()`,
        [p.pushDigest ?? null, p.emailDigest ?? null],
      );
    });
    return this.settings(spaceId);
  }

  /** Remembers one device's push subscription. The same device subscribing again replaces its keys. */
  async subscribe(spaceId: string, s: PushTarget & { device: string }) {
    await withSpace(this.db, spaceId, async (tx) => {
      await tx.query("INSERT INTO notification_settings DEFAULT VALUES ON CONFLICT DO NOTHING");
      const mine = await tx.query("SELECT 1 FROM push_subscriptions WHERE endpoint = $1", [s.endpoint]);
      if (!mine.rows.length) {
        const n = (await tx.query<{ n: number }>("SELECT count(*)::int AS n FROM push_subscriptions")).rows[0]!.n;
        // The oldest device makes room, so a new phone always works.
        if (n >= MAX_DEVICES) await tx.query("DELETE FROM push_subscriptions WHERE id = (SELECT id FROM push_subscriptions ORDER BY created_at LIMIT 1)");
      }
      await tx.query(
        `INSERT INTO push_subscriptions (id, endpoint, p256dh, auth, device) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (endpoint) DO UPDATE SET p256dh = $3, auth = $4, device = $5`,
        [uuidv7(), s.endpoint, s.p256dh, s.auth, s.device],
      );
    });
    return this.settings(spaceId);
  }

  async unsubscribe(spaceId: string, endpoint: string) {
    await withSpace(this.db, spaceId, (tx) => tx.query("DELETE FROM push_subscriptions WHERE endpoint = $1", [endpoint]));
    return this.settings(spaceId);
  }

  /** A test notification to every device of this person. */
  async test(spaceId: string) {
    const devices = await withSpace(this.db, spaceId, (tx) => this.devices(tx));
    if (!devices.length) throw new NotificationError(409, "Turn on phone notifications on this device first.");
    const sent = await this.push(spaceId, devices, { title: "Velaq reminders are on", body: "Each morning you'll get a short summary of what needs you today.", url: "/app", tag: "velaq-test" });
    if (!sent) throw new NotificationError(409, "The notification couldn't be delivered. Turn notifications off and on again on this device.");
    return { sent };
  }

  // ---- The morning run ----------------------------------------------------------------------------

  /** What needs attention today, from the features this person uses. Null on a quiet day. */
  async digest(spaceId: string, firstName: string | null, today = lagosToday()): Promise<Digest | null> {
    const on = async (f: string) => (await this.caps.check(spaceId, f, true)).usable;
    const [tasksOn, calOn, vaultOn, invOn] = await Promise.all([on("PER-030"), on("PER-032"), on("PER-002"), on("PER-020")]);
    const items: DigestItem[] = [];

    await withSpace(this.db, spaceId, async (tx) => {
      if (tasksOn) {
        const t = (await tx.query<{ title: string; due_date: string | Date }>(
          "SELECT title, due_date FROM tasks WHERE NOT deleted AND completed_at IS NULL AND due_date <= $1 ORDER BY due_date, priority DESC, created_at LIMIT 200",
          [today],
        )).rows;
        const day = (v: string | Date) => (typeof v === "string" ? v.slice(0, 10) : v.toISOString().slice(0, 10));
        const due = t.filter((x) => day(x.due_date) === today);
        const late = t.length - due.length;
        if (due.length) items.push({ kind: "task", text: due.length === 1 ? `Due today: ${due[0]!.title}` : `${plural(due.length, "task")} due today, starting with ${due[0]!.title}`, path: "/app/tasks" });
        if (late) items.push({ kind: "task", text: `${plural(late, "task")} running late`, path: "/app/tasks" });
      }
      if (vaultOn) {
        const v = (await tx.query<{ name: string; expires_on: string | Date }>(
          "SELECT name, expires_on FROM vault_files WHERE NOT deleted AND expires_on BETWEEN ($1::date - 1) AND ($1::date + 30) ORDER BY expires_on",
          [today],
        )).rows;
        for (const f of v) {
          const d = days(today, typeof f.expires_on === "string" ? f.expires_on.slice(0, 10) : f.expires_on.toISOString().slice(0, 10));
          // Only on the days that matter, so the same document doesn't nag every morning.
          if (![30, 7, 1, 0, -1].includes(d)) continue;
          items.push({ kind: "document", text: d < 0 ? `${f.name} expired yesterday` : d === 0 ? `${f.name} expires today` : d === 1 ? `${f.name} expires tomorrow` : `${f.name} expires in ${d} days`, path: "/app/document-vault" });
        }
      }
      if (invOn) {
        const inv = (await tx.query<{ id: string; number: string; client: string; due_date: string | Date }>(
          `SELECT i.id, i.number, c.name AS client, i.due_date FROM invoices i JOIN clients c ON c.id = i.client_id
            WHERE i.status = 'sent' AND i.due_date <= $1 ORDER BY i.due_date LIMIT 100`,
          [today],
        )).rows;
        for (const i of inv) {
          const late = days(typeof i.due_date === "string" ? i.due_date.slice(0, 10) : i.due_date.toISOString().slice(0, 10), today);
          // Due today, the first day late, then once a week.
          if (late !== 0 && late !== 1 && late % 7 !== 0) continue;
          items.push({ kind: "invoice", text: late === 0 ? `${i.number} for ${i.client} is due today` : `${i.number} for ${i.client} is ${plural(late, "day")} overdue`, path: `/app/invoicing-payment-links/${i.id}` });
        }
      }
    });

    if (calOn) {
      const r = await this.calendar.range(spaceId, today, today);
      const events = r.events.filter((e) => e.date <= today && e.endDate >= today);
      const timed = events.filter((e) => e.startTime && e.date === today);
      const first = timed[0] ?? events[0];
      if (first) {
        const more = events.length - 1;
        items.splice(items.findIndex((i) => i.kind !== "task") === -1 ? items.length : items.findIndex((i) => i.kind !== "task"), 0, {
          kind: "event",
          text: `${first.startTime && first.date === today ? `${clock(first.startTime)}: ` : "Today: "}${first.title}${more ? ` and ${plural(more, "other event")}` : ""}`,
          path: `/app/calendar?day=${today}`,
        });
      }
    }

    if (!items.length) return null;
    return { title: firstName ? `Good morning, ${firstName}` : "Good morning", items };
  }

  /**
   * The morning run: everyone who wants a summary and hasn't had today's. Safe to call more than once;
   * each person is claimed in their own transaction, so two runs never send twice.
   */
  async run(origin: string, today = lagosToday()) {
    const spaces = await this.db.transaction(async (tx) => {
      await tx.query("SELECT set_config('app.digest_run', 'on', true)");
      return (await tx.query<{ space_id: string }>(
        "SELECT space_id FROM notification_settings WHERE (push_digest OR email_digest) AND (last_digest_on IS NULL OR last_digest_on < $1)",
        [today],
      )).rows.map((r) => r.space_id);
    });
    const totals = { people: 0, pushes: 0, emails: 0, quiet: 0 };
    for (const spaceId of spaces) {
      try {
        const claim = await withSpace(this.db, spaceId, async (tx) => {
          const r = await tx.query<{ push_digest: boolean; email_digest: boolean }>(
            "UPDATE notification_settings SET last_digest_on = $1 WHERE last_digest_on IS NULL OR last_digest_on < $1 RETURNING push_digest, email_digest",
            [today],
          );
          return r.rows[0] ? { ...r.rows[0], devices: await this.devices(tx) } : null;
        });
        if (!claim || (!claim.email_digest && !(claim.push_digest && claim.devices.length))) continue;
        const who = await this.identity.accountName(spaceId);
        const d = await this.digest(spaceId, who?.firstName ?? null, today);
        totals.people += 1;
        if (!d) {
          totals.quiet += 1;
          continue;
        }
        if (claim.push_digest && claim.devices.length) {
          totals.pushes += await this.push(spaceId, claim.devices, {
            title: d.title,
            body: d.items.slice(0, 3).map((i) => i.text).join("\n") + (d.items.length > 3 ? `\n+ ${d.items.length - 3} more` : ""),
            url: d.items.length === 1 ? d.items[0]!.path : "/app",
            tag: "velaq-morning",
          });
        }
        if (claim.email_digest && who?.email) {
          await this.mailer.send(this.email(who.email, d, origin, today)).then(
            () => (totals.emails += 1),
            (e: unknown) => console.error(`Morning email not sent: ${e instanceof Error ? e.message : String(e)}`),
          );
        }
      } catch (e) {
        // One person's problem never stops everyone else's reminders.
        console.error(`Morning reminder failed for one person: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    return { today, ...totals };
  }

  // ---- Helpers ------------------------------------------------------------------------------------

  private async devices(tx: Queryable) {
    return (await tx.query<PushTarget>("SELECT endpoint, p256dh, auth FROM push_subscriptions ORDER BY created_at")).rows;
  }

  /** Sends to each device; devices the push service says are gone are forgotten. Returns how many got it. */
  private async push(spaceId: string, devices: PushTarget[], message: { title: string; body: string; url: string; tag: string }) {
    let sent = 0;
    for (const d of devices) {
      const r = await sendPush(d, message, this.keys, this.subject);
      if (r === "sent") sent += 1;
      if (r === "gone") await withSpace(this.db, spaceId, (tx) => tx.query("DELETE FROM push_subscriptions WHERE endpoint = $1", [d.endpoint]));
      if (r === "sent") await withSpace(this.db, spaceId, (tx) => tx.query("UPDATE push_subscriptions SET last_sent_at = now() WHERE endpoint = $1", [d.endpoint]));
    }
    return sent;
  }

  private email(to: string, d: Digest, origin: string, today: string) {
    const date = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${today}T00:00:00Z`));
    const link = (p: string) => `${origin}${p}`;
    const text = `${d.title}. Here's ${date}:\n\n${d.items.map((i) => `• ${i.text}\n  ${link(i.path)}`).join("\n")}\n\nTurn these emails off in Velaq under Account, Reminders: ${link("/app/account")}`;
    const html = `<div style="font-family:Montserrat,Segoe UI,Arial,sans-serif;color:#0A274B;max-width:520px">
<p style="font-size:20px;font-weight:800;margin:0 0 4px">${esc(d.title)}</p>
<p style="color:#5B6B82;margin:0 0 18px">Here's ${esc(date)}.</p>
${d.items.map((i) => `<p style="margin:0 0 10px"><a href="${esc(link(i.path))}" style="display:block;padding:12px 14px;border:1px solid #DDE5F0;border-radius:12px;color:#0A274B;text-decoration:none;font-weight:600">${esc(i.text)}</a></p>`).join("\n")}
<p style="margin:22px 0 0"><a href="${esc(link("/app"))}" style="background:#1265FC;color:#fff;padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:700">Open Velaq</a></p>
<p style="color:#5B6B82;font-size:12px;margin-top:26px">You get this because morning emails are on. <a href="${esc(link("/app/account"))}" style="color:#5B6B82">Turn them off</a>.</p>
</div>`;
    // The subject leads with the first thing that needs attention, e.g. "Your Thursday: Due today: Pay rent (+2 more)".
    const more = d.items.length - 1;
    return { to, subject: `Your ${date.split(" ")[0]}: ${d.items[0]!.text}${more ? ` (+${more} more)` : ""}`, text, html };
  }
}

