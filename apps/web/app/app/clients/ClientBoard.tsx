"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { type Client, INVOICES_PATH } from "../../../lib/freelance";
import { money } from "../../../lib/money";
import { freelanceCall } from "../_freelance/actions";
import { ClientDialog } from "../invoicing-payment-links/InvoiceEditor";

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

/** Clients (PER-021): who you work for, how to reach them, and what each owes. */
export function ClientBoard({ clients }: { clients: Client[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Client | "new" | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [mounted, setMounted] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const [, start] = useTransition();
  useEffect(() => setMounted(true), []);
  const live = clients.filter((c) => !c.archived);
  const archived = clients.filter((c) => c.archived);
  const open = (c: Client | "new", el: HTMLElement) => {
    opener.current = el;
    setEditing(c);
  };

  const card = (c: Client) => {
    const owed = c.totals.filter((t) => Number(t.owed) > 0);
    return (
      <li key={c.id} className={`client-card${c.archived ? " is-archived" : ""}`}>
        <span className="client-avatar" aria-hidden="true">{initials(c.name)}</span>
        <div className="client-main">
          <p className="client-name">{c.name}</p>
          {c.company ? <p className="client-meta">{c.company}</p> : null}
          <p className="client-meta">{[c.phone, c.email].filter(Boolean).join(" · ") || "No contact details yet"}</p>
          <p className={`client-owed${owed.length ? " due" : ""}`}>
            {owed.length ? owed.map((t) => `${money(t.owed, t.currency)} owed`).join(" · ") : c.totals.length ? "All paid up" : "No invoices yet"}
          </p>
        </div>
        <div className="client-actions">
          {!c.archived ? <Link className="btn primary sm" href={`${INVOICES_PATH}/new?client=${c.id}`}>Invoice</Link> : null}
          {c.totals.length ? <Link className="btn ghost sm" href={`${INVOICES_PATH}?client=${c.id}`}>History</Link> : null}
          <button type="button" className="text-btn" onClick={(e) => open(c, e.currentTarget)} aria-label={`Edit ${c.name}`}>Edit</button>
          <button type="button" className="text-btn" onClick={() => start(async () => { await freelanceCall("PATCH", `/v1/clients/${c.id}`, { archived: !c.archived }); })}>{c.archived ? "Bring back" : "Archive"}</button>
        </div>
      </li>
    );
  };

  return (
    <>
      <header className="inv-head">
        <div>
          <h1 className="page-title" id="clients-title" tabIndex={-1}>Clients</h1>
          <p className="muted">{live.length ? `${live.length} ${live.length === 1 ? "client" : "clients"}` : "The people and businesses you work for."}</p>
        </div>
        <button type="button" className="btn primary sm inv-new" onClick={(e) => open("new", e.currentTarget)}>+ New client</button>
      </header>
      {live.length ? <ul className="client-list">{live.map(card)}</ul> : (
        <div className="notes-empty">
          <span className="notes-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0 1 12 0" /><path d="M16 5a3 3 0 0 1 0 6M18 20a6 6 0 0 0-2.5-4.9" /></svg>
          </span>
          <p className="notes-empty-head">No clients yet.</p>
          <p className="muted">Add the people you work for once, then invoice them in a few taps. Their phone number lets you send invoices on WhatsApp.</p>
          <button type="button" className="btn primary" onClick={(e) => open("new", e.currentTarget)}>Add your first client</button>
        </div>
      )}
      {archived.length ? (
        <section>
          <button type="button" className="text-btn" aria-expanded={showArchived} onClick={() => setShowArchived(!showArchived)}>{showArchived ? "Hide" : "Show"} archived ({archived.length})</button>
          {showArchived ? <ul className="client-list">{archived.map(card)}</ul> : null}
        </section>
      ) : null}
      {mounted
        ? createPortal(
            <button type="button" className="fab inv-fab" onClick={(e) => open("new", e.currentTarget)}>
              <span aria-hidden="true">+</span> New client
            </button>,
            document.body,
          )
        : null}
      <span className="fab-room" aria-hidden="true" />
      {editing ? (
        <ClientDialog
          client={editing === "new" ? undefined : editing}
          onClose={(c) => {
            setEditing(null);
            if (c) router.refresh();
            requestAnimationFrame(() => (opener.current?.isConnected ? opener.current : document.getElementById("clients-title"))?.focus());
          }}
        />
      ) : null}
    </>
  );
}
