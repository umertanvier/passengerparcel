import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildSentryEnvelope,
  parseSentryDsn,
  parseStack,
  reportError,
} from "@/server/observability";

const DSN = "https://abc123@o42.ingest.sentry.io/4501";

describe("parseSentryDsn", () => {
  it("builds the envelope URL", () => {
    expect(parseSentryDsn(DSN)).toEqual({
      envelopeUrl: "https://o42.ingest.sentry.io/api/4501/envelope/",
      publicKey: "abc123",
      dsn: DSN,
    });
  });

  it("rejects missing or malformed DSNs", () => {
    expect(parseSentryDsn(undefined)).toBeNull();
    expect(parseSentryDsn("not a url")).toBeNull();
    expect(parseSentryDsn("https://o42.ingest.sentry.io/4501")).toBeNull();
    expect(parseSentryDsn("http://abc@o42.ingest.sentry.io/4501")).toBeNull();
  });
});

describe("buildSentryEnvelope", () => {
  it("never includes the query string", () => {
    const target = parseSentryDsn(DSN)!;
    const { body } = buildSentryEnvelope(
      target,
      new Error("boom"),
      { method: "GET", path: "/alerts/unsubscribe?token=secret-token", routeType: "render" },
      { environment: "production" },
    );
    const lines = body.trim().split("\n");
    expect(lines).toHaveLength(3);
    const event = JSON.parse(lines[2]);
    expect(event.request.url).toBe("/alerts/unsubscribe");
    expect(body).not.toContain("secret-token");
    expect(event.exception.values[0]).toMatchObject({ type: "Error", value: "boom" });
    expect(event.environment).toBe("production");
  });
});

describe("parseStack", () => {
  it("returns frames oldest first", () => {
    const frames = parseStack(
      "Error: x\n    at inner (/app/a.js:1:2)\n    at outer (/app/b.js:3:4)",
    );
    expect(frames.map((f) => f.function)).toEqual(["outer", "inner"]);
    expect(frames[1]).toMatchObject({ filename: "/app/a.js", lineno: 1, colno: 2 });
  });
});

describe("reportError", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("only logs when no DSN is set", async () => {
    vi.stubEnv("SENTRY_DSN", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await reportError(new Error("quiet"), { path: "/x?y=1" });
    expect(fetchMock).not.toHaveBeenCalled();
    const line = JSON.parse(err.mock.calls[0][0] as string);
    expect(line).toMatchObject({ level: "error", message: "quiet", path: "/x" });
  });

  it("sends to Sentry when configured, and never throws", async () => {
    vi.stubEnv("SENTRY_DSN", DSN);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(reportError(new Error("loud"))).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      "https://o42.ingest.sentry.io/api/4501/envelope/",
      expect.objectContaining({ method: "POST" }),
    );
  });
});
