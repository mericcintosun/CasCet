"use client";

import { ArrowRightLeft, Loader2, TriangleAlert } from "lucide-react";
import { richFormat } from "@/components/i18n/rich-format";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cliCommand } from "@/lib/connect/config";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import { format } from "@/lib/i18n/format";
import { Field } from "./field";
import type { BuildWizardModel } from "./use-build-wizard";
import { CardHeading, inlineCode } from "./wizard-parts";

/**
 * Who gets paid: an account hash as typed, or a public key, which is converted in the browser and shown with its
 * result (finding M01: a public key is never written as the payee).
 */
export function PaymentCard({ t, wizard }: { t: SellDictionary["wizard"]; wizard: BuildWizardModel }) {
  const { form, set, errorFor, payee, convertedHash, conversionFailure, retryConversion } = wizard;
  const ConversionIcon = convertedHash ? ArrowRightLeft : conversionFailure ? TriangleAlert : Loader2;
  return (
    <Card>
      <CardHeader>
        <CardHeading>{t.payment.title}</CardHeading>
        <CardDescription>{t.payment.lead}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Field
          id="pay-to"
          label={t.payment.payTo}
          hint={richFormat(t.payment.payToHint, { command: cliCommand("account-hash <public-key>") }, { code: inlineCode })}
          // Empty at first, so its issue waits for input (the list names it); a public key's conversion has its own status box.
          error={payee.kind === "public-key" || !form.payTo.trim() ? null : errorFor("pay-to")}
        >
          {(a) => (
            <Input
              id="pay-to"
              value={form.payTo}
              onChange={(e) => set("payTo", e.target.value)}
              placeholder={t.payment.payToPlaceholder}
              spellCheck={false}
              autoComplete="off"
              className="font-mono text-xs"
              {...a}
              aria-invalid={a["aria-invalid"] || Boolean(conversionFailure) || undefined}
            />
          )}
        </Field>
        {payee.kind === "public-key" && (
          <Alert variant={conversionFailure ? "destructive" : "default"} role="status">
            <ConversionIcon className={convertedHash || conversionFailure ? undefined : "animate-spin"} />
            <AlertTitle>
              {convertedHash
                ? t.payment.converted
                : conversionFailure?.retryable
                  ? t.payment.converterFailed
                  : conversionFailure
                    ? t.payment.convertFailed
                    : t.payment.converting}
            </AlertTitle>
            <AlertDescription className="space-y-1 break-all font-mono text-[11px]">
              <div>
                <span className="text-muted-foreground">{format(t.payment.publicKeyResult, { algorithm: payee.algorithm })} </span>
                {payee.publicKey}
              </div>
              {convertedHash && (
                <div>
                  <span className="text-muted-foreground">{t.payment.payToResult} </span>00{convertedHash}
                </div>
              )}
              {conversionFailure && <div lang="en">{conversionFailure.error}</div>}
              {conversionFailure?.retryable && (
                <Button type="button" size="sm" variant="outline" className="mt-1 font-sans" onClick={retryConversion}>
                  {t.payment.retry}
                </Button>
              )}
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
