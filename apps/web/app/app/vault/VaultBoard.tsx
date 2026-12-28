"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { ACCEPT, VAULT_CATEGORIES, VAULT_PATH, type VaultCategory, type VaultFile, type VaultList, addedWords, contentUrl, expiryWords, kindOf, size } from "../../../lib/vault";
import { vaultCall } from "./actions";

const href = (category: string, q: string) => {
  const s = new URLSearchParams();
  if (category) s.set("category", category);
  if (q) s.set("q", q);
  const qs = s.toString();
  return qs ? `${VAULT_PATH}?${qs}` : VAULT_PATH;
};
const one = (c: VaultCategory) => VAULT_CATEGORIES.find((x) => x.id === c)?.one ?? "Other";

/** Document Vault (PER-002): storage used, what's expiring, then the documents themselves. */
export function VaultBoard({ data, category, q: initialQ }: { data: VaultList; category: string; q: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initialQ);
  const [chosen, setChosen] = useState<File | null>(null);
  const [opened, setOpened] = useState<VaultFile | null>(null);
  const [mounted, setMounted] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const used = Math.min(100, Math.round((data.usage.bytes / data.usage.allowance) * 100));

  useEffect(() => setMounted(true), []);

  const search = (v: string) => {
    setQ(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => router.replace(href(category, v.trim()), { scroll: false }), 350);
  };
  const pick = (from: HTMLElement) => {
    opener.current = from;
    picker.current?.click();
  };
  const show = (f: VaultFile, from: HTMLElement) => {
    opener.current = from;
    setOpened(f);
  };
  const back = (changed: boolean, removed = false) => {
    // A removed document's button is about to disappear, so focus goes to the heading instead.
    if (removed) opener.current = null;
    setChosen(null);
    setOpened(null);
    if (changed) router.refresh();
    requestAnimationFrame(() => (opener.current?.isConnected ? opener.current : document.getElementById("vault-title"))?.focus());
  };

  return (
    <>
      <header className="vault-head">
        <div>
          <h1 className="page-title" id="vault-title" tabIndex={-1}>Document Vault</h1>
          <p className="muted">Private to you, and encrypted when stored.</p>
        </div>
        <button type="button" className="btn primary vault-upload" onClick={(e) => pick(e.currentTarget)}>Upload a document</button>
      </header>
      <input
        ref={picker}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) setChosen(f);
        }}
      />

      <section className="vault-usage" aria-label="Storage">
        <div className="vault-usage-line">
          <span><strong>{data.usage.count}</strong> {data.usage.count === 1 ? "document" : "documents"}</span>
          <span>{size(data.usage.bytes)} of {size(data.usage.allowance)} used</span>
        </div>
        <div className={`vault-meter${used >= 90 ? " full" : ""}`} role="progressbar" aria-label="Storage used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={used}>
          <span style={{ width: `${Math.max(used, data.usage.bytes ? 2 : 0)}%` }} />
        </div>
      </section>

      {data.expiring.length && !category && !initialQ ? (
        <section className="vault-alerts" aria-labelledby="vault-alerts-h">
          <h2 id="vault-alerts-h">Needs attention</h2>
          <ul>
            {data.expiring.map((f) => {
              const w = expiryWords(f.expiresOn!, data.today);
              return (
                <li key={f.id}>
                  <button type="button" className={`vault-alert ${w.tone}`} onClick={(e) => show(f, e.currentTarget)}>
                    <span className="vault-alert-name">{f.name}</span>
                    <span className="vault-alert-when">{w.text}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <div className="notes-search">
        <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <label htmlFor="vault-q" className="sr-only">Search documents</label>
        <input id="vault-q" type="search" placeholder="Search documents" value={q} maxLength={100} autoComplete="off" onChange={(e) => search(e.target.value)} />
      </div>
      <nav className="notes-chips" aria-label="Kinds of document">
        <Link href={href("", initialQ)} className={`notes-chip${!category ? " on" : ""}`} aria-current={!category ? "page" : undefined}>All</Link>
        {VAULT_CATEGORIES.map((c) => (
          <Link key={c.id} href={href(category === c.id ? "" : c.id, initialQ)} className={`notes-chip${category === c.id ? " on" : ""}`} aria-current={category === c.id ? "page" : undefined}>
            {c.name}{data.usage.byCategory[c.id] ? <span className="notes-chip-n">{data.usage.byCategory[c.id]}</span> : null}
          </Link>
        ))}
      </nav>

      {data.files.length ? (
        <ul className="vault-list">
          {data.files.map((f) => {
            const w = f.expiresOn ? expiryWords(f.expiresOn, data.today) : null;
            const kind = kindOf(f.contentType);
            return (
              <li key={f.id}>
                <button type="button" className="vault-file" onClick={(e) => show(f, e.currentTarget)}>
                  <span className={`vault-thumb ${kind}`} aria-hidden="true">
                    {kind === "image" ? <img src={contentUrl(f.id)} alt="" loading="lazy" /> : <span>{kind === "pdf" ? "PDF" : "DOC"}</span>}
                  </span>
                  <span className="vault-file-main">
                    <span className="vault-file-name">{f.name}</span>
                    <span className="vault-file-meta">{one(f.category)} · {size(f.sizeBytes)} · {addedWords(f.createdAt)}</span>
                    {w ? <span className={`vault-badge ${w.tone}`}>{w.text}</span> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="notes-empty">
          <span className="notes-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" /></svg>
          </span>
          <p className="notes-empty-head">{initialQ || category ? "No documents match." : "Your vault is empty."}</p>
          <p className="muted">
            {initialQ || category
              ? "Try other words, or choose All."
              : "Keep your passport, NIN slip, certificates, tenancy agreement and receipts here, ready on your phone when you need them."}
          </p>
          {!initialQ && !category ? <button type="button" className="btn primary" onClick={(e) => pick(e.currentTarget)}>Upload your first document</button> : null}
        </div>
      )}

      {mounted
        ? createPortal(
            <button type="button" className="fab vault-fab" onClick={(e) => pick(e.currentTarget)}>
              <span aria-hidden="true">+</span> Upload
            </button>,
            document.body,
          )
        : null}
      <span className="fab-room" aria-hidden="true" />

      {chosen ? <UploadDialog file={chosen} maxBytes={data.usage.maxFileBytes} defaultCategory={(category || "other") as VaultCategory} onClose={back} /> : null}
      {opened ? <FileDialog file={opened} today={data.today} onClose={back} /> : null}
    </>
  );
}

function useModal(ref: React.RefObject<HTMLDialogElement | null>, focusId?: string) {
  useEffect(() => {
    ref.current?.showModal();
    if (focusId) document.getElementById(focusId)?.focus();
    document.documentElement.classList.add("modal-open");
    return () => document.documentElement.classList.remove("modal-open");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

function KindPicker({ value, onChange, labelId }: { value: VaultCategory; onChange: (v: VaultCategory) => void; labelId: string }) {
  return (
    <div className="vault-kinds" role="radiogroup" aria-labelledby={labelId}>
      {VAULT_CATEGORIES.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={value === c.id} className={`chip-btn${value === c.id ? " on" : ""}`} onClick={() => onChange(c.id)}>{c.one}</button>
      ))}
    </div>
  );
}

const OK_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];

function UploadDialog({ file, maxBytes, defaultCategory, onClose }: { file: File; maxBytes: number; defaultCategory: VaultCategory; onClose: (changed: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [name, setName] = useState(file.name.replace(/\.[a-z0-9]{1,5}$/i, "").slice(0, 120));
  const [category, setCategory] = useState<VaultCategory>(defaultCategory);
  const [expiresOn, setExpiresOn] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const xhr = useRef<XMLHttpRequest | null>(null);
  useModal(dialog, `${id}-name`);

  useEffect(() => {
    if (!file.type.startsWith("image/")) return;
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  // Checked here first so nobody waits for an upload that would be refused.
  const problem = file.size > maxBytes
    ? `This file is ${size(file.size)}. The limit is ${size(maxBytes)}: use a smaller file, or a lower-quality photo or scan.`
    : file.type && !OK_TYPES.includes(file.type) && !/\.(pdf|jpe?g|png|webp|docx)$/i.test(file.name)
      ? "Upload a PDF, a photo (JPG, PNG or WebP) or a Word document (.docx)."
      : "";

  const send = () => {
    if (!name.trim()) return setError("Give the document a name.");
    setError("");
    setProgress(0);
    const req = new XMLHttpRequest();
    xhr.current = req;
    req.open("POST", `${VAULT_PATH}/upload?${new URLSearchParams({ name, category, expiresOn })}`);
    req.setRequestHeader("content-type", "application/octet-stream");
    req.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
    req.onload = () => {
      let body: { message?: string; fields?: Record<string, string> } = {};
      try { body = JSON.parse(req.responseText); } catch { /* not JSON */ }
      if (req.status >= 200 && req.status < 300) return onClose(true);
      setProgress(null);
      setError(body.fields ? Object.values(body.fields)[0]! : body.message ?? "That didn't upload. Try again.");
    };
    req.onerror = () => {
      setProgress(null);
      setError("The upload stopped. Check your connection and try again.");
    };
    req.send(file);
  };
  const cancel = () => {
    xhr.current?.abort();
    onClose(false);
  };

  return (
    <dialog ref={dialog} className="cv-modal entry-modal" aria-labelledby={`${id}-h`} onCancel={(e) => { e.preventDefault(); cancel(); }} onClick={(e) => e.target === e.currentTarget && progress === null && cancel()}>
      <form className="cv-modal-box entry-box" noValidate onSubmit={(e) => { e.preventDefault(); if (!problem && progress === null) send(); }}>
        <header className="cv-modal-head">
          <h2 id={`${id}-h`}>Upload a document</h2>
          <button type="button" className="icon-btn cv-modal-close" aria-label="Cancel" onClick={cancel}>✕</button>
        </header>
        <div className="entry-body">
          <div className="vault-chosen">
            <span className={`vault-thumb ${kindOf(file.type)}`} aria-hidden="true">
              {preview ? <img src={preview} alt="" /> : <span>{kindOf(file.type) === "pdf" ? "PDF" : "DOC"}</span>}
            </span>
            <span className="vault-file-main">
              <span className="vault-file-name">{file.name}</span>
              <span className="vault-file-meta">{size(file.size)}</span>
            </span>
          </div>
          {problem ? <p className="form-error" role="alert">{problem}</p> : (
            <>
              <div className="field">
                <label htmlFor={`${id}-name`}>Name</label>
                <input id={`${id}-name`} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} disabled={progress !== null} />
              </div>
              <div className="field">
                <span className="field-label" id={`${id}-kind`}>Kind</span>
                <KindPicker value={category} onChange={setCategory} labelId={`${id}-kind`} />
              </div>
              <div className="field">
                <label htmlFor={`${id}-exp`}>Expiry date (optional)</label>
                <p className="field-hint">For passports, licences and certificates. Velaq flags it {60} days before.</p>
                <input id={`${id}-exp`} type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} disabled={progress !== null} />
              </div>
            </>
          )}
          {progress !== null ? (
            <div className="vault-progress" role="progressbar" aria-label="Uploading" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
              <span style={{ width: `${progress}%` }} />
            </div>
          ) : null}
          {error ? <p className="form-error" role="alert">{error}</p> : null}
        </div>
        <footer className="cv-modal-foot entry-foot">
          <button type="button" className="btn ghost" onClick={cancel}>Cancel</button>
          {!problem ? <button type="submit" className="btn primary" disabled={progress !== null}>{progress === null ? "Upload" : progress < 100 ? `Uploading… ${progress}%` : "Saving…"}</button> : null}
        </footer>
      </form>
    </dialog>
  );
}

function FileDialog({ file, today, onClose }: { file: VaultFile; today: string; onClose: (changed: boolean, removed?: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [f, setF] = useState({ name: file.name, category: file.category, expiresOn: file.expiresOn ?? "", notes: file.notes });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, start] = useTransition();
  const kind = kindOf(file.contentType);
  const w = file.expiresOn ? expiryWords(file.expiresOn, today) : null;
  useModal(dialog);

  const changed = f.name !== file.name || f.category !== file.category || f.expiresOn !== (file.expiresOn ?? "") || f.notes !== file.notes;
  const save = () =>
    start(async () => {
      const r = await vaultCall("PATCH", `/v1/vault/files/${file.id}`, { name: f.name, category: f.category, expiresOn: f.expiresOn || null, notes: f.notes });
      if (r.ok) return onClose(true);
      setErrors(r.fields ?? {});
      setMessage(r.fields ? "" : r.message ?? "");
    });
  const remove = () =>
    start(async () => {
      const r = await vaultCall("DELETE", `/v1/vault/files/${file.id}`);
      if (r.ok) return onClose(true, true);
      setMessage(r.message ?? "");
    });

  return (
    <dialog ref={dialog} className="cv-modal entry-modal vault-modal" aria-labelledby={`${id}-h`} onCancel={(e) => { e.preventDefault(); onClose(false); }} onClick={(e) => e.target === e.currentTarget && onClose(false)}>
      <form className="cv-modal-box entry-box" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        <header className="cv-modal-head">
          <h2 id={`${id}-h`} className="vault-modal-title">{file.name}</h2>
          <button type="button" className="icon-btn cv-modal-close" aria-label="Close" onClick={() => onClose(false)}>✕</button>
        </header>
        <div className="entry-body">
          <div className="vault-preview">
            {kind === "image" ? (
              <img src={contentUrl(file.id)} alt={file.name} />
            ) : kind === "pdf" ? (
              <iframe src={contentUrl(file.id)} title={file.name} className="vault-pdf" />
            ) : (
              <span className={`vault-thumb big doc`} aria-hidden="true"><span>DOC</span></span>
            )}
          </div>
          <div className="vault-open">
            <a className="btn ghost sm" href={contentUrl(file.id)} target="_blank" rel="noopener">Open</a>
            <a className="btn ghost sm" href={contentUrl(file.id, true)} download>Download</a>
            <span className="vault-file-meta">{size(file.sizeBytes)} · {addedWords(file.createdAt)}</span>
          </div>
          {w ? <p className={`vault-badge ${w.tone}`}>{w.text}</p> : null}
          <div className="field">
            <label htmlFor={`${id}-name`}>Name</label>
            <input id={`${id}-name`} value={f.name} maxLength={120} onChange={(e) => setF({ ...f, name: e.target.value })} aria-invalid={errors.name ? true : undefined} />
            {errors.name ? <p className="field-error">{errors.name}</p> : null}
          </div>
          <div className="field">
            <span className="field-label" id={`${id}-kind`}>Kind</span>
            <KindPicker value={f.category} onChange={(v) => setF({ ...f, category: v })} labelId={`${id}-kind`} />
          </div>
          <div className="field">
            <label htmlFor={`${id}-exp`}>Expiry date (optional)</label>
            <input id={`${id}-exp`} type="date" value={f.expiresOn} onChange={(e) => setF({ ...f, expiresOn: e.target.value })} aria-invalid={errors.expiresOn ? true : undefined} />
            {errors.expiresOn ? <p className="field-error">{errors.expiresOn}</p> : null}
          </div>
          <div className="field">
            <label htmlFor={`${id}-notes`}>Notes (optional)</label>
            <textarea id={`${id}-notes`} rows={2} maxLength={500} placeholder="e.g. Passport number is on page 2" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          </div>
          {message ? <p className="form-error" role="alert">{message}</p> : null}
        </div>
        <footer className="cv-modal-foot entry-foot">
          {confirm ? (
            <span className="entry-actions confirm">
              <span>Delete for good?</span>
              <button type="button" className="btn danger sm" disabled={busy} onClick={remove}>Delete</button>
              <button type="button" className="btn ghost sm" onClick={() => setConfirm(false)}>Keep</button>
            </span>
          ) : <button type="button" className="text-btn danger" onClick={() => setConfirm(true)}>Delete</button>}
          <button type="submit" className="btn primary" disabled={busy || !changed}>{busy ? "Saving…" : "Save changes"}</button>
        </footer>
      </form>
    </dialog>
  );
}
