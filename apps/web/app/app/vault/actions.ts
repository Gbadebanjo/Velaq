"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ApiUnreachable, api } from "../../../lib/api";
import { sessionToken } from "../../../lib/session";
import { VAULT_PATH } from "../../../lib/vault";

export interface Result<T = unknown> {
  ok?: T;
  message?: string;
  fields?: Record<string, string>;
}
type ApiError = { message?: string; fields?: Record<string, string> };

/** Changes or removes one document, then refreshes the Vault page. */
export async function vaultCall<T = unknown>(method: "PATCH" | "DELETE", path: string, body?: unknown): Promise<Result<T>> {
  const token = await sessionToken();
  if (!token) redirect(`/sign-in?next=${VAULT_PATH}`);
  if (!/^\/v1\/vault\/files\/[0-9a-f-]{36}$/.test(path)) return { message: "That isn't allowed." };
  try {
    const r = await api<T & ApiError>(method, path, { token, body });
    if (r.status === 401) redirect(`/sign-in?next=${VAULT_PATH}`);
    if (r.status >= 400) return { message: r.body.fields ? "Check the highlighted fields." : r.body.message ?? "That didn't work. Try again.", fields: r.body.fields };
    revalidatePath(VAULT_PATH);
    return { ok: r.body };
  } catch (e) {
    if (e instanceof ApiUnreachable) return { message: "Velaq can't be reached right now. Try again in a moment." };
    throw e;
  }
}

