import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyEmailPanel } from "@/components/auth/verify-email-panel";
import { env } from "@/env";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false } };

export default function VerifyEmailPage() {
  const devMailbox = env.APP_ENV !== "production" && !env.RESEND_API_KEY;
  return (
    <Suspense>
      <VerifyEmailPanel devMailbox={devMailbox} />
    </Suspense>
  );
}
