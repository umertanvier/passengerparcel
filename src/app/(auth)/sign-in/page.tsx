import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthHeader } from "@/components/auth/auth-header";
import { MemberRedirect } from "@/components/auth/member-redirect";
import { SignInForm } from "@/components/auth/sign-in-form";
import { SocialSignIn, SocialSignInError } from "@/components/auth/social-sign-in";
import { env } from "@/env";
import { enabledSocialProviders } from "@/server/auth";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function SignInPage() {
  return (
    <>
      <AuthHeader title="Welcome back" description="Sign in to manage your listings and alerts." />
      <div className="space-y-5">
        <Suspense>
          <MemberRedirect />
          <SocialSignInError />
        </Suspense>
        <Suspense>
          <SignInForm
            alternatives={
              <Suspense>
                <SocialSignIn
                  providers={enabledSocialProviders()}
                  showUnconfigured={env.APP_ENV !== "production"}
                  errorPage="/sign-in"
                />
              </Suspense>
            }
          />
        </Suspense>
      </div>
    </>
  );
}
