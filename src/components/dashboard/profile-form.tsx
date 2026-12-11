"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormAlert, FormField } from "@/components/forms/form-field";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { displayNameSchema } from "@/lib/validation/auth";

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | undefined>();
  const [status, setStatus] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);
    const parsed = displayNameSchema.safeParse(new FormData(event.currentTarget).get("name"));
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    setPending(true);
    const { error } = await authClient.updateUser({ name: parsed.data });
    setPending(false);
    if (error) {
      setStatus({ tone: "error", text: authErrorMessage(error) });
      return;
    }
    setStatus({ tone: "success", text: "Profile saved." });
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-md space-y-5">
      {status && <FormAlert tone={status.tone}>{status.text}</FormAlert>}
      <FormField
        label="Display name"
        name="name"
        defaultValue={name}
        autoComplete="nickname"
        hint="Listings show your first name and last initial, e.g. “Alice S.”"
        error={error}
      />
      <FormField
        label="Email"
        name="email"
        type="email"
        value={email}
        readOnly
        disabled
        hint="Used to sign in. Never shown publicly. Contact support to change it."
      />
      <Button type="submit" size="lg" className="h-11 px-6" disabled={pending}>
        {pending ? "Saving…" : "Save changes"}
      </Button>
    </form>
  );
}
