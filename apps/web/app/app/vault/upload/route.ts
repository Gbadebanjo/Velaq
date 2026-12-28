import { NextResponse } from "next/server";
import { ApiUnreachable, apiFetch } from "../../../../lib/api";
import { sessionToken } from "../../../../lib/session";

/**
 * Passes one file to the API. The browser sends the file's bytes with its details in the address;
 * the API checks everything again (type, size, storage allowance).
 */
export async function POST(req: Request) {
  const token = await sessionToken();
  if (!token) return NextResponse.json({ message: "Sign in again to upload." }, { status: 401 });
  const url = new URL(req.url);
  const qs = new URLSearchParams();
  for (const k of ["name", "category", "expiresOn"]) qs.set(k, url.searchParams.get(k) ?? "");
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 4 * 1024 * 1024) return NextResponse.json({ message: "That file is over 4 MB. Use a smaller file, or a lower-quality photo or scan." }, { status: 413 });
  try {
    const data = await req.arrayBuffer();
    const r = await apiFetch("POST", `/v1/vault/files?${qs}`, { token, raw: data });
    const body = await r.text();
    return new NextResponse(body || "{}", { status: r.status, headers: { "content-type": "application/json" } });
  } catch (e) {
    if (e instanceof ApiUnreachable) return NextResponse.json({ message: "Velaq can't be reached right now. Try again in a moment." }, { status: 503 });
    throw e;
  }
}
