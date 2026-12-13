import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Optimistic route protection: if there's no session cookie at all, send the
 * visitor straight to sign-in. This only checks that a cookie exists. Every
 * protected page still validates the session on the server.
 *
 * Only page visits are redirected. A form sent after the session ended goes
 * through to its action, which checks the session itself and answers "you've
 * been signed out", so the person keeps the page and what they typed.
 */
export function proxy(request: NextRequest) {
  const visit = request.method === "GET" || request.method === "HEAD";
  if (visit && !getSessionCookie(request)) {
    const url = new URL("/sign-in", request.url);
    url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*", "/admin"],
};
