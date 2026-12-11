import { test } from "node:test";
import assert from "node:assert/strict";
import { buildClaudeCodeCommand, buildMcpConfig, buildShellCommand, type ConnectSettings } from "./connect-config";
import { changedLines, setupOutputText } from "./connect-preview";

const SETTINGS: ConnectSettings = {
  gatewayUrl: "https://gw.example.com/mcp",
  network: "testnet",
  keyPath: "/home/me/.cascet/agent.pem",
  keyAlgorithm: "secp256k1",
  allowedPayTo: [`00${"ab".repeat(32)}`],
  allowedAssets: ["cd".repeat(32)],
  maxPerCallRaw: "1000000000",
  maxSessionRaw: "60000000000",
  allowAnySeller: false,
  allowUnlimitedBudget: false,
  toolPinsPath: "~/pins.json",
  serverName: "My Bridge",
};

test("each output is the command lib/connect-config.ts builds; the JSON waits for a full key path", () => {
  assert.equal(setupOutputText("claude", SETTINGS), buildClaudeCodeCommand(SETTINGS));
  assert.equal(setupOutputText("shell", SETTINGS), buildShellCommand(SETTINGS));
  assert.equal(setupOutputText("json", SETTINGS), JSON.stringify(buildMcpConfig(SETTINGS), null, 2));
  assert.equal(setupOutputText("json", { ...SETTINGS, keyPath: "~/.cascet/agent.pem" }), null);
  assert.equal(setupOutputText("json", { ...SETTINGS, keyPath: "keys/agent.pem" }), null);
});

test("changed lines: new or edited lines flash, moved and repeated lines do not", () => {
  assert.deepEqual(changedLines(null, ["a", "b"]), [false, false]);
  assert.deepEqual(changedLines(["a", "b", "c"], ["a", "b", "c"]), [false, false, false]);
  assert.deepEqual(changedLines(["a", "c"], ["a", "b", "c"]), [false, true, false]);
  assert.deepEqual(changedLines(["a", "b"], ["a", "B"]), [false, true]);
  assert.deepEqual(changedLines(["x", "x"], ["x", "x", "x"]), [false, false, true]);
  assert.deepEqual(changedLines(["a", "b"], ["b", "a"]), [false, false]);
});
