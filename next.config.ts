import path from "node:path";
import type { NextConfig } from "next";
import { oldAddressRedirects } from "./src/config/old-address";
import { securityHeaders } from "./src/config/security-headers";

const siteHeaders = securityHeaders({
  development: process.env.NODE_ENV === "development",
  https: (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https://"),
  analytics: Boolean(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim()),
});

const nextConfig: NextConfig = {
  // End-to-end tests build into their own folder so they never disturb `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  cacheComponents: true,
  // PGlite ships a WASM Postgres build that must be loaded from node_modules, not bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  partialPrefetching: true,
  experimental: {
    // Room for support attachments: 4 MB of files (SUPPORT_LIMITS) plus the form
    // around them. Vercel itself refuses anything over 4.5 MB.
    serverActions: { bodySizeLimit: "4.4mb" },
  },
  images: {
    // Licensed Unsplash photography (see src/config/media.ts). Self-host before launch.
    remotePatterns: [new URL("https://images.unsplash.com/photo-**")],
    qualities: [75],
  },
  async redirects() {
    return [
      ...oldAddressRedirects(process.env.NEXT_PUBLIC_SITE_URL),
      // The policy's old address, in case anyone saved or shared it.
      {
        source: "/legal/prohibited-content",
        destination: "/legal/prohibited-items",
        permanent: true,
      },
      // People guess this address. The questions are on How It Works.
      { source: "/faq", destination: "/how-it-works", statusCode: 301 },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: siteHeaders },
      {
        // Travel Help offline support (public/sw.js): always fetch the latest worker.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  turbopack: {
    // Pin the project root (a stray lockfile in a parent folder would otherwise confuse it).
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
