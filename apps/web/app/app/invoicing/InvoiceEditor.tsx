"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { type Client, INVOICES_PATH, type Invoice, type Line, type Settings, addDays, lineMinor, previewTotals } from "../../../lib/freelance";
import { CURRENCIES, money } from "../../../lib/money";
import { freelanceCall } from "../_freelance/actions";

const lagosToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
const newLine = (): Line => ({ id: Math.random().toString(36).slice(2, 10), description: "", quantity: "1", unitPrice: "" });

/** Making or changing an invoice: client, dates, lines and tax, with the total worked out as you type. */
export function InvoiceEditor({ clients: initial, settings, invoice, clientId }: { clients: Client[]; settings: Settings; invoice: Invoice | null; clientId: string }) {
  const router = useRouter();
  const id = useId();
  const today = lagosToday();
  const [clients, setClients] = useState(initial);
  const [f, setF] = useState(() => ({
    clientId: invoice?.clientId ?? (initial.some((c) => c.id === clientId) ? clientId : initial.length === 1 ? initial[0]!.id : ""),
    currency: invoice?.currency ?? settings.currency,
    issueDate: invoice?.issueDate ?? today,
    dueDate: invoice?.dueDate ?? addDays(today, settings.dueDays),
    items: invoice?.items ?? [newLine()],
    taxOn: invoice ? invoice.taxRate !== null : settings.taxRate !== null,
    taxRate: invoice?.taxRate ?? settings.taxRate ?? "7.5",
    taxName: invoice?.taxName ?? settings.taxName,
    notes: invoice?.notes ?? "",
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [addingClient, setAddingClient] = useState(false);
  const [focusLine, setFocusLine] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const setLine = (lid: string, patch: Partial<Line>) => set("items", f.items.map((l) => (l.id === lid ? { ...l, ...patch } : l)));
  const t = previewTotals(f.items, f.taxOn ? f.taxRate : null);
  const m = (a: string) => money(a, f.currency);
  const dueIn = Math.round((Date.parse(f.dueDate) - Date.parse(f.issueDate)) / 864e5);

  useEffect(() => {
    if (focusLine) document.getElementById(`${id}-d-${focusLine}`)?.focus();
    setFocusLine(null);
  }, [focusLine, id]);

  const save = () =>
    start(async () => {
      const body = {
        clientId: f.clientId,
        currency: f.currency,
        issueDate: f.issueDate,
        dueDate: f.dueDate,
        items: f.items.filter((l) => l.description.trim() || l.unitPrice.trim()),
        taxName: f.taxName || "VAT",
        taxRate: f.taxOn ? f.taxRate : null,
        notes: f.notes,
      };
      const r = invoice ? await freelanceCall<Invoice>("PUT", `/v1/invoices/${invoice.id}`, body) : await freelanceCall<Invoice>("POST", "/v1/invoices", body);
      if (r.ok) return router.push(`${INVOICES_PATH}/${r.ok.id}`);
      setErrors(r.fields ?? {});
      setMessage(r.fields ? "Check the highlighted fields." : r.message ?? "");
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true'], .form-error")?.focus?.());
    });

  const err = (k: string) => (errors[k] ? <p className="field-error">{errors[k]}</p> : null);

  return (
    <>
    <form className="inv-editor" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
      <header className="inv-head">
        <div>
          <Link href={invoice ? `${INVOICES_PATH}/${invoice.id}` : INVOICES_PATH} className="back-link">‹ {invoice ? invoice.number : "Invoices"}</Link>
          <h1 className="page-title">{invoice ? `Edit ${invoice.number}` : "New invoice"}</h1>
        </div>
      </header>

      <section className="panel" aria-labelledby={`${id}-who`}>
        <h2 id={`${id}-who`} className="inv-section-title">Who it's for</h2>
        <div className="field">
          <label htmlFor={`${id}-client`}>Client</label>
          <div className="inv-client-pick">
            <select id={`${id}-client`} value={f.clientId} onChange={(e) => set("clientId", e.target.value)} aria-invalid={errors.clientId ? true : undefined}>
              <option value="">{clients.length ? "Choose a client" : "No clients yet"}</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.company ? ` · ${c.company}` : ""}</option>)}
            </select>
            <button type="button" className="btn ghost sm" onClick={() => setAddingClient(true)}>+ New client</button>
          </div>
          {err("clientId")}
        </div>
        <div className="field-pair">
          <div className="field">
            <label htmlFor={`${id}-issue`}>Invoice date</label>
            <input id={`${id}-issue`} type="date" value={f.issueDate} onChange={(e) => { const v = e.target.value; setF((x) => ({ ...x, issueDate: v, dueDate: v && dueIn >= 0 ? addDays(v, dueIn) : x.dueDate })); }} aria-invalid={errors.issueDate ? true : undefined} />
            {err("issueDate")}
          </div>
          <div className="field">
            <label htmlFor={`${id}-due`}>Due date</label>
            <input id={`${id}-due`} type="date" value={f.dueDate} min={f.issueDate} onChange={(e) => set("dueDate", e.target.value)} aria-invalid={errors.dueDate ? true : undefined} />
            {err("dueDate")}
          </div>
        </div>
        <div className="due-quick" role="group" aria-label="Due">
          {[["On receipt", 0], ["7 days", 7], ["14 days", 14], ["30 days", 30]].map(([label, n]) => (
            <button key={label as string} type="button" className={`chip-btn${dueIn === n ? " on" : ""}`} aria-pressed={dueIn === n} onClick={() => set("dueDate", addDays(f.issueDate, n as number))}>{label}</button>
          ))}
        </div>
      </section>

      <section className="panel" aria-labelledby={`${id}-what`}>
        <div className="panel-head">
          <h2 id={`${id}-what`} className="inv-section-title">What you're charging for</h2>
          <label className="sr-only" htmlFor={`${id}-cur`}>Currency</label>
          <select id={`${id}-cur`} className="inv-currency" value={f.currency} onChange={(e) => set("currency", e.target.value)}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <ol className="inv-lines">
          {f.items.map((l, i) => {
            const amount = lineMinor(l.quantity, l.unitPrice);
            return (
              <li key={l.id} className="inv-line">
                <div className="field inv-line-desc">
                  <label htmlFor={`${id}-d-${l.id}`}>{f.items.length > 1 ? `Line ${i + 1}` : "Description"}</label>
                  <input id={`${id}-d-${l.id}`} value={l.description} maxLength={300} placeholder="e.g. Logo design" onChange={(e) => setLine(l.id, { description: e.target.value })} />
                </div>
                <div className="field inv-line-qty">
                  <label htmlFor={`${id}-q-${l.id}`}>Qty</label>
                  <input id={`${id}-q-${l.id}`} inputMode="decimal" value={l.quantity} onChange={(e) => setLine(l.id, { quantity: e.target.value })} />
                </div>
                <div className="field inv-line-price">
                  <label htmlFor={`${id}-p-${l.id}`}>Price</label>
                  <input id={`${id}-p-${l.id}`} inputMode="decimal" value={l.unitPrice} placeholder="0.00" onChange={(e) => setLine(l.id, { unitPrice: e.target.value })} />
                </div>
                <p className="inv-line-amount" aria-label="Line amount">{amount === null ? "—" : m(`${amount / 100n}.${String(amount % 100n).padStart(2, "0")}`)}</p>
                {f.items.length > 1 ? (
                  <button type="button" className="icon-btn inv-line-x" aria-label={`Remove line ${i + 1}`} onClick={() => set("items", f.items.filter((x) => x.id !== l.id))}>✕</button>
                ) : null}
              </li>
            );
          })}
        </ol>
        {err("items")}
        {f.items.length < 50 ? (
          <button type="button" className="text-btn inv-add-line" onClick={() => { const n = newLine(); set("items", [...f.items, n]); setFocusLine(n.id); }}>+ Add a line</button>
        ) : null}
        <div className="inv-tax">
          <label className="cal-switch">
            <input type="checkbox" role="switch" checked={f.taxOn} onChange={(e) => set("taxOn", e.target.checked)} />
            <span>Add {f.taxName || "VAT"}</span>
          </label>
          {f.taxOn ? (
            <div className="inv-tax-rate">
              <label htmlFor={`${id}-rate`} className="sr-only">Rate in percent</label>
              <input id={`${id}-rate`} inputMode="decimal" value={f.taxRate ?? ""} onChange={(e) => set("taxRate", e.target.value)} aria-invalid={errors.taxRate ? true : undefined} />
              <span>%</span>
            </div>
          ) : null}
        </div>
        {err("taxRate")}
      </section>

      <section className="panel" aria-labelledby={`${id}-notes-h`}>
        <h2 id={`${id}-notes-h`} className="inv-section-title">Notes for the client (optional)</h2>
        <label htmlFor={`${id}-notes`} className="sr-only">Notes</label>
        <textarea id={`${id}-notes`} rows={3} maxLength={1000} value={f.notes} placeholder="e.g. Thank you for your business." onChange={(e) => set("notes", e.target.value)} />
        {settings.terms ? <p className="field-hint">Your payment terms are added below this automatically.</p> : null}
      </section>

      {message ? <p className="form-error" role="alert" tabIndex={-1}>{message}</p> : null}

      <div className="inv-savebar">
        <div className="inv-savebar-total">
          <span>Total{f.taxOn && f.taxRate ? ` incl. ${f.taxName || "VAT"}` : ""}</span>
          <strong>{m(t.total)}</strong>
        </div>
        <button type="submit" className="btn primary" disabled={busy}>{busy ? "Saving…" : invoice ? "Save changes" : "Save invoice"}</button>
      </div>

    </form>
      {addingClient ? (
        <ClientDialog
          onClose={(c) => {
            setAddingClient(false);
            if (c) {
              setClients((x) => [...x, c].sort((a, b) => a.name.localeCompare(b.name)));
              set("clientId", c.id);
            }
            requestAnimationFrame(() => document.getElementById(`${id}-client`)?.focus());
          }}
        />
      ) : null}
    </>
  );
}

