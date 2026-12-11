"use client";

import * as React from "react";
import { RotateCcw } from "lucide-react";
import { useInView } from "motion/react";
import { TERM, TerminalCard } from "@/components/shared/terminal-card";
import { useReducedMotionAfterMount } from "@/lib/motion/use-reduced-motion";
import { cn } from "@/lib/utils";

/** default: program output; comment: a translated "#" note; value: lime; request: the 402 line; refused: red; ok: green. */
export type TerminalTone = "default" | "comment" | "value" | "request" | "refused" | "ok";

const TONE: Record<TerminalTone, string> = {
  default: "text-white/80",
  comment: TERM.comment,
  value: TERM.value,
  request: TERM.request,
  refused: TERM.refused,
  ok: TERM.ok,
};

export interface TerminalLine {
  /** input: typed character by character after a prompt. output: appears whole. */
  kind: "input" | "output";
  text: string;
  tone?: TerminalTone;
  /** The prompt of an input line. Default "$ ". Use "> " for a message to the agent. */
  prompt?: string;
  /** Language of the line: program output stays "en" (default); a translated comment carries the page language. */
  lang?: string;
  /** Milliseconds to wait after the line. Default 420 (900 after an input line). */
  pause?: number;
}

export interface TypedTerminalProps {
  /** The card title ("agent session"), from a dictionary. */
  title: string;
  lines: readonly TerminalLine[];
  /** The Replay button's label, from a dictionary (common.ui or the page). */
  replayLabel: string;
  /** Characters per second of an input line. Default 40. */
  cps?: number;
  /** Start again after the last line (with a pause). Default false. */
  loop?: boolean;
  /** Called when line `index` starts to show: sync captions or a progress strip with it. */
  onLine?: (index: number) => void;
  className?: string;
}

/**
 * The always-dark terminal of the old site (TerminalCard) playing a session: commands are typed, output lines
 * appear, a caret blinks. The server HTML is the finished session (no-JS visitors and crawlers read it all); a
 * terminal still below the fold when it mounts is emptied and plays once it scrolls into view, and pauses off
 * screen. Every line keeps its space from the first frame (no layout shift), screen readers get the whole
 * transcript at once, and reduced motion keeps the finished session. Program text is lang="en" whatever the page
 * language. Keep `lines` stable (useMemo or a module constant): a new array restarts the current step's timer.
 *
 *   <TypedTerminal title={t.title} replayLabel={ui.replay} lines={[{ kind: "input", text: "npx -y @cascet/cli@0.1.1 connect" }, …]} />
 */
export function TypedTerminal({ title, lines, replayLabel, cps = 40, loop = false, onLine, className }: TypedTerminalProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const reduce = useReducedMotionAfterMount();
  const inView = useInView(ref, { amount: 0.35 });
  const [run, setRun] = React.useState(0);
  // `line` is the line being shown; `chars` how much of it is typed. line === lines.length: finished (the start).
  const [pos, setPos] = React.useState({ line: lines.length, chars: 0 });
  const onLineRef = React.useRef(onLine);
  onLineRef.current = onLine;

  // Below the fold at mount: empty the screen, to type it out once it scrolls into view (as Reveal does).
  React.useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top > window.innerHeight) setPos({ line: 0, chars: 0 });
  }, []);

  const done = reduce || pos.line >= lines.length;

  React.useEffect(() => {
    onLineRef.current?.(done ? lines.length - 1 : pos.line);
  }, [pos.line, done, lines.length]);

  React.useEffect(() => {
    if (reduce || !inView) return;
    if (pos.line >= lines.length) {
      if (!loop) return;
      const t = window.setTimeout(() => setPos({ line: 0, chars: 0 }), 2600);
      return () => window.clearTimeout(t);
    }
    const line = lines[pos.line]!;
    const typing = line.kind === "input" && pos.chars < line.text.length;
    const wait = typing ? 1000 / cps : pos.chars === 0 && line.kind === "output" ? 0 : (line.pause ?? (line.kind === "input" ? 900 : 420));
    const t = window.setTimeout(() => {
      setPos((p) => {
        if (typing) return { line: p.line, chars: p.chars + 1 };
        if (line.kind === "output" && p.chars === 0) return { line: p.line, chars: line.text.length };
        return { line: p.line + 1, chars: 0 };
      });
    }, wait);
    return () => window.clearTimeout(t);
  }, [pos, inView, reduce, loop, lines, cps, run]);

  const replay = () => {
    setPos({ line: 0, chars: 0 });
    setRun((r) => r + 1);
  };

  return (
    <div ref={ref} className={cn("relative", className)}>
      <TerminalCard title={title}>
        <span className="sr-only" lang="en">
          {lines.map((l) => `${l.kind === "input" ? (l.prompt ?? "$ ") : ""}${l.text}`).join("\n")}
        </span>
        <span aria-hidden>
          {lines.map((l, i) => {
            const visible = done || i < pos.line || (i === pos.line && pos.chars > 0);
            const typed = done || i < pos.line ? l.text.length : i === pos.line ? pos.chars : 0;
            const caret = !done && i === pos.line && l.kind === "input";
            return (
              <span key={i} lang={l.lang ?? "en"} className={cn("block min-h-[1.6em] whitespace-pre-wrap break-words", TONE[l.tone ?? "default"], !visible && !caret && "invisible")}>
                {l.kind === "input" && <span className="select-none text-white/45">{l.prompt ?? "$ "}</span>}
                {l.text.slice(0, typed)}
                {caret && <span className="ml-px inline-block h-[1.1em] w-[0.55em] translate-y-[0.15em] animate-caret-blink bg-[#C6F94E]/80" />}
                <span className="invisible">{l.text.slice(typed)}</span>
              </span>
            );
          })}
        </span>
      </TerminalCard>
      <button
        type="button"
        onClick={replay}
        className="absolute right-2.5 top-2 inline-flex h-7 items-center gap-1.5 rounded-md px-2 font-sans text-xs text-white/70 transition-colors duration-micro hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      >
        <RotateCcw aria-hidden className="h-3.5 w-3.5" />
        {replayLabel}
      </button>
    </div>
  );
}
