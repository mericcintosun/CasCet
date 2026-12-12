import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CATALOG, priceUsd, rateFresh, tokenAmountRaw } from "./catalog.js";
import { featureFlags, parseCloudConfig } from "./config.js";
import { nanoToUsd, usdToNano } from "./money.js";
import { TEST_MAINNET_PRICES, testCloudConfigInput } from "./testing.js";

const base = (overrides: Record<string, unknown> = {}) => testCloudConfigInput("/tmp/cascet-cloud-config-test", overrides);

describe("config", () => {
  it("parses the testnet test config with defaults", () => {
    const cfg = parseCloudConfig(base(), {});
    assert.equal(cfg.billing.salesOpen, false);
    assert.equal(cfg.billing.requireSession, true);
    assert.equal(cfg.catalog.showPrices, false);
    assert.equal(cfg.lapse.graceDays, 7);
    assert.equal(cfg.hosted.maxTenants, 5);
    assert.equal(cfg.usageFee.perCallNanoUsd, "0");
    assert.equal(cfg.pilot.endsAt, "2027-03-31T23:59:59Z");
    assert.deepEqual(featureFlags(cfg, {}), { mainnetBilling: false, usageFeeLive: false, devLoopback: false });
  });

  it("refuses mainnet without both locks, and hosted on mainnet always", () => {
    const mainnet = base({ network: "casper:casper", catalog: { prices: TEST_MAINNET_PRICES } });
    assert.throws(() => parseCloudConfig(mainnet, {}), /both locks/);
    assert.throws(() => parseCloudConfig(mainnet, { CASCET_CLOUD_MAINNET: "on" }), /both locks/);
    assert.throws(() => parseCloudConfig({ ...mainnet, billing: { mainnet: true } }, {}), /both locks/);
    const ok = parseCloudConfig({ ...mainnet, billing: { mainnet: true } }, { CASCET_CLOUD_MAINNET: "on" });
    assert.equal(featureFlags(ok, { CASCET_CLOUD_MAINNET: "on" }).mainnetBilling, true);
    assert.throws(
      () => parseCloudConfig({ ...mainnet, billing: { mainnet: true }, hosted: { enabled: true } }, { CASCET_CLOUD_MAINNET: "on" }),
      /testnet only/,
    );
  });

  it("refuses a mainnet config that misses a SKU price, odd rates, and odd blocked IPs", () => {
    const mainnet = base({ network: "casper:casper", billing: { mainnet: true } });
    assert.throws(() => parseCloudConfig(mainnet, { CASCET_CLOUD_MAINNET: "on" }), /missing: hosted_gateway_month/);
    const rate = (tokensPerUsd: string) => base({ assets: { wcspr: { tokensPerUsd, rateSetAt: new Date().toISOString() } } });
    assert.throws(() => parseCloudConfig(rate("585.0000000001"), {}), /at most 9 decimals/);
    assert.throws(() => parseCloudConfig(rate("0"), {}), /above zero/);
    assert.equal(parseCloudConfig(rate("585.5"), {}).assets.wcspr.rateMaxAgeHours, 24);
    assert.throws(() => parseCloudConfig(base({ hosted: { blockedIps: ["<VPS_PUBLIC_IPV4>"] } }), {}), /blockedIps/);
    assert.throws(() => parseCloudConfig(base({ hosted: { enabled: true } }), {}), /public IPv4/);
    assert.throws(() => parseCloudConfig(base({ hosted: { enabled: true, blockedIps: ["2001:db8::1"] } }), {}), /public IPv4/);
    const ok = parseCloudConfig(base({ hosted: { enabled: true, blockedIps: ["203.0.113.7", "2001:db8::/64"] } }), {});
    assert.deepEqual(ok.hosted.blockedIps, ["203.0.113.7", "2001:db8::/64"]);
    assert.throws(
      () => parseCloudConfig(base({ hosted: { allowLoopbackUpstream: true } }), { CASCET_CLOUD_DEV: "on", NODE_ENV: "production" }),
      /NODE_ENV=production/,
    );
  });

  it("refuses the dev loopback flag outside testnet + loopback + CASCET_CLOUD_DEV=on", () => {
    assert.throws(() => parseCloudConfig(base({ hosted: { allowLoopbackUpstream: true } }), {}), /allowLoopbackUpstream/);
    assert.throws(
      () => parseCloudConfig(base({ listen: { host: "0.0.0.0", port: 0 }, hosted: { allowLoopbackUpstream: true } }), { CASCET_CLOUD_DEV: "on" }),
      /loopback/,
    );
    assert.throws(() => parseCloudConfig(base({ listen: { host: "0.0.0.0", port: 0 } }), { CASCET_CLOUD_DEV: "on" }), /CASCET_CLOUD_DEV/);
    const cfg = parseCloudConfig(base({ hosted: { allowLoopbackUpstream: true } }), { CASCET_CLOUD_DEV: "on" });
    assert.equal(featureFlags(cfg, { CASCET_CLOUD_DEV: "on" }).devLoopback, true);
  });

  it("refuses any key or key-path field", () => {
    for (const extra of [{ keyPath: "/k" }, { secretKeyPath: "/k" }, { revenue: { payTo: `00${"aa".repeat(32)}`, pem: "x" } }, { privateKey: "x" }]) {
      assert.throws(() => parseCloudConfig(base(extra), {}), /never holds a private key/);
    }
  });

  it("accepts a facilitator apiKey only as an env reference and resolves it", () => {
    assert.throws(() => parseCloudConfig(base({ facilitator: { url: "https://f.example.com", apiKey: "sk-literal" } }), {}), /environment reference/);
    const cfg = parseCloudConfig(base({ facilitator: { url: "https://f.example.com", apiKey: "${CSPR_KEY}" } }), { CSPR_KEY: "secret-value" });
    assert.equal(cfg.facilitator.apiKey, "secret-value");
    assert.throws(() => parseCloudConfig(base({ facilitator: { url: "https://f.example.com", apiKey: "${CSPR_KEY}" } }), {}), /CSPR_KEY/);
  });

  it("usage fee is live only with all four locks", () => {
    const on = { enabled: true, perCallNanoUsd: "1000", legalMemoRef: "memo-2027-01" };
    const env = { CASCET_CLOUD_USAGE_FEE: "on" };
    assert.equal(featureFlags(parseCloudConfig(base({ usageFee: on }), env), env).usageFeeLive, true);
    assert.equal(featureFlags(parseCloudConfig(base({ usageFee: on }), {}), {}).usageFeeLive, false);
    assert.equal(featureFlags(parseCloudConfig(base({ usageFee: { ...on, enabled: false } }), env), env).usageFeeLive, false);
    assert.equal(featureFlags(parseCloudConfig(base({ usageFee: { ...on, perCallNanoUsd: "0" } }), env), env).usageFeeLive, false);
    assert.equal(featureFlags(parseCloudConfig(base({ usageFee: { ...on, legalMemoRef: "  " } }), env), env).usageFeeLive, false);
  });
});

