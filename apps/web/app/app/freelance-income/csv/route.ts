import { NextResponse } from "next/server";
import { ApiUnreachable, apiFetch } from "../../../../lib/api";
import { RECORDS_PATH } from "../../../../lib/freelance";
import { sessionToken } from "../../../../lib/session";

/** The year's freelance records as a CSV file. */
export async function GET(req: Request) {
  const token = await sessionToken();
  if (!token) return NextResponse.redirect(new URL(`/sign-in?next=${RECORDS_PATH}`, req.url));
  const year = new URL(req.url).searchParams.get("year") ?? "";
  if (!/^20\d\d$/.test(year)) return new NextResponse("Choose a year.", { status: 400 });
  try {
    const r = await apiFetch("GET", `/v1/freelance/records.csv?year=${year}`, { token });
    if (!r.ok) return new NextResponse("The file couldn't be made. Go back and try again.", { status: r.status, headers: { "content-type": "text/plain; charset=utf-8" } });
    return new Response(r.body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": r.headers.get("content-disposition") ?? `attachment; filename="Freelance-income-${year}.csv"`, "cache-control": "private, no-store" } });
  } catch (e) {
    if (e instanceof ApiUnreachable) return new NextResponse("Velaq can't be reached right now. Try again in a moment.", { status: 503 });
    throw e;
  }
}
