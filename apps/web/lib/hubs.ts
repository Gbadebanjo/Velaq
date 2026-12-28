import type { FeatureView } from "./space";

/** The five tabs of Velaq Personal, as designed. Home is the dashboard; the others open a hub of tiles. */
export const TABS = [
  { name: "Home", href: "/app", sub: "", icon: "home" },
  { name: "Finance", href: "/app/money", sub: "Your money in one place", icon: "money" },
  { name: "Library", href: "/app/docs", sub: "Documents, notes and your profile", icon: "book" },
  { name: "Business", href: "/app/work", sub: "Tasks, invoices and clients", icon: "ops" },
  { name: "Account", href: "/app/me", sub: "Plans, security and your assistant", icon: "people" },
] as const;

export interface HubItem {
  key: string;
  name: string;
  desc: string;
  icon: string;
  color: string;
  /** The Personal feature behind the tile; none means it isn't built yet. */
  feature?: string;
  /** Where the tile goes when the feature is open. */
  href?: string;
  /** Always open (account pages). */
  always?: boolean;
}

export const HUBS: Record<1 | 2 | 3 | 4, HubItem[]> = {
  1: [
    { key: "expense", name: "Add expense", desc: "Log spending in two taps", icon: "money", color: "#1263FC", feature: "PER-010", href: "/app/income-expense?add=1" },
    { key: "money", name: "Income & expenses", desc: "Accounts, categories and monthly totals", icon: "crm", color: "#1263FC", feature: "PER-010", href: "/app/income-expense" },
    { key: "budgets", name: "Budgets", desc: "Categories · 80% alerts", icon: "grid", color: "#F5A524", feature: "PER-011", href: "/app/budgets" },
    { key: "goal", name: "Savings goals", desc: "Goals with a plan", icon: "grid", color: "#2ADCA4", feature: "PER-012", href: "/app/goals" },
    { key: "reports", name: "Charts & reports", desc: "Trends and category breakdowns", icon: "ai", color: "#1263FC", feature: "PER-013" },
  ],
  2: [
    { key: "vault", name: "Document Vault", desc: "IDs, certificates, receipts", icon: "shield", color: "#0C7179", feature: "PER-002", href: "/app/vault" },
    { key: "notes", name: "Notes", desc: "Folders, checklists, search", icon: "book", color: "#16A4F3", feature: "PER-031", href: "/app/notes" },
    { key: "profile", name: "Professional profile", desc: "Your living CV", icon: "people", color: "#1263FC", feature: "PER-001", href: "/app/profile" },
    { key: "tailor", name: "AI CV Refactoring", desc: "Tailor your CV to a job description", icon: "ai", color: "#0A3FAA", feature: "PER-003", href: "/app/profile/tailor" },
  ],
  3: [
    { key: "tasks", name: "Tasks", desc: "Lists, due dates and repeats", icon: "ops", color: "#1263FC", feature: "PER-030", href: "/app/tasks" },
    { key: "invoices", name: "Invoices & receipts", desc: "Send branded invoices and receipts", icon: "money", color: "#B87500", feature: "PER-020", href: "/app/invoicing" },
    { key: "clients", name: "Clients", desc: "Everyone you bill", icon: "people", color: "#B87500", feature: "PER-021", href: "/app/clients" },
    { key: "income", name: "Business income", desc: "Tax summary", icon: "crm", color: "#B87500", feature: "PER-022", href: "/app/freelance-income" },
  ],
  4: [
    { key: "ai", name: "Ask Velaq", desc: "AI assistant", icon: "ai", color: "#0A3FAA", feature: "PER-050" },
    { key: "plans", name: "Plans", desc: "Free · Premium · Hustle", icon: "grid", color: "#1263FC", href: "/app/account", always: true },
    { key: "security", name: "Security & privacy", desc: "Password, sessions, your data", icon: "shield", color: "#0C7179", href: "/app/account", always: true },
  ],
};

export type TileState = "ready" | "soon" | "upgrade";
export interface Tile extends HubItem { state: TileState; badge: string }

/** Each tile's state for this person: open, coming soon, or needing a plan. */
export function hubTiles(tab: 1 | 2 | 3 | 4, features: FeatureView[]): Tile[] {
  const byId = new Map(features.map((f) => [f.id, f]));
  return HUBS[tab].map((h) => {
    if (h.always) return { ...h, state: "ready", badge: "" };
    const f = h.feature ? byId.get(h.feature) : undefined;
    if (!f) return { ...h, state: "soon", badge: "Soon" };
    if (f.state === "ready") return { ...h, href: h.href ?? f.href, state: "ready", badge: f.plan !== "free" ? f.label === "Open" ? capital(f.plan) : f.label : "" };
    if (f.state === "upgrade") return { ...h, state: "upgrade", badge: `🔒 ${f.label}` };
    return { ...h, state: "soon", badge: "Soon" };
  });
}
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Which tab a page belongs to, for the tab bar and the sidebar's sub-menu. */
export function tabOf(path: string): number {
  if (path === "/app") return 0;
  const i = TABS.findIndex((t, n) => n > 0 && path.startsWith(t.href));
  if (i > 0) return i;
  for (const n of [1, 2, 3, 4] as const) if (HUBS[n].some((h) => h.href && path.startsWith(h.href.split("?")[0]!))) return n;
  return 4;
}

/** The page title and subtitle in the app's top bar. */
export function pageTitle(path: string, features: FeatureView[]): { title: string; sub: string } {
  const t = TABS.find((x, n) => n > 0 && path === x.href);
  if (t) return { title: t.name, sub: t.sub };
  if (path.startsWith("/app/account")) return { title: "Account", sub: "Profile, password and sign-in" };
  const f = features.find((x) => path.startsWith(x.href));
  return { title: f?.name ?? "Velaq", sub: f?.group ?? "" };
}
