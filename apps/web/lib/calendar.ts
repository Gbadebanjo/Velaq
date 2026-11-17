/** Calendar (PER-032): shared types and date helpers for the Calendar page. */
export const CALENDAR_PATH = "/app/calendar";

export type EventRepeat = "daily" | "weekly" | "monthly" | "yearly";
export interface CalendarEvent {
  id: string;
  key: string;
  title: string;
  date: string;
  endDate: string;
  startsOn: string;
  endsOn: string;
  startTime: string | null;
  endTime: string | null;
  location: string;
  notes: string;
  repeat: EventRepeat | null;
  color: string | null;
}
export interface CalendarRange {
  from: string;
  to: string;
  today: string;
  events: CalendarEvent[];
  tasks: { id: string; title: string; dueDate: string; priority: number; done: boolean }[];
  goals: { id: string; name: string; targetDate: string }[];
}

export const EVENT_REPEATS: { id: EventRepeat; name: string }[] = [
  { id: "daily", name: "Every day" },
  { id: "weekly", name: "Every week" },
  { id: "monthly", name: "Every month" },
  { id: "yearly", name: "Every year" },
];

const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
export const addDays = (d: string, n: number) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
export const monthOf = (d: string) => d.slice(0, 7);
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
/** The 42 days (six weeks, Monday first) shown for a month. */
export function monthGrid(month: string): string[] {
  const first = `${month}-01`;
  const weekday = (new Date(ms(first)).getUTCDay() + 6) % 7;
  const start = addDays(first, -weekday);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o }).format(new Date(ms(d)));
export const monthTitle = (month: string) => fmt(`${month}-01`, { month: "long", year: "numeric" });
export const dayTitle = (d: string) => fmt(d, { weekday: "long", day: "numeric", month: "long" });
export const shortDay = (d: string) => fmt(d, { weekday: "short", day: "numeric", month: "short" });
/** "09:30" → "9:30am". */
export function clock(t: string): string {
  const [h, m] = t.split(":").map(Number) as [number, number];
  const ap = h < 12 ? "am" : "pm";
  const h12 = h % 12 || 12;
  return m ? `${h12}:${String(m).padStart(2, "0")}${ap}` : `${h12}${ap}`;
}
/** The time words for an event on one of its days. */
export function whenWords(e: CalendarEvent, day: string): string {
  const multi = e.endDate > e.date;
  if (!e.startTime || !e.endTime) return multi ? `All day · until ${shortDay(e.endDate)}` : "All day";
  if (!multi) return `${clock(e.startTime)} – ${clock(e.endTime)}`;
  if (day === e.date) return `From ${clock(e.startTime)}`;
  if (day === e.endDate) return `Until ${clock(e.endTime)}`;
  return "All day";
}
