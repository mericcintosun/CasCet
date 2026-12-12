"use client";

import * as React from "react";
import { changedLines } from "@/lib/connect/preview";
import { cn } from "@/lib/utils";

/** The lime of the stage terminals: the values. */
const LIME = "text-[#C6F94E]";
/** Flags, "=", ":" and line continuations: quiet, still 5:1 on the stage. */
const PUNCT = "text-white/50";

const ENV_LINE = /^(\s*)(-e\s+)?([A-Z][A-Z0-9_]*)=(.*?)( \\)?$/;
const JSON_PAIR = /^(\s*)("[^"]+")(:\s*)(.*?)(,?)$/;

interface LineDiff {
  text: string;
  lines: readonly string[];
  changed: boolean[];
  /** Grows with every change, so a line that changes again replays its flash. */
  version: number;
}

/** Which lines changed since the last text (lib/connect/preview.ts), kept from render to render. */
function useLineDiff(text: string): LineDiff {
  const [diff, setDiff] = React.useState<LineDiff>(() => {
    const lines = text.split("\n");
    return { text, lines, changed: lines.map(() => false), version: 0 };
  });
  if (diff.text === text) return diff;
  // A new text: compare it with the last one during render (React's pattern for state from the previous render).
  const lines = text.split("\n");
  const next = { text, lines, changed: changedLines(diff.lines, lines), version: diff.version + 1 };
  setDiff(next);
  return next;
}

export interface CodeLinesProps {
  text: string;
}

/**
 * The setup as numbered lines on the stage. Lines that a change added or edited flash lime for 600ms (instant with
 * reduced motion). From sm a line stays on one row and the block scrolls sideways; on a phone a long line wraps
 * with a hanging indent. The text is program text (lang="en"); the numbers are not selectable or announced.
 */
export function CodeLines({ text }: CodeLinesProps) {
  const diff = useLineDiff(text);
  return (
    <pre lang="en" className="py-3 font-mono text-[12px] leading-[1.7] text-white/80 sm:w-max sm:min-w-full">
      <code className="block">
        {diff.lines.map((line, i) => {
          const flash = diff.changed[i] === true;
          const hang = line.length - line.trimStart().length + 2;
          return (
            <span
              key={flash ? `${diff.version}:${i}:${line}` : `${i}:${line}`}
              className={cn(
                "relative grid grid-cols-[2.5rem_minmax(0,1fr)] transition-colors duration-short sm:grid-cols-[2.5rem_max-content]",
                flash && "animate-line-flash",
              )}
            >
              <span aria-hidden className="select-none pr-3 text-right tabular-nums text-white/50">
                {i + 1}
              </span>
              <span className="whitespace-pre-wrap pr-4 [overflow-wrap:anywhere] sm:whitespace-pre" style={{ paddingLeft: `${hang}ch`, textIndent: `-${hang}ch` }}>
                <LineText line={line} />
              </span>
            </span>
          );
        })}
      </code>
    </pre>
  );
}

/** One line, colored by its parts: names bright, flags and punctuation quiet, values lime. */
function LineText({ line }: { line: string }) {
  const value = LIME;
  const env = ENV_LINE.exec(line);
  if (env) {
    const [, lead, flag, name, val, more] = env;
    return (
      <>
        {lead}
        {flag && <span className={PUNCT}>{flag}</span>}
        <span className="text-white/95">{name}</span>
        <span className={PUNCT}>=</span>
        <span className={value}>{val}</span>
        {more && <span className={PUNCT}>{more}</span>}
      </>
    );
  }
  const pair = JSON_PAIR.exec(line);
  if (pair) {
    const [, lead, key, colon, val, comma] = pair;
    const opens = val === "{" || val === "[";
    return (
      <>
        {lead}
        <span className="text-white/95">{key}</span>
        <span className={PUNCT}>{colon}</span>
        <span className={opens ? PUNCT : value}>{val}</span>
        {comma && <span className={PUNCT}>{comma}</span>}
      </>
    );
  }
  const more = line.endsWith(" \\") ? " \\" : "";
  return (
    <>
      <span>{more ? line.slice(0, -2) : line}</span>
      {more && <span className={PUNCT}>{more}</span>}
    </>
  );
}
