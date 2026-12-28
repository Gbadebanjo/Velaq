"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** A quick action, drawn exactly as designed: opens the feature when it's ready, otherwise says it's on the way. */
export function SoonLink({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  const router = useRouter();
  const [note, setNote] = useState(false);
  const act = () => {
    if (href) return router.push(href);
    setNote(true);
    setTimeout(() => setNote(false), 2200);
  };
  return (
    <span role={href ? "link" : "button"} tabIndex={0} aria-label={href ? label : `${label} (coming soon)`} onClick={act}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); act(); } }}>
      {children}
      {note ? <em className="p-soon-tip" role="status">Coming soon</em> : null}
    </span>
  );
}
