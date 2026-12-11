import type { ReactNode } from "react";
import Image from "next/image";
import { brand } from "@/config/brand.config";
import { photos } from "@/config/media";

/** Split layout for sign-in, registration and password pages. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid flex-1 lg:grid-cols-2">
      <div className="flex items-center justify-center px-4 py-12 sm:px-6 lg:py-16">
        <div className="w-full max-w-md">{children}</div>
      </div>
      <div className="relative hidden overflow-hidden bg-navy lg:block">
        <Image
          src={photos.terminalHall.src}
          alt=""
          fill
          sizes="50vw"
          className="object-cover opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-deep via-navy-deep/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <p className="max-w-md font-heading text-3xl leading-tight font-bold">{brand.tagline}</p>
          <p className="mt-3 max-w-md text-white/75">
            Publish your journey, save searches and get alerts for your routes.
          </p>
        </div>
      </div>
    </div>
  );
}
