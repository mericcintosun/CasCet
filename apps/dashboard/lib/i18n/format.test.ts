import { test } from "node:test";
import assert from "node:assert/strict";
import { format, parseRich } from "./format";

test("format fills every {placeholder} and refuses a missing value", () => {
  assert.equal(format("{amount} per call", { amount: "12" }), "12 per call");
  assert.equal(format("Çağrı başına en fazla {amount} {token}", { amount: "12", token: "CX402" }), "Çağrı başına en fazla 12 CX402");
  assert.throws(() => format("{amount} per call", {}), /no value for \{amount\}/);
});

test("parseRich splits tagged parts and rejects unknown, mismatched or stray tags", () => {
  assert.deepEqual(parseRich("Peki bir ajana <em>cüzdanını</em> verir miydin?"), [
    { tag: null, text: "Peki bir ajana " },
    { tag: "em", text: "cüzdanını" },
    { tag: null, text: " verir miydin?" },
  ]);
  assert.deepEqual(parseRich("plain"), [{ tag: null, text: "plain" }]);
  assert.throws(() => parseRich("<b>x</b>"), /bad tag/);
  assert.throws(() => parseRich("<em>x</strong>"), /bad tag/);
  assert.throws(() => parseRich("a <em>x"), /stray/);
});
