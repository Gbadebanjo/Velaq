import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { api } from "../../../lib/api";
import { CLIENTS_PATH, INVOICES_PATH, RECORDS_PATH } from "../../../lib/freelance";
import { MONEY_PATH, money } from "../../../lib/money";
import { sessionToken } from "../../../lib/session";

export const metadata: Metadata = { title: "Freelance Income · Velaq" };
export const dynamic = "force-dynamic";

interface Records {
  year: number;
  homeCurrency: string;
  byCurrency: { currency: string; invoiced: string; invoices: number; received: string; outstanding: string }[];
  costs: string;
  profit: string;
  months: { month: string; received: string; costs: string }[];
  clients: { clientId: string; name: string; currency: string; received: string; payments: number }[];
}

const monthShort = (m: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "short" }).format(new Date(`${m}-01T00:00:00Z`));

/** Freelance Income Records (PER-022): one tax year, kept apart from personal money, ready for an accountant. */
export default async function RecordsPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const p = await searchParams;
  const thisYear = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric" }).format(new Date()));
  const year = p.year && /^20\d\d$/.test(p.year) && Number(p.year) <= thisYear ? Number(p.year) : thisYear;
  const token = await sessionToken();
  if (!token) redirect(`/sign-in?next=${RECORDS_PATH}`);
  const r = await api<Records>("GET", `/v1/freelance/records?year=${year}`, { token }).catch(() => null);
  if (r?.status === 401) redirect(`/sign-in?next=${RECORDS_PATH}`);
  if (!r || r.status !== 200) {
    return (
      <div className="page">
        <h1 className="page-title">Freelance Income</h1>
        <p className="form-error" role="alert">This page couldn't be loaded. Refresh in a moment.</p>
      </div>
    );
  }
  const d = r.body;
  const home = d.byCurrency.find((c) => c.currency === d.homeCurrency) ?? { currency: d.homeCurrency, invoiced: "0.00", invoices: 0, received: "0.00", outstanding: "0.00" };
  const others = d.byCurrency.filter((c) => c.currency !== d.homeCurrency);
  const peak = Math.max(1, ...d.months.map((m) => Math.max(Number(m.received), Number(m.costs))));
  const h = (v: string) => `${Math.round((Number(v) / peak) * 100)}%`;
  const empty = !d.byCurrency.some((c) => c.invoices || Number(c.received) > 0) && Number(d.costs) === 0;
  const m = (a: string) => money(a, d.homeCurrency, { whole: true });

  return (
    <div className="page rec-page">
      <header className="inv-head">
        <div>
          <h1 className="page-title">Freelance Income</h1>
          <p className="muted">Your side business, kept apart from personal money.</p>
        </div>
        <nav className="cal-nav" aria-label="Tax year">
          <Link className="icon-btn cal-step" href={`${RECORDS_PATH}?year=${year - 1}`} aria-label={`${year - 1}`}>‹</Link>
          <h2 className="cal-month">{year}</h2>
          {year < thisYear ? <Link className="icon-btn cal-step" href={`${RECORDS_PATH}?year=${year + 1}`} aria-label={`${year + 1}`}>›</Link> : <span className="cal-step blank" aria-hidden="true" />}
        </nav>
      </header>

      <section className="rec-hero" aria-label={`${year} at a glance`}>
        <div className="rec-big">
          <p>Received in {year}</p>
          <strong>{m(home.received)}</strong>
        </div>
        <dl className="rec-stats">
          <div><dt>Business costs</dt><dd>{m(d.costs)}</dd></div>
          <div><dt>Profit</dt><dd className={Number(d.profit) < 0 ? "neg" : ""}>{money(d.profit, d.homeCurrency, { whole: true })}</dd></div>
          <div><dt>Still owed</dt><dd>{m(home.outstanding)}</dd></div>
        </dl>
      </section>
      {others.length ? (
        <p className="rec-other">
          Also in other currencies: {others.map((c) => `${money(c.received, c.currency)} received${Number(c.outstanding) > 0 ? `, ${money(c.outstanding, c.currency)} owed` : ""}`).join("; ")}.
        </p>
      ) : null}

      {empty ? (
        <div className="notes-empty">
          <p className="notes-empty-head">Nothing for {year} yet.</p>
          <p className="muted">
            Payments you record on <Link href={INVOICES_PATH}>invoices</Link> show here. Tick “Business cost” on spending in <Link href={MONEY_PATH}>Income &amp; Expense</Link> to count it against your profit.
          </p>
        </div>
      ) : (
        <>
          <section className="panel" aria-labelledby="rec-months">
            <div className="panel-head">
              <h2 id="rec-months">Month by month</h2>
              <p className="trend-key"><span className="key in" /> Received <span className="key out" /> Costs</p>
            </div>
            <div className="rec-bars" role="img" aria-label={`Received and costs by month in ${year}`}>
              {d.months.map((mo) => (
                <div key={mo.month} className="rec-month" title={`${monthShort(mo.month)}: ${m(mo.received)} received, ${m(mo.costs)} costs`}>
                  <div className="rec-pair">
                    <span className="rec-bar in" style={{ height: h(mo.received) }} />
                    <span className="rec-bar out" style={{ height: h(mo.costs) }} />
                  </div>
                  <span className="rec-label">{monthShort(mo.month)[0]}<span className="long">{monthShort(mo.month).slice(1)}</span></span>
                </div>
              ))}
            </div>
          </section>

          <section className="panel" aria-labelledby="rec-clients">
            <h2 id="rec-clients">By client</h2>
            {d.clients.length ? (
              <ul className="rec-clients">
                {d.clients.map((c) => (
                  <li key={`${c.clientId}:${c.currency}`}>
                    <span>{c.name}<span className="muted small"> · {c.payments} {c.payments === 1 ? "payment" : "payments"}</span></span>
                    <strong>{money(c.received, c.currency, { whole: true })}</strong>
                  </li>
                ))}
              </ul>
            ) : <p className="muted">No payments recorded in {year}. <Link href={CLIENTS_PATH}>See clients</Link></p>}
          </section>
        </>
      )}

      <section className="panel rec-export">
        <div>
          <h2>For your accountant or the tax office</h2>
          <p className="muted small">Every payment received and business cost in {year}, as a spreadsheet file (CSV).</p>
        </div>
        <a className="btn ghost" href={`${RECORDS_PATH}/csv?year=${year}`} download>Download {year}</a>
      </section>
    </div>
  );
}
