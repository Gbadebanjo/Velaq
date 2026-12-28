import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import type { Request, Response } from "express";

/**
 * Global error filter. Known HttpExceptions pass through with their chosen status and message.
 * Unknown errors become a plain 500 with no stack trace or internal details; the full error is logged server-side.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly log = new Logger("HttpExceptionFilter");

  catch(err: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const res = http.getResponse<Response>();
    const req = http.getRequest<Request>();
    if (err instanceof HttpException) {
      const status = err.getStatus();
      const body = err.getResponse();
      res.status(status).json(typeof body === "string" ? { message: body } : body);
      return;
    }
    const msg = err instanceof Error ? err.stack ?? err.message : String(err);
    this.log.error(`${req.method} ${req.url} → ${msg}`);
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error: "server_error", message: "Something went wrong. Try again in a moment." });
  }
}
