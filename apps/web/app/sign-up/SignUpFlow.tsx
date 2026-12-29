"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthLayout } from "../_auth/AuthLayout";
import { SignUpForm } from "../_auth/forms";
import { Ic } from "../_proto/Ic";

const CHOICES = [
  { k: "business", t: "Run my business", d: "Payroll, HR, invoices and more for your team", i: "home", c: "#1263FC" },
  { k: "personal", t: "Manage my own money and work", d: "Velaq Personal, free on your phone", i: "people", c: "#0C7179" },
  { k: "marketplace", t: "Sell on the Marketplace", d: "List your services and find clients as a verified seller", i: "store", c: "#B87500" },
] as const;
const COUNTRIES = [["NG", "Nigeria · NGN"], ["GH", "Ghana · GHS"], ["KE", "Kenya · KES"], ["ZA", "South Africa · ZAR"], ["GB", "United Kingdom · GBP"], ["EU", "Eurozone · EUR"], ["CA", "Canada · CAD"], ["US", "United States · USD"]];

/** Sign-up as designed: choose what to do first, then your details, then the email code. */
export function SignUpFlow() {
  const [step, setStep] = useState(1);
  const [pick, setPick] = useState<string>("personal");
  const [country, setCountry] = useState("NG");
  useEffect(() => {
    try { const c = localStorage.getItem("velaq-country"); if (c) setCountry(c); } catch { /* default */ }
  }, []);
  if (step === 1) {
    return (
      <AuthLayout scene="signup0" steps={[1, 3]} title="Create your Velaq account" intro="What would you like to do first?"
        footer={<>Already have an account? <Link href="/sign-in" className="p-lnk">Sign in</Link></>}>
        {CHOICES.map((o) => (
          <div key={o.k} role="radio" aria-checked={pick === o.k} tabIndex={0} className={`p-wopt${pick === o.k ? " p-on" : ""}`}
            onClick={() => setPick(o.k)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setPick(o.k)}>
            <div className="p-ic" style={{ background: `${o.c}1A`, color: o.c }}><Ic k={o.i} c={o.c} /></div>
            <div><b>{o.t}</b><span>{o.d}</span></div>
          </div>
        ))}
        {pick !== "personal" ? (
          <p className="form-notice" role="status">Velaq {pick === "business" ? "for Business" : "Marketplace"} opens soon. Start with Velaq Personal today; your login will work there too.</p>
        ) : null}
        <button type="button" className="p-wb p-p" style={{ width: "100%", marginTop: 8 }} onClick={() => (pick === "personal" ? setStep(2) : setPick("personal"))}>
          {pick === "personal" ? "Continue" : "Continue with Velaq Personal"}
        </button>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout scene="signup0" steps={[2, 3]} sso title="About you"
      footer={<>By continuing you agree to the Terms and Privacy Policy. Already have an account? <Link href="/sign-in" className="p-lnk">Sign in</Link></>}>
      <div className="field">
        <label htmlFor="su-country">Country you're joining from</label>
        <label className="p-curpick p-fullw" title="Prices shown in your local currency">
          <select id="su-country" value={country} onChange={(e) => { setCountry(e.target.value); try { localStorage.setItem("velaq-country", e.target.value); } catch { /* fine */ } }}>
            {COUNTRIES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </label>
        <p className="field-hint">Prices show in your local currency. Base prices are in US dollars.</p>
      </div>
      <SignUpForm />
      <p className="p-w-mut" style={{ fontSize: 13.5, marginTop: 12 }}><button type="button" className="p-lnk p-btnlink" onClick={() => setStep(1)}>‹ Back</button></p>
    </AuthLayout>
  );
}
