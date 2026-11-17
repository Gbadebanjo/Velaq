import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { api } from "../../../lib/api";
import { sessionToken } from "../../../lib/session";
import { VAULT_CATEGORIES, VAULT_PATH, type VaultList } from "../../../lib/vault";
import { VaultBoard } from "./VaultBoard";

export const metadata: Metadata = { title: "Document Vault · Velaq" };
export const dynamic = "force-dynamic";

export default async function VaultPage({ searchParams }: { searchParams: Promise<{ category?: string; q?: string }> }) {
  const p = await searchParams;
  const category = VAULT_CATEGORIES.some((c) => c.id === p.category) ? p.category! : "";
  const q = (p.q ?? "").slice(0, 100);
  const token = await sessionToken();
  if (!token) redirect(`/sign-in?next=${VAULT_PATH}`);
  const r = await api<VaultList>("GET", `/v1/vault?${new URLSearchParams({ category, q })}`, { token }).catch(() => null);
  if (r?.status === 401) redirect(`/sign-in?next=${VAULT_PATH}`);
  if (!r || r.status !== 200) {
    return (
      <div className="page">
        <h1 className="page-title">Document Vault</h1>
        <p className="form-error" role="alert">This page couldn't be loaded. Refresh in a moment.</p>
      </div>
    );
  }
  return (
    <div className="page vault-page">
      <VaultBoard data={r.body} category={category} q={q} />
    </div>
  );
}
