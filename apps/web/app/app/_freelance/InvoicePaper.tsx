import { money } from "../../../lib/money";
import { type Line, lineMinor, longDate } from "../../../lib/freelance";

export interface PaperInvoice {
  number: string;
  status: string;
  clientName: string;
  currency: string;
  issueDate: string;
  dueDate: string;
  items: Pick<Line, "description" | "quantity" | "unitPrice">[];
  taxName: string;
  taxRate: string | null;
  subtotal: string;
  tax: string;
  total: string;
  paid: string;
  balance: string;
  notes: string;
}
export interface PaperBusiness {
  name: string;
  email: string;
  phone: string;
  address: string;
  terms: string;
}

const qty = (q: string) => (q.includes(".") ? q.replace(/0+$/, "").replace(/\.$/, "") : q);
const lineTotal = (l: { quantity: string; unitPrice: string }) => {
  const m = lineMinor(l.quantity, l.unitPrice) ?? 0n;
  return `${m / 100n}.${String(m % 100n).padStart(2, "0")}`;
};

/** The invoice as a page, the same layout as the PDF. Used by the owner and by the client's link. */
export function InvoicePaper({ inv, business }: { inv: PaperInvoice; business: PaperBusiness }) {
  const m = (a: string) => money(a, inv.currency);
  const paid = Number(inv.paid) > 0;
  return (
    <article className="paper" aria-label={`Invoice ${inv.number}`}>
      <header className="paper-head">
        <div>
          <p className="paper-from">{business.name || "Your business"}</p>
          {[business.address, business.email, business.phone].filter(Boolean).map((l) => <p key={l} className="paper-muted">{l}</p>)}
        </div>
        <div className="paper-title">
          <p className="paper-word">Invoice</p>
          <p className="paper-number">{inv.number}</p>
          {inv.status === "paid" ? <span className="paper-stamp paid">Paid</span> : inv.status === "void" ? <span className="paper-stamp void">Void</span> : null}
        </div>
      </header>
      <div className="paper-meta">
        <div>
          <p className="paper-label">Billed to</p>
          <p className="paper-client">{inv.clientName}</p>
        </div>
        <dl>
          <div><dt>Invoice date</dt><dd>{longDate(inv.issueDate)}</dd></div>
          <div><dt>Due date</dt><dd>{longDate(inv.dueDate)}</dd></div>
        </dl>
      </div>
      <table className="paper-lines">
        <thead>
          <tr><th scope="col">Description</th><th scope="col">Qty</th><th scope="col">Price</th><th scope="col">Amount</th></tr>
        </thead>
        <tbody>
          {inv.items.map((l, i) => (
            <tr key={i}>
              <td>{l.description}<span className="paper-line-sub">{qty(l.quantity)} × {m(l.unitPrice)}</span></td>
              <td>{qty(l.quantity)}</td>
              <td>{m(l.unitPrice)}</td>
              <td>{m(lineTotal(l))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="paper-totals">
        <div><dt>Subtotal</dt><dd>{m(inv.subtotal)}</dd></div>
        {inv.taxRate ? <div><dt>{inv.taxName} ({inv.taxRate}%)</dt><dd>{m(inv.tax)}</dd></div> : null}
        <div className="grand"><dt>Total</dt><dd>{m(inv.total)}</dd></div>
        {paid ? (
          <>
            <div><dt>Paid</dt><dd>− {m(inv.paid)}</dd></div>
            <div className="due"><dt>Balance due</dt><dd>{m(inv.balance)}</dd></div>
          </>
        ) : null}
      </dl>
      {inv.notes || business.terms ? (
        <div className="paper-notes">
          <p className="paper-label">Notes</p>
          {[inv.notes, business.terms].filter(Boolean).map((n, i) => <p key={i}>{n}</p>)}
        </div>
      ) : null}
    </article>
  );
}
