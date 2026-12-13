import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";

/**
 * Role-based access control (spec §3, §12.5).
 *
 * - user:      regular account, no admin permissions
 * - moderator: reviews reports and listings, can view and ban users,
 *              but cannot change roles, impersonate or delete users
 * - content_reviewer: edits Travel Help (emergency numbers, links, articles)
 *              and handles "outdated information" reports (PLAN.md decision 10)
 * - admin:     everything, including customer support tickets, which can hold
 *              private documents and are deliberately admin only
 *
 * `listing` and `report` permissions are used from M7 onwards.
 */
export const statement = {
  ...defaultStatements,
  listing: ["moderate"],
  report: ["review"],
  settings: ["manage"],
  help: ["edit"],
  support: ["manage"],
} as const;

export const ac = createAccessControl(statement);

export const roles = {
  user: ac.newRole({ user: [], session: [] }),
  moderator: ac.newRole({
    user: ["list", "get", "ban"],
    session: ["list", "revoke"],
    listing: ["moderate"],
    report: ["review"],
  }),
  content_reviewer: ac.newRole({ user: [], session: [], help: ["edit"] }),
  admin: ac.newRole({
    ...adminAc.statements,
    listing: ["moderate"],
    report: ["review"],
    settings: ["manage"],
    help: ["edit"],
    support: ["manage"],
  }),
};

export type RoleName = keyof typeof roles;
export const ROLE_NAMES = Object.keys(roles) as RoleName[];

export const ROLE_LABELS: Record<RoleName, string> = {
  user: "User",
  moderator: "Moderator",
  content_reviewer: "Content reviewer",
  admin: "Admin",
};

export function roleLabel(role: string | null | undefined) {
  return ROLE_LABELS[(role ?? "user") as RoleName] ?? role ?? "User";
}

export type Permission =
  | "listing:moderate"
  | "report:review"
  | "user:ban"
  | "user:set-role"
  | "settings:manage"
  | "help:edit"
  | "support:manage";

/** Server-side permission check for staff pages and actions. */
export function hasPermission(role: string | null | undefined, permission: Permission) {
  const r = roles[(role ?? "user") as RoleName];
  if (!r) return false;
  const [resource, action] = permission.split(":");
  return r.authorize({ [resource]: [action] } as never).success;
}

export function isStaff(role: string | null | undefined) {
  return role === "admin" || role === "moderator" || role === "content_reviewer";
}
