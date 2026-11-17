import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { api } from "../../../lib/api";
import { CALENDAR_PATH, type CalendarRange, monthGrid, monthOf } from "../../../lib/calendar";
import { sessionToken } from "../../../lib/session";
import { CalendarBoard } from "./CalendarBoard";

export const metadata: Metadata = { title: "Calendar · Velaq" };
export const dynamic = "force-dynamic";

const lagosToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string; day?: string }> }) {
  const p = await searchParams;
  const today = lagosToday();
  const day = p.day && /^\d{4}-\d{2}-\d{2}$/.test(p.day) && !Number.isNaN(Date.parse(p.day)) ? p.day : null;
  const month = p.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(p.month) && p.month >= "2000-01" && p.month <= "2099-12" ? p.month : monthOf(day ?? today);
  const token = await sessionToken();
  if (!token) redirect(`/sign-in?next=${CALENDAR_PATH}`);
  const grid = monthGrid(month);
  const r = await api<CalendarRange>("GET", `/v1/calendar?from=${grid[0]}&to=${grid[41]}`, { token }).catch(() => null);
  if (r?.status === 401) redirect(`/sign-in?next=${CALENDAR_PATH}`);
  if (!r || r.status !== 200) {
    return (
      <div className="page">
        <h1 className="page-title">Calendar</h1>
        <p className="form-error" role="alert">This page couldn't be loaded. Refresh in a moment.</p>
      </div>
    );
  }
  const selected = day && monthOf(day) === month ? day : monthOf(today) === month ? today : `${month}-01`;
  return (
    <div className="page cal-page">
      <CalendarBoard data={r.body} month={month} selected={selected} />
    </div>
  );
}
