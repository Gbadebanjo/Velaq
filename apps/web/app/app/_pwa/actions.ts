"use server";

import { redirect } from "next/navigation";
import { ApiUnreachable, api } from "../../../lib/api";
import { sessionToken } from "../../../lib/session";

export interface ReminderSettings {
  pushDigest: boolean;
  emailDigest: boolean;
  devices: number;
  vapidPublicKey: string;
}
export interface Result<T = unknown> {
  ok?: T;
  message?: string;
}

const ALLOWED = ["/v1/notifications", "/v1/notifications/devices", "/v1/notifications/test"];

/** One request to the reminders API. */
export async function notifyCall<T = ReminderSettings>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<Result<T>> {
  const token = await sessionToken();
  if (!token) redirect("/sign-in?next=/app/account");
  if (!ALLOWED.includes(path)) return { message: "That isn't allowed." };
  try {
    const r = await api<T & { message?: string; fields?: Record<string, string> }>(method, path, { token, body });
    if (r.status === 401) redirect("/sign-in?next=/app/account");
    if (r.status >= 400) return { message: r.body.fields ? Object.values(r.body.fields)[0] : r.body.message ?? "That didn't work. Try again." };
    return { ok: r.body };
  } catch (e) {
    if (e instanceof ApiUnreachable) return { message: "Velaq can't be reached right now. Try again in a moment." };
    throw e;
  }
}
