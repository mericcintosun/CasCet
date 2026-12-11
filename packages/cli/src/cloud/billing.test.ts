import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it, mock } from "node:test";
import { parseArgs } from "../args.js";
import { chooseOffer, explorerTx, formatToken, run, UNKNOWN_OUTCOME } from "./billing.js";

/** The parts of @cascet/cloud's test helpers used here (imported by path: the CLI does not depend on the package). */
interface Key {
  pemPath: string;
  publicKey: string;
  accountHash: string;
}
interface Cloud {
  url: string;
  config: { assets: { wcspr: { tokensPerUsd: string } } };
  close(): Promise<void>;
}
interface CloudTesting {
  tempCloud(overrides?: Record<string, unknown>, opts?: Record<string, unknown>): Promise<Cloud>;
  throwawayKey(alg?: "ed25519" | "secp256k1"): Key;
  TEST_REVENUE: string;
  TEST_WCSPR: string;
}
interface BillingModule {
  createBillingModule(opts: { facilitatorFetch: typeof fetch }): unknown;
}
interface FakeFacilitator {
  fetch: typeof fetch;
  lastTx?: string;
  settleMode: "ok" | "fail" | "unknown";
  count(op: string): number;
}
interface BillingTesting {
  fakeFacilitator(): FakeFacilitator;
}

const CLOUD = "../../../cloud/src/";
const WCSPR_MAINNET = "8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6";
const CX402 = "cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3";

let testing: CloudTesting;
let facilitator: FakeFacilitator;
let cloud: Cloud;
const dir = mkdtempSync(join(tmpdir(), "cascet-cli-billing-test-"));
let restore: () => void;

before(async () => {
  restore = (() => {
    const spies = [mock.method(console, "log", () => {}), mock.method(console, "warn", () => {}), mock.method(console, "error", () => {})];
    return () => spies.forEach(s => s.mock.restore());
  })();
  testing = (await import(`${CLOUD}testing.js`)) as CloudTesting;
  const billing = (await import(`${CLOUD}billing/index.js`)) as BillingModule;
  facilitator = ((await import(`${CLOUD}billing/testing.js`)) as BillingTesting).fakeFacilitator();
  cloud = await testing.tempCloud(
    { billing: { salesOpen: true, requireSession: true, mainnet: false } },
    { modules: [billing.createBillingModule({ facilitatorFetch: facilitator.fetch })] },
  );
});
after(async () => {
  await cloud.close();
  rmSync(dir, { recursive: true, force: true });
  restore();
});

async function cli(argv: string[], key: Key): Promise<string[]> {
  const lines: string[] = [];
  const args = parseArgs(["cloud", ...argv, `--url=${cloud.url}`, `--key=${key.pemPath}`]);
  const [sub, ...rest] = args.positionals;
  await run({ ...args, command: sub, positionals: rest }, { env: { CASCET_CLOUD_SESSION_FILE: join(dir, `${key.accountHash}.json`) }, out: l => lines.push(l) });
  return lines;
}

