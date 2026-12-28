"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { taskCall } from "../tasks/actions";

export interface TodayTask {
  id: string;
  title: string;
  due: string;
  late: boolean;
  done: boolean;
}

/** Today's tasks on the home card, as designed. Ticking one completes it with the Tasks API. */
export function TodayTasks({ tasks }: { tasks: TodayTask[] }) {
  const router = useRouter();
  const [done, setDone] = useState<Set<string>>(new Set(tasks.filter((t) => t.done).map((t) => t.id)));
  const [error, setError] = useState("");
  const [, start] = useTransition();
  if (!tasks.length) return <div className="p-mut p-sm">Nothing due today.</div>;
  const toggle = (id: string) => {
    const on = !done.has(id);
    setDone((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
    setError("");
    start(async () => {
      const r = await taskCall("POST", `/v1/tasks/${id}/complete`, { done: on });
      if (r.message) {
        setError(r.message);
        setDone((s) => { const n = new Set(s); if (on) n.delete(id); else n.add(id); return n; });
      } else router.refresh();
    });
  };
  return (
    <>
      {tasks.map((t) => (
        <div key={t.id} className={`p-h2-task${done.has(t.id) ? " p-done" : ""}`} role="checkbox" aria-checked={done.has(t.id)} tabIndex={0}
          onClick={(e) => { e.preventDefault(); toggle(t.id); }} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(t.id); } }}>
          <span className="p-h2-ck">{done.has(t.id) ? "✓" : ""}</span>
          <div><b>{t.title}</b><div className={`p-mut p-sm${t.late && !done.has(t.id) ? " p-late" : ""}`}>{t.due}</div></div>
        </div>
      ))}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </>
  );
}
