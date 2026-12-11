/**
 * The /connect setup as text: what each output copies, and which of its lines changed since the last render
 * (they flash in the setup details). Pure and unit-tested; the commands themselves come from lib/connect-config.ts.
 */
import { buildClaudeCodeCommand, buildMcpConfig, buildShellCommand, jsonKeyPathNote, type ConnectSettings } from "./connect-config";
import type { SetupOutput } from "./connect-form";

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
