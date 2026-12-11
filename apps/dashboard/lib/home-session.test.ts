import { test } from "node:test";
import assert from "node:assert/strict";
import { CLI_SPEC, KEYGEN_COMMAND, KEYGEN_SCRIPT } from "./connect-config";
import { CONNECT_PRESETS, PUBLIC_TEST_GATEWAY, PUBLIC_TEST_PRESET_ID } from "./gateways";
import { EXAMPLE_TOOL, EXAMPLE_TOOL_PRICE_RAW } from "./home-content";
import {
  SESSION_402,
  SESSION_ADD_COMMAND,
  SESSION_KEY_COMMAND,
  sessionDecisions,
  sessionStepProgress,
  trySessionLines,
  type SessionText,
} from "./home-session";

const TEXT: SessionText = {
  keyNote: "# key note",
  limitNote: "# limit note",
  ask: "What is the CSPR price right now?",
  refusedNote: "# refused note",
  paid: "✓ paid",
};

const REFUSAL = "✗ payment refused: price 5850000000 exceeds the per-call budget 1000000000";

test("the session plays the three steps in order: make a key, add the bridge, ask twice", () => {
  const lines = trySessionLines(TEXT, "en");
  assert.equal(lines.length, 11);
  assert.deepEqual(
    lines.map((line) => line.step),
    [0, 0, 1, 1, 2, 2, 2, 2, 2, 2, 2],
  );
  assert.deepEqual(
    lines.filter((line) => line.kind === "input").map((line) => line.text),
    [SESSION_KEY_COMMAND, SESSION_ADD_COMMAND, TEXT.ask, TEXT.ask],
  );
  assert.equal(lines.at(-1)!.text, TEXT.paid);
  assert.equal(lines.at(-1)!.tone, "ok");
});

test("the first ask is refused with the bridge's own line, byte for byte; the second, under the raised limit, is paid", () => {
  const { first, second } = sessionDecisions();
  assert.equal(first.ok, false);
  assert.equal(second.ok, true);
  const lines = trySessionLines(TEXT, "en");
  const refused = lines.filter((line) => line.tone === "refused");
  assert.deepEqual(
    refused.map((line) => line.text),
    [REFUSAL],
  );
  // The refusal comes after the first 402 and before the second ask.
  const at = lines.findIndex((line) => line.tone === "refused");
  assert.equal(lines[at - 1]!.text, SESSION_402);
  assert.equal(lines.filter((line) => line.text === SESSION_402).length, 2);
});

test("program text is English and unmarked; the notes, the question and the paid line carry the page's language", () => {
  const lines = trySessionLines(TEXT, "tr");
  for (const line of lines) {
    const pageText = line.tone === "comment" || line.tone === "ok" || line.text === TEXT.ask;
    assert.equal(line.lang, pageText ? "tr" : undefined, line.text);
  }
  const program = (lang: string) =>
    trySessionLines(TEXT, lang)
      .filter((line) => line.lang === undefined)
      .map((line) => line.text);
  assert.deepEqual(program("tr"), program("en"));
});

test("the commands are the real ones of /connect, with the long parts elided, pinned to the CLI release", () => {
  const preset = CONNECT_PRESETS[PUBLIC_TEST_PRESET_ID];
  assert.ok(KEYGEN_COMMAND.includes(KEYGEN_SCRIPT));
  assert.equal(SESSION_KEY_COMMAND, KEYGEN_COMMAND.replace(KEYGEN_SCRIPT, "…"));
  assert.ok(SESSION_ADD_COMMAND.startsWith("claude mcp add cascet "));
  assert.ok(SESSION_ADD_COMMAND.includes(`-e CASCET_MAX_PER_CALL=${preset.maxPerCallRaw} `));
  assert.ok(SESSION_ADD_COMMAND.endsWith(`-- npx -y ${CLI_SPEC} connect ${PUBLIC_TEST_GATEWAY.mcpUrl}`));
  assert.ok(SESSION_ADD_COMMAND.includes("@cascet/cli@0.1.1"));
  assert.equal(SESSION_402, `← 402 Payment Required · ${EXAMPLE_TOOL.id} · amount ${EXAMPLE_TOOL_PRICE_RAW}`);
});

test("no key, hash or balance appears in the session", () => {
  const text = trySessionLines(TEXT, "en")
    .map((line) => line.text)
    .join("\n");
  assert.doesNotMatch(text, /[0-9a-f]{20,}/i);
  assert.doesNotMatch(text, /public key|balance|account-hash|deploy/i);
  assert.ok(!text.includes(PUBLIC_TEST_GATEWAY.payTo));
});

test("the steps fill line by line: earlier steps complete, later ones empty, the finished session all complete", () => {
  const lines = [{ step: 0 }, { step: 0 }, { step: 1 }, { step: 2 }, { step: 2 }, { step: 2 }, { step: 2 }] as const;
  assert.deepEqual(sessionStepProgress(lines, 0, 3), [0.5, 0, 0]);
  assert.deepEqual(sessionStepProgress(lines, 1, 3), [1, 0, 0]);
  assert.deepEqual(sessionStepProgress(lines, 2, 3), [1, 1, 0]);
  assert.deepEqual(sessionStepProgress(lines, 4, 3), [1, 1, 0.5]);
  assert.deepEqual(sessionStepProgress(lines, 6, 3), [1, 1, 1]);
  assert.deepEqual(sessionStepProgress(lines, 99, 3), [1, 1, 1]);
});
