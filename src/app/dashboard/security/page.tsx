import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { headers } from "next/headers";
import {
  ChangePasswordForm,
  ConnectedAccounts,
  DeleteAccount,
  SetPasswordForm,
  SignOutEverywhere,
} from "@/components/dashboard/security-forms";
import { FACEBOOK_SIGN_IN_ENABLED } from "@/lib/social-sign-in";
import { enabledSocialProviders, getAuth, requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Account security" };

export default function SecurityPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Security />
    </Suspense>
  );
}

async function Security() {
  await requireUser("/dashboard/security");
  const accounts = await getAuth().api.listUserAccounts({ headers: await headers() });
  const connected = accounts.map((a) => ({ id: a.id, providerId: a.providerId }));
  const hasPassword = connected.some((a) => a.providerId === "credential");
  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-3xl font-bold text-navy">Account security</h1>
        <p className="mt-1 text-muted-foreground">
          Manage how you sign in, your devices and your account.
        </p>
      </div>
      <Panel
        title={FACEBOOK_SIGN_IN_ENABLED ? "Google and Facebook" : "Google"}
        description="Sign in with one click using an account you already have. We only get your name and email, and never post anything."
      >
        <ConnectedAccounts accounts={connected} available={enabledSocialProviders()} />
      </Panel>
      {hasPassword ? (
        <Panel title="Change password">
          <ChangePasswordForm />
        </Panel>
      ) : (
        <Panel
          title="Set a password"
          description="Optional. Lets you also sign in with your email address and a password."
        >
          <SetPasswordForm />
        </Panel>
      )}
      <Panel
        title="Signed-in devices"
        description="If you think someone else has access to your account, sign out everywhere else and change your password."
      >
        <SignOutEverywhere />
      </Panel>
      <Panel
        title="Delete account"
        description="Permanently delete your account and personal data. We’ll ask you to confirm by email first."
        danger
      >
        <DeleteAccount />
      </Panel>
    </div>
  );
}

function Panel({
  title,
  description,
  danger,
  children,
}: {
  title: string;
  description?: string;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={danger ? "rounded-3xl border border-destructive/25 p-6" : "rounded-3xl border p-6"}
    >
      <h2
        className={
          danger ? "text-lg font-semibold text-destructive" : "text-lg font-semibold text-navy"
        }
      >
        {title}
      </h2>
      {description && <p className="mt-1 mb-5 text-sm text-muted-foreground">{description}</p>}
      {!description && <div className="mb-5" />}
      {children}
    </section>
  );
}
