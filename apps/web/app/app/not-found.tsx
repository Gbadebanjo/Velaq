import Link from "next/link";

/** Signed-in 404: a signed-in person who hits an unknown /app/... URL. */
export default function AppNotFound() {
  return (
    <div className="p-card" style={{ margin: 20, padding: 24, maxWidth: 520 }}>
      <h2 style={{ marginBottom: 8 }}>This page isn't here</h2>
      <p className="p-mut" style={{ marginBottom: 16 }}>The link you followed may be broken, or the page moved.</p>
      <Link className="p-wb p-p p-sm" href="/app">Back to home</Link>
    </div>
  );
}
