import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { api } from "../../../lib/api";
import { NOTES_PATH, type NotesList } from "../../../lib/notes";
import { sessionToken } from "../../../lib/session";
import { NoteBoard } from "./NoteBoard";

export const metadata: Metadata = { title: "Notes · Velaq" };
export const dynamic = "force-dynamic";

export default async function NotesPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string; tag?: string }> }) {
  const p = await searchParams;
  const view = p.view === "archived" || p.view === "trash" ? p.view : "notes";
  const q = (p.q ?? "").slice(0, 100);
  const tag = (p.tag ?? "").slice(0, 30);
  const token = await sessionToken();
  if (!token) redirect(`/sign-in?next=${NOTES_PATH}`);
  const qs = new URLSearchParams({ view, q, tag }).toString();
  const r = await api<NotesList>("GET", `/v1/notes?${qs}`, { token }).catch(() => null);
  if (r?.status === 401) redirect(`/sign-in?next=${NOTES_PATH}`);
  if (!r || r.status !== 200) {
    return (
      <div className="page">
        <h1 className="page-title">Notes</h1>
        <p className="form-error" role="alert">This page couldn't be loaded. Refresh in a moment.</p>
      </div>
    );
  }
  return (
    <div className="page notes-page">
      <NoteBoard data={r.body} />
    </div>
  );
}
