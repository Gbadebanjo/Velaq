import type { Metadata } from "next";
import Link from "next/link";
import { api } from "../../lib/api";
import { type BudgetMonth, GOALS_PATH, type GoalList, MONEY_PATH, type MoneySetup, type Summary, type Transaction, BUDGETS_PATH, alertText, dayName, money, monthName, thisMonth } from "../../lib/money";
import { sessionToken } from "../../lib/session";
import { getSpace, personalFeatures } from "../../lib/space";
import { TASKS_PATH, type TaskView, dueWords } from "../../lib/tasks";
import { Ic } from "../_proto/Ic";
import { SoonLink } from "./_home/SoonLink";
import { TodayTasks } from "./_home/TodayTasks";

export const metadata: Metadata = { title: "Home · Velaq" };
export const dynamic = "force-dynamic";

/** One API answer for a home card; a failure just leaves that card out. */
async function get<T>(path: string, token: string, on: boolean): Promise<T | null> {
  if (!on) return null;
  try {
    const r = await api<T>("GET", path, { token });
    return r.status === 200 ? r.body : null;
  } catch {
    return null;
  }
}

/** Progress ring, drawn as in the design (on the blue hero, or on a card). */
function Ring({ pct, col, size = 64, w = 8, light = false }: { pct: number; col: string; size?: number; w?: number; light?: boolean }) {
  const r = (size - w) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="p-ring" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={light ? "rgba(255,255,255,.22)" : "var(--p-border)"} strokeWidth={w} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col} strokeWidth={w} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p)} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ "--p-c": c } as React.CSSProperties} />
    </svg>
  );
}

/** Short amounts for the hero's three numbers: ₦450k, ₦1.2m. */
function short(v: number | string, cur: string): string {
  const n = Number(v);
  const sym = money(0, cur, { whole: true }).replace(/[\d.,\s]/g, "") || cur + " ";
  const a = Math.abs(n);
  if (a >= 1e6) return `${n < 0 ? "−" : ""}${sym}${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, "")}m`;
  if (a >= 1e3) return `${n < 0 ? "−" : ""}${sym}${Math.round(a / 1e3)}k`;
  return money(n, cur, { whole: true });
}

const CAT_STYLE: [RegExp, string, string][] = [[/food|grocer|eat/i, "#F5A524", "money"], [/transport|fuel|uber|bus|car/i, "#1263FC", "bolt"], [/data|airtime|phone/i, "#E5484D", "phone"], [/fun|entertain|leisure/i, "#2ADCA4", "ai"], [/rent|hous|home/i, "#0C7179", "home"], [/bill|utilit|electric/i, "#16A4F3", "bolt"]];
const catStyle = (name: string, i: number): [string, string] => {
  const m = CAT_STYLE.find(([re]) => re.test(name));
  return m ? [m[1], m[2]] : [["#1263FC", "#F5A524", "#16A4F3", "#2ADCA4", "#0C7179"][i % 5]!, "grid"];
};

