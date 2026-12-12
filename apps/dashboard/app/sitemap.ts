import type { MetadataRoute } from "next";
import { LANGS } from "@/lib/i18n/config";
import { languageAlternates } from "@/lib/i18n/paths";
import { SITE_ROUTES, SITE_URL } from "@/lib/site/constants";

/** Every page in every language, each entry with the hreflang alternates of its page. */
export default function sitemap(): MetadataRoute.Sitemap {
  return SITE_ROUTES.flatMap((route) => {
    const languages = languageAlternates(route, SITE_URL);
    return LANGS.map((lang) => ({
      url: languages[lang],
      changeFrequency: route === "/tools" ? ("daily" as const) : ("weekly" as const),
      priority: route === "/" ? 1 : 0.8,
      alternates: { languages },
    }));
  });
}
