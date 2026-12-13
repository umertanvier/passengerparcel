import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthHeader } from "@/components/auth/auth-header";
import { MemberRedirect } from "@/components/auth/member-redirect";
import { RegisterForm } from "@/components/auth/register-form";
import { SocialSignIn, SocialSignInError } from "@/components/auth/social-sign-in";
import { env } from "@/env";
import { enabledSocialProviders } from "@/server/auth";

export const metadata: Metadata = { title: "Create an account", robots: { index: false } };

export default function RegisterPage() {
  return (
    <>
      <AuthHeader
        title="Create your account"
        description="Publish journeys, save searches and get alerts. It’s free to sign up."
      />
      {/* Only the parts that read ?error= wait for the browser; the form loads normally. */}
      <div className="space-y-5">
        <Suspense>
          <MemberRedirect />
          <SocialSignInError />
        </Suspense>
        <RegisterForm
          alternatives={
            <Suspense>
              <SocialSignIn
                providers={enabledSocialProviders()}
                showUnconfigured={env.APP_ENV !== "production"}
                errorPage="/register"
              />
            </Suspense>
          }
        />
      </div>
    </>
  );
}
