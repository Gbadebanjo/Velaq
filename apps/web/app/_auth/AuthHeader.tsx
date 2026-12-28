import Image from "next/image";
import Link from "next/link";

// Real logo file is 640×185, so width tracks height at that aspect ratio (≈3.46:1).
const LOGO_W = 640;
const LOGO_H = 185;
const LOGO_HEIGHT = 32;
const LOGO_WIDTH = Math.round((LOGO_HEIGHT * LOGO_W) / LOGO_H);

/**
 * Lightweight header for the auth pages: just the brand and a "Sign in / Create account" pair.
 * This replaces the marketing WebNav on these pages, which was 31KB of SSR per load — too much
 * weight for a screen whose job is a single form.
 */
export function AuthHeader({ showSignIn = true, showSignUp = true }: { showSignIn?: boolean; showSignUp?: boolean }) {
  return (
    <header className="p-auth-hd">
      <Link href="/" aria-label="Velaq home" className="p-auth-hd-brand">
        <span className="logo-swap" style={{ height: LOGO_HEIGHT, display: "inline-flex", alignItems: "center" }}>
          <Image className="logo-l" src="/brand/logo-light.png" alt="Velaq" width={LOGO_WIDTH} height={LOGO_HEIGHT} priority />
          <Image className="logo-d" src="/brand/logo-dark.png" alt="" aria-hidden="true" width={LOGO_WIDTH} height={LOGO_HEIGHT} priority />
        </span>
      </Link>
      <nav className="p-auth-hd-r" aria-label="Account">
        {showSignIn ? <Link href="/sign-in" className="p-wb p-s p-sm" prefetch>Sign in</Link> : null}
        {showSignUp ? <Link href="/sign-up" className="p-wb p-p p-sm" prefetch>Start free</Link> : null}
      </nav>
    </header>
  );
}
