import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * Crawl every page (lib/site.ts SITE_ROUTES, listed in the sitemap) but not the
 * JSON API. The retired routes need no rule: they answer 308 to a listed page.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
