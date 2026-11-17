import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, HttpException, Inject, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put, Query, Res } from "@nestjs/common";
import type { ServerResponse } from "node:http";
import { Public } from "../auth/index.js";
import { CurrentPrincipal, type Principal } from "../auth/index.js";
import { CapabilityService } from "../capability.service.js";
import { parse } from "../identity/identity.controller.js";
import { clientPatchSchema, clientSchema, invoiceListSchema, invoiceSchema, paymentSchema, settingsSchema, yearSchema } from "./freelance.schemas.js";
import { CLIENTS, FreelanceError, FreelanceService, INCOME_RECORDS, INVOICING } from "./freelance.service.js";
import { invoiceFileName, renderInvoice } from "./invoice-pdf.js";

/**
 * Freelance & Side Hustle.
 *   GET/PUT  /v1/freelance/settings                 business and bank details, numbering, tax
 *   GET/POST /v1/clients, PATCH /v1/clients/:id      (PER-021)
 *   GET/POST /v1/invoices, GET/PUT/DELETE /v1/invoices/:id, POST .../send | void | duplicate,
 *   POST /v1/invoices/:id/payments, DELETE /v1/invoices/payments/:id, GET /v1/invoices/:id/pdf   (PER-020)
 *   GET /v1/shared-invoices/:token[/pdf]             the client's view, no sign-in
 *   GET /v1/freelance/records?year=, /records.csv    (PER-022)
 */
@Controller()
export class FreelanceController {
  constructor(
    @Inject(FreelanceService) private readonly freelance: FreelanceService,
    @Inject(CapabilityService) private readonly caps: CapabilityService,
  ) {}

  @Get("v1/freelance/settings")
  async settings(@CurrentPrincipal() me: Principal) {
    return this.freelance.settings(await this.space(me, INVOICING));
  }

  @Put("v1/freelance/settings")
  async saveSettings(@CurrentPrincipal() me: Principal, @Body() body: unknown) {
    return this.freelance.saveSettings(await this.space(me, INVOICING), parse(settingsSchema, body)).catch(toHttp);
  }

  @Get("v1/clients")
  async clients(@CurrentPrincipal() me: Principal) {
    return { clients: await this.freelance.clients(await this.space(me, CLIENTS)) };
  }

  @Post("v1/clients")
  async addClient(@CurrentPrincipal() me: Principal, @Body() body: unknown) {
    return this.freelance.addClient(await this.space(me, CLIENTS), parse(clientSchema, body)).catch(toHttp);
  }

  @Patch("v1/clients/:id")
  async updateClient(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.freelance.updateClient(await this.space(me, CLIENTS), id, parse(clientPatchSchema, body)).catch(toHttp);
  }

  @Get("v1/invoices")
  async invoices(@CurrentPrincipal() me: Principal, @Query() q: Record<string, string>) {
    return this.freelance.invoices(await this.space(me, INVOICING), parse(invoiceListSchema, q));
  }

  @Post("v1/invoices")
  async create(@CurrentPrincipal() me: Principal, @Body() body: unknown) {
    return this.freelance.create(await this.space(me, INVOICING), parse(invoiceSchema, body)).catch(toHttp);
  }

  @Get("v1/invoices/:id")
  async invoice(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.freelance.invoice(await this.space(me, INVOICING), id).catch(toHttp);
  }

  @Put("v1/invoices/:id")
  async update(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.freelance.update(await this.space(me, INVOICING), id, parse(invoiceSchema, body)).catch(toHttp);
  }

  @Delete("v1/invoices/:id")
  async remove(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string) {
    await this.freelance.remove(await this.space(me, INVOICING), id).catch(toHttp);
    return { ok: true };
  }

  @Post("v1/invoices/:id/send")
  @HttpCode(200)
  async send(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.freelance.send(await this.space(me, INVOICING), id).catch(toHttp);
  }

  @Post("v1/invoices/:id/void")
  @HttpCode(200)
  async void(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.freelance.void(await this.space(me, INVOICING), id).catch(toHttp);
  }

  @Post("v1/invoices/:id/duplicate")
  async duplicate(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.freelance.duplicate(await this.space(me, INVOICING), id).catch(toHttp);
  }

  @Post("v1/invoices/:id/payments")
  async addPayment(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.freelance.addPayment(await this.space(me, INVOICING), me.accountId, id, parse(paymentSchema, body)).catch(toHttp);
  }

