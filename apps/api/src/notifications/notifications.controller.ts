import { Body, Controller, Delete, ForbiddenException, Get, Headers, HttpCode, HttpException, Inject, Post, Put, UnauthorizedException } from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { CurrentPrincipal, Public, type Principal } from "../auth/index.js";
import { parse } from "../identity/identity.controller.js";
import { NotificationError, NotificationService } from "./notifications.service.js";

const b64u = (min: number, max: number) => z.string().regex(/^[A-Za-z0-9_-]+$/, "That device key isn't valid.").min(min).max(max);
const subscriptionSchema = z.object({
  endpoint: z.string().url().max(1000).refine((u) => u.startsWith("https://"), "That push address isn't valid."),
  keys: z.object({ p256dh: b64u(80, 100), auth: b64u(16, 30) }),
  device: z.string().max(200).transform((s) => s.replace(/[^\x20-\x7e]/g, "").slice(0, 120)).default(""),
});
const unsubscribeSchema = z.object({ endpoint: z.string().max(1000) });
const settingsSchema = z.object({ pushDigest: z.boolean().optional(), emailDigest: z.boolean().optional() }).refine((s) => Object.keys(s).length > 0, { message: "Nothing to change." });
const runSchema = z.object({ origin: z.string().url().refine((u) => /^https:\/\/[^/]+$/.test(u) || /^http:\/\/localhost(:\d+)?$/.test(u), "Send the website's https address.") });

/**
 * Reminders.
 *   GET    /v1/notifications                 settings, number of devices, the key browsers subscribe with
 *   PUT    /v1/notifications                 { pushDigest?, emailDigest? }
 *   POST   /v1/notifications/devices         a browser's push subscription
 *   DELETE /v1/notifications/devices         { endpoint }
 *   POST   /v1/notifications/test            a test notification to this person's devices
 *   POST   /v1/notifications/run-daily       the morning run; only the website (with WEB_API_KEY) may call it
 */
@Controller("v1/notifications")
export class NotificationsController {
  constructor(@Inject(NotificationService) private readonly notes: NotificationService) {}

  @Get()
  async settings(@CurrentPrincipal() me: Principal) {
    return this.notes.settings(space(me));
  }

  @Put()
  async save(@CurrentPrincipal() me: Principal, @Body() body: unknown) {
    return this.notes.save(space(me), parse(settingsSchema, body));
  }

  @Post("devices")
  async subscribe(@CurrentPrincipal() me: Principal, @Body() body: unknown) {
    const s = parse(subscriptionSchema, body);
    return this.notes.subscribe(space(me), { endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, device: s.device });
  }

  @Delete("devices")
  async unsubscribe(@CurrentPrincipal() me: Principal, @Body() body: unknown) {
    return this.notes.unsubscribe(space(me), parse(unsubscribeSchema, body).endpoint);
  }

  @Post("test")
  @HttpCode(200)
  async test(@CurrentPrincipal() me: Principal) {
    return this.notes.test(space(me)).catch(toHttp);
  }

  @Public()
  @Post("run-daily")
  @HttpCode(200)
  async run(@Headers("x-velaq-web-key") key: string | undefined, @Body() body: unknown) {
    const expected = process.env.WEB_API_KEY ?? "";
    const ok = expected.length >= 16 && !!key && key.length === expected.length && timingSafeEqual(Buffer.from(key), Buffer.from(expected));
    if (!ok) throw new UnauthorizedException({ error: "unauthorized", message: "Only Velaq's website can start the morning reminders." });
    return this.notes.run(parse(runSchema, body).origin);
  }
}

function space(me: Principal): string {
  if (!me.scopeId) throw new ForbiddenException({ error: "no_space", message: "This session has no Personal space." });
  return me.scopeId;
}

function toHttp(e: unknown): never {
  if (e instanceof NotificationError) throw new HttpException({ error: e.status === 404 ? "not_found" : "conflict", message: e.message }, e.status);
  throw e;
}
