import { connection } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { searchCities } from "@/server/listings/service";

const params = z.object({
  country: z
    .string()
    .regex(/^[A-Za-z]{2}$/)
    .transform((v) => v.toUpperCase()),
  q: z.string().max(60).default(""),
});

/** City autocomplete: GET /api/cities?country=GB&q=lon */
export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const parsed = params.safeParse({
    country: url.searchParams.get("country") ?? "",
    q: url.searchParams.get("q") ?? undefined,
  });
  if (!parsed.success) {
    return Response.json({ error: "Invalid parameters" }, { status: 400 });
  }
  const cities = await searchCities(getDb(), parsed.data.country, parsed.data.q);
  return Response.json(
    { cities: cities.map(({ id, name }) => ({ id, name })) },
    { headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
