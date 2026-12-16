import type { Metadata } from "next";
import { RoutePage } from "@/components/routes/route-page";
import { routes } from "@/content/guides";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata(routes.ukPakistan);

export default function Page() {
  return <RoutePage route={routes.ukPakistan} />;
}
