/**
 * HTTP security headers for every page (applied in next.config.ts).
 *
 * The Content Security Policy has no nonces: pages are partly prerendered
 * (cacheComponents), and nonces would force every page to render per request
 * (see node_modules/next/dist/docs/app/guides/content-security-policy.md).
 * So inline scripts are allowed, but scripts, frames, form posts and network
 * calls are limited to this site and the services it really uses.
 * Kept free of path aliases: next.config.ts imports it directly.
 */
export const CSP_HOSTS = {
  /** Cloudflare Turnstile (bot check on sign-up, sign-in and forms). */
  turnstile: "https://challenges.cloudflare.com",
  /** PayPal Checkout (live and sandbox): "Pay and publish" sends people there. */
  paypalCheckout: "https://www.paypal.com https://www.sandbox.paypal.com",
  /**
   * Google Analytics: its script, and the two addresses page views go to
   * (worldwide, EU). Keep analyticsScript out of img-src and connect-src: the
   * tag sometimes sends diagnostics there with the real page address.
   */
  analyticsScript: "https://www.googletagmanager.com",
  analyticsCollect: "https://www.google-analytics.com https://region1.google-analytics.com",
  /** Licensed photography (src/config/media.ts). */
  images: "https://images.unsplash.com",
} as const;

type HeaderOptions = {
  development: boolean;
  https: boolean;
  /** Google Analytics is set up (NEXT_PUBLIC_GA_MEASUREMENT_ID). Otherwise Google stays blocked. */
  analytics?: boolean;
};

export function contentSecurityPolicy(opts: HeaderOptions) {
  const { turnstile, paypalCheckout, images } = CSP_HOSTS;
  const analyticsScript = opts.analytics ? ` ${CSP_HOSTS.analyticsScript}` : "";
  const analyticsCollect = opts.analytics ? ` ${CSP_HOSTS.analyticsCollect}` : "";
  const directives = [
    "default-src 'self'",
    // 'unsafe-eval' only in development (React needs it for debugging).
    `script-src 'self' 'unsafe-inline' ${turnstile}${analyticsScript}${opts.development ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${images}`,
    "font-src 'self'",
    `connect-src 'self' ${turnstile}${analyticsCollect}`,
    `frame-src 'self' ${turnstile}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    `form-action 'self' ${paypalCheckout}`,
    "frame-ancestors 'none'",
  ];
  if (opts.https) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export function securityHeaders(opts: HeaderOptions) {
  const headers = [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(opts) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  ];
  // Only over HTTPS: tells browsers to never use plain HTTP for this site again.
  if (opts.https) {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    });
  }
  return headers;
}
