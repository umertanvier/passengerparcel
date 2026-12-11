import { connection } from "next/server";
import { getDb } from "@/db";
import { searchPlaces } from "@/server/listings/search";

/** Search box autocomplete: GET /api/places?q=kar → countries and cities open for listings. */
export async function GET(request: Request) {
  await connection();
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 60);
  const places = await searchPlaces(getDb(), q);
  return Response.json(
    { places },
    { headers: { "Cache-Control": "public, max-age=600, stale-while-revalidate=3600" } },
  );
}
