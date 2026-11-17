import { NextResponse } from "next/server";
import { ApiUnreachable, apiFetch, pdfResponse } from "../../../../lib/api";

/** The client's PDF download, from an invoice link. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return new NextResponse("Not found.", { status: 404 });
  try {
    const r = await apiFetch("GET", `/v1/shared-invoices/${token}/pdf`);
    if (!r.ok) return new NextResponse("This invoice link isn't valid.", { status: r.status, headers: { "content-type": "text/plain; charset=utf-8" } });
    return pdfResponse(r);
  } catch (e) {
    if (e instanceof ApiUnreachable) return new NextResponse("Velaq can't be reached right now. Try again in a moment.", { status: 503 });
    throw e;
  }
}
