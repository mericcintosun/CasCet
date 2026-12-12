"use client";

import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import { SETUP_EXAMPLES } from "@/lib/sell/setup";
import { Field } from "./field";
import type { BuildWizardModel } from "./use-build-wizard";
import { CardHeading } from "./wizard-parts";

/** Where the gateway listens, and the public https address buyers reach it at. */
export function AddressCard({ t, wizard }: { t: SellDictionary["wizard"]; wizard: BuildWizardModel }) {
  const { form, set, errorFor } = wizard;
  return (
    <Card>
      <CardHeader>
        <CardHeading>{t.address.title}</CardHeading>
        <CardDescription>{t.address.lead}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
          <Field id="port" label={t.address.port} error={errorFor("port")}>
            {(a) => <Input id="port" value={form.port} onChange={(e) => set("port", e.target.value)} inputMode="numeric" {...a} />}
          </Field>
          <Field
            id="public-url"
            label={t.address.publicUrl}
            hint={t.address.publicUrlHint}
            error={errorFor("public-url")}
          >
            {(a) => (
              <Input
                id="public-url"
                value={form.publicUrl}
                onChange={(e) => set("publicUrl", e.target.value)}
                placeholder={SETUP_EXAMPLES.publicUrl}
                inputMode="url"
                spellCheck={false}
                autoComplete="off"
                className="font-mono text-xs"
                {...a}
              />
            )}
          </Field>
        </div>
      </CardContent>
    </Card>
  );
}
