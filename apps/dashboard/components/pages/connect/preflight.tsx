import type * as React from "react";
import { ShieldAlert } from "lucide-react";
import { ExternalLink } from "@/components/shared/links";
import { Button } from "@/components/ui/button";
import { KEYGEN_COMMAND } from "@/lib/connect/config";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import type { ConnectDictionary } from "@/lib/i18n/en/connect";
import { TEST_TOKENS_URL } from "@/lib/site/constants";
import { CopyButton } from "./copy-button";

export interface PreflightProps {
  t: ConnectDictionary["preflight"];
  /** The word the copy button turns into (connect.box.copied). */
  copied: string;
  facts: Pick<CommonDictionary["facts"], "requestTestTokens">;
}

/**
 * "Before you start" (#before-you-start): the two things to do once, as a short list beside its title. Each row
 * is a title, one plain line and one button (copy the key command, ask for test tokens); one line under them says
 * how to keep the key safe. The command itself is in the setup details.
 */
export function Preflight({ t, copied, facts }: PreflightProps) {
  return (
    <section id="before-you-start" aria-labelledby="preflight-title" className="scroll-mt-20 border-b border-border">
      <div className="site-container site-grid gap-y-6 py-12 sm:py-14">
        <h2 id="preflight-title" className="col-span-4 text-balance text-heading md:col-span-6 lg:col-span-4">
          {t.title}
        </h2>
        <div className="col-span-4 md:col-span-6 lg:col-span-8">
          <ul className="divide-y divide-border border-y border-border">
            <Row title={t.key.title} line={t.key.line}>
              <CopyButton text={KEYGEN_COMMAND} label={t.key.copyLabel} copyText={t.key.copy} copiedText={copied} variant="outline" size="sm" />
            </Row>
            <Row title={t.fund.title} line={t.fund.line}>
              <Button asChild variant="outline" size="sm">
                <ExternalLink href={TEST_TOKENS_URL}>{facts.requestTestTokens}</ExternalLink>
              </Button>
            </Row>
          </ul>
          <p className="mt-4 flex items-start gap-2.5 text-pretty text-sm leading-relaxed text-muted-foreground">
            <ShieldAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            {t.keep}
          </p>
        </div>
      </div>
    </section>
  );
}

function Row({ title, line, children }: { title: string; line: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
      <div className="min-w-0 space-y-1">
        <h3 className="text-balance text-[15px] font-semibold leading-snug tracking-tight">{title}</h3>
        <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{line}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </li>
  );
}
