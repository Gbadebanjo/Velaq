import type { Metadata } from "next";
import { SignUpFlow } from "./SignUpFlow";

export const metadata: Metadata = { title: "Create your account · Velaq" };

export default function SignUpPage() {
  return <SignUpFlow />;
}
