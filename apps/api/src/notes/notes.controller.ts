import { Body, Controller, ForbiddenException, Get, HttpException, Inject, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { z } from "zod";
import { CurrentPrincipal, type Principal } from "../auth/index.js";
import { CapabilityService } from "../capability.service.js";
import { parse } from "../identity/identity.controller.js";
import { notePatchSchema, noteSchema, notesQuerySchema } from "./notes.schemas.js";
import { NOTES, NoteError, NoteService } from "./notes.service.js";

const trashSchema = z.object({ trashed: z.boolean() });

/**
 * PER-031 Notes.
 *   GET   /v1/notes?view=notes|archived|trash&q=&tag=
 *   POST  /v1/notes               add a note
 *   PATCH /v1/notes/:id           change it (text, checklist, colour, pin, tags, archive)
 *   POST  /v1/notes/:id/trash     { trashed: true | false }: move to the Trash or bring back
 */
@Controller("v1/notes")
export class NotesController {
  constructor(
    @Inject(NoteService) private readonly notes: NoteService,
    @Inject(CapabilityService) private readonly caps: CapabilityService,
  ) {}

  @Get()
  async list(@CurrentPrincipal() me: Principal, @Query() query: Record<string, string>) {
    return this.notes.list(await this.space(me), parse(notesQuerySchema, query)).catch(toHttp);
  }

  @Post()
  async create(@CurrentPrincipal() me: Principal, @Body() body: unknown) {
    return this.notes.create(await this.space(me), parse(noteSchema, body)).catch(toHttp);
  }

  @Patch(":id")
  async update(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.notes.update(await this.space(me), id, parse(notePatchSchema, body)).catch(toHttp);
  }

  @Post(":id/trash")
  async trash(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.notes.trash(await this.space(me), id, parse(trashSchema, body).trashed).catch(toHttp);
  }

  private async space(me: Principal): Promise<string> {
    if (!me.scopeId) throw new ForbiddenException({ error: "no_space", message: "This session has no Personal space." });
    const cap = await this.caps.check(me.scopeId, NOTES, true);
    if (!cap.usable) throw new ForbiddenException({ error: "feature_off", message: "Notes aren't available on your plan.", denial: cap.denial });
    return me.scopeId;
  }
}

function toHttp(e: unknown): never {
  if (e instanceof NoteError) {
    throw new HttpException(
      e.field ? { error: "invalid_input", message: e.message, fields: { [e.field]: e.message } } : { error: e.status === 404 ? "not_found" : "conflict", message: e.message },
      e.status,
    );
  }
  throw e;
}
