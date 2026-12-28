import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { api } from "../../../../lib/api";
import { type Client, INVOICES_PATH, type Invoice, type Settings } from "../../../../lib/freelance";
import type { MoneySetup } from "../../../../lib/money";
import { sessionToken } from "../../../../lib/session";
import { InvoiceView } from "../InvoiceView";

export const dynamic = "force-dynamic";

/** The invoice number appears in the tab, so flipping between several open invoices is obvious. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return { title: "Invoice · Velaq" };
  const token = await sessionToken();
  if (!token) return { title: "Invoice · Velaq" };
  const r = await api<Invoice>("GET", `/v1/invoices/${id}`, { token }).catch(() => null);
  const n = r?.status === 200 ? r.body.number : null;
  return { title: n ? `Invoice ${n} · Velaq` : "Invoice · Velaq" };
}

const lagosToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const token = await sessionToken();
  if (!token) redirect(`/sign-in?next=${INVOICES_PATH}`);
  const [i, s, c, m] = await Promise.all([
    api<Invoice>("GET", `/v1/invoices/${id}`, { token }).catch(() => null),
    api<Settings>("GET", "/v1/freelance/settings", { token }).catch(() => null),
    api<{ clients: Client[] }>("GET", "/v1/clients", { token }).catch(() => null),
    api<MoneySetup>("GET", "/v1/money/setup", { token }).catch(() => null),
  ]);
  if (i?.status === 401) redirect(`/sign-in?next=${INVOICES_PATH}`);
  if (i?.status === 404) notFound();
  if (!i || i.status !== 200 || !s || s.status !== 200 || !c || c.status !== 200) {
    return (
      <div className="page">
        <h1 className="page-title">Invoice</h1>
        <p className="form-error" role="alert">This page couldn't be loaded. Refresh in a moment.</p>
      </div>
    );
  }
  const client = c.body.clients.find((x) => x.id === i.body.clientId) ?? null;
  const accounts = m?.status === 200 ? m.body.accounts.filter((a) => !a.archived) : [];
  return (
    <div className="page inv-view-page">
      <InvoiceView inv={i.body} settings={s.body} client={client} accounts={accounts} today={lagosToday()} />
    </div>
  );
}
