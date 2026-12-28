import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthLayout } from "../_auth/AuthLayout";
import { VerifyEmailForm } from "../_auth/forms";

export const metadata: Metadata = { title: "Confirm your email · Velaq" };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ email?: string; next?: string }> }) {
  const { email, next } = await searchParams;
  if (!email) redirect("/sign-up");
  return (
    <AuthLayout
      scene="signup1"
      steps={[3, 3]}
      title="Check your email"
      intro={<>We sent a 6-digit code to <strong>{email}</strong>. It expires in 10 minutes.</>}
      footer={<>Wrong email address? <Link href="/sign-up" className="p-lnk">Start again</Link></>}
    >
      <VerifyEmailForm email={email} next={next ?? "/app"} />
    </AuthLayout>
  );
}
