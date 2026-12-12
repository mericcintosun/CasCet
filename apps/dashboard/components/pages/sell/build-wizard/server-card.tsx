"use client";

import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import { SETUP_EXAMPLES, type SetupForm } from "@/lib/sell/setup";
import { Field } from "./field";
import type { BuildWizardModel } from "./use-build-wizard";
import { CardHeading } from "./wizard-parts";

/** The MCP server the gateway wraps: its name, and how the gateway reaches it (a command, or a URL). */
export function ServerCard({ t, wizard }: { t: SellDictionary["wizard"]; wizard: BuildWizardModel }) {
  const { form, set, errorFor } = wizard;
  return (
    <Card>
      <CardHeader>
        <CardHeading>{t.server.title}</CardHeading>
        <CardDescription>{t.server.lead}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Field id="srv-name" label={t.server.name} error={errorFor("srv-name")}>
          {(a) => <Input id="srv-name" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder={SETUP_EXAMPLES.name} {...a} />}
        </Field>
        <Tabs value={form.upstreamKind} onValueChange={(v) => set("upstreamKind", v as SetupForm["upstreamKind"])}>
          <TabsList aria-label={t.server.transportLabel} className="flex h-auto flex-wrap">
            <TabsTrigger value="stdio">{t.server.stdio}</TabsTrigger>
            <TabsTrigger value="http">{t.server.http}</TabsTrigger>
          </TabsList>
          <TabsContent value="stdio">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="srv-cmd" label={t.server.command} error={errorFor("srv-cmd")}>
                {(a) => <Input id="srv-cmd" value={form.command} onChange={(e) => set("command", e.target.value)} placeholder={SETUP_EXAMPLES.command} {...a} />}
              </Field>
              <Field id="srv-args" label={t.server.args} hint={t.server.argsHint} error={errorFor("srv-args")}>
                {(a) => <Input id="srv-args" value={form.args} onChange={(e) => set("args", e.target.value)} placeholder={SETUP_EXAMPLES.args} {...a} />}
              </Field>
            </div>
          </TabsContent>
          <TabsContent value="http">
            <Field id="srv-url" label={t.server.url} error={errorFor("srv-url")}>
              {(a) => <Input id="srv-url" value={form.url} onChange={(e) => set("url", e.target.value)} placeholder={SETUP_EXAMPLES.url} {...a} />}
            </Field>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
