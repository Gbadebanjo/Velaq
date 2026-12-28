/** Shown while a signed-in page's data is loading. Keeps the shell visible so navigation feels instant. */
export default function AppLoading() {
  return (
    <div style={{ padding: 20, display: "grid", gap: 12 }}>
      <div className="p-card" style={{ height: 120 }} aria-hidden="true" />
      <div className="p-card" style={{ height: 80 }} aria-hidden="true" />
      <div className="p-card" style={{ height: 200 }} aria-hidden="true" />
      <span className="p-mut p-sm" role="status" aria-live="polite">Loading…</span>
    </div>
  );
}
