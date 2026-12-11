import { test } from "node:test";
import assert from "node:assert/strict";
import nextConfig from "../next.config.mjs";
import { PUBLIC_TEST_GATEWAY } from "./gateways";
import { DIY_ID } from "./sell-content";
import { ONCHAIN_DOC_URL } from "./site";

test("every retired route answers 308 to its page and anchor", async () => {
  assert.ok(nextConfig.redirects);
  // permanent: true is a 308. The anchors are ids the pages render: the public test gateway's card on /tools
  // and the do-it-yourself section on /sell; the docs URL is the one lib/site.ts links to.
  assert.deepEqual(await nextConfig.redirects(), [
    { source: "/status", destination: `/tools#${PUBLIC_TEST_GATEWAY.id}`, permanent: true },
    { source: "/build", destination: `/sell#${DIY_ID}`, permanent: true },
    { source: "/dashboard", destination: "/tools", permanent: true },
    { source: "/explorer", destination: "/tools", permanent: true },
    { source: "/playground", destination: `${ONCHAIN_DOC_URL}#cascade-primitive-proven-on-mainnet`, permanent: true },
    { source: "/withdraw", destination: ONCHAIN_DOC_URL, permanent: true },
  ]);
});
