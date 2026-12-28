import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Logo } from "../../_proto/Logo";
import { api } from "../../../lib/api";
import { money } from "../../../lib/money";
import { InvoicePaper, type PaperBusiness, type PaperInvoice } from "../../app/_freelance/InvoicePaper";
import { CopyButton } from "./CopyButton";

// Public share: re-check the status at most once a minute so "Paid" flips over without pounding the API.
export const revalidate = 60;

/** The invoice number appears in the browser tab, so the recipient can spot the right one when they have several. */
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return { title: "Invoice · Velaq", robots: { index: false, follow: false } };
  const r = await api<Shared>("GET", `/v1/shared-invoices/${token}`).catch(() => null);
  const n = r?.status === 200 ? r.body.invoice.number : null;
  return { title: n ? `Invoice ${n} · Velaq` : "Invoice · Velaq", robots: { index: false, follow: false } };
}

interface Shared {
  invoice: PaperInvoice & { shown: string };
  business: PaperBusiness & { bankName: string; accountName: string; accountNumber: string; payLink: string };
}

/** What a client sees when they open an invoice link: no sign-in, and nothing but this invoice. */
export default async function SharedInvoice({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) notFound();
  const r = await api<Shared>("GET", `/v1/shared-invoices/${token}`).catch(() => null);
  if (!r || r.status === 404) notFound();
  if (r.status !== 200) {
    return (
      <main className="pub">
        <p className="form-error" role="alert">This invoice couldn't be loaded. Refresh in a moment.</p>
      </main>
    );
  }
  const { invoice: inv, business: b } = r.body;
  const open = inv.status === "sent";
  const owed = money(inv.balance, inv.currency);
  return (
    <main className="pub">
      <div className="pub-top">
        <p className="pub-from">From <strong>{b.name || "your supplier"}</strong></p>
        <span className={`inv-pill s-${inv.shown}`}>{inv.shown === "paid" ? "Paid" : inv.shown === "void" ? "Void" : inv.shown === "overdue" ? "Overdue" : inv.shown === "part_paid" ? "Part paid" : "Awaiting payment"}</span>
      </div>
      {open ? (
        <section className="pub-pay" aria-labelledby="pub-pay-h">
          <p className="pub-pay-label" id="pub-pay-h">Amount due</p>
          <p className="pub-pay-amount">{owed}</p>
          {b.payLink ? <a className="btn primary pub-pay-btn" href={b.payLink} target="_blank" rel="noopener nofollow">Pay online</a> : null}
          {b.accountNumber ? (
            <div className="pub-bank">
              <p className="pub-bank-h">{b.payLink ? "Or pay by bank transfer" : "Pay by bank transfer"}</p>
              <dl>
                {b.bankName ? <div><dt>Bank</dt><dd>{b.bankName}</dd></div> : null}
                {b.accountName ? <div><dt>Account name</dt><dd>{b.accountName}</dd></div> : null}
                <div><dt>Account number</dt><dd className="pub-acct">{b.accountNumber} <CopyButton text={b.accountNumber} label="Copy account number" /></dd></div>
                <div><dt>Reference</dt><dd>{inv.number} <CopyButton text={inv.number} label="Copy reference" /></dd></div>
              </dl>
            </div>
          ) : null}
        </section>
      ) : null}
      <div className="pub-actions">
        <a className="btn ghost sm" href={`/i/${token}/pdf`} download>Download PDF</a>
      </div>
      <InvoicePaper inv={inv} business={b} />
      <footer className="pub-foot">
        <span>Sent with</span> <Logo height={18} />
      </footer>
    </main>
  );
}
