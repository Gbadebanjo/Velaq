import { NextResponse } from "next/server";

/**
 * The morning reminders, started by Vercel's daily schedule (vercel.json). The API on Render's free
 * plan may be asleep, so this wakes it first, then asks it to send. The API only accepts the request
 * with the WEB_API_KEY both sides already share, and sends at most once a day per person, so calling
 * this again does no harm.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  // With CRON_SECRET set in Vercel, only Vercel's scheduler can start it.
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ message: "Not allowed." }, { status: 401 });
  const api = process.env.API_URL ?? "http://localhost:4000";
  const key = process.env.WEB_API_KEY;
  if (!key) return NextResponse.json({ message: "WEB_API_KEY isn't set." }, { status: 500 });

  // Wake the API: up to about 50 seconds.
  const until = Date.now() + 50_000;
  let awake = false;
  while (!awake && Date.now() < until) {
    awake = await fetch(`${api}/health`, { signal: AbortSignal.timeout(15_000), cache: "no-store" }).then((r) => r.ok, () => false);
    if (!awake) await new Promise((r) => setTimeout(r, 3000));
  }
  if (!awake) return NextResponse.json({ message: "The API didn't wake up in time. Tomorrow's run will try again." }, { status: 503 });

  const origin = new URL(req.url).origin;
  const r = await fetch(`${api}/v1/notifications/run-daily`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-velaq-web-key": key },
    body: JSON.stringify({ origin }),
    cache: "no-store",
  }).catch(() => null);
  if (!r) return NextResponse.json({ message: "The API couldn't be reached." }, { status: 503 });
  return NextResponse.json(await r.json().catch(() => ({})), { status: r.status });
}
