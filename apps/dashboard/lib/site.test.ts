import { test } from "node:test";
import assert from "node:assert/strict";
import * as site from "./site";

/** Every string reachable from a module's exports (constants, arrays, objects). */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}

const isHttps = (url: string) => new URL(url).protocol === "https:";

test("SITE_ROUTES lists the four pages of the simplified site", () => {
  assert.deepEqual([...site.SITE_ROUTES], ["/", "/connect", "/tools", "/sell"]);
});

test("no constant of lib/site.ts uses a banned phrase", () => {
  const { BANNED_PHRASES, BANNED_PHRASES_TR, ...rest } = site;
  const texts = strings(rest);
  assert.ok(texts.length > 30, "the scan found the constants");
  for (const text of texts) {
    for (const phrase of BANNED_PHRASES) {
      assert.ok(!text.toLowerCase().includes(phrase.toLowerCase()), `"${text}" contains "${phrase}"`);
    }
  }
});

test("the status line says mainnet is planned, never that it is open or live", () => {
  assert.ok(site.STATUS_LINE.includes(site.MAINNET_PLANNED_TEXT));
  assert.match(site.MAINNET_PLANNED_TEXT, /^Mainnet planned for /);
  assert.doesNotMatch(site.STATUS_LINE, /\bopens?\b|live on (casper )?mainnet/i);
});

test("the fee line is the owner's wording: no fees during the pilot, no permanent promise, no take-rate", () => {
  assert.equal(site.FEE_LINE, "No fees during the pilot: payments go straight from the buyer to the seller.");
  assert.doesNotMatch(site.FEE_LINE, /\bfree\b|takes no fee|take-rate|take rate|commission|future|later|for now|until/i);
});

test("the owner decisions of 2026-12-11 are the site's constants", () => {
  assert.equal(site.STATUS_LINE, "Live on Casper testnet · Mainnet planned for January 2027");
  assert.equal(site.PARTNER_CONTACT.href, "https://x.com/cascet_xyz");
  assert.equal(site.PARTNER_CONTACT.replyTime, "We reply within two business days.");
  assert.equal(site.X_HANDLE, "@cascet_xyz");
  assert.equal(site.PARTNER_COUNT_TEXT, "three");
  assert.equal(site.TEST_TOKENS_URL, "https://github.com/mericcintosun/CasCet/issues/new?template=testnet_tokens.yml");
  assert.deepEqual(site.COHORT, { text: "Casper Forward · Cohort 1", href: "https://forward.casper.network/teams" });
  assert.deepEqual(site.BUILDATHON, {
    text: "2nd place, Casper Agentic Buildathon 2026",
    href: "https://dorahacks.io/hackathon/casper-agentic-buildathon-finals/winner",
  });
});

test("the Turkish banned list is lower-case safe and has no duplicates", () => {
  const lower = site.BANNED_PHRASES_TR.map((p) => p.toLocaleLowerCase("tr"));
  assert.equal(new Set(lower).size, lower.length);
  assert.ok(lower.every((p) => p.trim().length > 0));
});

test("every link constant is an absolute https URL", () => {
  for (const url of [
    site.SITE_URL,
    site.GITHUB_URL,
    site.DOCS_URL,
    site.NPM_CLI_URL,
    site.X_URL,
    site.GITHUB_ISSUES_URL,
    site.githubReleaseUrl("0.1.1"),
    site.SECURITY_POLICY_URL,
    site.X402_MCP_SPEC_URL,
    site.ONCHAIN_DOC_URL,
    site.TEST_TOKENS_URL,
  ]) {
    assert.ok(isHttps(url), url);
  }
  for (const credential of [site.COHORT, site.BUILDATHON]) {
    if (credential) assert.ok(isHttps(credential.href) && credential.text.trim().length > 0, credential.href);
  }
});

test("the release link goes to one version's tag, not to the empty releases list", () => {
  assert.equal(site.githubReleaseUrl("0.1.1"), "https://github.com/mericcintosun/CasCet/releases/tag/v0.1.1");
});

test("the X handle is the account X_URL points at", () => {
  assert.match(site.X_HANDLE, /^@[A-Za-z0-9_]{1,15}$/);
  assert.equal(new URL(site.X_URL).pathname.replace(/\/+$/, ""), `/${site.X_HANDLE.slice(1)}`);
});

test("credentials carry no prize amount", () => {
  for (const credential of [site.COHORT, site.BUILDATHON]) {
    if (credential) assert.doesNotMatch(credential.text, /\$|usd|prize|\d+\s*k\b/i);
  }
});

test("the partner contact is a link the site can render: https, mailto: or a path on this site", () => {
  const { href, label, replyTime } = site.PARTNER_CONTACT;
  assert.ok(/^(https:\/\/|mailto:|\/(?!\/))/.test(href), href);
  assert.ok(label.trim() && replyTime.trim());
});

test("navigation points at pages of SITE_ROUTES or at https sites", () => {
  const routes: readonly string[] = site.SITE_ROUTES;
  for (const item of site.NAV_ITEMS) {
    if (item.external) assert.ok(isHttps(item.href), item.href);
    else assert.ok(routes.includes(item.href), item.href);
  }
  assert.deepEqual(
    site.NAV_ITEMS.map((i) => i.label),
    ["Paid tools", "Sell your tools", "Docs"],
  );
  assert.ok(routes.includes(new URL(site.SET_LIMITS_HREF, site.SITE_URL).pathname));
});
