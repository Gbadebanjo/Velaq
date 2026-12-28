"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { HUBS, TABS, pageTitle, tabOf } from "../../../lib/hubs";
import type { FeatureView } from "../../../lib/space";
import { Ic } from "../../_proto/Ic";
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
 * The signed-in frame: a sidebar with the logo, navigation, and the person's profile with settings
 * at the bottom; a top bar that shows just the page heading; and the content. On phones the sidebar
 * collapses to a bottom tab bar, and the profile lives inside the Account tab.
 */
export function Shell({ email, name, initials, planName, call, groups, children }: ShellProps) {
  const path = usePathname();
  const features = groups.flatMap((g) => g.features);
  const tab = tabOf(path);
  const head = path === "/app" ? { title: `Hi ${call} 👋`, sub: `${todayLine()} · ${planName} plan` } : pageTitle(path, features);
  const ready = new Set(features.filter((f) => f.state === "ready").map((f) => f.id));
  const sub = tab > 0 ? HUBS[tab as 1 | 2 | 3 | 4] : [];

  return (
    <div className="p-root p-app">
      <div id="p-pscreen" className="p-ph p-webapp">
        <div className="p-hd">
          <div><h5>{head.title}</h5>{head.sub ? <div className="p-sub">{head.sub}</div> : null}</div>
        </div>
        <main className="p-ct p-scroll p-enter" key={path}>{children}</main>
        <nav className="p-tb" aria-label="Velaq Personal">
          <Link href="/app" className="p-wlogo" aria-label="Velaq — Home"><span dangerouslySetInnerHTML={{ __html: mark }} /></Link>
          <div className="p-wsh p-wnav-h">Navigate</div>
          {TABS.map((t, i) => (
            <Link key={t.name} href={t.href} aria-current={tab === i ? "page" : undefined} className={`p-wtab${tab === i ? " p-on" : ""}`}><Ic k={t.icon} s={18} /><span>{t.name}</span></Link>
          ))}
          {sub.length ? (
            <div className="p-wsub">
              <div className="p-wsh">{TABS[tab]!.name}</div>
              {sub.map((h) => {
                const open = h.always || (h.feature && ready.has(h.feature) && h.href);
                const href = open ? h.href! : `${TABS[tab]!.href}#${h.key}`;
                const on = open && path.startsWith(h.href!.split("?")[0]!) && h.key !== "expense";
                return <Link key={h.key} href={href} className={on ? "p-on" : ""}>{h.name}</Link>;
              })}
            </div>
          ) : null}
          <div className="p-wfoot">
            <SidebarProfile initials={initials} name={name} email={email} planName={planName} />
          </div>
        </nav>
        {ready.has("PER-010") ? <Link className="p-fab" href="/app/income-expense?add=1" aria-label="Add expense">+</Link> : null}
      </div>
    </div>
  );
}

/** Profile block pinned to the bottom of the sidebar. Click to reveal account settings and sign-out. */
function SidebarProfile({ initials, name, email, planName }: { initials: string; name: string | null; email: string; planName: string }) {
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
  const display = name ?? email.split("@")[0]!;
  return (
    <div className="p-prof" ref={box}>
      <button type="button" className="p-prof-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="p-prof-av" aria-hidden="true">{initials}</span>
        <span className="p-prof-id">
          <span className="p-prof-name">{display}</span>
          <span className="p-prof-sub">{planName} plan</span>
        </span>
        <span className="p-prof-caret" aria-hidden="true">⋯</span>
      </button>
      {open ? (
        <div className="p-prof-pop" role="menu">
          <div className="p-prof-who">
            <span className="p-prof-av p-prof-av-lg" aria-hidden="true">{initials}</span>
            <span>
              <b>{name ?? email}</b>
              <span className="p-prof-email">{email}</span>
            </span>
          </div>
          <div className="p-prof-sect">
            <Link role="menuitem" href="/app/account" onClick={() => setOpen(false)}><Ic k="people" s={16} /><span>Account & security</span></Link>
            <Link role="menuitem" href="/app/account" onClick={() => setOpen(false)}><Ic k="grid" s={16} /><span>Plan &amp; billing</span><span className={`p-tierb p-${planName}`}>{planName}</span></Link>
            <button type="button" role="menuitem" onClick={theme}><Ic k="sun" s={16} /><span>Light or dark</span></button>
            <a role="menuitem" href="/"><Ic k="arrow" s={16} /><span>Velaq website</span></a>
          </div>
          <div className="p-prof-sect">
            <form action={signOut}><button type="submit" role="menuitem" className="p-prof-out"><Ic k="x" s={16} /><span>Sign out</span></button></form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
