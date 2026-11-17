"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { type Client, INVOICES_PATH, type Invoice, METHODS, SHOWN, type Settings, dueWords, longDate, shareText, shortDate } from "../../../lib/freelance";
import { type Account, money } from "../../../lib/money";
import { InvoicePaper } from "../_freelance/InvoicePaper";
import { freelanceCall } from "../_freelance/actions";

/** Turns a Nigerian number (0803…) or +234… into the digits WhatsApp links expect. */
const waNumber = (phone: string) => {
  const d = phone.replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("0") && d.length === 11) return `234${d.slice(1)}`;
  return d;
};

/** One invoice: its status, what to do next (send, share, record a payment), and the invoice itself. */
export function InvoiceView({ inv, settings, client, accounts, today }: { inv: Invoice; settings: Settings; client: Client | null; accounts: Account[]; today: string }) {
  const router = useRouter();
  const [paying, setPaying] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [confirm, setConfirm] = useState<"void" | "delete" | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, start] = useTransition();
  const m = (a: string) => money(a, inv.currency);
  const editable = (inv.status === "draft" || inv.status === "sent") && !inv.payments.length;

  const act = (fn: () => Promise<{ ok?: unknown; message?: string }>, after?: (ok: unknown) => void) =>
    start(async () => {
      setMessage("");
      const r = await fn();
      if (r.message) return setMessage(r.message);
      after?.(r.ok);
    });

  const send = () => act(() => freelanceCall<Invoice>("POST", `/v1/invoices/${inv.id}/send`), () => setSharing(true));
  const lead =
    inv.status === "draft" ? "Not sent yet. Send it to get a link your client can open, download and pay from."
    : inv.status === "void" ? "This invoice was voided. It stays here so its number is accounted for."
    : inv.status === "paid" ? `Paid in full${inv.payments.length ? ` on ${longDate(inv.payments[inv.payments.length - 1]!.paidOn)}` : ""}.`
    : `${dueWords(inv, today)}.${inv.viewedAt ? ` ${client?.name.split(" ")[0] ?? "Your client"} opened it ${shortDate(inv.viewedAt.slice(0, 10))}.` : inv.sentAt ? " Not opened yet." : ""}`;

  return (
    <>
      <header className="inv-head">
        <div>
          <Link href={INVOICES_PATH} className="back-link">‹ Invoices</Link>
          <h1 className="page-title">{inv.number}</h1>
          <p className="muted">{inv.clientName} · {m(inv.total)}</p>
        </div>
        <span className={`inv-pill big s-${inv.shown}`}>{SHOWN[inv.shown]}</span>
      </header>

      <section className={`inv-next s-${inv.shown}`} aria-label="Next step">
        <p>{lead}</p>
        {inv.status === "sent" && Number(inv.paid) > 0 ? <p className="inv-next-money"><strong>{m(inv.balance)}</strong> still owed of {m(inv.total)}</p> : null}
        <div className="inv-actions">
          {inv.status === "draft" ? <button type="button" className="btn primary" disabled={busy} onClick={send}>Send invoice</button> : null}
          {inv.status === "sent" ? <button type="button" className="btn primary" onClick={() => setPaying(true)}>Record a payment</button> : null}
          {inv.status === "sent" || inv.status === "paid" ? <button type="button" className="btn ghost" disabled={busy} onClick={send}>Share link</button> : null}
          <a className="btn ghost" href={`${INVOICES_PATH}/${inv.id}/pdf`} download>Download PDF</a>
        </div>
        {message ? <p className="form-error" role="alert">{message}</p> : null}
      </section>

      {inv.payments.length ? (
        <section className="panel" aria-labelledby="inv-pay-h">
          <h2 id="inv-pay-h" className="inv-section-title">Payments</h2>
          <ul className="inv-payments">
            {inv.payments.map((p) => (
              <li key={p.id}>
                <span>
                  <strong>{m(p.amount)}</strong>
                  <span className="muted small"> · {longDate(p.paidOn)} · {METHODS.find((x) => x.id === p.method)?.name ?? p.method}{p.transactionId ? " · in Income & Expense" : ""}</span>
                  {p.note ? <span className="inv-pay-note">{p.note}</span> : null}
                </span>
                {removing === p.id ? (
                  <span className="entry-actions confirm">
                    <span>Remove?</span>
                    <button type="button" className="btn danger sm" disabled={busy} onClick={() => act(() => freelanceCall("DELETE", `/v1/invoices/payments/${p.id}`), () => setRemoving(null))}>Remove</button>
                    <button type="button" className="btn ghost sm" onClick={() => setRemoving(null)}>Keep</button>
                  </span>
                ) : (
                  <button type="button" className="text-btn danger" aria-label={`Remove the payment of ${m(p.amount)}`} onClick={() => setRemoving(p.id)}>Remove</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <InvoicePaper
        inv={inv}
        business={{ name: settings.businessName, email: settings.email, phone: settings.phone, address: settings.address, terms: settings.terms }}
      />

      <section className="inv-more" aria-label="More">
        {editable ? <Link className="btn ghost sm" href={`${INVOICES_PATH}/${inv.id}/edit`}>Edit</Link> : null}
        <button type="button" className="btn ghost sm" disabled={busy} onClick={() => act(() => freelanceCall<Invoice>("POST", `/v1/invoices/${inv.id}/duplicate`), (ok) => router.push(`${INVOICES_PATH}/${(ok as Invoice).id}`))}>Duplicate</button>
        {inv.status === "draft" || (inv.status === "sent" && !inv.payments.length) ? (
          confirm ? (
            <span className="entry-actions confirm">
              <span>{confirm === "delete" ? "Delete this draft?" : "Void this invoice?"}</span>
              <button type="button" className="btn danger sm" disabled={busy} onClick={() => confirm === "delete"
                ? act(() => freelanceCall("DELETE", `/v1/invoices/${inv.id}`), () => router.push(INVOICES_PATH))
                : act(() => freelanceCall("POST", `/v1/invoices/${inv.id}/void`), () => setConfirm(null))}>{confirm === "delete" ? "Delete" : "Void"}</button>
              <button type="button" className="btn ghost sm" onClick={() => setConfirm(null)}>Keep</button>
            </span>
          ) : (
            <button type="button" className="text-btn danger" onClick={() => setConfirm(inv.status === "draft" ? "delete" : "void")}>{inv.status === "draft" ? "Delete draft" : "Void invoice"}</button>
          )
        ) : null}
      </section>

      {paying ? <PaymentDialog inv={inv} accounts={accounts} today={today} onClose={() => setPaying(false)} /> : null}
      {sharing && inv.shareToken ? <ShareDialog inv={inv} settings={settings} client={client} onClose={() => setSharing(false)} /> : null}
    </>
  );
}

function useModal() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    document.documentElement.classList.add("modal-open");
    return () => document.documentElement.classList.remove("modal-open");
  }, []);
  return ref;
}

function ShareDialog({ inv, settings, client, onClose }: { inv: Invoice; settings: Settings; client: Client | null; onClose: () => void }) {
  const dialog = useModal();
  const id = useId();
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const url = typeof window === "undefined" ? "" : `${window.location.origin}/i/${inv.shareToken}`;
  const amount = money(inv.balance === "0.00" ? inv.total : inv.balance, inv.currency);
  const text = shareText(inv, settings.businessName, url, amount);
  const wa = waNumber(client?.phone ?? "");
  useEffect(() => setCanShare(typeof navigator !== "undefined" && "share" in navigator), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      (document.getElementById(`${id}-url`) as HTMLInputElement | null)?.select();
    }
  };

  return (
    <dialog ref={dialog} className="cv-modal entry-modal" aria-labelledby={`${id}-h`} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cv-modal-box entry-box">
        <header className="cv-modal-head">
          <h2 id={`${id}-h`}>Send {inv.number}</h2>
          <button type="button" className="icon-btn cv-modal-close" aria-label="Close" onClick={onClose}>✕</button>
        </header>
        <div className="entry-body">
          <p className="muted">Your client opens this link to see the invoice, download it, and pay{settings.payLink ? " online or" : ""} by transfer. No sign-in needed.</p>
          <div className="share-url">
            <label htmlFor={`${id}-url`} className="sr-only">Invoice link</label>
            <input id={`${id}-url`} readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="btn ghost sm" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
          </div>
          <div className="share-ways">
            <a className="share-way wa" href={`https://wa.me/${wa}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener">
              <span className="share-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3Z" /><path d="M8.5 8.5c.3 2.8 3.2 5.7 6 6l1.2-1.4-1.9-.9-.8.9c-1-.5-2-1.5-2.5-2.5l.9-.8-.9-1.9Z" /></svg>
              </span>
              <span>WhatsApp{client?.phone ? ` ${client.name.split(" ")[0]}` : ""}</span>
            </a>
            {client?.email ? (
              <a className="share-way mail" href={`mailto:${client.email}?subject=${encodeURIComponent(`Invoice ${inv.number}${settings.businessName ? ` from ${settings.businessName}` : ""}`)}&body=${encodeURIComponent(text)}`}>
                <span className="share-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg></span>
                <span>Email {client.name.split(" ")[0]}</span>
              </a>
            ) : null}
            {canShare ? (
              <button type="button" className="share-way more" onClick={() => navigator.share({ title: `Invoice ${inv.number}`, text, url }).catch(() => undefined)}>
                <span className="share-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" /></svg></span>
                <span>More apps</span>
              </button>
            ) : null}
          </div>
        </div>
        <footer className="cv-modal-foot entry-foot">
          <a className="text-btn" href={url} target="_blank" rel="noopener">See what your client sees</a>
          <button type="button" className="btn primary" onClick={onClose}>Done</button>
        </footer>
      </div>
    </dialog>
  );
}

function PaymentDialog({ inv, accounts, today, onClose }: { inv: Invoice; accounts: Account[]; today: string; onClose: () => void }) {
  const dialog = useModal();
  const id = useId();
  const usable = accounts.filter((a) => a.currency === inv.currency);
  const [f, setF] = useState({ paidOn: today, amount: inv.balance, method: "transfer", note: "", record: usable.length > 0, accountId: usable[0]?.id ?? "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, start] = useTransition();
  useEffect(() => document.getElementById(`${id}-amount`)?.focus(), [id]);
  const save = () =>
    start(async () => {
      const r = await freelanceCall("POST", `/v1/invoices/${inv.id}/payments`, { paidOn: f.paidOn, amount: f.amount, method: f.method, note: f.note, accountId: f.record ? f.accountId || null : null });
      if (r.ok) return onClose();
      setErrors(r.fields ?? {});
      setMessage(r.fields ? "" : r.message ?? "");
    });
  return (
    <dialog ref={dialog} className="cv-modal entry-modal" aria-labelledby={`${id}-h`} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="cv-modal-box entry-box" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        <header className="cv-modal-head">
          <h2 id={`${id}-h`}>Record a payment</h2>
          <button type="button" className="icon-btn cv-modal-close" aria-label="Close" onClick={onClose}>✕</button>
        </header>
        <div className="entry-body">
          <p className="muted">{money(inv.balance, inv.currency)} still owed on {inv.number}.</p>
          <div className="field-pair">
            <div className="field">
              <label htmlFor={`${id}-amount`}>Amount received</label>
              <input id={`${id}-amount`} inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} aria-invalid={errors.amount ? true : undefined} />
              {errors.amount ? <p className="field-error">{errors.amount}</p> : null}
            </div>
            <div className="field">
              <label htmlFor={`${id}-date`}>Date</label>
              <input id={`${id}-date`} type="date" max={today} value={f.paidOn} onChange={(e) => setF({ ...f, paidOn: e.target.value })} aria-invalid={errors.paidOn ? true : undefined} />
              {errors.paidOn ? <p className="field-error">{errors.paidOn}</p> : null}
            </div>
          </div>
          <div className="field">
            <span className="field-label" id={`${id}-ml`}>How they paid</span>
            <div className="vault-kinds" role="radiogroup" aria-labelledby={`${id}-ml`}>
              {METHODS.map((x) => (
                <button key={x.id} type="button" role="radio" aria-checked={f.method === x.id} className={`chip-btn${f.method === x.id ? " on" : ""}`} onClick={() => setF({ ...f, method: x.id })}>{x.name}</button>
              ))}
            </div>
          </div>
          <div className="field">
            <label htmlFor={`${id}-note`}>Note (optional)</label>
            <input id={`${id}-note`} maxLength={200} value={f.note} placeholder="e.g. Transfer reference" onChange={(e) => setF({ ...f, note: e.target.value })} />
          </div>
          {usable.length ? (
            <div className="inv-record">
              <label className="check">
                <input type="checkbox" checked={f.record} onChange={(e) => setF({ ...f, record: e.target.checked })} />
                <span>Also add it to Income &amp; Expense as freelance income</span>
              </label>
              {f.record ? (
                <div className="field">
                  <label htmlFor={`${id}-acct`}>Into account</label>
                  <select id={`${id}-acct`} value={f.accountId} onChange={(e) => setF({ ...f, accountId: e.target.value })} aria-invalid={errors.accountId ? true : undefined}>
                    {usable.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                  {errors.accountId ? <p className="field-error">{errors.accountId}</p> : null}
                </div>
              ) : null}
            </div>
          ) : (
            <p className="field-hint">To also count this in Income &amp; Expense, add an account in {inv.currency} there first.</p>
          )}
          {message ? <p className="form-error" role="alert">{message}</p> : null}
        </div>
        <footer className="cv-modal-foot entry-foot">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary" disabled={busy}>{busy ? "Saving…" : "Record payment"}</button>
        </footer>
      </form>
    </dialog>
  );
}
