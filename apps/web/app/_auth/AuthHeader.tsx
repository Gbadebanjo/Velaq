import Link from "next/link";
import { mark } from "../_proto/snippets";

/**
 * Lightweight header for the auth pages: just the brand and a "Sign in / Create account" pair.
 * One logo — the Velaq mark paired with the wordmark — that reads cleanly in both themes.
 */
export function AuthHeader({ showSignIn = true, showSignUp = true }: { showSignIn?: boolean; showSignUp?: boolean }) {
  return (
    <header className="p-auth-hd">
      <Link href="/" aria-label="Velaq home" className="p-auth-hd-brand">
        <span className="p-auth-hd-mark" dangerouslySetInnerHTML={{ __html: mark }} />
        <span className="p-auth-hd-word">Velaq</span>
      </Link>
      <nav className="p-auth-hd-r" aria-label="Account">
        {showSignIn ? <Link href="/sign-in" className="p-wb p-s p-sm" prefetch>Sign in</Link> : null}
        {showSignUp ? <Link href="/sign-up" className="p-wb p-p p-sm" prefetch>Start free</Link> : null}
      </nav>
    </header>
  );
}
