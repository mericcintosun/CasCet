import { test } from "node:test";
import assert from "node:assert/strict";
import { softWrapChunks } from "./soft-wrap";

test("program text breaks only after a space or a slash, and joins back to itself", () => {
  const cases: [string, string[]][] = [
    ["GET /.well-known/x402.json", ["GET ", "/", ".well-known/", "x402.json"]],
    ["POST /mcp (initialize)", ["POST ", "/", "mcp ", "(initialize)"]],
    ["POST /tools/get_cspr_market_data", ["POST ", "/", "tools/", "get_cspr_market_data"]],
    ["query_balance on a Casper node", ["query_balance ", "on ", "a ", "Casper ", "node"]],
    ["x402.json", ["x402.json"]],
    ["", []],
  ];
  for (const [text, chunks] of cases) {
    assert.deepEqual(softWrapChunks(text), chunks, text);
    assert.equal(softWrapChunks(text).join(""), text);
  }
});
