import { describe, expect, it, vi } from "vitest";

const reportError = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/server/observability", () => ({ reportError }));

import { badgeCount } from "@/server/badge-count";

describe("menu badges", () => {
  it("shows the count", async () => {
    expect(await badgeCount(Promise.resolve(3))).toBe(3);
    expect(reportError).not.toHaveBeenCalled();
  });

  it("reports a failed count and carries on, so the page still opens", async () => {
    const error = new Error('relation "support_ticket" does not exist');
    expect(await badgeCount(Promise.reject(error))).toBe(0);
    expect(reportError).toHaveBeenCalledWith(error, expect.anything());
  });
});
