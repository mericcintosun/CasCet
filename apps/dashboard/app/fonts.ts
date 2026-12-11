import localFont from "next/font/local";

/**
 * Geist Sans, the same file the `geist` package ships, declared here so the stand-in shown while it loads is ours:
 * "Geist Fallback" (app/globals.css), Arial sized per weight to Geist's own widths. next/font's automatic stand-in
 * ran about 4% wide at body weight, so on a slow first load a paragraph could set one line longer and jump back
 * when Geist arrived (the home hero's lead on phones did). With the matched stand-in the lines break the same way
 * before and after.
 */
export const GeistSans = localFont({
  src: "../node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
  adjustFontFallback: false,
  fallback: ["Geist Fallback"],
});
