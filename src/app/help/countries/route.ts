import { NextResponse, type NextRequest } from "next/server";

/** Fallback for the country picker without JavaScript: /help/countries?code=NG. */
export function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const c = code && /^[A-Za-z]{2}$/.test(code) ? code.toLowerCase() : null;
  return NextResponse.redirect(
    new URL(c ? `/help/countries/${c}` : "/help#emergency-numbers", request.url),
  );
}
