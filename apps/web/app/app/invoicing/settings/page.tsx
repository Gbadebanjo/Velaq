import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { api } from "../../../../lib/api";
import { INVOICES_PATH, type Settings } from "../../../../lib/freelance";
import { sessionToken } from "../../../../lib/session";
import { SettingsForm } from "./SettingsForm";

export const metadata: Metadata = { title: "Business details · Velaq" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const token = await sessionToken();
  if (!token) redirect(`/sign-in?next=${INVOICES_PATH}/settings`);
  const s = await api<Settings>("GET", "/v1/freelance/settings", { token }).catch(() => null);
  if (s?.status === 401) redirect(`/sign-in?next=${INVOICES_PATH}/settings`);
  if (!s || s.status !== 200) {
    return (
      <div className="page">
        <h1 className="page-title">Business details</h1>
        <p className="form-error" role="alert">This page couldn't be loaded. Refresh in a moment.</p>
      </div>
    );
  }
  return (
    <div className="page">
      <SettingsForm settings={s.body} />
    </div>
  );
}
