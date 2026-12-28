"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { AuthLayout, type Scene } from "../_auth/AuthLayout";
import { Ic } from "../_proto/Ic";
import { COUNTRIES, fmtUsd } from "../../lib/currency";
import { CURRENCIES, type MoneySetup, money } from "../../lib/money";
import { moneyCall } from "../app/income-expense-tracking/actions";

const GOALS = [
  ["money", "Track my spending", "Budgets and expenses", "money"],
  ["bills", "Never miss a bill", "Rent, electricity, data, TV", "bolt"],
  ["save", "Save for something", "Goals with a plan", "grid"],
  ["ajo", "Run an ajo or esusu", "Money Circles", "people"],
  ["hustle", "Invoice my clients", "Hustle plan", "store"],
  ["work", "Find work and gigs", "Marketplace", "book"],
] as const;
const PAYDAY = ["25th of the month", "Last working day", "Every Friday", "It varies"];
const INCOME: [string, number][] = [["Under ₦150k", 120_000], ["₦150k – ₦300k", 220_000], ["₦300k – ₦600k", 450_000], ["₦600k – ₦1.5m", 900_000], ["Over ₦1.5m", 2_000_000]];
const PLANS: [string, number, string][] = [
  ["Free", 0, "Everything you need to run your own money and work."],
  ["Premium", 2, "Deeper insight and a personal AI assistant."],
  ["Hustle", 4, "For freelancers and side businesses. Includes Premium."],
];
const LABELS = ["Goals", "About you", "Budget", "Plan", "Ready"];
/** Share of take-home pay suggested per category, matched on common names. */
const SHARE: [RegExp, number][] = [[/food|grocer/i, 0.13], [/transport|fuel|uber|bus/i, 0.09], [/data|airtime|phone/i, 0.02], [/rent|housing/i, 0.25], [/bill|utilit|electric/i, 0.22], [/sav/i, 0.11], [/fun|entertain|leisure/i, 0.06]];
const round = (n: number) => Math.round(n / 5000) * 5000;
const COUNTRY_CUR: Record<string, string> = { NG: "NGN", GH: "GHS", KE: "KES", ZA: "ZAR", GB: "GBP", EU: "EUR", CA: "CAD", US: "USD" };

