import { Body, Controller, Delete, ForbiddenException, Get, HttpException, Inject, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { CurrentPrincipal, type Principal } from "../auth/index.js";
import { CapabilityService } from "../capability.service.js";
import { parse } from "../identity/identity.controller.js";
import { eventPatchSchema, eventSchema, rangeSchema } from "./calendar.schemas.js";
import { CALENDAR, CalendarError, CalendarService } from "./calendar.service.js";

/**
 * PER-032 Calendar.
 *   GET    /v1/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD   events (with repeats), tasks due, goal dates
 *   POST   /v1/calendar/events
 *   PATCH  /v1/calendar/events/:id                      a repeating event changes every repeat
 *   DELETE /v1/calendar/events/:id
 */
@Controller("v1/calendar")
export class CalendarController {
  constructor(
    @Inject(CalendarService) private readonly calendar: CalendarService,
    @Inject(CapabilityService) private readonly caps: CapabilityService,
  ) {}

  @Get()
  async range(@CurrentPrincipal() me: Principal, @Query() q: Record<string, string>) {
    const r = parse(rangeSchema, q);
    return this.calendar.range(await this.space(me), r.from, r.to).catch(toHttp);
  }

  @Post("events")
  async create(@CurrentPrincipal() me: Principal, @Body() body: unknown) {
    return this.calendar.create(await this.space(me), parse(eventSchema, body)).catch(toHttp);
  }

  @Patch("events/:id")
  async update(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.calendar.update(await this.space(me), id, parse(eventPatchSchema, body)).catch(toHttp);
  }

  @Delete("events/:id")
  async remove(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string) {
    await this.calendar.remove(await this.space(me), id).catch(toHttp);
    return { ok: true };
  }

  private async space(me: Principal): Promise<string> {
    if (!me.scopeId) throw new ForbiddenException({ error: "no_space", message: "This session has no Personal space." });
    const cap = await this.caps.check(me.scopeId, CALENDAR, true);
    if (!cap.usable) throw new ForbiddenException({ error: "feature_off", message: "The calendar isn't available on your plan.", denial: cap.denial });
    return me.scopeId;
  }
}

function toHttp(e: unknown): never {
  if (e instanceof CalendarError) {
    throw new HttpException(
      e.field ? { error: "invalid_input", message: e.message, fields: { [e.field]: e.message } } : { error: e.status === 404 ? "not_found" : "conflict", message: e.message },
      e.status,
    );
  }
  throw e;
}
