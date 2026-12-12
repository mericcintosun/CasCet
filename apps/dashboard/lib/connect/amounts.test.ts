import { test } from "node:test";
import assert from "node:assert/strict";
import { rawToTokens, tokensToRaw } from "./amounts";

test("token amounts convert exactly to raw units", () => {
  assert.deepEqual(tokensToRaw("0.05", 9), { ok: true, raw: "50000000" });
  assert.deepEqual(tokensToRaw("5", 9), { ok: true, raw: "5000000000" });
  assert.deepEqual(tokensToRaw(" 1.000000001 ", 9), { ok: true, raw: "1000000001" });
  assert.deepEqual(tokensToRaw("3", 0), { ok: true, raw: "3" });
  for (const bad of ["", "0", "0.0", "-1", "1e3", ".5", "1.", "abc", "0x10", "1.0000000001"]) {
    assert.equal(tokensToRaw(bad, 9).ok, false, bad);
  }
  assert.equal(tokensToRaw("1", 19).ok, false);
  assert.equal(tokensToRaw("9".repeat(41), 0).ok, false);
  assert.equal(rawToTokens("50000000", 9), "0.05");
  assert.equal(rawToTokens(5_000_000_000n, 9), "5");
  assert.equal(rawToTokens("7", 0), "7");
});
