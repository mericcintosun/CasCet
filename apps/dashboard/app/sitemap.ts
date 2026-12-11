import type { MetadataRoute } from "next";
import { SITE_ROUTES, SITE_URL } from "@/lib/site";

/** Every page in SITE_ROUTES. The retired routes answer 308 (next.config.mjs) and are not listed. */
export default function sitemap(): MetadataRoute.Sitemap {
  return SITE_ROUTES.map((route) => ({
    url: route === "/" ? SITE_URL : `${SITE_URL}${route}`,
    // /tools shows live checks and live prices.
    changeFrequency: route === "/tools" ? "daily" : "weekly",
    priority: route === "/" ? 1 : 0.8,
  }));
}
