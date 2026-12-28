import "./env.js";
import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { json, raw, urlencoded } from "express";
import helmet from "helmet";
import { AppModule } from "./app.module.js";
import { HttpExceptionFilter } from "./http-exception.filter.js";

const log = new Logger("bootstrap");

// Loud warning for a missing AUTH_SECRET in development. In production, identity.module.ts throws.
if (!process.env.AUTH_SECRET && process.env.NODE_ENV !== "production") {
  log.warn("AUTH_SECRET is not set — using a hard-coded dev secret. Never ship without AUTH_SECRET.");
}

// Disable Nest's default body parser: we install our own with explicit size limits per content type.
const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
// Behind one proxy on Render, so the client address comes from x-forwarded-for.
app.set("trust proxy", 1);
app.enableShutdownHooks();

// Security headers for API responses. CSP is tight: no content is rendered as HTML by the API.
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } } }));

// CORS: only the configured web origin may call us, with credentials (session cookie carried on the web, Bearer here).
const origins = (process.env.WEB_ORIGIN ?? "http://localhost:3000").split(",").map((o) => o.trim()).filter(Boolean);
app.enableCors({
  origin: origins,
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["authorization", "content-type", "x-velaq-web-key", "x-velaq-client-ip"],
  maxAge: 600,
});

// JSON requests: 256kb is plenty for any Velaq form payload; huge payloads would be a bug or an attack.
app.use(json({ limit: "256kb" }));
app.use(urlencoded({ limit: "256kb", extended: true }));
// Raw bytes (Document Vault uploads). Larger uploads should go through a presigned flow in future.
app.use(raw({ type: "application/octet-stream", limit: "25mb" }));

// Validation: zod via the `parse()` helper in each controller is the source of truth. It gives field-level
// error messages and strips unknown keys more strictly than class-validator would, so there is no
// ValidationPipe here on purpose.

// Last line of defence: unknown errors never leak stack traces to clients.
app.useGlobalFilters(new HttpExceptionFilter());

// Hosts such as Render set PORT; API_PORT is the local default.
const port = Number(process.env.PORT ?? process.env.API_PORT ?? 4000);
await app.listen(port);
log.log(`velaq-api listening on :${port} (CORS: ${origins.join(", ")})`);
