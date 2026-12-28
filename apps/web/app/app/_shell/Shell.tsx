"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { HUBS, TABS, pageTitle, tabOf } from "../../../lib/hubs";
import type { FeatureView } from "../../../lib/space";
import { mark } from "../../_proto/snippets";
import { signOut } from "../../_auth/actions";

export interface ShellProps {
  email: string;
  /** Full name, or null for older accounts without one. */
  name: string | null;
  initials: string;
  planName: string;
  /** What we call the person ("Femi"), for the home greeting. */
  call: string;
  groups: { group: string; features: FeatureView[] }[];
  children: React.ReactNode;
}

const todayLine = () => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Lagos" }).format(new Date());

/**
 * The signed-in frame, exactly as designed: on the web a sidebar with the five tabs and the current
 * tab's pages, a top bar and the content; on phones the same tabs sit along the bottom, with the + button.
 */
export function Shell({ email, name, initials, planName, call, groups, children }: ShellProps) {
  const path = usePathname();
  const router = useRouter();
  const features = groups.flatMap((g) => g.features);
  const tab = tabOf(path);
  const head = path === "/app" ? { title: `Hi ${call} 👋`, sub: `${todayLine()} · ${planName} plan` } : pageTitle(path, features);
  const ready = new Set(features.filter((f) => f.state === "ready").map((f) => f.id));
  const go = (href: string) => router.push(href);
  const keyGo = (href: string) => (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(href); } };
  const sub = tab > 0 ? HUBS[tab as 1 | 2 | 3 | 4] : [];

  return (
    <div className="p-root p-app">
      <div id="p-pscreen" className="p-ph p-webapp">
        <div className="p-hd">
          <div><h5>{head.title}</h5>{head.sub ? <div className="p-sub">{head.sub}</div> : null}</div>
          <AccountChip initials={initials} name={name} email={email} planName={planName} />
        </div>
        <main className="p-ct p-scroll p-enter" key={path}>{children}</main>
        <nav className="p-tb" aria-label="Velaq Personal">
          <div className="p-wlogo"><span dangerouslySetInnerHTML={{ __html: mark }} /><b>Velaq Personal</b></div>
          {TABS.map((t, i) => (
            <span key={t.name} role="link" tabIndex={0} aria-current={tab === i ? "page" : undefined} className={tab === i ? "p-on" : ""} onClick={() => go(t.href)} onKeyDown={keyGo(t.href)}><i></i>{t.name}</span>
          ))}
          {sub.length ? (
            <div className="p-wsub">
              <div className="p-wsh">{TABS[tab]!.name}</div>
              {sub.map((h) => {
                const open = h.always || (h.feature && ready.has(h.feature) && h.href);
                const href = open ? h.href! : `${TABS[tab]!.href}#${h.key}`;
                const on = open && path.startsWith(h.href!.split("?")[0]!) && h.key !== "expense";
                return <span key={h.key} role="link" tabIndex={0} className={on ? "p-on" : ""} onClick={() => go(href)} onKeyDown={keyGo(href)}>{h.name}</span>;
              })}
            </div>
          ) : null}
        </nav>
        {ready.has("PER-010") ? <Link className="p-fab" href="/app/income-expense-tracking?add=1" aria-label="Add expense">+</Link> : null}
      </div>
    </div>
  );
}

/** The round initials in the top bar, with the account menu. */
function AccountChip({ initials, name, email, planName }: { initials: string; name: string | null; email: string; planName: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", off);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  const theme = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("velaq-theme", next); } catch { /* applied anyway */ }
  };
  return (
    <div className="p-acct" ref={box}>
      <button type="button" className="p-avatar" aria-haspopup="menu" aria-expanded={open} title="Account" onClick={() => setOpen((o) => !o)}>{initials}</button>
      {open ? (
        <div className="p-acct-pop" role="menu">
          <div className="p-acct-who"><b>{name ?? email}</b><span>{email}</span><span className="p-tierb p-Free">{planName} plan</span></div>
          <Link role="menuitem" href="/app/account" onClick={() => setOpen(false)}>Account & security</Link>
          <button type="button" role="menuitem" onClick={theme}>Light or dark</button>
          <a role="menuitem" href="/">Velaq website</a>
          <form action={signOut}><button type="submit" role="menuitem" className="p-acct-out">Sign out</button></form>
        </div>
      ) : null}
    </div>
  );
}
