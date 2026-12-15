import type { Metadata, Viewport } from "next";
import { Suspense, type CSSProperties } from "react";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { brand } from "@/config/brand.config";
import { CookieConsent } from "@/components/analytics/cookie-consent";
import { GoogleAnalytics } from "@/components/analytics/google-analytics";
import { pageMetadata } from "@/lib/seo";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import "./globals.css";

const bodyFont = Inter({ variable: "--font-body", subsets: ["latin"] });
const displayFont = Plus_Jakarta_Sans({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: `${brand.name} · ${brand.tagline}`, template: `%s · ${brand.name}` },
  description: brand.description,
  applicationName: brand.name,
  // Only for pages that don't set their own (sign-in, errors).
  openGraph: pageMetadata({ title: brand.name, description: brand.description }).openGraph,
};

export const viewport: Viewport = {
  themeColor: brand.colors.navy,
};

const brandVars = {
  "--brand-navy": brand.colors.navy,
  "--brand-navy-deep": brand.colors.navyDeep,
  "--brand-sky": brand.colors.sky,
  "--brand-sky-mist": brand.colors.skyMist,
} as CSSProperties;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      style={brandVars}
      className={`${bodyFont.variable} ${displayFont.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <SiteHeader />
        <main id="main" className="flex flex-1 flex-col">
          {children}
        </main>
        <SiteFooter />
        {/* usePathname suspends on routes with request-time params, e.g. /listings/[slug]. */}
        <Suspense fallback={null}>
          <CookieConsent />
          <GoogleAnalytics />
        </Suspense>
      </body>
    </html>
  );
}
