"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { richFormat } from "@/components/i18n/rich-format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cliCommand } from "@/lib/connect/config";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import { localizedHref } from "@/lib/i18n/paths";
import { CONFIG_FILE, FACILITATOR_SETUP } from "@/lib/sell/setup-commands";
import type { BuildWizardModel } from "./use-build-wizard";
import { CardHeading, CommandBlock, inlineCode } from "./wizard-parts";

/** The commands that run the setup, in order, and the link that sets up a buyer for this gateway. */
export function RunCard({ t, wizard }: { t: SellDictionary["wizard"]; wizard: BuildWizardModel }) {
  const { lang } = useI18n();
  const { selfHosted, facilitatorCommand, connectHref } = wizard;
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardHeading>{t.run.title}</CardHeading>
      </CardHeader>
      <CardContent className="space-y-3">
        <ol className="list-decimal space-y-4 pl-4 text-xs leading-relaxed text-muted-foreground marker:text-muted-foreground">
          {selfHosted && (
            <li className="space-y-1.5">
              <p>{t.run.getCasCet}</p>
              <CommandBlock code={FACILITATOR_SETUP} label={t.run.getCasCetLabel} />
              <p>{t.run.fund}</p>
              <CommandBlock code={facilitatorCommand} label={t.run.facilitatorLabel} />
            </li>
          )}
          <li>{richFormat(t.run.save, { file: CONFIG_FILE }, { code: inlineCode })}</li>
          <li className="space-y-1.5">
            <p>{selfHosted ? t.run.startSecond : t.run.start}</p>
            <CommandBlock code={cliCommand("wrap")} label={t.run.gatewayLabel} />
          </li>
        </ol>
        {connectHref ? (
          <Button asChild variant="outline" size="sm" className="w-full gap-1.5">
            <Link href={localizedHref(lang, connectHref)}>
              {t.run.buyerLink} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </Button>
        ) : (
          <p className="text-[11px] leading-relaxed text-muted-foreground">{t.run.buyerLinkMissing}</p>
        )}
      </CardContent>
    </Card>
  );
}
