import type * as React from "react";
import { ShieldAlert } from "lucide-react";
import { richFormat } from "@/components/i18n/rich-format";
import { ExternalLink } from "@/components/links";
import { HoverPopover } from "@/components/shared/hover-popover";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DEFAULT_KEY_PATH, KEYGEN_COMMAND } from "@/lib/connect-config";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import type { ConnectDictionary } from "@/lib/i18n/en/connect";
import { format } from "@/lib/i18n/format";
import { TEST_TOKENS_URL } from "@/lib/site";
import { CommandChip } from "./command-chip";

/** Where the key command keeps keys: outside every project folder. */
const KEY_DIR = DEFAULT_KEY_PATH.slice(0, DEFAULT_KEY_PATH.lastIndexOf("/"));

const code = (s: string) => (
  <code lang="en" className="font-mono text-[0.92em] text-foreground">
    {s}
  </code>
);

export interface PreflightProps {
  t: ConnectDictionary["preflight"];
  /** The copy button's words (connect.preview). */
  copy: Pick<ConnectDictionary["preview"], "copy" | "copied">;
  facts: Pick<CommonDictionary["facts"], "requestTestTokens" | "testTokensNote">;
}

/**
 * "Before you start" (#before-you-start): the three things to do once, as one hairline row of three cells. Each
 * cell is a title, one line and the thing to act on (the key command, the test-token request, the key warning);
 * the reason waits behind "Why?".
 */
export function Preflight({ t, copy, facts }: PreflightProps) {
  const why = (title: string, body: string) => ({ title, body, label: format(t.whyLabel, { title }) });
  return (
    <section id="before-you-start" aria-labelledby="preflight-title" className="scroll-mt-20">
      <div className="site-container py-12 sm:py-14">
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
          <h2 id="preflight-title" className="text-balance text-heading">
            {t.title}
          </h2>
          <p className="text-pretty text-sm text-muted-foreground">{t.lead}</p>
        </div>
        <ol className="mt-6 grid grid-cols-1 border-y border-border md:grid-cols-3 md:divide-x md:divide-border">
          <Cell line={richFormat(t.key.line, { path: DEFAULT_KEY_PATH }, { code })} why={why(t.key.title, t.key.why)} whyText={t.why}>
            <CommandChip command={KEYGEN_COMMAND} copyLabel={t.key.copyLabel} copyText={copy.copy} copiedText={copy.copied} />
          </Cell>
          <Cell line={t.fund.line} why={why(t.fund.title, t.fund.why)} whyText={t.why}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Button asChild variant="outline" size="sm">
                <ExternalLink href={TEST_TOKENS_URL} aria-describedby="test-tokens-note">
                  {facts.requestTestTokens}
                </ExternalLink>
              </Button>
              <p id="test-tokens-note" className="text-pretty text-xs leading-relaxed text-muted-foreground">
                {facts.testTokensNote}
              </p>
            </div>
          </Cell>
          <Cell line={richFormat(t.keep.line, { dir: KEY_DIR }, { code })} why={why(t.keep.title, t.keep.why)} whyText={t.why}>
            <Alert variant="warning" role="note" className="py-2.5">
              <ShieldAlert aria-hidden className="!top-3" />
              <AlertDescription className="text-pretty font-medium">{t.keep.alert}</AlertDescription>
            </Alert>
          </Cell>
        </ol>
      </div>
    </section>
  );
}

function Cell({
  line,
  why,
  whyText,
  children,
}: {
  line: React.ReactNode;
  why: { title: string; body: string; label: string };
  whyText: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex min-w-0 flex-col gap-4 border-b border-border py-6 last:border-b-0 md:border-b-0 md:px-6 md:first:pl-0 md:last:pr-0">
      <div className="space-y-1.5">
        <h3 className="text-balance text-[15px] font-semibold leading-snug tracking-tight">{why.title}</h3>
        <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{line}</p>
      </div>
      {children}
      <HoverPopover
        trigger={whyText}
        triggerLabel={why.label}
        side="top"
        align="start"
        triggerClassName="mt-auto self-start rounded-sm text-sm text-muted-foreground underline decoration-muted-foreground/50 decoration-dotted underline-offset-4 transition-colors duration-micro hover:text-foreground hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background data-[state=open]:text-foreground"
        contentClassName="max-w-xs"
      >
        <p className="font-medium text-foreground">{why.title}</p>
        <p className="mt-1.5 text-pretty leading-relaxed text-muted-foreground">{why.body}</p>
      </HoverPopover>
    </li>
  );
}
