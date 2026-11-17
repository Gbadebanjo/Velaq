"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ApiUnreachable, api } from "../../../lib/api";
import { NOTES_PATH } from "../../../lib/notes";
import { sessionToken } from "../../../lib/session";

export interface Result<T = unknown> {
  ok?: T;
  message?: string;
  fields?: Record<string, string>;
}
type ApiError = { message?: string; fields?: Record<string, string> };

/**
 * Sends one request to the notes API. Autosaves pass refresh=false so the list behind the editor
 * isn't redrawn on every pause in typing; the page refreshes when the editor closes.
 */
export async function noteCall<T = unknown>(method: "POST" | "PATCH", path: string, body?: unknown, refresh = true): Promise<Result<T>> {
  const token = await sessionToken();
  if (!token) redirect(`/sign-in?next=${NOTES_PATH}`);
  if (!/^\/v1\/notes(\/[0-9a-f-]{36}(\/trash)?)?$/.test(path)) return { message: "That isn't allowed." };
  try {
    const r = await api<T & ApiError>(method, path, { token, body });
    if (r.status === 401) redirect(`/sign-in?next=${NOTES_PATH}`);
    if (r.status >= 400) return { message: r.body.fields ? Object.values(r.body.fields)[0] : r.body.message ?? "That didn't work. Try again.", fields: r.body.fields };
    if (refresh) revalidatePath(NOTES_PATH);
    return { ok: r.body };
  } catch (e) {
    if (e instanceof ApiUnreachable) return { message: "Velaq can't be reached right now. Your note is still here; it will save when you try again." };
    throw e;
  }
}