  @Delete("v1/invoices/payments/:id")
  async removePayment(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.freelance.removePayment(await this.space(me, INVOICING), me.accountId, id).catch(toHttp);
  }

  @Get("v1/invoices/:id/pdf")
  async pdf(@CurrentPrincipal() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Res() res: ServerResponse) {
    const space = await this.space(me, INVOICING);
    const [inv, business] = await Promise.all([this.freelance.invoice(space, id).catch(toHttp), this.freelance.settings(space)]);
    sendPdf(res, await renderInvoice(inv, business, me.firstName || me.lastName ? `${me.firstName ?? ""} ${me.lastName ?? ""}`.trim() : ""), invoiceFileName(inv));
  }

  @Public()
  @Get("v1/shared-invoices/:token")
  async shared(@Param("token") token: string) {
    const r = await this.freelance.forToken(token, true);
    if (!r) throw new NotFoundException({ error: "not_found", message: "This invoice link isn't valid." });
    return toPublic(r.invoice, r.business);
  }

  @Public()
  @Get("v1/shared-invoices/:token/pdf")
  async sharedPdf(@Param("token") token: string, @Res() res: ServerResponse) {
    const r = await this.freelance.forToken(token, false);
    if (!r) throw new NotFoundException({ error: "not_found", message: "This invoice link isn't valid." });
    sendPdf(res, await renderInvoice(r.invoice, r.business, ""), invoiceFileName(r.invoice));
  }

  @Get("v1/freelance/records")
  async records(@CurrentPrincipal() me: Principal, @Query() q: Record<string, string>) {
    return this.freelance.records(await this.space(me, INCOME_RECORDS), parse(yearSchema, q).year);
  }

  @Get("v1/freelance/records.csv")
  async recordsCsv(@CurrentPrincipal() me: Principal, @Query() q: Record<string, string>, @Res() res: ServerResponse) {
    const year = parse(yearSchema, q).year;
    const csv = await this.freelance.recordsCsv(await this.space(me, INCOME_RECORDS), year);
    res.setHeader("content-type", "text/csv; charset=utf-8");
    res.setHeader("content-disposition", `attachment; filename="Freelance-income-${year}.csv"`);
    res.setHeader("cache-control", "private, no-store");
    res.end(`﻿${csv}`);
  }

  private async space(me: Principal, feature: string): Promise<string> {
    if (!me.scopeId) throw new ForbiddenException({ error: "no_space", message: "This session has no Personal space." });
    const cap = await this.caps.check(me.scopeId, feature, true);
    if (!cap.usable) throw new ForbiddenException({ error: "feature_off", message: "This isn't available on your plan.", denial: cap.denial });
    return me.scopeId;
  }
}

/** What a client sees: no internal ids, payments as dates and amounts only, and the share token removed. */
function toPublic(inv: Awaited<ReturnType<FreelanceService["invoice"]>>, b: Awaited<ReturnType<FreelanceService["settings"]>>) {
  return {
    invoice: {
      number: inv.number,
      shown: inv.shown === "viewed" ? "sent" : inv.shown,
      status: inv.status,
      clientName: inv.clientName,
      currency: inv.currency,
      issueDate: inv.issueDate,
      dueDate: inv.dueDate,
      items: inv.items.map(({ description, quantity, unitPrice }) => ({ description, quantity, unitPrice })),
      taxName: inv.taxName,
      taxRate: inv.taxRate,
      subtotal: inv.subtotal,
      tax: inv.tax,
      total: inv.total,
      paid: inv.paid,
      balance: inv.balance,
      notes: inv.notes,
    },
    business: {
      name: b.businessName,
      email: b.email,
      phone: b.phone,
      address: b.address,
      bankName: b.bankName,
      accountName: b.accountName,
      accountNumber: b.accountNumber,
      payLink: b.payLink,
      terms: b.terms,
    },
  };
}

function sendPdf(res: ServerResponse, pdf: Buffer, name: string) {
  res.setHeader("content-type", "application/pdf");
  res.setHeader("content-disposition", `attachment; filename="${name}"`);
  res.setHeader("cache-control", "private, no-store");
  res.end(pdf);
}

function toHttp(e: unknown): never {
  if (e instanceof FreelanceError) {
    throw new HttpException(
      e.field ? { error: "invalid_input", message: e.message, fields: { [e.field]: e.message } } : { error: e.status === 404 ? "not_found" : "conflict", message: e.message },
      e.status,
    );
  }
  throw e;
}
