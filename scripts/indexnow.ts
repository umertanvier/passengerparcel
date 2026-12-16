/**
 * Sends every page in the live sitemap to IndexNow (Bing and partners). Run it
 * once after a deployment that adds or rewrites pages: npm run seo:indexnow
 * The daily job already announces changed listings.
 */
import { submitToIndexNow } from "../src/lib/indexnow";

const site = process.argv[2] ?? "https://www.passengerparcel.com";

async function main() {
  const res = await fetch(new URL("/sitemap.xml", site));
  if (!res.ok) throw new Error(`The sitemap answered ${res.status}.`);
  const paths = [...(await res.text()).matchAll(/<loc>([^<]+)/g)].map(
    (m) => new URL(m[1]).pathname,
  );
  const result = await submitToIndexNow(site, paths);
  console.log(
    `IndexNow: ${result.sent} of ${paths.length} pages accepted (HTTP ${result.status}).`,
  );
  if (result.sent === 0) process.exitCode = 1;
}

void main();
