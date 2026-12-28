import { NextResponse } from "next/server";
import { ApiUnreachable, apiFetch, pdfResponse } from "../../../../../lib/api";
import { INVOICES_PATH } from "../../../../../lib/freelance";
import { sessionToken } from "../../../../../lib/session";

/** Downloads one of the signed-in person's invoices as a PDF. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = await sessionToken();
  if (!token) return NextResponse.redirect(new URL(`/sign-in?next=${INVOICES_PATH}`, req.url));
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Not found.", { status: 404 });
  try {
    const r = await apiFetch("GET", `/v1/invoices/${id}/pdf`, { token });
    if (r.status === 401) return NextResponse.redirect(new URL(`/sign-in?next=${INVOICES_PATH}`, req.url));
    if (!r.ok) return new NextResponse("The invoice couldn't be made. Go back and try again.", { status: r.status, headers: { "content-type": "text/plain; charset=utf-8" } });
    return pdfResponse(r);
  } catch (e) {
    if (e instanceof ApiUnreachable) return new NextResponse("Velaq can't be reached right now. Try again in a moment.", { status: 503 });
    throw e;
  }
}