/** The welcome flow as designed. Currency and budgets are saved with the money API; the rest guides the home screen. */
export function Welcome({ name, setup, canBudget }: { name: string; setup: MoneySetup | null; canBudget: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [goals, setGoals] = useState<Set<string>>(new Set(["money"]));
  const [payday, setPayday] = useState(PAYDAY[0]!);
  const [income, setIncome] = useState(INCOME[2]!);
  const [cc, setCc] = useState("NG");
  const [plan, setPlan] = useState("Free");
  const [bud, setBud] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  useEffect(() => {
    try { const c = localStorage.getItem("velaq-country"); if (c) setCc(c); } catch { /* default */ }
  }, []);

  const home = setup?.homeCurrency ?? "NGN";
  const cats = (setup?.categories ?? []).filter((c) => c.direction === "out" && !c.archived).slice(0, 6);
  const rows = cats.length ? cats.map((c) => ({ id: c.id, name: c.name })) : ["Food", "Transport", "Data & airtime", "Bills", "Savings", "Fun"].map((n) => ({ id: n, name: n }));
  const amount = (r: { id: string; name: string }) => bud[r.id] ?? round(income[1] * (SHARE.find(([re]) => re.test(r.name))?.[1] ?? 0.05));
  const total = rows.reduce((s, r) => s + amount(r), 0);

  const steps = (
    <div className="p-obsteps">
      {LABELS.map((l, i) => <span key={l} className={i < step ? "p-done" : i === step ? "p-cur" : ""}><i>{i < step ? "✓" : i + 1}</i>{l}</span>)}
    </div>
  );
  const next = () => { setError(""); setStep((s) => Math.min(4, s + 1)); };

  const saveAbout = () => start(async () => {
    const want = COUNTRY_CUR[cc];
    if (setup && want && !setup.homeCurrencyLocked && (CURRENCIES as readonly string[]).includes(want) && want !== setup.homeCurrency) {
      const r = await moneyCall("PUT", "/v1/money/settings", { homeCurrency: want });
      if (r.message) return setError(r.message);
    }
    try { localStorage.setItem("velaq-country", cc); } catch { /* fine */ }
    next();
  });
  const saveBudget = () => start(async () => {
    if (canBudget && cats.length) {
      for (const c of cats) {
        const a = amount(c);
        if (a <= 0) continue;
        const r = await moneyCall("PUT", `/v1/money/budgets/${c.id}`, { amount: String(a), rollover: false });
        if (r.message) return setError(`${c.name}: ${r.message}`);
      }
    }
    next();
  });
  const finish = () => {
    try { localStorage.setItem("velaq.welcome", JSON.stringify({ goals: [...goals], payday, plan })); } catch { /* fine */ }
    router.push("/app");
    router.refresh();
  };

  const scene = `pob${step}` as Scene;
  const err = error ? <p className="form-error" role="alert">{error}</p> : null;

  if (step === 0)
    return (
      <AuthLayout scene={scene} top={steps} title="What should Velaq help you with?" intro="Pick as many as you like. We'll build your home screen around them.">
        <div className="p-goalg">
          {GOALS.map(([k, t, d, i]) => (
            <div key={k} role="checkbox" aria-checked={goals.has(k)} tabIndex={0} className={`p-wopt${goals.has(k) ? " p-on" : ""}`}
              onClick={() => setGoals((g) => { const n = new Set(g); if (n.has(k)) n.delete(k); else n.add(k); return n; })}>
              <div className="p-ic" style={{ background: "var(--p-personal-subtle)", color: "var(--p-personal)" }}><Ic k={i} /></div>
              <div><b>{t}</b><span>{d}</span></div>
            </div>
          ))}
        </div>
        <button type="button" className="p-wb p-p" style={{ width: "100%" }} onClick={next}>Continue</button>
      </AuthLayout>
    );

  if (step === 1)
    return (
      <AuthLayout scene={scene} top={steps} title="A little about your money" intro="This helps us set sensible budgets. You can change it any time.">
        <div className="p-wfld"><label>When do you usually get paid?</label>
          <div className="p-chips">{PAYDAY.map((x) => <span key={x} role="radio" aria-checked={payday === x} tabIndex={0} className={payday === x ? "p-on" : ""} onClick={() => setPayday(x)}>{x}</span>)}</div>
        </div>
        <div className="p-wfld"><label>Monthly take-home (rough)</label>
          <div className="p-chips">{INCOME.map((x) => <span key={x[0]} role="radio" aria-checked={income[0] === x[0]} tabIndex={0} className={income[0] === x[0] ? "p-on" : ""} onClick={() => setIncome(x)}>{x[0]}</span>)}</div>
        </div>
        <div className="p-wfld"><label htmlFor="w-cc">Your currency</label>
          <label className="p-curpick p-fullw">
            <select id="w-cc" value={cc} onChange={(e) => setCc(e.target.value)} disabled={setup?.homeCurrencyLocked}>
              {COUNTRIES.map((c) => <option key={c[0]} value={c[0]}>{c[1]} · {c[2]}</option>)}
            </select>
          </label>
          {setup?.homeCurrencyLocked ? <div className="p-w-mut" style={{ fontSize: 12.5, marginTop: 6 }}>Your home currency is fixed because you've already recorded money.</div> : null}
        </div>
        <div className="p-ob-note">🔒 Only you can see this. Velaq never shares Personal data with an employer.</div>
        {err}
        <button type="button" className="p-wb p-p" style={{ width: "100%" }} onClick={saveAbout} disabled={busy}>{busy ? "Saving…" : "Continue"}</button>
      </AuthLayout>
    );

  if (step === 2)
    return (
      <AuthLayout scene={scene} top={steps} title="Your first monthly budget" intro="Suggested from what you told us. Drag to adjust.">
        {rows.map((r) => (
          <div key={r.id} className="p-bud">
            <div className="p-bud-h"><span>{r.name}</span><b>{money(amount(r), home, { whole: true })}</b></div>
            <input type="range" min={0} max={200000} step={5000} value={amount(r)} aria-label={`${r.name} budget`} onChange={(e) => setBud((b) => ({ ...b, [r.id]: Number(e.target.value) }))} />
          </div>
        ))}
        <div className="p-bud-t"><span>Total planned</span><b>{money(total, home, { whole: true })}</b></div>
        {err}
        <button type="button" className="p-wb p-p" style={{ width: "100%" }} onClick={saveBudget} disabled={busy}>{busy ? "Saving…" : "Save budget"}</button>
        <button type="button" className="p-wb p-g" style={{ width: "100%", marginTop: 6 }} onClick={next}>Skip for now</button>
      </AuthLayout>
    );

  if (step === 3) {
    const rec = goals.has("hustle") ? "Hustle" : goals.has("money") && goals.has("save") ? "Premium" : "Free";
    return (
      <AuthLayout scene={scene} top={steps} title="Choose your plan" intro="Start free. Upgrade, downgrade or cancel any time.">
        {PLANS.map(([n, usd, blurb]) => (
          <div key={n} role="radio" aria-checked={plan === n} tabIndex={0} className={`p-wopt${plan === n ? " p-on" : ""}`} onClick={() => setPlan(n)}>
            <div className="p-ic" style={{ background: "var(--p-primary-subtle)", color: "var(--p-link)", font: "700 13px 'DM Sans'" }}>{n[0]}</div>
            <div style={{ flex: 1 }}><b>{n} {n === rec ? <span className="p-tierb p-Free">Recommended</span> : null}</b><span>{blurb}</span></div>
            <div style={{ textAlign: "right" }}><b style={{ font: "700 18px 'DM Sans'" }}>{fmtUsd(usd, cc)}</b>{usd ? <div className="p-usdh">US${usd.toFixed(2)}</div> : null}</div>
          </div>
        ))}
        {plan !== "Free" ? <p className="form-notice" role="status">Paid plans open soon. You'll start on Free and can upgrade from your account.</p> : null}
        <button type="button" className="p-wb p-p" style={{ width: "100%", marginTop: 6 }} onClick={next}>Continue</button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout scene={scene} top={steps} title={`You're all set, ${name} 🎉`} intro="Here's what's ready on your home screen:">
      {[...goals].map((k) => <div key={k} className="p-ln2">✓ {GOALS.find((g) => g[0] === k)?.[1]}</div>)}
      <div className="p-ln2">✓ Budget of {money(total, home, { whole: true })} · payday {payday.toLowerCase()}</div>
      <div className="p-ln2">✓ Free plan{plan !== "Free" ? ` · ${plan} when upgrades open` : ""}</div>
      <button type="button" className="p-wb p-p" style={{ width: "100%", marginTop: 16 }} onClick={finish}>Open Velaq Personal</button>
      <div className="p-ob-apps"><span><Ic k="phone" s={14} /> Get the mobile app</span><span><Ic k="grid" s={14} /> Use on the web</span></div>
    </AuthLayout>
  );
}
