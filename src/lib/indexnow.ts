/**
 * IndexNow tells Bing (and the search engines that share its feed) which pages
 * changed, so they're read sooner. Google doesn't use it; it has the sitemap.
 * The key isn't a secret: it proves we control the site, and is served at
 * /<key>.txt (public/89931e04bb090af3a6ccb4a9d6af495a.txt).
 */
export const INDEXNOW_KEY = "89931e04bb090af3a6ccb4a9d6af495a";
const ENDPOINT = "https://api.indexnow.org/indexnow";

export function indexNowBody(siteUrl: string, paths: readonly string[]) {
  return {
    host: new URL(siteUrl).host,
    key: INDEXNOW_KEY,
    keyLocation: new URL(`/${INDEXNOW_KEY}.txt`, siteUrl).toString(),
    urlList: [...new Set(paths)].map((p) => new URL(p, siteUrl).toString()),
  };
}

/** Sends up to 10,000 pages. Never throws: being indexed sooner is a bonus, not a job to fail. */
export async function submitToIndexNow(
  siteUrl: string,
  paths: readonly string[],
  send: typeof fetch = fetch,
): Promise<{ sent: number; status: number | null }> {
  if (!siteUrl.startsWith("https://") || paths.length === 0) return { sent: 0, status: null };
  const body = indexNowBody(siteUrl, paths.slice(0, 10_000));
  try {
    const res = await send(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
    });
    return { sent: res.ok ? body.urlList.length : 0, status: res.status };
  } catch {
    return { sent: 0, status: null };
  }
}
