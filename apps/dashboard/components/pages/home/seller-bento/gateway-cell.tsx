import * as React from "react";
import { rich } from "@/components/i18n/rich";
import { CopyButton } from "@/components/copy-button";
import { LogoMark } from "@/components/site/logo";
import { Beam, BeamTrack } from "@/components/motion/beam";
import { renderTerm } from "@/components/shared/render-term";
import type { HomeView } from "@/lib/home-view";
import { cn } from "@/lib/utils";
import { BentoCell } from "./bento-cell";

/** The line from the agent to the seller's server, in a 100×2 box stretched to the row (the gateway sits on it). */
const LINE = "M0 1 H100";

function Node({ accent = false, children }: { accent?: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "relative z-10 flex min-w-0 flex-col items-center gap-1 rounded-lg border bg-stage px-2.5 py-2 text-center text-xs leading-tight sm:px-3.5",
        accent ? "border-primary/50 text-stage-foreground shadow-[0_0_24px_-8px_hsl(var(--primary)/0.6)]" : "border-stage-border text-stage-muted",
      )}
    >
      {children}
    </span>
  );
}

/**
 * "Put the gateway in front": a call travelling from an agent through the gateway to the seller's untouched MCP
 * server (a looping pulse, only while on screen), and the one command that does it, ready to copy.
 */
export function GatewayCell({ t, className }: { t: HomeView["sellers"]["wrap"]; className?: string }) {
  return (
    <BentoCell title={t.title} body={rich(t.body, { term: renderTerm })} className={className}>
      <div className="dark stage hairline-grid rounded-xl border border-stage-border p-4 sm:p-5">
        <div role="img" aria-label={t.diagram} className="relative flex items-center justify-between gap-2 py-5 sm:py-7">
          <svg aria-hidden viewBox="0 0 100 2" preserveAspectRatio="none" className="absolute left-[10%] top-1/2 h-0.5 w-[80%] -translate-y-1/2 overflow-visible">
            <BeamTrack d={LINE} className="text-stage-border" />
            <Beam d={LINE} duration={2.6} repeatDelay={0.5} segment={0.12} />
          </svg>
          <Node>{t.agent}</Node>
          <Node accent>
            <span className="flex items-center gap-1.5 font-medium">
              <LogoMark className="h-3.5 w-3.5 text-primary" />
              {t.gateway}
            </span>
            <span className="font-mono text-[11px] text-primary">{t.perCall}</span>
          </Node>
          <Node>{t.server}</Node>
        </div>
        <div className="mt-1 flex items-center gap-3 rounded-lg border border-stage-border bg-black/30 py-1.5 pl-3 pr-1.5">
          <code lang="en" className="min-w-0 flex-1 break-words font-mono text-xs text-stage-foreground sm:truncate sm:text-[13px]">
            <span aria-hidden className="select-none text-stage-muted">
              ${" "}
            </span>
            {t.commandText}
          </code>
          <CopyButton text={t.commandText} label={t.command} className="border-stage-border bg-transparent text-stage-muted" />
        </div>
      </div>
    </BentoCell>
  );
}
