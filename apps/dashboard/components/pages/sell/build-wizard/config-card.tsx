"use client";

import * as React from "react";
import { CheckCircle2, Download, TriangleAlert } from "lucide-react";
import { CopyButton } from "@/components/shared/copy-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import { format } from "@/lib/i18n/format";
import { CONFIG_FILE } from "@/lib/sell/setup-commands";
import { shortHex } from "@/lib/utils";
import type { BuildWizardModel } from "./use-build-wizard";
import { CardHeading, inlineCode } from "./wizard-parts";

/** The cascet.config.json the form writes, to copy or download, with everything still wrong with it. */
export function ConfigCard({ t, wizard }: { t: SellDictionary["wizard"]; wizard: BuildWizardModel }) {
  const { json, issues, payTo, payToIssue } = wizard;
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardHeading>{CONFIG_FILE}</CardHeading>
          {issues.length === 0 ? (
            <Badge variant="success" className="gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> {t.config.valid}
            </Badge>
          ) : (
            <Badge variant="destructive" className="gap-1">
              <TriangleAlert className="h-3.5 w-3.5" aria-hidden />{" "}
              {format(issues.length === 1 ? t.config.issuesOne : t.config.issuesMany, { n: issues.length })}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="relative">
          {/* No copy or download while the payee is unresolved: a config must never leave this page with a
              public key, an unconverted value or a contract package as its payTo (M01). */}
          <div className="absolute right-2 top-2 flex gap-1.5 rounded-md bg-card">
            <CopyButton text={json} label={t.config.copyLabel} disabled={Boolean(payToIssue)} disabledReason={t.config.fixPayTo} />
            {payToIssue ? (
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled
                title={t.config.fixPayTo}
                aria-label={t.config.downloadBlocked}
                className="h-8 w-8"
              >
                <Download aria-hidden className="h-4 w-4" />
              </Button>
            ) : (
              <Button asChild variant="outline" size="icon" className="h-8 w-8">
                <a href={`data:application/json;charset=utf-8,${encodeURIComponent(json + "\n")}`} download={CONFIG_FILE} aria-label={t.config.download}>
                  <Download aria-hidden className="h-4 w-4" />
                </a>
              </Button>
            )}
          </div>
          <pre
            lang="en"
            tabIndex={0}
            className="max-h-[22rem] overflow-auto rounded-lg border bg-background/50 p-3 pr-20 font-mono text-[11.5px] leading-relaxed tabular-nums"
          >
            {json}
          </pre>
        </div>
        {/* Always mounted, so the first issue to appear is announced too. */}
        <div aria-live="polite">
          {issues.length > 0 && (
            <ul className="space-y-1 text-[11px] text-destructive">
              {issues.slice(0, 6).map((iss, i) => (
                <li key={i}>
                  <span className="font-mono">{iss.path}</span>: <span lang={iss.en ? "en" : undefined}>{iss.message}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {payTo && (
          <p className="text-[11px] text-muted-foreground">
            {t.config.paysTo.split("{account}").map((part, i) => (
              <React.Fragment key={i}>
                {i > 0 && inlineCode(shortHex(payTo, 10, 6))}
                {part}
              </React.Fragment>
            ))}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
