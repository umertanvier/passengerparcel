import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/server/auth";

// Resolved per request so the auth instance (and database) is created lazily.
export const GET = (request: Request) => toNextJsHandler(getAuth()).GET(request);
export const POST = (request: Request) => toNextJsHandler(getAuth()).POST(request);
