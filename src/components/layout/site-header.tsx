import { Suspense } from "react";
import Link from "next/link";
import { brand } from "@/config/brand.config";
import { HeaderFrame } from "./header-frame";
import { LogoMark } from "./logo";
import { MainNav, MainNavLinks } from "./main-nav";
import { MobileNav } from "./mobile-nav";
import { UserNav } from "./user-nav";

export function SiteHeader() {
  return (
    <HeaderFrame>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-navy"
      >
        Skip to content
      </a>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:px-8">
        <HeaderBrand />
        {/* usePathname suspends on routes with request-time params, e.g. /listings/[slug]. */}
        <Suspense fallback={<MainNavLinks pathname={null} />}>
          <MainNav />
        </Suspense>
        <div className="hidden justify-self-end lg:block">
          <UserNav />
        </div>
        <MobileNav />
      </div>
    </HeaderFrame>
  );
}

/** The logo and name, with a lift and a sky glow on hover. */
function HeaderBrand() {
  return (
    <Link
      href="/"
      aria-label={`${brand.name} home`}
      className="group/brand inline-flex items-center gap-3 justify-self-start rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-sky/80 focus-visible:ring-offset-4 focus-visible:ring-offset-navy-deep"
    >
      <span className="rounded-[11px] bg-linear-to-br from-sky/70 via-white/20 to-white/5 p-px shadow-[0_6px_18px_-8px_rgba(56,163,224,0.6)] transition-[transform,box-shadow] duration-300 ease-out group-hover/brand:-translate-y-0.5 group-hover/brand:shadow-[0_12px_26px_-10px_rgba(56,163,224,0.9)] group-data-scrolled/header:scale-[0.92]">
        <LogoMark className="block rounded-[10px]" />
      </span>
      <span className="font-heading text-[17px] font-semibold tracking-tight text-white transition-colors duration-200 group-hover/brand:text-white/90">
        {brand.name}
      </span>
    </Link>
  );
}
