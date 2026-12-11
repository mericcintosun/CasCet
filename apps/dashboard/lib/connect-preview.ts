/**
 * The live preview of the /connect setup: the text of each output, which of its lines changed since the last
 * render (they flash), and which setup step each line belongs to (the active step's lines are marked). Pure and
 * unit-tested; the commands themselves come from lib/connect-config.ts.
 */
import { buildClaudeCodeCommand, buildMcpConfig, buildShellCommand, jsonKeyPathNote, sanitizeServerName, type ConnectSettings } from "./connect-config";
import type { ConnectStepId, SetupOutput } from "./connect-form";

/** What the copy button of an output copies. Null for the JSON while the key path is not a full path (jsonKeyPathNote). */
export function setupOutputText(output: SetupOutput, settings: ConnectSettings): string | null {
  switch (output) {
    case "claude":
      return buildClaudeCodeCommand(settings);
    case "json":
      return jsonKeyPathNote(settings.keyPath) === null ? JSON.stringify(buildMcpConfig(settings), null, 2) : null;
    case "shell":
      return buildShellCommand(settings);
  }
}

/**
 * Which lines of `next` are new: a line counts as changed when `prev` does not hold it (as many times). Moving a
 * line does not count, so a new env var flashes alone and the lines under it stay calm. No `prev`: nothing changed.
 */
export function changedLines(prev: readonly string[] | null, next: readonly string[]): boolean[] {
  if (!prev) return next.map(() => false);
  const left = new Map<string, number>();
  for (const line of prev) left.set(line, (left.get(line) ?? 0) + 1);
  return next.map((line) => {
    const n = left.get(line) ?? 0;
    if (n === 0) return true;
    left.set(line, n - 1);
    return false;
  });
}

const LIMIT_VARS = /\bCASCET_(?:ALLOWED_PAYTO|MAX_PER_CALL|MAX_SESSION|ALLOW_UNLIMITED_BUDGET|ALLOW_ANY_SELLER)\b/;
const TOKEN_VARS = /\bCASCET_ALLOWED_ASSETS\b/;
const KEY_VARS = /\bCASCET_KEY_(?:PATH|ALGO)\b/;
const CLIENT_VARS = /\bCASCET_TOOL_PINS\b/;
const NETWORK_VAR = /\bCASCET_NETWORK\b/;

/**
 * The step a line of an output belongs to, or null for a line of none (the command's frame, JSON braces). The
 * gateway URL and the server name come from the settings, so a line is matched by what it holds, not where it is.
 */
export function lineStep(line: string, settings: Pick<ConnectSettings, "gatewayUrl" | "serverName">): ConnectStepId | null {
  if (LIMIT_VARS.test(line)) return "limits";
  if (TOKEN_VARS.test(line)) return "tokens";
  if (KEY_VARS.test(line)) return "key";
  if (NETWORK_VAR.test(line) || line.includes(settings.gatewayUrl)) return "gateway";
  if (CLIENT_VARS.test(line)) return "client";
  const name = sanitizeServerName(settings.serverName);
  if (line.startsWith(`claude mcp add ${name} `) || line.trim() === `"${name}": {`) return "client";
  return null;
}
