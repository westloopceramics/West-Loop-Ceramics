import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/platform/settings";
import { query } from "@/lib/platform/db";
import { familyPath, getFamily, serviceFamilies, serviceFamily } from "@/lib/service-families";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (process.env.ADMIN_PREVIEW === "true") return [];
  const services = await query<{ slug: string }>(
    "SELECT slug FROM wl.services WHERE active=true ORDER BY sort_order,name",
  );
  return [
    "",
    "/services",
    "/gallery",
    "/contact",
    "/booking",
    "/privacy-notice",
    "/service-rules",
    // Category pages, then each option (skipping a slug that matches a category, which the category page owns).
    ...serviceFamilies.filter((family) => services.some((s) => serviceFamily(s.slug) === family.key)).map((family) => familyPath(family.key)),
    ...services.filter((s) => !getFamily(s.slug)).map((s) => "/services/" + s.slug),
  ].map((p) => ({
    url: siteUrl() + p,
    changeFrequency: "weekly",
    priority: p ? 0.7 : 1,
  }));
}
