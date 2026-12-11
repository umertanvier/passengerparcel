"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormAlert, FormField, fieldErrors } from "@/components/forms/form-field";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import {
  SOCIAL_PROVIDERS,
  isSocialProviderId,
  socialErrorMessage,
  type SocialProviderId,
} from "@/lib/social-sign-in";
import { PASSWORD_MIN, resetPasswordSchema } from "@/lib/validation/auth";
import { setPasswordAction } from "@/app/dashboard/security/actions";

const SOCIAL_PROVIDER_IDS = Object.keys(SOCIAL_PROVIDERS) as SocialProviderId[];

type Status = { tone: "success" | "error"; text: string } | null;

export function ChangePasswordForm() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);
    const form = event.currentTarget;
    const data = new FormData(form);
    const current = String(data.get("current") ?? "");
    const parsed = resetPasswordSchema.safeParse({
      password: data.get("password"),
      confirm: data.get("confirm"),
    });
    const errs = parsed.success ? {} : fieldErrors(parsed.error.issues);
    if (!current) errs.current = "Enter your current password";
    if (!parsed.success || !current) {
      setErrors(errs);
      return;
    }
    setErrors({});
    setPending(true);
    const { error } = await authClient.changePassword({
      currentPassword: current,
      newPassword: parsed.data.password,
      revokeOtherSessions: true,
    });
    setPending(false);
    if (error) {
      setStatus({ tone: "error", text: authErrorMessage(error) });
      return;
    }
    form.reset();
    setStatus({
      tone: "success",
      text: "Password changed. You’ve been signed out on your other devices.",
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-md space-y-5">
      {status && <FormAlert tone={status.tone}>{status.text}</FormAlert>}
      <FormField
        label="Current password"
        name="current"
        type="password"
        autoComplete="current-password"
        error={errors.current}
      />
      <FormField
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN} characters.`}
        error={errors.password}
      />
      <FormField
        label="Confirm new password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        error={errors.confirm}
      />
      <Button type="submit" size="lg" className="h-11 px-6" disabled={pending}>
        {pending ? "Saving…" : "Change password"}
      </Button>
    </form>
  );
}

export function SignOutEverywhere() {
  const [status, setStatus] = useState<Status>(null);
  const [pending, setPending] = useState(false);

  async function onClick() {
    setPending(true);
    const { error } = await authClient.revokeOtherSessions();
    setPending(false);
    setStatus(
      error
        ? { tone: "error", text: authErrorMessage(error) }
        : { tone: "success", text: "You’ve been signed out on all other devices." },
    );
  }

  return (
    <div className="space-y-4">
      {status && <FormAlert tone={status.tone}>{status.text}</FormAlert>}
      <Button
        variant="outline"
        size="lg"
        className="h-11 px-5"
        onClick={onClick}
        disabled={pending}
      >
        {pending ? "Signing out…" : "Sign out of other devices"}
      </Button>
    </div>
  );
}

export function DeleteAccount() {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const [pending, setPending] = useState(false);

  async function onConfirm() {
    setPending(true);
    const { error } = await authClient.deleteUser({ callbackURL: "/sign-in?deleted=1" });
    setPending(false);
    if (error) {
      setStatus({ tone: "error", text: authErrorMessage(error) });
      return;
    }
    setConfirming(false);
    setStatus({
      tone: "success",
      text: "Check your email. We’ve sent a link to confirm deleting your account. Nothing is deleted until you open it.",
    });
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {status && <FormAlert tone={status.tone}>{status.text}</FormAlert>}
      {confirming ? (
        <div className="space-y-4 rounded-2xl border border-destructive/30 bg-destructive/5 p-5">
          <p className="text-sm leading-6">
            We’ll email you a confirmation link. Opening it permanently deletes your account,
            profile and sessions. This can’t be undone.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="destructive"
              size="lg"
              className="h-11 px-5"
              onClick={onConfirm}
              disabled={pending}
            >
              {pending ? "Sending…" : "Email me the confirmation link"}
            </Button>
            <Button
              variant="ghost"
              size="lg"
              className="h-11 px-5"
              onClick={() => setConfirming(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant="destructive"
          size="lg"
          className="h-11 px-5"
          onClick={() => setConfirming(true)}
        >
          Delete my account…
        </Button>
      )}
    </div>
  );
}

export type ConnectedAccount = { id: string; providerId: string };

/**
 * Lets people connect Google (and see or remove Google/Facebook) so they can
 * sign in with one click. The last way to sign in can't be removed.
 */
export function ConnectedAccounts({
  accounts,
  available,
}: {
  accounts: ConnectedAccount[];
  available: SocialProviderId[];
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [status, setStatus] = useState<Status>(() => {
    const linked = params.get("linked");
    if (linked && isSocialProviderId(linked)) {
      return { tone: "success", text: `${SOCIAL_PROVIDERS[linked].label} is now connected.` };
    }
    const error = socialErrorMessage(params.get("error"));
    return error ? { tone: "error", text: error } : null;
  });
  const [pending, setPending] = useState<string | null>(null);
  const hasPassword = accounts.some((a) => a.providerId === "credential");
  const ids = SOCIAL_PROVIDER_IDS.filter(
    (id) => available.includes(id) || accounts.some((a) => a.providerId === id),
  );

  async function connect(provider: SocialProviderId) {
    setStatus(null);
    setPending(provider);
    const { error } = await authClient.linkSocial({
      provider,
      callbackURL: `/dashboard/security?linked=${provider}`,
      errorCallbackURL: "/dashboard/security",
    });
    if (error) {
      setPending(null);
      setStatus({ tone: "error", text: authErrorMessage(error) });
    }
  }

  async function disconnect(account: ConnectedAccount) {
    setStatus(null);
    setPending(account.providerId);
    const { error } = await authClient.unlinkAccount({ accountId: account.id });
    setPending(null);
    if (error) {
      setStatus({ tone: "error", text: authErrorMessage(error) });
      return;
    }
    const label = isSocialProviderId(account.providerId)
      ? SOCIAL_PROVIDERS[account.providerId].label
      : "That account";
    setStatus({ tone: "success", text: `${label} has been disconnected.` });
    router.replace("/dashboard/security");
    router.refresh();
  }

  if (ids.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Google and Facebook sign-in aren’t available yet.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {status && <FormAlert tone={status.tone}>{status.text}</FormAlert>}
      <ul className="divide-y rounded-2xl border">
        {ids.map((id) => {
          const account = accounts.find((a) => a.providerId === id);
          const isLast = Boolean(account) && accounts.length <= 1;
          // Facebook doesn't confirm email addresses, so it can't be added to an
          // existing account (see create-auth.ts). It can still be removed.
          const canConnect = !account && id === "google" && available.includes(id);
          return (
            <li key={id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-medium text-navy">{SOCIAL_PROVIDERS[id].label}</p>
                <p className="text-sm text-muted-foreground">
                  {account
                    ? isLast
                      ? "Connected. This is your only way to sign in, so set a password before removing it."
                      : "Connected. You can sign in with one click."
                    : canConnect
                      ? "Not connected."
                      : "Not connected. Facebook can be used to create a new account, but can’t be added to an existing one because Facebook doesn’t confirm email addresses."}
                </p>
              </div>
              {account ? (
                <Button
                  variant="outline"
                  className="h-10 px-4"
                  onClick={() => disconnect(account)}
                  disabled={pending !== null || isLast}
                >
                  {pending === id ? "Disconnecting…" : "Disconnect"}
                </Button>
              ) : canConnect ? (
                <Button
                  variant="outline"
                  className="h-10 px-4"
                  onClick={() => connect(id)}
                  disabled={pending !== null}
                >
                  {pending === id ? "Opening Google…" : "Connect"}
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {!hasPassword && (
        <p className="text-sm text-muted-foreground">
          You sign in with {accounts.length === 1 ? "this account" : "these accounts"} only. Set a
          password below if you also want to sign in with your email.
        </p>
      )}
    </div>
  );
}

/** For accounts created with Google or Facebook, which have no password yet. */
export function SetPasswordForm() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = {
      password: String(data.get("password") ?? ""),
      confirm: String(data.get("confirm") ?? ""),
    };
    const parsed = resetPasswordSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    setPending(true);
    const result = await setPasswordAction(input);
    setPending(false);
    if (!result.ok) {
      if (result.errors) setErrors(result.errors);
      if (result.formError) setStatus({ tone: "error", text: result.formError });
      return;
    }
    form.reset();
    setStatus({ tone: "success", text: "Password set. You can now also sign in with your email." });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-md space-y-5">
      {status && <FormAlert tone={status.tone}>{status.text}</FormAlert>}
      <FormField
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN} characters.`}
        error={errors.password}
      />
      <FormField
        label="Confirm new password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        error={errors.confirm}
      />
      <Button type="submit" size="lg" className="h-11 px-6" disabled={pending}>
        {pending ? "Saving…" : "Set password"}
      </Button>
    </form>
  );
}