describe("cascet cloud buy / plans / status", () => {
  it("buys with --yes --max, prints the tx hash with a cspr.live link, and status shows the plan", async () => {
    const key = testing.throwawayKey();
    const lines = await cli(["buy", "hosted_gateway_month", `--payto=${testing.TEST_REVENUE}`, "--yes", "--max=5850000000"], key);
    const text = lines.join("\n");
    assert.ok(facilitator.lastTx);
    assert.match(text, new RegExp(`https://testnet\\.cspr\\.live/transaction/${facilitator.lastTx}`));
    assert.match(text, /5\.85 WCSPR/);
    assert.match(text, /= \$0\.01 at 585 WCSPR\/USD \(rate set /);
    const status = (await cli(["status"], key)).join("\n");
    assert.match(status, /hosted_gateway\s+active/);
    const plans = (await cli(["plans"], key)).join("\n");
    assert.match(plans, /credit_small/);
    assert.doesNotMatch(plans, /PLACEHOLDER/);
  });

  it("refuses when the 402 payTo differs from the pinned --payto, before signing", async () => {
    const key = testing.throwawayKey();
    const settles = facilitator.count("verify");
    await assert.rejects(
      cli(["buy", "team_month", `--payto=00${"cc".repeat(32)}`, "--yes", "--max=5850000000"], key),
      /not the pinned CasCet account.*Nothing was signed/s,
    );
    assert.equal(facilitator.count("verify"), settles);
  });

  it("refuses without a pinned payTo, and --yes without --max", async () => {
    const key = testing.throwawayKey();
    await assert.rejects(cli(["buy", "team_month"], key), /pin CasCet's revenue account/);
    await assert.rejects(cli(["buy", "team_month", `--payto=${testing.TEST_REVENUE}`, "--yes"], key), /--max/);
  });

  it("refuses when the 402 amount differs from the plans list (e.g. a mistyped rate), before signing", async () => {
    const key = testing.throwawayKey();
    const rate = cloud.config.assets.wcspr;
    const saved = rate.tokensPerUsd;
    rate.tokensPerUsd = "5850"; // the plans list now says 10x; the running gateway still asks the old amount
    try {
      await assert.rejects(cli(["buy", "team_month", `--payto=${testing.TEST_REVENUE}`, "--yes", "--max=99999999999"], key), /the plan says .* refusing/);
    } finally {
      rate.tokensPerUsd = saved;
    }
  });

  it("refuses a price above --max", async () => {
    const key = testing.throwawayKey();
    await assert.rejects(cli(["buy", "team_month", `--payto=${testing.TEST_REVENUE}`, "--yes", "--max=1"], key), /above --max/);
  });

  it("an indeterminate settle prints 'may have gone through; do not pay again'", async () => {
    const key = testing.throwawayKey();
    facilitator.settleMode = "unknown";
    try {
      await assert.rejects(cli(["buy", "team_month", `--payto=${testing.TEST_REVENUE}`, "--yes", "--max=5850000000"], key), /may have gone through; do not pay again/);
    } finally {
      facilitator.settleMode = "ok";
    }
  });
});

describe("chooseOffer", () => {
  const pin = `00${"aa".repeat(32)}`;
  const offer = (o: Record<string, unknown>) => ({ scheme: "exact", amount: "100", payTo: pin, ...o });

  it("accepts WCSPR on mainnet and refuses any other token there, CX402 included", () => {
    const env = { network: "casper:casper" };
    assert.equal(chooseOffer([offer({ network: "casper:casper", asset: `hash-${WCSPR_MAINNET}` })], env, pin).symbol, "WCSPR");
    assert.throws(() => chooseOffer([offer({ network: "casper:casper", asset: CX402 })], env, pin), /not WCSPR on casper:casper/);
    assert.throws(() => chooseOffer([offer({ network: "casper:casper", asset: "ee".repeat(32) })], env, pin), /Nothing was signed/);
  });

  it("accepts CX402 on testnet only, and refuses another network", () => {
    const env = { network: "casper:casper-test" };
    assert.equal(chooseOffer([offer({ network: "casper:casper-test", asset: CX402 })], env, pin).symbol, "CX402");
    assert.throws(() => chooseOffer([offer({ network: "casper:casper", asset: `hash-${WCSPR_MAINNET}` })], env, pin), /network/);
  });

  it("formats amounts and explorer links", () => {
    assert.equal(formatToken("5850000000"), "5.85");
    assert.equal(formatToken("1000000000"), "1");
    assert.equal(explorerTx("casper:casper", "ab"), "https://cspr.live/transaction/ab");
    assert.equal(explorerTx("casper:casper-test", "ab"), "https://testnet.cspr.live/transaction/ab");
    assert.match(UNKNOWN_OUTCOME, /may have gone through; do not pay again/);
  });
});
