import type { Metadata } from "next";
import Link from "next/link";
import { api } from "../../../lib/api";
import { callName, currentUser, sessionToken } from "../../../lib/session";
import { PLAN_NAME, getSpace } from "../../../lib/space";
import { signOut } from "../../_auth/actions";
import { Hub } from "../_home/Hub";
import { InstallCard } from "../_pwa/InstallCard";
import { RemindersPanel } from "../_pwa/RemindersPanel";
import { type ReminderSettings } from "../_pwa/actions";

export const metadata: Metadata = { title: "Account · Velaq" };
export const dynamic = "force-dynamic";

/**
 * The Me tab: install Velaq, morning reminders, a quick glance at the account, and the usual
 * Me-tab tiles (AI assistant, plans, security).
 */
export default async function MeHub() {
  const [user, data, token] = await Promise.all([currentUser(), getSpace(), sessionToken()]);
  const planName = PLAN_NAME[data?.space.plan ?? "free"];
  const reminders = token
    ? await api<ReminderSettings>("GET", "/v1/notifications", { token })
        .then((r) => (r.status === 200 ? r.body : null))
        .catch(() => null)
    : null;
  return (
    <div className="p-me">
      <InstallCard />
      {user ? (
        <section className="p-card p-h2c p-me-card">
          <h6>Hi {callName(user)}</h6>
          <div className="p-mut p-sm">{user.email} · {planName} plan</div>
          <div className="p-me-row" style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <Link className="p-wb p-s p-sm" href="/app/account">Account & security</Link>
            <form action={signOut}><button type="submit" className="p-wb p-s p-sm">Sign out</button></form>
          </div>
        </section>
      ) : null}
      <RemindersPanel initial={reminders} />
      <Hub tab={4} />
    </div>
  );
}
