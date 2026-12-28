import Link from "next/link";

/** Top-level 404: unknown public URL. The design is simple so this works before fonts load. */
export default function NotFound() {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
      <div>
        <h1 style={{ fontSize: "2rem", fontWeight: 700, marginBottom: 8 }}>Page not found</h1>
        <p style={{ color: "#5b6b82", marginBottom: 20 }}>The link you followed may be broken.</p>
        <Link className="p-wb p-p" href="/">Go to Velaq</Link>
      </div>
    </main>
  );
}
