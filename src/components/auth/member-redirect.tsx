"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { safeRedirectPath } from "@/lib/validation/auth";

/** Sends members who are already signed in past the sign-in and sign-up forms. */
export function MemberRedirect() {
  const router = useRouter();
  const next = safeRedirectPath(useSearchParams().get("next"));
  const signedIn = Boolean(authClient.useSession().data);
  useEffect(() => {
    if (signedIn) router.replace(next);
  }, [signedIn, next, router]);
  return null;
}
