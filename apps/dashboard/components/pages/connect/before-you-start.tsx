import type * as React from "react";
import { KeyRound, ShieldAlert, Wallet } from "lucide-react";
import { Reveal } from "@/components/landing/reveal";
import { ExternalLink } from "@/components/links";
import { IconTile, Section } from "@/components/site/section";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DEFAULT_KEY_PATH, KEYGEN_COMMAND } from "@/lib/connect-config";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import type { ConnectDictionary } from "@/lib/i18n/en/connect";
import { format } from "@/lib/i18n/format";
import { TEST_TOKENS_URL } from "@/lib/site";
import { richFormat } from "@/components/i18n/rich-format";
import { TerminalCode } from "./terminal-code";

/** Where the key command keeps keys: outside every project folder. */
const KEY_DIR = DEFAULT_KEY_PATH.slice(0, DEFAULT_KEY_PATH.lastIndexOf("/"));

const code = (s: string) => <code className="font-mono text-foreground">{s}</code>;

/** "Before you start" on /connect (#before-you-start): the old band with three icon-tile cards. */
export function BeforeYouStart({ t, facts }: { t: ConnectDictionary["before"]; facts: CommonDictionary["facts"] }) {
  return (
    <Section id="before-you-start" eyebrow={t.eyebrow} title={t.title} band>
      <ol className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Step n={1} delay={0} icon={KeyRound} title={t.key.title} stepSr={t.stepSr}>
          <p>{richFormat(t.key.body, { path: DEFAULT_KEY_PATH }, { code })}</p>
          <TerminalCode code={KEYGEN_COMMAND} copyLabel={t.key.copyLabel} />
          <p className="text-xs">{t.key.needs}</p>
        </Step>

        <Step n={2} delay={60} icon={Wallet} title={t.fund.title} stepSr={t.stepSr}>
          <ul className="space-y-3">
            {[t.fund.testnet, t.fund.mainnet, t.fund.noCspr].map((line) => (
              <li key={line} className="flex gap-2.5">
                <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary/60" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-2 pt-1">
            <Button asChild variant="outline" size="sm" className="gap-2">
              <ExternalLink href={TEST_TOKENS_URL} aria-describedby="test-tokens-note">
                {facts.requestTestTokens}
              </ExternalLink>
            </Button>
            <p id="test-tokens-note" className="text-xs">
              {facts.testTokensNote}
            </p>
          </div>
        </Step>

        <Step n={3} delay={120} icon={ShieldAlert} title={t.keep.title} stepSr={t.stepSr}>
          <p>{richFormat(t.keep.body, { dir: KEY_DIR }, { code })}</p>
          <Alert variant="warning" role="note">
            <ShieldAlert aria-hidden />
            <AlertDescription className="font-medium">{t.keep.alert}</AlertDescription>
          </Alert>
        </Step>
      </ol>
    </Section>
  );
}

function Step({
  n,
  delay,
  icon,
  title,
  stepSr,
  children,
}: {
  n: number;
  delay: number;
  icon: React.ElementType;
  title: string;
  stepSr: string;
  children: React.ReactNode;
}) {
  return (
    <li className="min-w-0">
      <Reveal delay={delay} className="h-full">
        <Card className="card-lift h-full">
          <CardHeader>
            <div className="mb-3 flex items-center justify-between">
              <IconTile icon={icon} />
              <span aria-hidden className="font-mono text-xs text-muted-foreground">
                {String(n).padStart(2, "0")}
              </span>
            </div>
            <CardTitle className="text-base leading-snug">
              <h3>
                <span className="sr-only">{format(stepSr, { n })} </span>
                {title}
              </h3>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm leading-relaxed text-muted-foreground">{children}</CardContent>
        </Card>
      </Reveal>
    </li>
  );
}
