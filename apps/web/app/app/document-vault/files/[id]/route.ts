import { NextResponse } from "next/server";
import { ApiUnreachable, apiFetch } from "../../../../../lib/api";
import { sessionToken } from "../../../../../lib/session";
import { VAULT_PATH } from "../../../../../lib/vault";

/** Shows or downloads one of the signed-in person's documents, passed straight through from the API. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = await sessionToken();
  if (!token) return NextResponse.redirect(new URL(`/sign-in?next=${VAULT_PATH}`, req.url));
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Not found.", { status: 404 });
  const download = new URL(req.url).searchParams.get("download") === "1";
  try {
    const r = await apiFetch("GET", `/v1/vault/files/${id}/content${download ? "?download=1" : ""}`, { token });
    if (r.status === 401) return NextResponse.redirect(new URL(`/sign-in?next=${VAULT_PATH}`, req.url));
    if (!r.ok) return new NextResponse("That document couldn't be opened. Go back and try again.", { status: r.status, headers: { "content-type": "text/plain; charset=utf-8" } });
    const keep = ["content-type", "content-length", "content-disposition", "content-security-policy", "x-content-type-options"];
    const headers = new Headers({ "cache-control": "private, no-store" });
    for (const k of keep) {
      const v = r.headers.get(k);
      if (v) headers.set(k, v);
    }
    return new Response(r.body, { headers });
  } catch (e) {
    if (e instanceof ApiUnreachable) return new NextResponse("Velaq can't be reached right now. Try again in a moment.", { status: 503 });
    throw e;
  }
}
