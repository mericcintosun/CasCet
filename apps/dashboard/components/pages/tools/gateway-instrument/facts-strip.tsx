import * as React from "react";
import { CopyButton } from "@/components/copy-button";
import { GlossaryTerm } from "@/components/shared/glossary-term";
import { HoverPopover } from "@/components/shared/hover-popover";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { format } from "@/lib/i18n/format";
import { SETTLE_SECONDS } from "@/lib/tools-page";
import type { GatewayView, TokenView } from "@/lib/tools-view";

/** The two looks of a GlossaryTerm (components/shared/glossary-term.tsx), for facts that explain themselves without a glossary key. */
const INLINE_TRIGGER =
  "cursor-help text-left underline decoration-muted-foreground/60 decoration-dotted decoration-1 underline-offset-[3px] transition-colors duration-micro hover:decoration-primary";
const CHIP_TRIGGER =
  "inline-flex h-8 items-center rounded-md border border-border px-3 font-mono text-xs text-muted-foreground transition-colors duration-micro hover:border-primary/50 hover:text-foreground data-[state=open]:border-primary/60 data-[state=open]:text-foreground";

/**
 * Four facts about a gateway on one hairline row: its network and its tokens (each explained on demand), how
 * long a payment takes to settle, and where every payment goes: the seller's own account, shortened and
 * copyable whole.
 */
export function FactsStrip({ view, t }: { view: GatewayView; t: ToolsDictionary }) {
  const facts = t.card.facts;
  return (
    <dl className="grid grid-cols-1 gap-px border-y border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
      <Fact label={facts.network}>
        {view.testnet ? <GlossaryTerm term="testnet">{view.networkName}</GlossaryTerm> : view.networkName}
      </Fact>
      <Fact label={facts.tokens}>
        <span className="flex flex-wrap gap-1.5">
          {view.tokens.map((token) => (
            <TokenChip key={token.symbol} token={token} note={t.tokens.cx402Note} />
          ))}
        </span>
      </Fact>
      <Fact label={facts.settle}>
        <HoverPopover trigger={view.settle} triggerClassName={`font-mono tabular-nums ${INLINE_TRIGGER}`}>
          <p className="text-pretty leading-relaxed text-muted-foreground">{format(facts.settleNote, SETTLE_SECONDS)}</p>
        </HoverPopover>
      </Fact>
      <Fact label={facts.payTo}>
        <span className="flex items-center gap-2">
          <HoverPopover trigger={view.payToShort} triggerClassName={`font-mono text-sm ${INLINE_TRIGGER}`}>
            <p className="text-pretty leading-relaxed text-muted-foreground">{facts.payToNote}</p>
          </HoverPopover>
          <CopyButton text={view.payTo} label={facts.copyPayTo} className="h-7 w-7 [&_svg]:h-3.5 [&_svg]:w-3.5" />
        </span>
      </Fact>
    </dl>
  );
}

/** One fact: label above value from sm, side by side on a phone. */
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[3.5rem] items-center justify-between gap-4 bg-card px-6 py-3 sm:block sm:min-h-[4.5rem] sm:px-8 sm:py-5">
      <dt className="font-mono text-label text-muted-foreground">{label}</dt>
      <dd className="text-base font-medium text-foreground sm:mt-2">{children}</dd>
    </div>
  );
}

/** A token as a chip: the official Wrapped CSPR opens its glossary entry, CasCet's test token its own note. */
function TokenChip({ token, note }: { token: TokenView; note: string }) {
  if (token.official) {
    return (
      <GlossaryTerm term="wcspr" variant="chip">
        {token.symbol}
      </GlossaryTerm>
    );
  }
  return (
    <HoverPopover trigger={token.symbol} triggerClassName={CHIP_TRIGGER}>
      <p className="font-medium text-foreground">{token.name}</p>
      <p className="mt-1.5 text-pretty leading-relaxed text-muted-foreground">{note}</p>
    </HoverPopover>
  );
}
