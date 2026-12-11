/**
 * The agent session the homepage's "Try it on testnet" terminal plays (components/pages/home/try-session.tsx): the
 * three steps of a first try on the public test gateway, as a visitor will see them. The commands are the real
 * ones of /connect with the long parts elided ("…"); the bridge's decisions are computed with the limits mirror
 * of lib/playground/policy-sim.ts (tested against the real SpendPolicy), so the refusal line is the bridge's own
 * text, byte for byte. Program text stays English (lang "en"); the "#" notes and the question to the agent are in
 * the page's language. No key, hash or balance is shown.
 */
import { CLI_SPEC, KEYGEN_COMMAND, KEYGEN_SCRIPT, shellQuote } from "./connect-config";
import { OFFICIAL_WCSPR, PUBLIC_TEST_GATEWAY } from "./gateways";
import { EXAMPLE_PER_CALL_RAW, EXAMPLE_SERVER_NAME, EXAMPLE_TOOL, EXAMPLE_TOOL_PRICE_RAW, PRESET_LIMITS_RAW } from "./home-content";
import { checkCall, refusalMessage, type SimLimits } from "./playground/policy-sim";

export type SessionTone = "default" | "comment" | "value" | "request" | "refused" | "ok";

/** One line of the session. The shape TypedTerminal (components/motion/typed-terminal.tsx) plays, plus its step. */
export interface SessionLine {
  kind: "input" | "output";
  text: string;
  tone?: SessionTone;
  prompt?: string;
  lang?: string;
  pause?: number;
  /** The "Try it" step the line belongs to: 0 make a key, 1 add the bridge, 2 ask. */
  step: SessionStep;
}

export type SessionStep = 0 | 1 | 2;

/** The page-language parts of the session, already formatted (home.try.session in lib/i18n). */
export interface SessionText {
  /** "# a new key, readable only by you" */
  keyNote: string;
  /** "# your limit: 1 test WCSPR per call" */
  limitNote: string;
  /** The question the visitor asks the agent. */
  ask: string;
  /** "# nothing was signed. Raise the limit to 12 and ask again" */
  refusedNote: string;
  /** "✓ paid 5.85 test WCSPR, straight to the seller" */
  paid: string;
}

/** The key command of /connect with its Node script elided. */
export const SESSION_KEY_COMMAND = KEYGEN_COMMAND.replace(KEYGEN_SCRIPT, "…");

/** The Claude Code line /connect writes for the public test preset, with every setting but the per-call limit elided. */
export const SESSION_ADD_COMMAND = `claude mcp add ${EXAMPLE_SERVER_NAME} -e CASCET_MAX_PER_CALL=${PRESET_LIMITS_RAW.perCall} … -- npx -y ${shellQuote(CLI_SPEC)} connect ${PUBLIC_TEST_GATEWAY.mcpUrl}`;

/** The 402 the example tool answers with, as the session shows it. */
export const SESSION_402 = `← 402 Payment Required · ${EXAMPLE_TOOL.id} · amount ${EXAMPLE_TOOL_PRICE_RAW}`;

const EXAMPLE_CALL = { payTo: PUBLIC_TEST_GATEWAY.payTo, asset: OFFICIAL_WCSPR["casper:casper-test"], amountRaw: EXAMPLE_TOOL_PRICE_RAW };

/** The /connect preset's limits, then the same with the per-call limit raised to 12 test WCSPR. */
const presetLimits = (perCall: string): SimLimits => ({
  allowedPayTo: [PUBLIC_TEST_GATEWAY.payTo],
  allowedAssets: [OFFICIAL_WCSPR["casper:casper-test"]],
  maxPerCallRaw: perCall,
  maxSessionRaw: PRESET_LIMITS_RAW.perSession,
});

/** What the bridge decides for the example call under the preset (refused) and under the raised limit (paid). */
export function sessionDecisions() {
  return {
    first: checkCall(presetLimits(PRESET_LIMITS_RAW.perCall), EXAMPLE_CALL),
    second: checkCall(presetLimits(EXAMPLE_PER_CALL_RAW), EXAMPLE_CALL),
  };
}

/** The session, line by line. `lang` is the page's language, for the notes and the question. */
export function trySessionLines(text: SessionText, lang: string): SessionLine[] {
  const { first, second } = sessionDecisions();
  if (first.ok || !second.ok) throw new Error("home-session: the example must be refused first and paid after the raise");
  const note = (value: string, step: SessionStep, pause?: number): SessionLine => ({ kind: "output", text: value, tone: "comment", lang, step, pause });
  return [
    { kind: "input", text: SESSION_KEY_COMMAND, step: 0, pause: 500 },
    note(text.keyNote, 0, 700),
    { kind: "input", text: SESSION_ADD_COMMAND, step: 1, pause: 500 },
    note(text.limitNote, 1, 900),
    { kind: "input", text: text.ask, prompt: "> ", lang, step: 2, pause: 600 },
    { kind: "output", text: SESSION_402, tone: "request", step: 2, pause: 650 },
    { kind: "output", text: `✗ ${refusalMessage(first.reason)}`, tone: "refused", step: 2, pause: 1300 },
    note(text.refusedNote, 2, 900),
    { kind: "input", text: text.ask, prompt: "> ", lang, step: 2, pause: 600 },
    { kind: "output", text: SESSION_402, tone: "request", step: 2, pause: 650 },
    { kind: "output", text: text.paid, tone: "ok", lang, step: 2 },
  ];
}

/**
 * How far each of the `count` steps is played (0..1) while line `index` of the session is showing: the steps
 * before its step are complete, the ones after it untouched, and its own step filled by the share of its lines
 * shown so far. An index past the end counts as the finished session.
 */
export function sessionStepProgress(lines: readonly Pick<SessionLine, "step">[], index: number, count: number): number[] {
  const current = lines[index]?.step ?? count - 1;
  return Array.from({ length: count }, (_, step) => {
    if (step < current) return 1;
    if (step > current) return 0;
    const own = lines.flatMap((line, i) => (line.step === step ? [i] : []));
    return own.length ? own.filter((i) => i <= index).length / own.length : 1;
  });
}
