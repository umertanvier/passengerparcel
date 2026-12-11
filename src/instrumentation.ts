import type { Instrumentation } from "next";

/**
 * Server error reporting (Next.js instrumentation). Every error Next.js
 * catches while rendering, in route handlers, server actions or the proxy is
 * written as a JSON log line and, when SENTRY_DSN is set, sent to Sentry.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("./server/observability");
  await reportError(err, {
    method: request.method,
    path: request.path,
    routePath: context.routePath,
    routeType: context.routeType,
  });
};
