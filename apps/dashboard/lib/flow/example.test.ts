import { test } from "node:test";
import assert from "node:assert/strict";
import { EXAMPLE_TOOL_PRICE_RAW, PRESET_LIMITS_RAW } from "../home-content";
import { refusalOutput } from "../home-view";
import { checkCall, refusalMessage } from "../playground/policy-sim";
import { SIM_SELLERS, SIM_TOKENS, toRawUnits } from "../playground/scenario";
import { flowExample } from "./example";
import { formatAmount, readoutValue } from "./readout";
import type { FlowScenario } from "./timeline";

const example = flowExample();

/** The diagram's call as the bridge sees it, with the limits of one scenario (both lists allow the call). */
function decide(scenario: FlowScenario) {
  const limits = example.limits[scenario];
  return checkCall(
    {
      allowedPayTo: [SIM_SELLERS.data.payTo],
      allowedAssets: [SIM_TOKENS.wcspr.hash],
      maxPerCallRaw: toRawUnits(String(limits.perCall)),
      maxSessionRaw: toRawUnits(String(limits.perSession)),
    },
    { payTo: SIM_SELLERS.data.payTo, asset: SIM_TOKENS.wcspr.hash, amountRaw: toRawUnits(String(example.price)) },
  );
}

test("the example is the homepage's worked example: get_cspr_market_data at 5.85 WCSPR", () => {
  assert.equal(example.tool, "get_cspr_market_data");
  assert.equal(example.token, "WCSPR");
  assert.equal(toRawUnits(String(example.price)), EXAMPLE_TOOL_PRICE_RAW);
  assert.equal(toRawUnits(String(example.limits.refused.perCall)), PRESET_LIMITS_RAW.perCall);
});

test("the bridge's own check pays the paid scenario and refuses the refused one at the per-call limit", () => {
  assert.equal(decide("paid").ok, true);
  const refused = decide("refused");
  assert.equal(refused.ok, false);
  if (refused.ok) return;
  assert.equal(refused.limit, "perCall");
  // The line typed under the canvas is that refusal, word for word (refusalOutput wraps it for phones).
  const output = refusalOutput();
  const typed = `${output.refused}${output.refusedDetail}`.replace(/\s+/g, " ");
  assert.equal(typed, `✗ ${refusalMessage(refused.reason)}`);
});

test("amounts read in the page language", () => {
  assert.equal(formatAmount(5.85, "en"), "5.85");
  assert.equal(formatAmount(5.85, "tr"), "5,85");
  assert.equal(formatAmount(12, "tr"), "12");
});

test("the readout shows a budget until its ring checks, then the comparison the bridge made", () => {
  const paid = { example, scenario: "paid", lang: "en", listed: "on your list" } as const;
  const refused = { ...paid, scenario: "refused" } as const;
  assert.equal(readoutValue("payTo", "armed", paid), null);
  assert.equal(readoutValue("payTo", "pass", paid), "on your list");
  assert.equal(readoutValue("asset", "armed", paid), "WCSPR");
  assert.equal(readoutValue("perCall", "armed", paid), "≤ 12");
  assert.equal(readoutValue("perCall", "pass", paid), "5.85 ≤ 12");
  assert.equal(readoutValue("perCall", "fail", refused), "5.85 > 1");
  assert.equal(readoutValue("perCall", "fail", { ...refused, lang: "tr" }), "5,85 > 1");
  assert.equal(readoutValue("perSession", "pass", paid), "5.85 ≤ 60");
  assert.equal(readoutValue("perSession", "skip", refused), "≤ 60");
});