/** Adding or changing a client. Shared by the invoice editor and the Clients page. */
export function ClientDialog({ client, onClose }: { client?: Client; onClose: (c: Client | null) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [f, setF] = useState({ name: client?.name ?? "", company: client?.company ?? "", email: client?.email ?? "", phone: client?.phone ?? "", address: client?.address ?? "", notes: client?.notes ?? "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, start] = useTransition();
  useEffect(() => {
    dialog.current?.showModal();
    document.getElementById(`${id}-name`)?.focus();
    document.documentElement.classList.add("modal-open");
    return () => document.documentElement.classList.remove("modal-open");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const save = () =>
    start(async () => {
      const r = client ? await freelanceCall<Client>("PATCH", `/v1/clients/${client.id}`, f) : await freelanceCall<Client>("POST", "/v1/clients", f);
      if (r.ok) return onClose({ ...r.ok, totals: r.ok.totals ?? [] });
      setErrors(r.fields ?? {});
      setMessage(r.fields ? "" : r.message ?? "");
    });
  const field = (k: keyof typeof f, label: string, o: { type?: string; placeholder?: string; area?: boolean; mode?: "email" | "tel" } = {}) => (
    <div className="field">
      <label htmlFor={`${id}-${k}`}>{label}</label>
      {o.area ? (
        <textarea id={`${id}-${k}`} rows={2} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} aria-invalid={errors[k] ? true : undefined} />
      ) : (
        <input id={`${id}-${k}`} type={o.type ?? "text"} inputMode={o.mode} placeholder={o.placeholder} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} aria-invalid={errors[k] ? true : undefined} />
      )}
      {errors[k] ? <p className="field-error">{errors[k]}</p> : null}
    </div>
  );
  return (
    <dialog ref={dialog} className="cv-modal entry-modal" aria-labelledby={`${id}-h`} onCancel={(e) => { e.preventDefault(); onClose(null); }} onClick={(e) => e.target === e.currentTarget && onClose(null)}>
      <form className="cv-modal-box entry-box" noValidate onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); save(); }}>
        <header className="cv-modal-head">
          <h2 id={`${id}-h`}>{client ? "Edit client" : "New client"}</h2>
          <button type="button" className="icon-btn cv-modal-close" aria-label="Close" onClick={() => onClose(null)}>✕</button>
        </header>
        <div className="entry-body">
          {field("name", "Name", { placeholder: "e.g. Kemi Bello" })}
          {field("company", "Company (optional)")}
          <div className="field-pair">
            {field("email", "Email (optional)", { type: "email", mode: "email" })}
            {field("phone", "Phone (optional)", { type: "tel", mode: "tel", placeholder: "For WhatsApp" })}
          </div>
          {field("address", "Address (optional)", { area: true })}
          {client ? field("notes", "Notes (optional)", { area: true }) : null}
          {message ? <p className="form-error" role="alert">{message}</p> : null}
        </div>
        <footer className="cv-modal-foot entry-foot">
          <button type="button" className="btn ghost" onClick={() => onClose(null)}>Cancel</button>
          <button type="submit" className="btn primary" disabled={busy}>{busy ? "Saving…" : client ? "Save changes" : "Add client"}</button>
        </footer>
      </form>
    </dialog>
  );
}
