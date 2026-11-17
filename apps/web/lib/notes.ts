/** Notes (PER-031): shared types for the Notes page. */
export const NOTES_PATH = "/app/notes";

export const NOTE_COLORS = [
  { id: "blue", name: "Blue" },
  { id: "green", name: "Green" },
  { id: "yellow", name: "Yellow" },
  { id: "orange", name: "Orange" },
  { id: "pink", name: "Pink" },
  { id: "purple", name: "Purple" },
  { id: "grey", name: "Grey" },
] as const;
export type NoteColor = (typeof NOTE_COLORS)[number]["id"];

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}
export interface Note {
  id: string;
  title: string;
  body: string;
  items: ChecklistItem[];
  color: NoteColor | null;
  pinned: boolean;
  tags: string[];
  archived: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
export type NotesView = "notes" | "archived" | "trash";
export interface NotesList {
  view: NotesView;
  q: string;
  tag: string;
  notes: Note[];
  tags: { tag: string; count: number }[];
  counts: { notes: number; archived: number; trash: number };
  trashDays: number;
}

/** The address of a Notes view, keeping only what's set. */
export function notesHref(p: { view?: NotesView; q?: string; tag?: string }): string {
  const s = new URLSearchParams();
  if (p.view && p.view !== "notes") s.set("view", p.view);
  if (p.q) s.set("q", p.q);
  if (p.tag) s.set("tag", p.tag);
  const qs = s.toString();
  return qs ? `${NOTES_PATH}?${qs}` : NOTES_PATH;
}

/** "Edited 14:05" today, "Edited 3 Nov" this year, "Edited 3 Nov 2025" before. */
export function editedWords(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const tz = "Africa/Lagos";
  const day = (x: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(x);
  if (day(d) === day(now)) return `Edited ${new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(d)}`;
  const sameYear = d.getUTCFullYear() === now.getUTCFullYear();
  return `Edited ${new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) }).format(d)}`;
}

export const newItemId = () => Math.random().toString(36).slice(2, 10);
