import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { api } from "../../../lib/api";
import { CLIENTS_PATH, type Client } from "../../../lib/freelance";
import { sessionToken } from "../../../lib/session";
import { ClientBoard } from "./ClientBoard";

export const metadata: Metadata = { title: "Clients · Velaq" };
export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const token = await sessionToken();
  if (!token) redirect(`/sign-in?next=${CLIENTS_PATH}`);
  const r = await api<{ clients: Client[] }>("GET", "/v1/clients", { token }).catch(() => null);
  if (r?.status === 401) redirect(`/sign-in?next=${CLIENTS_PATH}`);
  if (!r || r.status !== 200) {
    return (
      <div className="page">
        <h1 className="page-title">Clients</h1>
        <p className="form-error" role="alert">This page couldn't be loaded. Refresh in a moment.</p>
      </div>
    );
  }
  return (
    <div className="page clients-page">
      <ClientBoard clients={r.body.clients} />
    </div>
  );
}
