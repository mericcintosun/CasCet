import { test } from "node:test";
import assert from "node:assert/strict";
import { SETUP_EXAMPLES, initialSetupForm, readTokensPerUsd } from "./setup";
import { amountDecimals, highestToolPrice, toolPriceUnits, withNewTool, withTool, withoutTool } from "./setup-tools";

const opened = initialSetupForm(null);

test("a new tool row has no name yet and the example price", () => {
  const next = withNewTool(opened);
  assert.deepEqual(next.tools, [...opened.tools, { name: "", price: SETUP_EXAMPLES.price, description: "" }]);
  assert.equal(next.tools.at(-1)!.price, "$0.01");
  // The form it came from is left as it was, and every other field is carried over.
  assert.equal(opened.tools.length, 1);
  assert.deepEqual({ ...next, tools: opened.tools }, opened);
});

test("changing a tool row changes that row only", () => {
  const two = withNewTool(opened);
  const next = withTool(two, 1, { name: "get_price" });
  assert.deepEqual(next.tools[1], { name: "get_price", price: "$0.01", description: "" });
  assert.equal(next.tools[0], two.tools[0]);
  assert.equal(two.tools[1]!.name, "");
  // A row that is not there changes nothing.
  assert.deepEqual(withTool(two, 5, { name: "x" }).tools, two.tools);
});

test("removing a tool row keeps the others in order", () => {
  const three = withTool(withNewTool(withTool(withNewTool(opened), 1, { name: "b" })), 2, { name: "c" });
  assert.deepEqual(withoutTool(three, 1).tools.map((tool) => tool.name), ["my_tool", "c"]);
  assert.deepEqual(withoutTool(three, 0).tools.map((tool) => tool.name), ["b", "c"]);
  assert.equal(three.tools.length, 3);
  assert.deepEqual(withoutTool(opened, 0).tools, []);
});

test("a price is converted as the gateway converts it: dollars times the rate, in the token's raw units", () => {
  // $0.01 at 585 tokens per dollar is 5.85 tokens; with 9 decimals, 5,850,000,000 raw units.
  assert.equal(toolPriceUnits("$0.01", "9", 585), 5_850_000_000n);
  assert.equal(toolPriceUnits("  $0.01  ", "9", 585), 5_850_000_000n);
  assert.equal(toolPriceUnits("$0.01", "9", 50), 500_000_000n);
  assert.equal(toolPriceUnits("$0.01", "9", readTokensPerUsd("0.5")), 5_000_000n);
});

test("no price is shown while the price, the rate or the decimals cannot be converted", () => {
  assert.equal(toolPriceUnits("$0.01", "9", null), null);
  assert.equal(toolPriceUnits("free", "9", 585), null);
  assert.equal(toolPriceUnits("", "9", 585), null);
  assert.equal(toolPriceUnits("$0.01", "x", 585), null);
});

test("the buyer's per-call limit is the highest price that converts", () => {
  const priceOf = (price: string) => toolPriceUnits(price, "9", 50);
  const tools = [
    { name: "a", price: "$0.01", description: "" },
    { name: "b", price: "$0.05", description: "" },
    { name: "c", price: "free", description: "" },
  ];
  assert.equal(highestToolPrice(tools, priceOf), 2_500_000_000n);
  assert.equal(highestToolPrice([tools[2]!], priceOf), null);
  assert.equal(highestToolPrice([], priceOf), null);
  assert.equal(highestToolPrice(tools, () => null), null);
});

test("amounts are shown with the field's decimals, and with 9 until it holds a whole number", () => {
  assert.equal(amountDecimals("6"), 6);
  assert.equal(amountDecimals("0"), 0);
  assert.equal(amountDecimals("18"), 18);
  for (const text of ["", " ", "x", "1.5", "-1"]) assert.equal(amountDecimals(text), 9, JSON.stringify(text));
});
