import "server-only";
import { notFound } from "next/navigation";
import { getCurrentUser, requireUser } from "@/server/auth";
import { hasPermission, isStaff, type Permission } from "@/server/auth/permissions";
import type { Staff } from "@/server/moderation/service";

/**
 * For admin pages. Signed-out visitors go to sign-in; signed-in non-staff get
 * a plain 404, so the admin area isn't advertised.
 */
export async function requireStaff(returnTo: string, permission?: Permission): Promise<Staff> {
  const user = await requireUser(returnTo);
  if (!isStaff(user.role) || (permission && !hasPermission(user.role, permission))) notFound();
  return { id: user.id, email: user.email, role: user.role };
}

/** For admin server actions: returns null instead of redirecting. */
export async function getStaff(): Promise<Staff | null> {
  const user = await getCurrentUser();
  if (!user || !isStaff(user.role)) return null;
  return { id: user.id, email: user.email, role: user.role };
}
