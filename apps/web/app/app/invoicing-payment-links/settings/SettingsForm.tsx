"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { INVOICES_PATH, type Settings } from "../../../../lib/freelance";
import { CURRENCIES } from "../../../../lib/money";
import { freelanceCall } from "../../_freelance/actions";

/** Who invoices are from, how clients pay, numbering, tax and terms. */
export function SettingsForm({ settings }: { settings: Settings }) {
  const router = useRouter();
  const id = useId();
  const [f, setF] = useState({ ...settings, accountNumber: "", taxOn: settings.taxRate !== null, taxRate: settings.taxRate ?? "7.5", nextNumber: String(settings.nextNumber), dueDays: String(settings.dueDays) });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, start] = useTransition();
  const set = (k: keyof typeof f, v: string | boolean) => { setF((x) => ({ ...x, [k]: v })); setSaved(false); };

  const save = () =>
    start(async () => {
      const r = await freelanceCall<Settings>("PUT", "/v1/freelance/settings", {
        businessName: f.businessName, email: f.email, phone: f.phone, address: f.address,
        bankName: f.bankName, accountName: f.accountName, accountNumber: f.accountNumber, payLink: f.payLink,
        invoicePrefix: f.invoicePrefix, nextNumber: Number(f.nextNumber), dueDays: Number(f.dueDays), currency: f.currency,
        taxName: f.taxName, taxRate: f.taxOn ? f.taxRate : null, terms: f.terms,
      });
      if (r.ok) {
        setErrors({});
        setMessage("");
        setSaved(true);
        setF((x) => ({ ...x, accountNumber: "", payLink: r.ok!.payLink }));
        router.refresh();
        return;
      }
      setErrors(r.fields ?? {});
      setMessage(r.fields ? "Check the highlighted fields." : r.message ?? "");
    });

  const field = (k: keyof typeof f, label: string, o: { hint?: string; placeholder?: string; type?: string; mode?: "email" | "tel" | "numeric" | "url"; area?: boolean } = {}) => (
    <div className="field">
      <label htmlFor={`${id}-${k}`}>{label}</label>
      {o.hint ? <p className="field-hint">{o.hint}</p> : null}
      {o.area ? (
        <textarea id={`${id}-${k}`} rows={3} value={String(f[k] ?? "")} placeholder={o.placeholder} onChange={(e) => set(k, e.target.value)} aria-invalid={errors[k] ? true : undefined} />
      ) : (
        <input id={`${id}-${k}`} type={o.type ?? "text"} inputMode={o.mode} value={String(f[k] ?? "")} placeholder={o.placeholder} onChange={(e) => set(k, e.target.value)} aria-invalid={errors[k] ? true : undefined} />
      )}
      {errors[k] ? <p className="field-error">{errors[k]}</p> : null}
    </div>
  );

  return (
    <form className="inv-editor" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
      <header>
        <Link href={INVOICES_PATH} className="back-link">‹ Invoices</Link>
        <h1 className="page-title">Business details</h1>
        <p className="muted">These appear on your invoices and on the page your clients open.</p>
      </header>

      <section className="panel">
        <h2 className="inv-section-title">Who invoices are from</h2>
        {field("businessName", "Business or trading name", { placeholder: "Leave blank to use your own name" })}
        <div className="field-pair">
          {field("email", "Email (optional)", { type: "email", mode: "email" })}
          {field("phone", "Phone (optional)", { type: "tel", mode: "tel" })}
        </div>
        {field("address", "Address (optional)", { area: true })}
      </section>

      <section className="panel">
        <h2 className="inv-section-title">How clients pay you</h2>
        <div className="field-pair">
          {field("bankName", "Bank", { placeholder: "e.g. GTBank" })}
          {field("accountName", "Account name")}
        </div>
        {field("accountNumber", "Account number", { mode: "numeric", placeholder: settings.accountNumber ? `Saved: ••••${settings.accountNumber.slice(-4)}. Type to change it.` : "10 digits", hint: "Stored encrypted." })}
        {settings.accountNumber ? <button type="button" className="text-btn danger" onClick={() => set("accountNumber", "-")}>{f.accountNumber === "-" ? "Will be removed when you save" : "Remove the saved number"}</button> : null}
        {field("payLink", "Online payment link (optional)", { mode: "url", placeholder: "e.g. paystack.com/pay/yourname", hint: "From your Paystack, Flutterwave or bank app. Clients get a “Pay online” button." })}
      </section>

      <section className="panel">
        <h2 className="inv-section-title">Numbering, tax and terms</h2>
        <div className="field-pair">
          {field("invoicePrefix", "Number prefix", { hint: `Next: ${(f.invoicePrefix || "INV").toUpperCase()}-${String(Number(f.nextNumber) || 1).padStart(4, "0")}` })}
          {field("nextNumber", "Next number", { mode: "numeric" })}
        </div>
        <div className="field-pair">
          <div className="field">
            <label htmlFor={`${id}-currency`}>Usual currency</label>
            <select id={`${id}-currency`} value={f.currency} onChange={(e) => set("currency", e.target.value)}>
              {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          {field("dueDays", "Days to pay", { mode: "numeric" })}
        </div>
        <label className="cal-switch">
          <input type="checkbox" role="switch" checked={f.taxOn} onChange={(e) => set("taxOn", e.target.checked)} />
          <span>Add tax to new invoices</span>
        </label>
        {f.taxOn ? (
          <div className="field-pair">
            {field("taxName", "Tax name")}
            {field("taxRate", "Rate (%)", { mode: "numeric" })}
          </div>
        ) : null}
        {field("terms", "Payment terms (optional)", { area: true, placeholder: "e.g. Payment within 14 days. Thank you!" })}
      </section>

      {message ? <p className="form-error" role="alert">{message}</p> : null}
      <div className="inv-savebar">
        <span className="muted" role="status">{saved ? "Saved." : ""}</span>
        <button type="submit" className="btn primary" disabled={busy}>{busy ? "Saving…" : "Save details"}</button>
      </div>
    </form>
  );
}
