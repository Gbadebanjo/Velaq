import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { api } from "../../../../lib/api";
import { type Client, INVOICES_PATH, type Settings } from "../../../../lib/freelance";
import { sessionToken } from "../../../../lib/session";
import { InvoiceEditor } from "../InvoiceEditor";

export const metadata: Metadata = { title: "New invoice · Velaq" };
export const dynamic = "force-dynamic";

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const p = await searchParams;
  const token = await sessionToken();
  if (!token) redirect(`/sign-in?next=${INVOICES_PATH}/new`);
  const [c, s] = await Promise.all([
    api<{ clients: Client[] }>("GET", "/v1/clients", { token }).catch(() => null),
    api<Settings>("GET", "/v1/freelance/settings", { token }).catch(() => null),
  ]);
  if (c?.status === 401) redirect(`/sign-in?next=${INVOICES_PATH}/new`);
  if (!c || c.status !== 200 || !s || s.status !== 200) {
    return (
      <div className="page">
        <h1 className="page-title">New invoice</h1>
        <p className="form-error" role="alert">This page couldn't be loaded. Refresh in a moment.</p>
      </div>
    );
  }
  return (
    <div className="page inv-edit-page">
      <InvoiceEditor clients={c.body.clients.filter((x) => !x.archived)} settings={s.body} invoice={null} clientId={p.client ?? ""} />
    </div>
  );
}
