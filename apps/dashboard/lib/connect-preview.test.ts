import { test } from "node:test";
import assert from "node:assert/strict";
import { buildClaudeCodeCommand, buildMcpConfig, buildShellCommand, type ConnectSettings } from "./connect-config";
import { changedLines, lineStep, setupOutputText } from "./connect-preview";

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

test("every env line of every output belongs to its step; the frame belongs to none", () => {
  const steps = (output: "claude" | "json" | "shell") =>
    setupOutputText(output, SETTINGS)!
      .split("\n")
      .map((line) => [line, lineStep(line, SETTINGS)] as const);
  for (const output of ["claude", "json", "shell"] as const) {
    const lines = steps(output);
    const of = (needle: string) => lines.filter(([line]) => line.includes(needle)).map(([, step]) => step);
    assert.deepEqual(of("CASCET_KEY_PATH"), ["key"], output);
    assert.deepEqual(of("CASCET_KEY_ALGO"), ["key"], output);
    assert.deepEqual(of("CASCET_NETWORK"), ["gateway"], output);
    assert.deepEqual(of("CASCET_ALLOWED_PAYTO"), ["limits"], output);
    assert.deepEqual(of("CASCET_ALLOWED_ASSETS"), ["tokens"], output);
    assert.deepEqual(of("CASCET_MAX_PER_CALL"), ["limits"], output);
    assert.deepEqual(of("CASCET_MAX_SESSION"), ["limits"], output);
    assert.deepEqual(of("CASCET_TOOL_PINS"), ["client"], output);
    assert.ok(of(SETTINGS.gatewayUrl).every((step) => step === "gateway"), output);
  }
  const claude = steps("claude");
  assert.equal(claude[0]![1], "client"); // claude mcp add my-bridge \
  const json = steps("json");
  assert.equal(json[0]![1], null); // {
  assert.equal(json.find(([line]) => line.includes('"my-bridge"'))![1], "client");
  assert.equal(json.find(([line]) => line.includes('"mcpServers"'))![1], null);
  assert.equal(lineStep("  -e CASCET_ALLOW_UNLIMITED_BUDGET=1 \\", SETTINGS), "limits");
  assert.equal(lineStep("  -e CASCET_ALLOW_ANY_SELLER=1 \\", SETTINGS), "limits");
});