/** Velaq Personal's home, exactly as designed, filled from the money, budgets, goals and tasks APIs. */
export default async function AppHome() {
  const [data, token] = await Promise.all([getSpace(), sessionToken()]);
  const ready = new Set(personalFeatures(data).flatMap((g) => g.features).filter((f) => f.state === "ready").map((f) => f.id));
  const month = thisMonth();
  const t = token ?? "";
  const [setup, summary, txns, budgets, goals, tasks] = await Promise.all([
    get<MoneySetup>("/v1/money/setup", t, ready.has("PER-010")),
    get<Summary>(`/v1/money/summary?month=${month}`, t, ready.has("PER-010")),
    get<Transaction[]>(`/v1/money/transactions?month=${month}`, t, ready.has("PER-010")),
    get<BudgetMonth>(`/v1/money/budgets?month=${month}`, t, ready.has("PER-011")),
    get<GoalList>("/v1/money/goals", t, ready.has("PER-012")),
    get<TaskView>("/v1/tasks?view=today", t, ready.has("PER-030")),
  ]);

  const home = setup?.homeCurrency ?? summary?.homeCurrency ?? "NGN";
  const cat = new Map(setup?.categories.map((c) => [c.id, c.name]));
  const budgeted = Number(budgets?.totals.budgeted ?? 0);
  const inBudgets = Number(budgets?.totals.spentInBudgets ?? 0);
  const income = Number(summary?.income ?? 0);
  const spending = Number(summary?.spending ?? 0);
  const useBudget = budgeted > 0;
  const left = useBudget ? budgeted - inBudgets : Number(summary?.net ?? 0);
  const pct = useBudget ? inBudgets / budgeted : income > 0 ? spending / income : 0;
  const saved = Number(goals?.totals.saved ?? 0);
  const activeGoals = goals?.goals.filter((g) => !g.archived) ?? [];
  const alerts = budgets?.items.filter((b) => b.state !== "ok") ?? [];
  const topCat = [...(summary?.spendingByCategory ?? [])].sort((a, b) => Number(b.amount) - Number(a.amount))[0];
  const tip = alerts[0]
    ? { lead: "Heads up.", text: alertText(alerts[0], home), href: BUDGETS_PATH }
    : topCat && spending > 0
      ? { lead: "Did you know?", text: `${cat.get(topCat.categoryId) ?? "One category"} is ${Math.round((Number(topCat.amount) / spending) * 100)}% of your spending this month.`, href: MONEY_PATH }
      : { lead: "Get started.", text: "Record your first income or expense to see where your money goes.", href: `${MONEY_PATH}?add=1` };
  const recent = (txns ?? []).slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);

  // The design's quick actions. Empty href = coming soon.
  const QA: [string, string, string, string, boolean][] = [
    ["Add expense", "money", "#1263FC", `${MONEY_PATH}?add=1`, ready.has("PER-010")],
    ["New invoice", "chat", "#1263FC", "/app/invoicing/new", ready.has("PER-020")],
    ["Profile", "book", "#0C7179", "/app/profile", ready.has("PER-001")],
    ["Save", "grid", "#2ADCA4", GOALS_PATH, ready.has("PER-012")],
    ["Ask AI", "ai", "#0A3FAA", "", ready.has("PER-050")],
    ["Tailor CV", "ai", "#0A3FAA", "/app/profile/tailor", ready.has("PER-003")],
  ];

  return (
    <>
      <div className="p-h2-hero">
        <div className="p-h2-top">
          <div>
            <div className="p-h2-l">{useBudget ? "Left to spend" : "Left over"} · {monthName(month)}</div>
            <div className="p-h2-v" data-count>{money(left, home, { whole: true })}</div>
            <div className="p-h2-l">{useBudget ? `${Math.round(pct * 100)}% of ${money(budgeted, home, { whole: true })} used` : income > 0 ? `${Math.round(pct * 100)}% of money in spent` : "No income recorded yet this month"}</div>
          </div>
          <div className="p-h2-ring"><Ring pct={pct} col={pct >= 1 ? "#E5484D" : pct >= 0.8 ? "#F5A524" : "#2ADCA4"} light /><span>{Math.round(pct * 100)}%</span></div>
        </div>
        <div className="p-h2-mini">
          <div><span>Income</span><b>{short(income, home)}</b></div>
          <div><span>Spent</span><b>{short(spending, home)}</b></div>
          <div><span>Saved</span><b>{short(saved, home)}</b></div>
        </div>
      </div>

      <div className="p-h2-qa">
        {QA.map(([n, i, c, href, on]) => (
          <SoonLink key={n} href={on && href ? href : ""} label={n}>
            <i style={{ background: `${c}1F`, color: c }}><Ic k={i} c={c} s={18} /></i>{n}
          </SoonLink>
        ))}
      </div>

      <Link className="p-h2-tip" href={tip.href}>
        <Ic k="ai" c="var(--p-link)" s={16} />
        <span><b>{tip.lead}</b> {tip.text}</span>
        <b className="p-h2-go">›</b>
      </Link>

      {budgets ? (
        <Link className="p-card p-h2c" href={BUDGETS_PATH}>
          <h6>Budgets <span className="p-mut p-sm">See all ›</span></h6>
          {budgets.items.length ? budgets.items.slice(0, 4).map((b, i) => {
            const [c, icon] = catStyle(b.name, i);
            const r = Math.min(1, b.percent / 100);
            return (
              <div key={b.categoryId} className="p-h2-cat">
                <i style={{ background: `${c}1F`, color: c }}><Ic k={icon} c={c} s={14} /></i>
                <div style={{ flex: 1 }}>
                  <div className="p-h2-row"><span>{b.name}</span><span className="p-num">{money(b.spent, home, { whole: true })} <span className="p-mut">/ {money(b.available, home, { whole: true })}</span></span></div>
                  <div className={`p-pg${r >= 1 ? " p-r" : r > 0.8 ? " p-a" : ""}`}><i style={{ width: `${r * 100}%` }} /></div>
                </div>
              </div>
            );
          }) : <div className="p-mut p-sm">No budgets yet. Set a monthly limit for food, transport or anything else.</div>}
        </Link>
      ) : null}

      {goals ? (
        <Link className="p-card p-h2c" href={GOALS_PATH}>
          <h6>Goals <span className="p-mut p-sm">{activeGoals.length ? `${activeGoals.length} active ›` : "Add one ›"}</span></h6>
          {activeGoals.length ? (
            <div className="p-h2-goals">
              {activeGoals.slice(0, 2).map((g, i) => (
                <div key={g.id}>
                  <Ring pct={g.percent / 100} col={i ? "#1263FC" : "#2ADCA4"} size={52} w={6} />
                  <b>{g.name}</b>
                  <span className="p-mut p-sm">{short(g.saved, home)} of {short(g.target, home)}</span>
                </div>
              ))}
            </div>
          ) : <div className="p-mut p-sm">Saving for something? Name it, set an amount and a date.</div>}
        </Link>
      ) : null}

      {txns ? (
        <div className="p-card p-h2c">
          <h6>Recent activity <Link className="p-mut p-sm" href={`${MONEY_PATH}?add=1`}>+ Add</Link></h6>
          {recent.length ? recent.map((x) => {
            const inn = x.kind === "income";
            const label = x.note || (x.categoryId ? cat.get(x.categoryId) : null) || (x.kind === "transfer" ? "Transfer" : inn ? "Income" : "Expense");
            const c = x.categoryId ? cat.get(x.categoryId) ?? "" : x.kind === "transfer" ? "Transfer" : "";
            return (
              <div key={x.id} className="p-h2-tx">
                <i><Ic k={inn ? "arrow" : /transport/i.test(c) ? "bolt" : "money"} c={inn ? "var(--p-success)" : "var(--p-text-secondary)"} s={14} /></i>
                <div style={{ flex: 1 }}><b>{label}</b><div className="p-mut p-sm">{c} · {dayName(x.date)}</div></div>
                <b className={`p-num${inn ? " p-in" : ""}`}>{inn ? "+" : x.kind === "expense" ? "−" : ""}{money(x.baseAmount, home, { whole: true })}</b>
              </div>
            );
          }) : <div className="p-mut p-sm">Nothing recorded this month yet.</div>}
        </div>
      ) : null}

      {tasks ? (
        <div className="p-card p-h2c">
          <h6>Today <Link className="p-mut p-sm" href={TASKS_PATH}>{tasks.tasks.filter((x) => !x.completedAt).length} to do ›</Link></h6>
          <TodayTasks tasks={tasks.tasks.slice(0, 3).map((x) => ({ id: x.id, title: x.title, due: x.dueDate ? dueWords(x.dueDate, tasks.today).text : "No date", late: x.dueDate ? dueWords(x.dueDate, tasks.today).late : false, done: Boolean(x.completedAt) }))} />
        </div>
      ) : null}

      {ready.has("PER-001") ? (
        <Link className="p-card p-h2c p-h2-studio" href="/app/professional-profile">
          <div><b>Document Studio</b><div className="p-mut p-sm">Your CV in three templates. Download as PDF or share a private link.</div></div>
          <span className="p-btn p-sm">Open</span>
        </Link>
      ) : null}
    </>
  );
}
