import Link from "next/link";
import { brand, footerNav } from "@/config/brand.config";
import { CookieSettingsButton } from "@/components/analytics/cookie-consent";
import { Logo } from "./logo";

export function SiteFooter() {
  return (
    <footer className="mt-auto bg-navy-deep text-white/75">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)] lg:px-8">
        <div className="max-w-sm space-y-4">
          <Logo tone="light" />
          <p className="text-sm leading-6">{brand.tagline}</p>
          <p className="text-xs leading-5 text-white/55">
            {brand.name} is a listing and discovery service. It is not an airline, courier, freight
            forwarder or travel agent, and it does not handle, carry or deliver any goods.
          </p>
        </div>
        {footerNav.map((group) => (
          <nav key={group.title} aria-label={group.title}>
            <h2 className="mb-3 text-sm font-semibold text-white">{group.title}</h2>
            <ul className="space-y-2 text-sm">
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="transition-colors hover:text-white">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-white/50 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>
            © {brand.legalEntity} · City data ©{" "}
            <a
              href="https://www.geonames.org/"
              className="underline underline-offset-2 hover:text-white"
              rel="noopener"
            >
              GeoNames
            </a>{" "}
            (
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              className="underline underline-offset-2 hover:text-white"
              rel="license noopener"
            >
              CC BY 4.0
            </a>
            )
          </p>
          <CookieSettingsButton className="self-start underline underline-offset-2 hover:text-white sm:self-auto" />
          <p>In an emergency, contact your local emergency services directly.</p>
        </div>
      </div>
    </footer>
  );
}
