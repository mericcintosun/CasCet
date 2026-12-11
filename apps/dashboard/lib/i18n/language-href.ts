import type { Lang } from "./config";
import { localizedHref, stripLang } from "./paths";

/** The parts of window.location the switch reads. */
export interface LocationLike {
  pathname: string;
  search: string;
  hash: string;
}

/**
 * The page being read, in `lang`: the exact path (also an unknown one, which stays a 404 in the other language), its
 * ?query and its #hash (section ids are the same in every language). The language switch and the command palette
 * open it with a full load, so <html lang>, the metadata and hreflang change with it.
 */
export function languageHref(lang: Lang, location: LocationLike): string {
  return localizedHref(lang, stripLang(location.pathname).path) + location.search + location.hash;
}
