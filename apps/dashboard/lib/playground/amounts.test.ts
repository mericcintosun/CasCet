import { test } from "node:test";
import assert from "node:assert/strict";
import { showDollars } from "./amounts";

test("cents are written as dollars, with a decimal comma on the Turkish page", () => {
  assert.equal(showDollars(1, "en"), "$0.01");
  assert.equal(showDollars(2, "tr"), "$0,02");
  assert.equal(showDollars(25, "en"), "$0.25");
  assert.equal(showDollars(100, "en"), "$1.00");
  assert.equal(showDollars(125, "tr"), "$1,25");
  assert.equal(showDollars(0, "en"), "$0.00");
});
