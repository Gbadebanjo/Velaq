"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { CALENDAR_PATH, type CalendarEvent, type CalendarRange, EVENT_REPEATS, type EventRepeat, addMonths, dayTitle, monthGrid, monthOf, monthTitle, whenWords } from "../../../lib/calendar";
import { NOTE_COLORS } from "../../../lib/notes";
import { calendarCall } from "./actions";

type Item =
  | { kind: "event"; key: string; event: CalendarEvent }
  | { kind: "task"; key: string; id: string; title: string; done: boolean; priority: number }
  | { kind: "goal"; key: string; id: string; name: string };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Calendar (PER-032): a month at a glance, and the chosen day's events, tasks and goal dates. */
export function CalendarBoard({ data, month, selected: initial }: { data: CalendarRange; month: string; selected: string }) {
  const [selected, setSelected] = useState(initial);
  const [editing, setEditing] = useState<CalendarEvent | "new" | null>(null);
  const [mounted, setMounted] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const grid = useMemo(() => monthGrid(month), [month]);

  useEffect(() => setSelected(initial), [initial]);
  useEffect(() => setMounted(true), []);

  // Everything on each day: all-day events, then timed ones, then tasks, then goal dates.
  const byDay = useMemo(() => {
    const map = new Map<string, Item[]>();
    const push = (d: string, i: Item) => map.set(d, [...(map.get(d) ?? []), i]);
    const sorted = [...data.events].sort((a, b) => Number(!!a.startTime) - Number(!!b.startTime) || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
    for (const e of sorted) {
      for (let d = e.date; d <= e.endDate && d <= data.to; d = addDay(d)) if (d >= data.from) push(d, { kind: "event", key: `${e.key}:${d}`, event: e });
    }
    for (const t of data.tasks) push(t.dueDate, { kind: "task", key: `t:${t.id}`, id: t.id, title: t.title, done: t.done, priority: t.priority });
    for (const g of data.goals) push(g.targetDate, { kind: "goal", key: `g:${g.id}`, id: g.id, name: g.name });
    return map;
  }, [data]);

  const pick = (d: string) => {
    setSelected(d);
    // Keeps the chosen day in the address without reloading the month.
    window.history.replaceState(null, "", `${CALENDAR_PATH}?month=${month}&day=${d}`);
  };
  const open = (e: CalendarEvent | "new", from: HTMLElement) => {
    opener.current = from;
    setEditing(e);
  };
  const close = () => {
    setEditing(null);
    // If the event's button went with it, focus moves to the day's heading instead.
    requestAnimationFrame(() => (opener.current?.isConnected ? opener.current : document.getElementById("cal-day-title"))?.focus());
  };

  const items = byDay.get(selected) ?? [];
  const isToday = selected === data.today;

  return (
    <>
      <header className="cal-head">
        <h1 className="page-title">Calendar</h1>
        <div className="cal-nav">
          <Link className="icon-btn cal-step" href={`${CALENDAR_PATH}?month=${addMonths(month, -1)}`} aria-label={`Previous month, ${monthTitle(addMonths(month, -1))}`}>‹</Link>
          <h2 className="cal-month" aria-live="polite">{monthTitle(month)}</h2>
          <Link className="icon-btn cal-step" href={`${CALENDAR_PATH}?month=${addMonths(month, 1)}`} aria-label={`Next month, ${monthTitle(addMonths(month, 1))}`}>›</Link>
          {monthOf(data.today) !== month || selected !== data.today ? (
            <Link className="btn ghost sm cal-today" href={`${CALENDAR_PATH}?day=${data.today}`}>Today</Link>
          ) : null}
          <button type="button" className="btn primary sm cal-new" onClick={(e) => open("new", e.currentTarget)}>+ New event</button>
        </div>
      </header>

      <div className="cal-layout">
        <section className="cal-grid-wrap" aria-label={`${monthTitle(month)}`}>
          <div className="cal-weekdays" aria-hidden="true">
            {WEEKDAYS.map((w) => <span key={w}><span className="long">{w}</span><span className="short">{w[0]}</span></span>)}
          </div>
          <div className="cal-grid">
            {grid.map((d) => {
              const list = byDay.get(d) ?? [];
              const out = monthOf(d) !== month;
              const n = list.length;
              return (
                <button
                  key={d}
                  type="button"
                  className={`cal-day${out ? " out" : ""}${d === data.today ? " today" : ""}${d === selected ? " on" : ""}`}
                  aria-pressed={d === selected}
                  aria-label={`${dayTitle(d)}${d === data.today ? ", today" : ""}${n ? `, ${n} ${n === 1 ? "item" : "items"}` : ""}`}
                  onClick={() => pick(d)}
                >
                  <span className="cal-num">{Number(d.slice(8))}</span>
                  {n ? (
                    <>
                      <span className="cal-dots" aria-hidden="true">
                        {list.slice(0, 3).map((i) => <i key={i.key} className={dotClass(i)} />)}
                      </span>
                      <span className="cal-chips" aria-hidden="true">
                        {list.slice(0, 3).map((i) => (
                          <span key={i.key} className={`cal-chip ${dotClass(i)}`}>{label(i)}</span>
                        ))}
                        {n > 3 ? <span className="cal-more">+{n - 3} more</span> : null}
                      </span>
                    </>
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>

        <section className="cal-agenda" aria-labelledby="cal-day-title">
          <h2 id="cal-day-title" className="cal-day-title" tabIndex={-1}>
            {dayTitle(selected)}
            {isToday ? <span className="cal-today-tag">Today</span> : null}
          </h2>
          {items.length ? (
            <ul className="cal-items">
              {items.map((i) =>
                i.kind === "event" ? (
                  <li key={i.key}>
                    <button type="button" className={`cal-item ev ${dotClass(i)}`} onClick={(e) => open(i.event, e.currentTarget)}>
                      <span className="cal-item-time">{whenWords(i.event, selected)}</span>
                      <span className="cal-item-title">{i.event.title}</span>
                      {i.event.location ? <span className="cal-item-meta">{i.event.location}</span> : null}
                      {i.event.repeat ? <span className="cal-item-meta">{EVENT_REPEATS.find((r) => r.id === i.event.repeat)?.name}</span> : null}
                    </button>
                  </li>
                ) : i.kind === "task" ? (
                  <li key={i.key}>
                    <Link href="/app/tasks?view=all" className={`cal-item task${i.done ? " done" : ""}`}>
                      <span className="cal-item-time">{i.done ? "Task · done" : "Task due"}</span>
                      <span className="cal-item-title">{i.title}</span>
                    </Link>
                  </li>
                ) : (
                  <li key={i.key}>
                    <Link href="/app/savings-goals" className="cal-item goal">
                      <span className="cal-item-time">Savings goal date</span>
                      <span className="cal-item-title">{i.name}</span>
                    </Link>
                  </li>
                ),
              )}
            </ul>
          ) : (
            <div className="cal-free">
              <p>Nothing on this day.</p>
              <button type="button" className="text-btn" onClick={(e) => open("new", e.currentTarget)}>+ Add an event</button>
            </div>
          )}
        </section>
      </div>

      {mounted
        ? createPortal(
            <button type="button" className="fab cal-fab" onClick={(e) => open("new", e.currentTarget)}>
              <span aria-hidden="true">+</span> New event
            </button>,
            document.body,
          )
        : null}
      <span className="fab-room" aria-hidden="true" />

      {editing ? <EventDialog event={editing === "new" ? null : editing} day={selected} onClose={close} onSaved={(d) => { if (monthOf(d) === month) pick(d); }} /> : null}
    </>
  );
}

const addDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
const dotClass = (i: Item) => (i.kind === "event" ? `k-ev c-${i.event.color ?? "blue"}` : i.kind === "task" ? `k-task${i.done ? " done" : ""}` : "k-goal");
const label = (i: Item) => (i.kind === "event" ? i.event.title : i.kind === "task" ? i.title : i.name);

function EventDialog({ event, day, onClose, onSaved }: { event: CalendarEvent | null; day: string; onClose: () => void; onSaved: (day: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [f, setF] = useState({
    title: event?.title ?? "",
    allDay: event ? !event.startTime : false,
    startsOn: event?.startsOn ?? day,
    endsOn: event?.endsOn ?? day,
    startTime: event?.startTime ?? "09:00",
    endTime: event?.endTime ?? "10:00",
    repeat: (event?.repeat ?? "") as EventRepeat | "",
    location: event?.location ?? "",
    notes: event?.notes ?? "",
    color: event?.color ?? null,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, start] = useTransition();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    dialog.current?.showModal();
    if (!event) document.getElementById(`${id}-title`)?.focus();
    document.documentElement.classList.add("modal-open");
    return () => document.documentElement.classList.remove("modal-open");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Moving the start date carries the end date along, keeping the event's length.
  const setStart = (v: string) =>
    setF((x) => {
      const span = Math.round((Date.parse(x.endsOn) - Date.parse(x.startsOn)) / 864e5);
      const end = v && !Number.isNaN(Date.parse(v)) ? new Date(Date.parse(v) + Math.max(0, span) * 864e5).toISOString().slice(0, 10) : x.endsOn;
      return { ...x, startsOn: v, endsOn: end };
    });

  const save = () =>
    start(async () => {
      const body = {
        title: f.title,
        startsOn: f.startsOn,
        endsOn: f.endsOn || f.startsOn,
        startTime: f.allDay ? null : f.startTime || null,
        endTime: f.allDay ? null : f.endTime || null,
        repeat: f.repeat || null,
        location: f.location,
        notes: f.notes,
        color: f.color,
      };
      const r = event ? await calendarCall("PATCH", `/v1/calendar/events/${event.id}`, body) : await calendarCall("POST", "/v1/calendar/events", body);
      if (r.ok) {
        onSaved(f.startsOn);
        return onClose();
      }
      setErrors(r.fields ?? {});
      setMessage(r.fields ? "" : r.message ?? "");
    });

  const remove = () =>
    start(async () => {
      const r = await calendarCall("DELETE", `/v1/calendar/events/${event!.id}`);
      if (r.ok) return onClose();
      setMessage(r.message ?? "");
    });

  const err = (k: string) => (errors[k] ? <p className="field-error">{errors[k]}</p> : null);

  return (
    <dialog ref={dialog} className="cv-modal entry-modal" aria-labelledby={`${id}-h`} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="cv-modal-box entry-box" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        <header className="cv-modal-head">
          <h2 id={`${id}-h`}>{event ? "Edit event" : "New event"}</h2>
          <button type="button" className="icon-btn cv-modal-close" aria-label="Close" onClick={onClose}>✕</button>
        </header>
        <div className="entry-body">
          <div className="field">
            <label htmlFor={`${id}-title`}>Name</label>
            <input id={`${id}-title`} value={f.title} maxLength={200} placeholder="e.g. Dentist, Ada's wedding" onChange={(e) => set("title", e.target.value)} aria-invalid={errors.title ? true : undefined} />
            {err("title")}
          </div>
          <label className="cal-switch">
            <input type="checkbox" role="switch" checked={f.allDay} onChange={(e) => set("allDay", e.target.checked)} />
            <span>All day</span>
          </label>
          <div className="cal-when">
            <div className="field">
              <label htmlFor={`${id}-sd`}>Starts</label>
              <input id={`${id}-sd`} type="date" value={f.startsOn} onChange={(e) => setStart(e.target.value)} aria-invalid={errors.startsOn ? true : undefined} />
              {err("startsOn")}
            </div>
            {!f.allDay ? (
              <div className="field">
                <label htmlFor={`${id}-st`}>Start time</label>
                <input id={`${id}-st`} type="time" value={f.startTime} onChange={(e) => set("startTime", e.target.value)} aria-invalid={errors.startTime ? true : undefined} />
                {err("startTime")}
              </div>
            ) : null}
            <div className="field">
              <label htmlFor={`${id}-ed`}>Ends</label>
              <input id={`${id}-ed`} type="date" value={f.endsOn} min={f.startsOn} onChange={(e) => set("endsOn", e.target.value)} aria-invalid={errors.endsOn ? true : undefined} />
              {err("endsOn")}
            </div>
            {!f.allDay ? (
              <div className="field">
                <label htmlFor={`${id}-et`}>End time</label>
                <input id={`${id}-et`} type="time" value={f.endTime} onChange={(e) => set("endTime", e.target.value)} aria-invalid={errors.endTime ? true : undefined} />
                {err("endTime")}
              </div>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor={`${id}-rep`}>Repeat</label>
            <select id={`${id}-rep`} value={f.repeat} onChange={(e) => set("repeat", e.target.value as typeof f.repeat)}>
              <option value="">Doesn't repeat</option>
              {EVENT_REPEATS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            {event?.repeat ? <p className="field-hint">Changes apply to every repeat.</p> : null}
          </div>
          <div className="field">
            <label htmlFor={`${id}-loc`}>Place (optional)</label>
            <input id={`${id}-loc`} value={f.location} maxLength={200} placeholder="e.g. Lekki Phase 1, or a meeting link" onChange={(e) => set("location", e.target.value)} />
            {err("location")}
          </div>
          <div className="field">
            <label htmlFor={`${id}-notes`}>Notes (optional)</label>
            <textarea id={`${id}-notes`} rows={3} maxLength={2000} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
          </div>
          <div className="field">
            <span className="field-label" id={`${id}-cl`}>Colour</span>
            <div className="note-colors" role="radiogroup" aria-labelledby={`${id}-cl`}>
              {NOTE_COLORS.map((c) => (
                <button key={c.id} type="button" role="radio" aria-checked={(f.color ?? "blue") === c.id} className={`note-swatch cal-swatch c-${c.id}`} title={c.name} aria-label={c.name} onClick={() => set("color", c.id)} />
              ))}
            </div>
          </div>
          {message ? <p className="form-error" role="alert">{message}</p> : null}
        </div>
        <footer className="cv-modal-foot entry-foot">
          {event ? (
            confirm ? (
              <span className="entry-actions confirm">
                <span>{event.repeat ? "Delete every repeat?" : "Delete this event?"}</span>
                <button type="button" className="btn danger sm" disabled={busy} onClick={remove}>Delete</button>
                <button type="button" className="btn ghost sm" onClick={() => setConfirm(false)}>Keep</button>
              </span>
            ) : <button type="button" className="text-btn danger" onClick={() => setConfirm(true)}>Delete</button>
          ) : <span />}
          <button type="submit" className="btn primary" disabled={busy}>{busy ? "Saving…" : event ? "Save changes" : "Add event"}</button>
        </footer>
      </form>
    </dialog>
  );
}
