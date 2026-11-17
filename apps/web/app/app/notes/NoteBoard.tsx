"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { type ChecklistItem, NOTE_COLORS, type Note, type NoteColor, type NotesList, editedWords, newItemId, notesHref } from "../../../lib/notes";
import { noteCall } from "./actions";

/** Notes (PER-031): search, views and tags across the top, notes as cards, and an editor that saves as you type. */
export function NoteBoard({ data }: { data: NotesList }) {
  const router = useRouter();
  const [notes, setNotes] = useState(data.notes);
  const [editing, setEditing] = useState<Note | "new" | null>(null);
  const [q, setQ] = useState(data.q);
  const [mounted, setMounted] = useState(false);
  const [message, setMessage] = useState("");
  const opener = useRef<HTMLElement | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [, start] = useTransition();
  const trash = data.view === "trash";

  useEffect(() => setNotes(data.notes), [data.notes]);
  useEffect(() => setMounted(true), []);

  const open = (n: Note | "new", from: HTMLElement) => {
    opener.current = from;
    setEditing(n);
  };
  const close = (changed: boolean, removed = false) => {
    // A note moved out of this view takes its card with it, so focus goes to the heading instead.
    if (removed) opener.current = null;
    setEditing(null);
    if (changed) router.refresh();
    // If the note's card went with it (archived or trashed), focus moves to the page heading.
    requestAnimationFrame(() => (opener.current?.isConnected ? opener.current : document.getElementById("notes-title"))?.focus());
  };

  const search = (value: string) => {
    setQ(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => router.replace(notesHref({ view: data.view, q: value.trim(), tag: data.tag }), { scroll: false }), 350);
  };

  // Ticking a checklist line straight from its card.
  const toggleItem = (n: Note, itemId: string) => {
    const items = n.items.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i));
    setNotes((all) => all.map((x) => (x.id === n.id ? { ...x, items } : x)));
    start(async () => {
      const r = await noteCall("PATCH", `/v1/notes/${n.id}`, { items });
      if (r.message) {
        setMessage(r.message);
        setNotes(data.notes);
      }
    });
  };

  const pinned = data.view === "notes" ? notes.filter((n) => n.pinned) : [];
  const others = data.view === "notes" ? notes.filter((n) => !n.pinned) : notes;
  const filtered = !!(data.q || data.tag);
  const title = data.view === "archived" ? "Archived" : data.view === "trash" ? "Trash" : "Notes";

  const card = (n: Note) => (
    <NoteCard key={n.id} note={n} onOpen={(el) => open(n, el)} onToggle={trash ? undefined : (id) => toggleItem(n, id)} />
  );

  return (
    <>
      <header className="notes-head">
        <div>
          <h1 className="page-title" id="notes-title" tabIndex={-1}>{title}</h1>
          <p className="muted">
            {data.view === "notes" ? (data.counts.notes ? `${data.counts.notes} ${data.counts.notes === 1 ? "note" : "notes"}` : "Write things down before they slip away.")
              : data.view === "archived" ? "Kept out of the way, never deleted."
              : `Notes here are kept for ${data.trashDays} days, then cleared.`}
          </p>
        </div>
      </header>

      <div className="notes-search">
        <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <label htmlFor="notes-q" className="sr-only">Search notes</label>
        <input id="notes-q" type="search" placeholder="Search notes" value={q} maxLength={100} autoComplete="off" onChange={(e) => search(e.target.value)} />
      </div>

      <nav className="notes-chips" aria-label="Note views and tags">
        <Link href={notesHref({})} className={`notes-chip${data.view === "notes" && !data.tag ? " on" : ""}`} aria-current={data.view === "notes" && !data.tag ? "page" : undefined}>All notes</Link>
        {data.tags.map((t) => {
          const on = data.view === "notes" && data.tag === t.tag;
          return (
            <Link key={t.tag} href={notesHref({ tag: on ? "" : t.tag, q: data.q })} className={`notes-chip tag${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>
              #{t.tag}<span className="notes-chip-n">{t.count}</span>
            </Link>
          );
        })}
        <Link href={notesHref({ view: "archived" })} className={`notes-chip quiet${data.view === "archived" ? " on" : ""}`} aria-current={data.view === "archived" ? "page" : undefined}>
          Archived{data.counts.archived ? <span className="notes-chip-n">{data.counts.archived}</span> : null}
        </Link>
        <Link href={notesHref({ view: "trash" })} className={`notes-chip quiet${data.view === "trash" ? " on" : ""}`} aria-current={data.view === "trash" ? "page" : undefined}>
          Trash{data.counts.trash ? <span className="notes-chip-n">{data.counts.trash}</span> : null}
        </Link>
      </nav>

      {data.view === "notes" ? (
        <button type="button" className="notes-compose" onClick={(e) => open("new", e.currentTarget)}>
          <span aria-hidden="true">+</span> Take a note…
        </button>
      ) : null}

      {message ? <p className="form-error" role="alert">{message}</p> : null}

      {notes.length === 0 ? (
        <div className="notes-empty">
          <span className="notes-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M6 3h9l3 3v15H6Z" /><path d="M9 9h6M9 13h6M9 17h3" /></svg>
          </span>
          <p className="notes-empty-head">
            {filtered ? "No notes match." : data.view === "archived" ? "Nothing archived." : data.view === "trash" ? "The Trash is empty." : "No notes yet."}
          </p>
          <p className="muted">
            {filtered ? "Try other words, or clear the search."
              : data.view === "archived" ? "Archive a note to keep it out of your list without deleting it."
              : data.view === "trash" ? `Notes you remove stay here for ${data.trashDays} days, in case you need them back.`
              : "Tap “Take a note” to jot down ideas, lists, gate codes, anything."}
          </p>
        </div>
      ) : (
        <>
          {pinned.length ? (
            <section aria-labelledby="notes-pinned">
              <h2 className="notes-group" id="notes-pinned">Pinned</h2>
              <div className="notes-grid">{pinned.map(card)}</div>
            </section>
          ) : null}
          {others.length ? (
            <section aria-labelledby={pinned.length ? "notes-others" : "notes-title"}>
              {pinned.length ? <h2 className="notes-group" id="notes-others">Others</h2> : null}
              <div className="notes-grid">{others.map(card)}</div>
            </section>
          ) : null}
        </>
      )}

      {mounted && data.view === "notes"
        ? createPortal(
            <button type="button" className="fab" onClick={(e) => open("new", e.currentTarget)}>
              <span aria-hidden="true">+</span> New note
            </button>,
            document.body,
          )
        : null}
      {data.view === "notes" ? <span className="fab-room" aria-hidden="true" /> : null}

      {editing ? (
        <NoteEditor note={editing === "new" ? null : editing} tags={data.tags.map((t) => t.tag)} trashDays={data.trashDays} defaultTag={editing === "new" ? data.tag : ""} onClose={close} />
      ) : null}
    </>
  );
}

function NoteCard({ note, onOpen, onToggle }: { note: Note; onOpen: (el: HTMLElement) => void; onToggle?: (itemId: string) => void }) {
  const shown = note.items.slice(0, 6);
  const more = note.items.length - shown.length;
  const label = note.title || note.body.split("\n")[0]?.slice(0, 60) || note.items[0]?.text || "Note";
  return (
    <article className={`note-card${note.color ? ` c-${note.color}` : ""}`}>
      <button type="button" className="note-card-open" onClick={(e) => onOpen(e.currentTarget)} aria-label={`Open note: ${label}`} />
      {note.pinned ? (
        <span className="note-pin" title="Pinned" aria-label="Pinned">
          <PinIcon on />
        </span>
      ) : null}
      {note.title ? <h3 className="note-card-title">{note.title}</h3> : null}
      {note.body ? <p className="note-card-body">{note.body}</p> : null}
      {shown.length ? (
        <ul className="note-card-items">
          {shown.map((i) => (
            <li key={i.id} className={i.done ? "done" : ""}>
              {onToggle ? (
                <button type="button" role="checkbox" aria-checked={i.done} className="note-tick" aria-label={i.text} onClick={() => onToggle(i.id)}>
                  <CheckIcon />
                </button>
              ) : (
                <span className="note-tick" aria-hidden="true"><CheckIcon /></span>
              )}
              <span>{i.text}</span>
            </li>
          ))}
          {more > 0 ? <li className="note-card-more">+ {more} more</li> : null}
        </ul>
      ) : null}
      {note.tags.length ? (
        <p className="note-card-tags">{note.tags.map((t) => <span key={t}>#{t}</span>)}</p>
      ) : null}
    </article>
  );
}

type Draft = Pick<Note, "title" | "body" | "items" | "color" | "pinned" | "tags">;
const isEmpty = (d: Draft) => !d.title.trim() && !d.body.trim() && !d.items.some((i) => i.text.trim());

/** The editor. It saves a moment after typing stops, and once more when it closes. */
function NoteEditor({ note, tags: allTags, trashDays, defaultTag, onClose }: { note: Note | null; tags: string[]; trashDays: number; defaultTag: string; onClose: (changed: boolean, removed?: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const uid = useId();
  const readOnly = !!note?.deletedAt;
  const [d, setD] = useState<Draft>(() => ({
    title: note?.title ?? "",
    body: note?.body ?? "",
    items: note?.items ?? [],
    color: note?.color ?? null,
    pinned: note?.pinned ?? false,
    tags: note?.tags ?? (defaultTag ? [defaultTag] : []),
  }));
  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState(note?.updatedAt ?? "");
  const [tagText, setTagText] = useState("");
  const [focusItem, setFocusItem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const idRef = useRef<string | null>(note?.id ?? null);
  const latest = useRef(d);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dirty = useRef(false);
  const changed = useRef(false);
  const body = useRef<HTMLTextAreaElement>(null);
  latest.current = d;

  useEffect(() => {
    dialog.current?.showModal();
    // A new note starts in the title; an existing one at its first line, ready to read or carry on.
    if (!note) document.getElementById(`${uid}-t`)?.focus();
    else dialog.current?.querySelector<HTMLElement>(".note-back")?.blur();
    document.documentElement.classList.add("modal-open");
    return () => document.documentElement.classList.remove("modal-open");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The text box grows with its text.
  useEffect(() => {
    const t = body.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${t.scrollHeight}px`;
  }, [d.body]);

  useEffect(() => {
    if (!focusItem) return;
    document.getElementById(`${uid}-i-${focusItem}`)?.focus();
    setFocusItem(null);
  }, [focusItem, uid]);

  /** Queues one save of the latest draft; saves run one after another so a note is never created twice. */
  const save = () => {
    clearTimeout(timer.current);
    if (!dirty.current) return chain.current;
    dirty.current = false;
    chain.current = chain.current.then(async () => {
      const draft = latest.current;
      if (isEmpty(draft)) return;
      setStatus("saving");
      const payload = { ...draft, items: draft.items.filter((i) => i.text.trim()) };
      const r = idRef.current
        ? await noteCall<Note>("PATCH", `/v1/notes/${idRef.current}`, payload, false)
        : await noteCall<Note>("POST", "/v1/notes", payload, false);
      if (r.ok) {
        idRef.current = r.ok.id;
        changed.current = true;
        setUpdatedAt(r.ok.updatedAt);
        setStatus("saved");
        setError("");
      } else {
        dirty.current = true;
        setStatus("error");
        setError(r.message ?? "That didn't save. Try again.");
      }
    });
    return chain.current;
  };

  const edit = (patch: Partial<Draft>) => {
    if (readOnly) return;
    setD((x) => ({ ...x, ...patch }));
    dirty.current = true;
    setStatus("");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), 700);
  };

  const finish = async () => {
    if (busy) return;
    setBusy(true);
    await save();
    // A note emptied out is moved to the Trash rather than kept blank.
    if (idRef.current && isEmpty(latest.current) && !readOnly) {
      await noteCall("POST", `/v1/notes/${idRef.current}/trash`, { trashed: true }, false);
      changed.current = true;
    }
    // A failed save keeps the editor open with the message, so nothing typed is lost.
    if (dirty.current) {
      setBusy(false);
      return;
    }
    onClose(changed.current);
  };

  const act = async (what: "archive" | "unarchive" | "trash" | "restore") => {
    setBusy(true);
    await save();
    const id = idRef.current;
    if (!id) return onClose(changed.current);
    const r =
      what === "trash" || what === "restore"
        ? await noteCall("POST", `/v1/notes/${id}/trash`, { trashed: what === "trash" }, false)
        : await noteCall("PATCH", `/v1/notes/${id}`, { archived: what === "archive" }, false);
    if (r.message) {
      setError(r.message);
      setBusy(false);
      return;
    }
    onClose(true, true);
  };

  // Checklist editing.
  const setItem = (id: string, patch: Partial<ChecklistItem>) => edit({ items: d.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
  const addItem = (after?: string) => {
    const item = { id: newItemId(), text: "", done: false };
    const at = after ? d.items.findIndex((i) => i.id === after) + 1 : d.items.length;
    const items = [...d.items.slice(0, at), item, ...d.items.slice(at)];
    edit({ items });
    setFocusItem(item.id);
  };
  const removeItem = (id: string, focusPrev: boolean) => {
    const at = d.items.findIndex((i) => i.id === id);
    const items = d.items.filter((i) => i.id !== id);
    edit({ items });
    if (focusPrev && items.length) setFocusItem(items[Math.max(0, at - 1)]!.id);
  };

  const addTag = (raw: string) => {
    const t = raw.replace(/^#+/, "").replace(/\s+/g, " ").trim().toLocaleLowerCase().slice(0, 30);
    setTagText("");
    if (!t || d.tags.includes(t)) return;
    if (d.tags.length >= 10) return setError("Use at most 10 tags on a note.");
    edit({ tags: [...d.tags, t] });
  };

  const statusText = status === "saving" ? "Saving…" : status === "saved" ? "Saved" : status === "error" ? "Not saved" : updatedAt ? editedWords(updatedAt) : "";

  return (
    <dialog
      ref={dialog}
      className={`cv-modal note-modal${d.color ? ` c-${d.color}` : ""}`}
      aria-label={note ? "Edit note" : "New note"}
      onCancel={(e) => { e.preventDefault(); void finish(); }}
      onClick={(e) => e.target === e.currentTarget && void finish()}
    >
      <div className="cv-modal-box note-box">
        <header className="note-bar">
          <button type="button" className="icon-btn note-back" aria-label="Close" onClick={() => void finish()}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M15 5 8 12l7 7" /></svg>
          </button>
          <span className={`note-status${status === "error" ? " bad" : ""}`} role="status">{statusText}</span>
          {!readOnly ? (
            <button type="button" className={`icon-btn note-pin-btn${d.pinned ? " on" : ""}`} aria-pressed={d.pinned} aria-label={d.pinned ? "Unpin" : "Pin to the top"} title={d.pinned ? "Unpin" : "Pin to the top"} onClick={() => edit({ pinned: !d.pinned })}>
              <PinIcon on={d.pinned} />
            </button>
          ) : null}
        </header>

        <div className="note-body">
          {readOnly ? (
            <p className="note-banner">This note is in the Trash. Bring it back to change it.</p>
          ) : null}
          <label htmlFor={`${uid}-t`} className="sr-only">Title</label>
          {readOnly && !d.title ? null : <input id={`${uid}-t`} className="note-title-input" placeholder="Title" value={d.title} maxLength={200} readOnly={readOnly}
            onChange={(e) => edit({ title: e.target.value })}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); body.current?.focus(); } }} />}
          <label htmlFor={`${uid}-b`} className="sr-only">Note</label>
          <textarea id={`${uid}-b`} ref={body} className={`note-text${d.items.length ? " short" : ""}`} placeholder={readOnly ? "" : d.items.length ? "Add a few words (optional)" : "Note"} rows={d.items.length ? 1 : 3} value={d.body} maxLength={20000} readOnly={readOnly}
            onChange={(e) => edit({ body: e.target.value })} />

          {d.items.length ? (
            <ul className="note-items" aria-label="Checklist">
              {d.items.map((i) => (
                <li key={i.id} className={i.done ? "done" : ""}>
                  <button type="button" role="checkbox" aria-checked={i.done} className="note-tick" aria-label={i.text ? `Done: ${i.text}` : "Done"} disabled={readOnly} onClick={() => setItem(i.id, { done: !i.done })}>
                    <CheckIcon />
                  </button>
                  <input id={`${uid}-i-${i.id}`} value={i.text} maxLength={300} placeholder="List item" readOnly={readOnly} aria-label="Checklist item"
                    onChange={(e) => setItem(i.id, { text: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") { e.preventDefault(); addItem(i.id); }
                      else if (e.key === "Backspace" && !i.text) { e.preventDefault(); removeItem(i.id, true); }
                    }} />
                  {!readOnly ? (
                    <button type="button" className="icon-btn note-item-x" aria-label={`Remove ${i.text || "item"}`} onClick={() => removeItem(i.id, false)}>✕</button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {!readOnly ? (
            <button type="button" className="text-btn note-add-item" onClick={() => addItem()}>
              <span aria-hidden="true">+</span> {d.items.length ? "List item" : "Add a checklist"}
            </button>
          ) : null}

          <div className="note-tags">
            {d.tags.map((t) => (
              <span key={t} className="note-tag">
                #{t}
                {!readOnly ? <button type="button" aria-label={`Remove tag ${t}`} onClick={() => edit({ tags: d.tags.filter((x) => x !== t) })}>✕</button> : null}
              </span>
            ))}
            {!readOnly ? (
              <>
                <label htmlFor={`${uid}-tag`} className="sr-only">Add a tag</label>
                <input id={`${uid}-tag`} className="note-tag-input" placeholder={d.tags.length ? "Add tag" : "Add a tag, like work"} value={tagText} maxLength={31} list={`${uid}-tags`}
                  onChange={(e) => { const v = e.target.value; if (/[,\n]$/.test(v)) addTag(v.slice(0, -1)); else setTagText(v); }}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(tagText); } }}
                  onBlur={() => tagText && addTag(tagText)} />
                <datalist id={`${uid}-tags`}>{allTags.filter((t) => !d.tags.includes(t)).map((t) => <option key={t} value={t} />)}</datalist>
              </>
            ) : null}
          </div>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
        </div>

        <footer className="note-foot">
          {readOnly ? (
            <>
              <span className="muted small">Cleared {trashDays} days after it was removed.</span>
              <button type="button" className="btn primary" disabled={busy} onClick={() => void act("restore")}>Bring back</button>
            </>
          ) : (
            <>
              <div className="note-colors" role="radiogroup" aria-label="Colour">
                <button type="button" role="radio" aria-checked={!d.color} className="note-swatch none" title="No colour" aria-label="No colour" onClick={() => edit({ color: null })} />
                {NOTE_COLORS.map((c) => (
                  <button key={c.id} type="button" role="radio" aria-checked={d.color === c.id} className={`note-swatch c-${c.id}`} title={c.name} aria-label={c.name} onClick={() => edit({ color: c.id as NoteColor })} />
                ))}
              </div>
              <div className="note-actions">
                {idRef.current || note ? (
                  <>
                    <button type="button" className="text-btn" disabled={busy} onClick={() => void act(note?.archived ? "unarchive" : "archive")}>{note?.archived ? "Unarchive" : "Archive"}</button>
                    <button type="button" className="text-btn danger" disabled={busy} onClick={() => void act("trash")}>Move to Trash</button>
                  </>
                ) : null}
                <button type="button" className="btn primary sm" disabled={busy} onClick={() => void finish()}>Done</button>
              </div>
            </>
          )}
        </footer>
      </div>
    </dialog>
  );
}

function CheckIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 12.5 4 4 8-9" /></svg>
  );
}

function PinIcon({ on }: { on?: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={on ? "on" : ""}>
      <path d="M9 3h6l-1 6 4 4H6l4-4Z" />
      <path d="M12 13v8" />
    </svg>
  );
}
