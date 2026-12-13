import { reportError } from "./observability";

/**
 * A number shown in a menu. If it can't be counted, the menu goes without it:
 * a badge must never stop the dashboard or admin area from opening.
 */
export async function badgeCount(count: Promise<number>): Promise<number> {
  try {
    return await count;
  } catch (error) {
    await reportError(error, { routePath: "menu badge" });
    return 0;
  }
}
