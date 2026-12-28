import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { api } from "../../lib/api";
import type { MoneySetup } from "../../lib/money";
import { callName, currentUser, sessionToken } from "../../lib/session";
import { getSpace, personalFeatures } from "../../lib/space";
import { Welcome } from "./Welcome";

export const metadata: Metadata = { title: "Welcome · Velaq" };
export const dynamic = "force-dynamic";

/** First-run set-up after sign-up, as designed: goals, about you, a first budget, plan, ready. */
export default async function WelcomePage() {
  const token = await sessionToken();
  if (!token) redirect("/sign-in?next=/welcome");
  const [user, data] = await Promise.all([currentUser(), getSpace()]);
  if (!user) redirect("/sign-in?next=/welcome");
  const ready = new Set(personalFeatures(data).flatMap((g) => g.features).filter((f) => f.state === "ready").map((f) => f.id));
  const setup = ready.has("PER-010")
    ? await api<MoneySetup>("GET", "/v1/money/setup", { token }).then((r) => (r.status === 200 ? r.body : null)).catch(() => null)
    : null;
  return <Welcome name={callName(user)} setup={setup} canBudget={ready.has("PER-011") && !!setup} />;
}
