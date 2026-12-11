import { test } from "node:test";
import assert from "node:assert/strict";
import nextConfig, { LANG_PREFIXES } from "../../next.config.mjs";
import { PUBLIC_TEST_GATEWAY } from "../gateways/registry";
import { DIY_ID } from "../sell/content";
import { ONCHAIN_DOC_URL } from "./constants";

test("the redirect prefixes are English (none) and Turkish (/tr)", () => {
  assert.deepEqual(LANG_PREFIXES, ["", "/tr"]);
});

test("every retired route answers 308 to its page and anchor, in English and in Turkish", async () => {
  assert.ok(nextConfig.redirects);
  // permanent: true is a 308. The anchors are ids the pages render: the public test gateway's card on /tools
  // and the do-it-yourself section on /sell; the docs URL is the one lib/site/constants.ts links to. A Turkish source
  // keeps its language on this site; the docs have one language.
  assert.deepEqual(await nextConfig.redirects(), [
    { source: "/status", destination: `/tools#${PUBLIC_TEST_GATEWAY.id}`, permanent: true },
    { source: "/build", destination: `/sell#${DIY_ID}`, permanent: true },
    { source: "/dashboard", destination: "/tools", permanent: true },
    { source: "/explorer", destination: "/tools", permanent: true },
    { source: "/playground", destination: `${ONCHAIN_DOC_URL}#cascade-primitive-proven-on-mainnet`, permanent: true },
    { source: "/withdraw", destination: ONCHAIN_DOC_URL, permanent: true },
    { source: "/tr/status", destination: `/tr/tools#${PUBLIC_TEST_GATEWAY.id}`, permanent: true },
    { source: "/tr/build", destination: `/tr/sell#${DIY_ID}`, permanent: true },
    { source: "/tr/dashboard", destination: "/tr/tools", permanent: true },
    { source: "/tr/explorer", destination: "/tr/tools", permanent: true },
    { source: "/tr/playground", destination: `${ONCHAIN_DOC_URL}#cascade-primitive-proven-on-mainnet`, permanent: true },
    { source: "/tr/withdraw", destination: ONCHAIN_DOC_URL, permanent: true },
  ]);
});
