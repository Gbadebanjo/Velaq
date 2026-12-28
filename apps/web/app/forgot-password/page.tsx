import type { Metadata } from "next";
import Link from "next/link";
import { AuthLayout } from "../_auth/AuthLayout";
import { ForgotPasswordForm } from "../_auth/forms";

export const metadata: Metadata = { title: "Reset your password · Velaq" };

export default function ForgotPasswordPage() {
  return (
    <AuthLayout
      scene="forgot"
      title="Reset your password"
      intro={<>We'll send a code to the email you signed up with.</>}
      footer={<Link href="/sign-in" className="p-lnk">‹ Back to sign in</Link>}
    >
      <ForgotPasswordForm />
    </AuthLayout>
  );
}
