/**
 * Baseline security headers on every response (L34). Deliberately NOT a full
 * Content-Security-Policy: a script/style policy would break Next.js inline
 * runtime scripts without nonces. `frame-ancestors 'none'` is the only CSP
 * directive set; it does not restrict scripts or styles.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/**
 * public/media/* (the hero clips and posters, the brand renders) is cached for a year without revalidation: a file
 * there never changes in place. A new version gets a new name; scripts/encode-hero-video.mjs puts a content hash in
 * each hero file's name, and lib/home/hero-media.test.ts checks it.
 */
export const MEDIA_CACHE_CONTROL = "public, max-age=31536000, immutable";

/** docs/onchain.md on GitHub (the repository is GITHUB_URL in lib/site/constants.ts). */
const ONCHAIN_DOC_URL = "https://github.com/mericcintosun/CasCet/blob/main/docs/onchain.md";

/** URL prefix of each language ("" = English, the default; Turkish lives under /tr). */
export const LANG_PREFIXES = ["", "/tr"];

/**
 * Routes the simplified site retired (design of 2026-12-11), answered with
 * 308 Permanent Redirect so links from the README, DoraHacks, X and search
 * engines keep working. The targets' anchors are part of the page contract:
 * /tools renders id="public-test-gateway" and /sell renders id="do-it-yourself".
 * The /playground anchor is the heading "Cascade primitive, proven on mainnet".
 * Each route also retires under every language prefix ("/tr/status"), and a
 * same-site target keeps the source's prefix ("/tr/tools#public-test-gateway").
 */
const retiredRoutes = [
  { source: "/status", destination: "/tools#public-test-gateway" },
  { source: "/build", destination: "/sell#do-it-yourself" },
  { source: "/dashboard", destination: "/tools" },
  { source: "/explorer", destination: "/tools" },
  { source: "/playground", destination: `${ONCHAIN_DOC_URL}#cascade-primitive-proven-on-mainnet` },
  { source: "/withdraw", destination: ONCHAIN_DOC_URL },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@cascet/core"],
  serverExternalPackages: ["casper-js-sdk"],
  eslint: { ignoreDuringBuilds: true },
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/media/:path*", headers: [{ key: "Cache-Control", value: MEDIA_CACHE_CONTROL }] },
    ];
  },
  async redirects() {
    return LANG_PREFIXES.flatMap((prefix) =>
      retiredRoutes.map(({ source, destination }) => ({
        source: `${prefix}${source}`,
        destination: destination.startsWith("/") ? `${prefix}${destination}` : destination,
        permanent: true,
      })),
    );
  },
};

export default nextConfig;
