/**
 * Structured logs and optional error reporting.
 *
 * - log(): one JSON line per event on stdout/stderr, which Vercel's log
 *   viewer (and any log drain) can search and filter.
 * - reportError(): sends server errors to Sentry when SENTRY_DSN is set, using
 *   Sentry's standard envelope API (no SDK, so nothing wraps the build).
 *   Privacy: request headers, cookies, bodies and query strings are never
 *   sent (query strings can hold unsubscribe and sign-in tokens).
 *
 * No path aliases or server-only imports: src/instrumentation.ts loads this.
 */
import { randomUUID } from "node:crypto";

type Level = "debug" | "info" | "warn" | "error";

export function log(level: Level, message: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({ time: new Date().toISOString(), level, message, ...fields });
  if (level === "error" || level === "warn") console.error(line);
  else console.log(line);
}

export type SentryTarget = { envelopeUrl: string; publicKey: string; dsn: string };

/** "https://KEY@o1.ingest.sentry.io/123" → envelope URL and key; null if malformed. */
export function parseSentryDsn(dsn: string | undefined): SentryTarget | null {
  if (!dsn) return null;
  try {
    const u = new URL(dsn);
    const projectId = u.pathname.split("/").filter(Boolean).pop();
    if (!u.username || !projectId || !/^\d+$/.test(projectId) || u.protocol !== "https:") {
      return null;
    }
    const prefix = u.pathname.slice(0, u.pathname.lastIndexOf("/"));
    return {
      envelopeUrl: `${u.protocol}//${u.host}${prefix}/api/${projectId}/envelope/`,
      publicKey: u.username,
      dsn,
    };
  } catch {
    return null;
  }
}

type Frame = { function?: string; filename?: string; lineno?: number; colno?: number };

/** V8 stack text → Sentry frames (oldest call first, as Sentry expects). */
export function parseStack(stack: string | undefined): Frame[] {
  if (!stack) return [];
  const frames: Frame[] = [];
  for (const line of stack.split("\n").slice(1, 51)) {
    const m = line.match(/^\s*at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/);
    if (m) {
      frames.push({
        function: m[1] || "<anonymous>",
        filename: m[2],
        lineno: Number(m[3]),
        colno: Number(m[4]),
      });
    }
  }
  return frames.reverse();
}

export type ErrorContext = {
  method?: string;
  path?: string;
  routePath?: string;
  routeType?: string;
};

export function buildSentryEnvelope(
  target: SentryTarget,
  error: unknown,
  ctx: ErrorContext,
  meta: { environment: string; release?: string; now?: Date },
) {
  const err = error instanceof Error ? error : new Error(String(error));
  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String((error as { digest: unknown }).digest)
      : undefined;
  const eventId = randomUUID().replace(/-/g, "");
  const now = meta.now ?? new Date();
  const event = {
    event_id: eventId,
    timestamp: now.getTime() / 1000,
    platform: "node",
    level: "error",
    environment: meta.environment,
    release: meta.release,
    exception: {
      values: [
        { type: err.name, value: err.message, stacktrace: { frames: parseStack(err.stack) } },
      ],
    },
    tags: { route: ctx.routePath, route_type: ctx.routeType, digest },
    // Path only: never the query string, headers, cookies or body.
    request: ctx.path ? { method: ctx.method, url: ctx.path.split("?")[0] } : undefined,
  };
  const header = { event_id: eventId, sent_at: now.toISOString(), dsn: target.dsn };
  return {
    eventId,
    body: `${JSON.stringify(header)}\n${JSON.stringify({ type: "event" })}\n${JSON.stringify(event)}\n`,
  };
}

/** Logs the error and, if configured, sends it to Sentry. Never throws. */
export async function reportError(error: unknown, ctx: ErrorContext = {}) {
  const err = error instanceof Error ? error : new Error(String(error));
  log("error", err.message, {
    name: err.name,
    route: ctx.routePath,
    routeType: ctx.routeType,
    method: ctx.method,
    path: ctx.path?.split("?")[0],
    stack: err.stack,
  });
  const target = parseSentryDsn(process.env.SENTRY_DSN);
  if (!target) return;
  try {
    const { body } = buildSentryEnvelope(target, error, ctx, {
      environment: process.env.APP_ENV ?? "development",
      release: process.env.VERCEL_GIT_COMMIT_SHA,
    });
    await fetch(target.envelopeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${target.publicKey}, sentry_client=passengerparcel/1.0`,
      },
      body,
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Monitoring must never break a request.
  }
}
