import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { api } from "../../../../../lib/api";
import { type Client, INVOICES_PATH, type Invoice, type Settings } from "../../../../../lib/freelance";
import { sessionToken } from "../../../../../lib/session";
import { InvoiceEditor } from "../../InvoiceEditor";

export const metadata: Metadata = { title: "Edit invoice · Velaq" };
export const dynamic = "force-dynamic";

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const token = await sessionToken();
  if (!token) redirect(`/sign-in?next=${INVOICES_PATH}`);
  const [i, c, s] = await Promise.all([
    api<Invoice>("GET", `/v1/invoices/${id}`, { token }).catch(() => null),
    api<{ clients: Client[] }>("GET", "/v1/clients", { token }).catch(() => null),
    api<Settings>("GET", "/v1/freelance/settings", { token }).catch(() => null),
  ]);
  if (i?.status === 401) redirect(`/sign-in?next=${INVOICES_PATH}`);
  if (i?.status === 404) notFound();
  if (!i || i.status !== 200 || !c || c.status !== 200 || !s || s.status !== 200) {
    return (
      <div className="page">
        <h1 className="page-title">Edit invoice</h1>
        <p className="form-error" role="alert">This page couldn't be loaded. Refresh in a moment.</p>
      </div>
    );
  }
  // Paid, void, or with payments: not editable, so back to the invoice.
  if (i.body.status === "paid" || i.body.status === "void" || i.body.payments.length) redirect(`${INVOICES_PATH}/${id}`);
  return (
    <div className="page inv-edit-page">
      <InvoiceEditor clients={c.body.clients.filter((x) => !x.archived || x.id === i.body.clientId)} settings={s.body} invoice={i.body} clientId={i.body.clientId} />
    </div>
  );
}
