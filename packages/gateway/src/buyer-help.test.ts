import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { x402ResourceServer, type FacilitatorClient } from "@x402/core/server";
import type { Network } from "@x402/core/types";
import { DEFAULT_BUYER_HELP_URL, stripPriceSuffix } from "@cascet/core";
import { InFlightPayments } from "./in-flight.js";
import { buildToolTable, type PaymentRail } from "./paywall.js";
import { PAY_TO, startHarness, testConfig, type Harness } from "./testing/harness.js";

/**
 * How a caller without a paying client learns to pay: the "[PAID …]" note of
 * every priced tool and the message of an unpaid call name `buyerHelpUrl`.
 */

const DESCRIPTION = "Live CSPR market data.";

async function withHarness(opts: Parameters<typeof startHarness>[0], run: (h: Harness) => Promise<void>): Promise<void> {
  const h = await startHarness(opts);
  try {
    await run(h);
  } finally {
    await h.close();
  }
}

async function listedDescriptions(h: Harness): Promise<Record<string, string | undefined>> {
  const res = await h.rpc("tools/list");
  const tools = (res.body.result?.tools ?? []) as Array<{ name: string; description?: string }>;
  return Object.fromEntries(tools.map(tool => [tool.name, tool.description]));
}

describe("buyer help URL", () => {
  const tools = [{ name: "paid_tool", description: DESCRIPTION }, { name: "free_tool", description: "Free." }, { name: "secret_tool" }];

  it("is named in each priced tool's [PAID …] note, which CasCet buyers strip back to the upstream description", async () => {
    await withHarness({ tools }, async h => {
      const listed = await listedDescriptions(h);
      assert.equal(
        listed["paid_tool"],
        `${DESCRIPTION} [PAID: $0.01 per call via x402/Casper. Pay with cascet connect: ${DEFAULT_BUYER_HELP_URL}]`,
      );
      assert.equal(stripPriceSuffix(listed["paid_tool"] ?? ""), DESCRIPTION);
      assert.equal(listed["free_tool"], "Free.", "free tools are listed unchanged");
    });
  });

  it("answers an unpaid call with HTTP 402 and a message that says how to pay and where to set it up", async () => {
    await withHarness({ tools }, async h => {
      const res = await h.rpc("tools/call", { name: "paid_tool", arguments: {} });
      assert.equal(res.status, 402);
      assert.equal(res.body.error?.code, -32002);
      assert.equal(res.body.error?.message, `Payment required: pay per call with cascet connect. Setup: ${DEFAULT_BUYER_HELP_URL}`);
      assert.equal(h.upstream.calls.length, 0);
    });
  });

  it("uses the seller's own page when the config sets one, also on the plain x402 endpoint of a tool", async () => {
    const buyerHelpUrl = "https://docs.example.com/pay-per-call";
    await withHarness({ tools, config: { buyerHelpUrl } }, async h => {
      const listed = await listedDescriptions(h);
      assert.equal(listed["paid_tool"], `${DESCRIPTION} [PAID: $0.01 per call via x402/Casper. Pay with cascet connect: ${buyerHelpUrl}]`);
      assert.equal(stripPriceSuffix(listed["paid_tool"] ?? ""), DESCRIPTION);

      const res = await h.rpc("tools/call", { name: "paid_tool", arguments: {} });
      assert.equal(res.body.error?.message, `Payment required: pay per call with cascet connect. Setup: ${buyerHelpUrl}`);
      const plain = await fetch(`${h.base}/tools/paid_tool`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      assert.equal(plain.status, 402);
      const body = (await plain.json()) as { error?: { message?: string } };
      assert.equal(body.error?.message, `Payment required: pay per call with cascet connect. Setup: ${buyerHelpUrl}`);
    });
  });

  it("lists a priced tool without a description as the note alone", () => {
    const cfg = testConfig();
    const rail: PaymentRail = {
      resourceServer: new x402ResourceServer(unusedFacilitator),
      network: "casper:casper-test" as Network,
      payTo: PAY_TO,
      assets: cfg.assets,
      preflightAssets: [],
      inFlight: new InFlightPayments(),
      maxTimeoutSeconds: 300,
    };
    const table = buildToolTable(cfg, rail, [{ name: "paid_tool", inputSchema: { type: "object" } }]);
    const listed = table.visibleTools[0]?.description ?? "";
    assert.equal(listed, `[PAID: $0.01 per call via x402/Casper. Pay with cascet connect: ${DEFAULT_BUYER_HELP_URL}]`);
    assert.equal(stripPriceSuffix(listed), "");
  });
});

const unusedFacilitator: FacilitatorClient = {
  verify: () => Promise.reject(new Error("unused")),
  settle: () => Promise.reject(new Error("unused")),
  getSupported: () => Promise.reject(new Error("unused")),
};