describe("money and catalog", () => {
  it("converts USD and nano-USD exactly", () => {
    assert.equal(usdToNano("$0.01"), 10_000_000n);
    assert.equal(usdToNano("$1"), 1_000_000_000n);
    assert.equal(usdToNano("0.000000001"), 1n);
    assert.throws(() => usdToNano("$0.0000000001"));
    assert.throws(() => usdToNano("-1"));
    assert.equal(nanoToUsd(10_000_000n), "$0.01");
    assert.equal(nanoToUsd(1_500_000_000n), "$1.50");
    assert.equal(nanoToUsd(1n), "$0.000000001");
    assert.equal(nanoToUsd(-10_000_000n), "-$0.01");
  });

  it("prices SKUs in WCSPR at the configured rate", () => {
    const cfg = parseCloudConfig(base(), {});
    assert.equal(priceUsd(cfg, "team_month"), "$0.01");
    assert.equal(tokenAmountRaw(cfg, "team_month", "wcspr"), 5_850_000_000n);
    assert.equal(tokenAmountRaw(cfg, "credit_large", "wcspr"), 29_250_000_000n);
    const priced = parseCloudConfig(base({ catalog: { prices: { team_month: "$0.02" } } }), {});
    assert.equal(tokenAmountRaw(priced, "team_month", "wcspr"), 11_700_000_000n);
    assert.throws(() => tokenAmountRaw(cfg, "team_month", "cx402"), /not configured/);
    assert.throws(() => parseCloudConfig(base({ catalog: { prices: { nope: "$1" } } }), {}), /unknown SKU/);
    for (const entry of Object.values(CATALOG)) assert.match(entry.listUsdPlaceholder, /^PLACEHOLDER /);
  });

  it("flags a stale rate", () => {
    const cfg = parseCloudConfig(base({ assets: { wcspr: { tokensPerUsd: "585", rateSetAt: "2026-12-01T00:00:00Z", rateMaxAgeHours: 24 } } }), {});
    assert.equal(rateFresh(cfg, "wcspr", new Date("2026-12-01T12:00:00Z")), true);
    assert.equal(rateFresh(cfg, "wcspr", new Date("2026-12-02T12:00:00Z")), false);
    assert.equal(rateFresh(cfg, "cx402", new Date("2026-12-01T12:00:00Z")), false);
  });
});
