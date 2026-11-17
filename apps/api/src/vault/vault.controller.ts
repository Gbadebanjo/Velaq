import { Body, Controller, Delete, ForbiddenException, Get, HttpException, Inject, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from "@nestjs/common";
import type { IncomingMessage, ServerResponse } from "node:http";
import { CurrentPrincipal, type Principal } from "../auth/index.js";
import { CapabilityService } from "../capability.service.js";
import { parse } from "../identity/identity.controller.js";
import { filePatchSchema, listSchema, uploadSchema } from "./vault.schemas.js";
import { MAX_FILE_BYTES, VAULT, VaultError, VaultService } from "./vault.service.js";

/**
 * PER-002 Document Vault.
 *   GET    /v1/vault?category=&q=           documents, what's expiring, storage used
 *   POST   /v1/vault/files?name=&category=&expiresOn=   the file's bytes as the request body
 *   GET    /v1/vault/files/:id/content[?download=1]
 *   PATCH  /v1/vault/files/:id              name, kind, expiry date, notes
 *   DELETE /v1/vault/files/:id              erases the file
 */
@Controller("v1/vault")
export class VaultController {
  constructor(
    @Inject(VaultService) private readonly vault: VaultService,
    @Inject(CapabilityService) private readonly caps: CapabilityService,
  ) {}

  @Get()
  async list(@CurrentPrincipal() me: Principal, @Query() q: Record<string, string>) {
    const p = parse(listSchema, q);
    return this.vault.list(await this.space(me), p.category, p.q).catch(toHttp);
  }

  @Post("files")
  async upload(@CurrentPrincipal() me: Principal, @Query() q: Record<string, string>, @Req() req: IncomingMessage) {
    const space = await this.space(me);
    const meta = parse(uploadSchema, q);
    const data = await readBody(req, MAX_FILE_BYTES).catch(toHttp);
    return this.vault.upload(space, meta, data).catch(toHttp);
  }

  @Get("files/:id/content")
  async content(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Query("download") download: string | undefined, @Res() res: ServerResponse) {
    const { file, data } = await this.vault.read(await this.space(me), id).catch(toHttp);
    const ascii = file.name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
    const headers: Record<string, string> = {
      "content-type": file.contentType,
      "content-length": String(data.length),
      "content-disposition": `${download || file.contentType.includes("word") ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      // Shown on its own, a document can't run page scripts or reach anything else. PDFs skip "sandbox",
      // which would stop the browser's own PDF viewer from opening them.
      "content-security-policy": `default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'${file.contentType === "application/pdf" ? "" : "; sandbox"}`,
    };
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
    res.end(data);
  }

  @Patch("files/:id")
  async update(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.vault.update(await this.space(me), id, parse(filePatchSchema, body)).catch(toHttp);
  }

  @Delete("files/:id")
  async remove(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string) {
    await this.vault.remove(await this.space(me), id).catch(toHttp);
    return { ok: true };
  }

  private async space(me: Principal): Promise<string> {
    if (!me.scopeId) throw new ForbiddenException({ error: "no_space", message: "This session has no Personal space." });
    const cap = await this.caps.check(me.scopeId, VAULT, true);
    if (!cap.usable) throw new ForbiddenException({ error: "feature_off", message: "The Document Vault isn't available on your plan.", denial: cap.denial });
    return me.scopeId;
  }
}

/** Reads the raw request body, stopping as soon as it passes the limit. */
function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers["content-length"] ?? 0);
    if (declared > limit) return reject(new VaultError(413, "That file is over 4 MB. Use a smaller file, or a lower-quality photo or scan."));
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        req.destroy();
        reject(new VaultError(413, "That file is over 4 MB. Use a smaller file, or a lower-quality photo or scan."));
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function toHttp(e: unknown): never {
  if (e instanceof VaultError) {
    throw new HttpException(
      e.field ? { error: "invalid_input", message: e.message, fields: { [e.field]: e.message } } : { error: e.status === 404 ? "not_found" : e.status === 413 ? "too_large" : e.status === 415 ? "unsupported_type" : "conflict", message: e.message },
      e.status,
    );
  }
  throw e;
}
