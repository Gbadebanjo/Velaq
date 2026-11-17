"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ApiUnreachable, api } from "../../../lib/api";
import { CLIENTS_PATH, INVOICES_PATH, RECORDS_PATH } from "../../../lib/freelance";
import { MONEY_PATH } from "../../../lib/money";
import { sessionToken } from "../../../lib/session";

export interface Result<T = unknown> {
  ok?: T;
  message?: string;
  fields?: Record<string, string>;
}
type ApiError = { message?: string; fields?: Record<string, string> };

const ALLOWED = [
  /^\/v1\/freelance\/settings$/,
  /^\/v1\/clients(\/[0-9a-f-]{36})?$/,
  /^\/v1\/invoices(\/[0-9a-f-]{36}(\/(send|void|duplicate|payments))?)?$/,
  /^\/v1\/invoices\/payments\/[0-9a-f-]{36}$/,
];

/** One request to the Freelance API; refreshes Invoices, Clients, Records and Income & Expense. */
export async function freelanceCall<T = unknown>(method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<Result<T>> {
  const token = await sessionToken();
  if (!token) redirect(`/sign-in?next=${INVOICES_PATH}`);
  if (!ALLOWED.some((r) => r.test(path))) return { message: "That isn't allowed." };
  try {
    const r = await api<T & ApiError>(method, path, { token, body });
    if (r.status === 401) redirect(`/sign-in?next=${INVOICES_PATH}`);
    if (r.status >= 400) return { message: r.body.fields ? "Check the highlighted fields." : r.body.message ?? "That didn't work. Try again.", fields: r.body.fields };
    for (const p of [INVOICES_PATH, CLIENTS_PATH, RECORDS_PATH, MONEY_PATH]) revalidatePath(p, "layout");
    return { ok: r.body };
  } catch (e) {
    if (e instanceof ApiUnreachable) return { message: "Velaq can't be reached right now. Try again in a moment." };
    throw e;
  }
}
