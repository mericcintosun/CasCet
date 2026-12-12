import { test } from "node:test";
import assert from "node:assert/strict";
import nextConfig, { MEDIA_CACHE_CONTROL } from "../../next.config.mjs";

test("/media/* is cached for a year without revalidation, and every path keeps the security headers", async () => {
  assert.ok(nextConfig.headers);
  const rules = await nextConfig.headers();
  assert.equal(MEDIA_CACHE_CONTROL, "public, max-age=31536000, immutable");
  assert.deepEqual(rules.find((rule) => rule.source === "/media/:path*")?.headers, [{ key: "Cache-Control", value: MEDIA_CACHE_CONTROL }]);
  const everyPath = rules.find((rule) => rule.source === "/:path*")?.headers.map((h) => h.key);
  assert.deepEqual(everyPath, ["X-Content-Type-Options", "Referrer-Policy", "X-Frame-Options", "Content-Security-Policy", "Permissions-Policy"]);
});
