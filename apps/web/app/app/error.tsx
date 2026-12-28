"use client";

import Link from "next/link";
import { useEffect } from "react";

/** Catches any unhandled error from a signed-in page and offers a recovery path. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Logged to the browser console in dev; in prod this fires through Next's reportError hook.
    console.error("App error:", error);
  }, [error]);
  return (
    <div className="p-card" style={{ margin: 20, padding: 24, maxWidth: 560 }}>
      <h2 style={{ marginBottom: 8 }}>Something went wrong</h2>
      <p className="p-mut" style={{ marginBottom: 16 }}>
        We couldn't load this page. Try again in a moment, or go back to your home.
      </p>
      {error.digest ? <p className="p-mut p-sm" style={{ marginBottom: 16 }}>Reference: {error.digest}</p> : null}
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" className="p-wb p-p p-sm" onClick={reset}>Try again</button>
        <Link className="p-wb p-s p-sm" href="/app">Go home</Link>
      </div>
    </div>
  );
}
