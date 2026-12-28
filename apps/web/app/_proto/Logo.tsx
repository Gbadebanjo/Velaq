import Image from "next/image";

// The source PNG is 640×185, so width tracks height at that aspect ratio (≈3.46:1).
const RATIO = 640 / 185;

/** The Velaq logo, used on shared pages (invoice and profile). Follows the theme via the CSS .logo-swap rule. */
export function Logo({ height = 30 }: { height?: number }) {
  const width = Math.round(height * RATIO);
  return (
    <span className="logo-swap" style={{ height, display: "inline-flex", alignItems: "center" }}>
      <Image className="logo-l" src="/brand/logo-light.png" alt="Velaq" width={width} height={height} priority />
      <Image className="logo-d" src="/brand/logo-dark.png" alt="" aria-hidden="true" width={width} height={height} priority />
    </span>
  );
}
