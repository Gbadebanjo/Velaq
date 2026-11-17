import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { api } from "../../../lib/api";
import { INVOICES_PATH, type InvoiceList, SHOWN, type Settings, dueWords } from "../../../lib/freelance";
import { money } from "../../../lib/money";
import { sessionToken } from "../../../lib/session";
import { NewInvoiceButton } from "./NewInvoiceButton";

export const metadata: Metadata = { title: "Invoices · Velaq" };
export const dynamic = "force-dynamic";

const FILTERS = [
  ["all", "All"],
  ["unpaid", "Unpaid"],
  ["overdue", "Overdue"],
  ["draft", "Drafts"],
  ["paid", "Paid"],
  ["void", "Void"],
] as const;

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ status?: string; client?: string }> }) {
  const p = await searchParams;
  const status = FILTERS.some(([k]) => k === p.status) ? p.status! : "all";
  const clientId = p.client && /^[0-9a-f-]{36}$/.test(p.client) ? p.client : "";
  const token = await sessionToken();
  if (!token) redirect(`/sign-in?next=${INVOICES_PATH}`);
  const [r, s] = await Promise.all([
    api<InvoiceList>("GET", `/v1/invoices?${new URLSearchParams({ status, clientId })}`, { token }).catch(() => null),
    api<Settings>("GET", "/v1/freelance/settings", { token }).catch(() => null),
  ]);
  if (r?.status === 401) redirect(`/sign-in?next=${INVOICES_PATH}`);
  if (!r || r.status !== 200 || !s || s.status !== 200) {
    return (
      <div className="page">
        <h1 className="page-title">Invoices</h1>
        <p className="form-error" role="alert">This page couldn't be loaded. Refresh in a moment.</p>
      </div>
    );
  }
  const d = r.body;
  const href = (k: string) => `${INVOICES_PATH}${k === "all" && !clientId ? "" : `?${new URLSearchParams({ ...(k !== "all" ? { status: k } : {}), ...(clientId ? { client: clientId } : {}) })}`}`;
  const forClient = clientId ? d.invoices[0]?.clientName : null;

  return (
    <div className="page inv-page">
      <header className="inv-head">
        <div>
          <h1 className="page-title">Invoices</h1>
          <p className="muted">{forClient ? <>For {forClient} · <Link href={INVOICES_PATH}>Show all</Link></> : "Bill clients and see who still owes you."}</p>
        </div>
        <div className="inv-head-links">
          <Link className="btn ghost sm" href={`${INVOICES_PATH}/settings`}>Business details</Link>
          <NewInvoiceButton className="btn primary sm inv-new" />
        </div>
      </header>

      {!s.body.saved ? (
        <Link href={`${INVOICES_PATH}/settings`} className="inv-setup">
          <strong>Add your business and bank details</strong>
          <span>They appear on every invoice, so clients know who to pay and how.</span>
        </Link>
      ) : null}

      {d.owed.length ? (
        <section className="inv-owed" aria-label="Owed to you">
          {d.owed.map((o) => (
            <div key={o.currency} className="inv-owed-card">
              <p>Owed to you</p>
              <strong>{money(o.owed, o.currency)}</strong>
              <span>{o.count} unpaid {o.count === 1 ? "invoice" : "invoices"}{Number(o.overdue) > 0 ? <> · <em>{money(o.overdue, o.currency)} overdue</em></> : null}</span>
            </div>
          ))}
        </section>
      ) : null}

      <nav className="notes-chips" aria-label="Filter invoices">
        {FILTERS.map(([k, label]) => (
          <Link key={k} href={href(k)} className={`notes-chip${status === k ? " on" : ""}`} aria-current={status === k ? "page" : undefined}>
            {label}{d.counts[k] ? <span className="notes-chip-n">{d.counts[k]}</span> : null}
          </Link>
        ))}
      </nav>

      {d.invoices.length ? (
        <ul className="inv-list">
          {d.invoices.map((i) => (
            <li key={i.id}>
              <Link href={`${INVOICES_PATH}/${i.id}`} className="inv-row">
                <span className="inv-row-main">
                  <span className="inv-row-client">{i.clientName}</span>
                  <span className="inv-row-meta">{i.number} · {i.status === "draft" ? "Not sent" : dueWords(i, d.today)}</span>
                </span>
                <span className="inv-row-side">
                  <span className="inv-row-amount">{money(i.status === "sent" ? i.balance : i.total, i.currency)}</span>
                  <span className={`inv-pill s-${i.shown}`}>{SHOWN[i.shown]}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="notes-empty">
          <span className="notes-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6Z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>
          </span>
          <p className="notes-empty-head">{status === "all" ? "No invoices yet." : "Nothing here."}</p>
          <p className="muted">{status === "all" ? "Make your first invoice: add the client, what you did and the price. Velaq does the sums and gives you a link to send." : "Choose All to see every invoice."}</p>
          {status === "all" ? <NewInvoiceButton className="btn primary" label="Make an invoice" /> : null}
        </div>
      )}
      <NewInvoiceButton className="fab inv-fab" label="New invoice" portal />
      <span className="fab-room" aria-hidden="true" />
    </div>
  );
}
