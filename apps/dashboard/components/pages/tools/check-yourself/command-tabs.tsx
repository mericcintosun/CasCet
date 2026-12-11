"use client";

import * as React from "react";
import { CopyButton } from "@/components/copy-button";
import { useI18n } from "@/components/i18n/i18n-provider";
import { TypedTerminal, type TerminalLine } from "@/components/motion/typed-terminal";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Lang } from "@/lib/i18n/config";
import type { CheckCommandId } from "@/lib/tools-page";
import type { CommandView } from "@/lib/tools-view";

/** Prompt of a continued command line: as wide as "$ ", so the words line up under the command. */
const CONTINUATION_PROMPT = "  ";
/** A continued line follows the one before it almost at once, as a pasted command would. */
const CONTINUATION_PAUSE_MS = 90;

/**
 * The terminal's lines for one request: the command typed (a long one over several lines), what it prints (the
 * 402 in amber), then the translated note.
 */
function terminalLines(command: CommandView, lang: Lang): TerminalLine[] {
  const last = command.lines.length - 1;
  return [
    ...command.lines.map(
      (text, i): TerminalLine => ({
        kind: "input",
        text,
        prompt: i === 0 ? undefined : CONTINUATION_PROMPT,
        pause: i < last ? CONTINUATION_PAUSE_MS : undefined,
      }),
    ),
    ...command.output.map((text): TerminalLine => ({ kind: "output", text, tone: "request" })),
    { kind: "output", text: command.comment, tone: "comment", lang },
  ];
}

export interface CommandTabsProps {
  commands: readonly CommandView[];
  /** Accessible name of the tab list. */
  label: string;
  lang: Lang;
}

/**
 * The "Check it yourself" requests as tabs over one terminal. The terminal types the command once it scrolls
 * into view, then prints the answer (the unpaid call's 402 in amber) and a translated note; Replay plays it
 * again. One copy button beside the tabs copies the open tab's command.
 */
export function CommandTabs({ commands, label, lang }: CommandTabsProps) {
  const { ui } = useI18n();
  const [active, setActive] = React.useState<CheckCommandId>(commands[0]?.id ?? "list");
  const lines = React.useMemo(() => new Map(commands.map((command) => [command.id, terminalLines(command, lang)])), [commands, lang]);
  const current = commands.find((command) => command.id === active) ?? commands[0];
  if (!current) return null;

  return (
    <Tabs value={current.id} onValueChange={(value) => setActive(value as CheckCommandId)}>
      <div className="flex items-center justify-between gap-3">
        <TabsList aria-label={label}>
          {commands.map((command) => (
            <TabsTrigger
              key={command.id}
              value={command.id}
              className="data-[state=active]:bg-secondary data-[state=active]:text-foreground data-[state=active]:shadow-sm"
            >
              {command.tab}
            </TabsTrigger>
          ))}
        </TabsList>
        <CopyButton text={current.code} label={current.copyLabel} />
      </div>
      {/* One height for both tabs, so switching never moves the page; one shrinkable column, so long lines wrap. */}
      <div className="mt-4 grid min-h-[15.5rem] grid-cols-1">
        {commands.map((command) => (
          <TabsContent key={command.id} value={command.id} className="mt-0 min-w-0">
            <TypedTerminal title={command.tab} lines={lines.get(command.id) ?? []} replayLabel={ui.replay} cps={64} />
          </TabsContent>
        ))}
      </div>
    </Tabs>
  );
}
