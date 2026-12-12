"use client";

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { authClient } from "@/lib/auth-client";

/**
 * A link that goes somewhere different for signed-in members, e.g. "publish
 * your journey" opens sign-up for visitors but the listing form for members.
 *
 * The page HTML (and search engines) get the visitor link; once the browser
 * knows a member is signed in, the link and its text switch over.
 */
export function MemberLink({
  href,
  memberHref,
  children,
  memberChildren,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & {
  href: string;
  memberHref: string;
  memberChildren?: ReactNode;
}) {
  const { data } = authClient.useSession();
  const member = Boolean(data);
  return (
    <Link href={member ? memberHref : href} {...props}>
      {member && memberChildren !== undefined ? memberChildren : children}
    </Link>
  );
}
