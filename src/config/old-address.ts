/** Where the site lived before it had its own domain. */
export const OLD_HOST = "passengerparcel.vercel.app";

/**
 * Sends visitors from the old address to the same page on the real one. Only
 * once the site's own address has changed, so it can never redirect to itself.
 *
 * /api is left alone: Vercel runs the daily jobs on the old address and
 * doesn't follow redirects.
 */
export function oldAddressRedirects(siteUrl: string | undefined) {
  if (!siteUrl?.startsWith("https://") || new URL(siteUrl).host === OLD_HOST) return [];
  return [
    {
      source: "/:path((?!api/).*)",
      has: [{ type: "host" as const, value: OLD_HOST }],
      destination: `${new URL(siteUrl).origin}/:path`,
      permanent: true,
    },
  ];
}
