"use client";

import * as React from "react";
import { richFormat } from "@/components/i18n/rich-format";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { buildClaudeCodeRemoveCommand, sanitizeServerName } from "@/lib/connect-config";
import { isSetupOutput, SETUP_OUTPUTS, type SetupOutput } from "@/lib/connect-form";
import type { ConnectText } from "@/lib/connect-text";
import { PUBLIC_TEST_GATEWAY } from "@/lib/gateways";
import { format } from "@/lib/i18n/format";
import { cn } from "@/lib/utils";
import { AdvancedSection, Field, inlineCode, Note, RADIO_CARD, RadioCardText } from "../field";
import { ACCEPT_FLAG, ADD_CMD, CLAUDE_CODE, DEFAULT_TOOL_PINS, JSON_FILES, OUTPUT_DETAIL, SCOPE_FLAG } from "../program-text";
import type { ConnectFormState } from "../use-connect-form";

/** The name of each output in the app picker and the setup's tabs. */
export const outputName = (output: SetupOutput, t: ConnectText): string =>
  output === "claude" ? CLAUDE_CODE : output === "json" ? t.setup.tabs.json : t.setup.tabs.shell;

/** Step 5: the MCP app the bridge is added to (the setup's tabs follow it), what to do with the line, and the name and pin file under Advanced. */
export function ClientStep({ f, t, focusId }: { f: ConnectFormState; t: ConnectText; focusId: string | null }) {
  const [advanced, setAdvanced] = React.useState(f.shared.toolPins !== "" || focusId === "tool-pins");
  const name = sanitizeServerName(f.shared.serverName);
  const pinsWarning = f.form.warnings.find((w) => w.code === "pinPathRelative");

  React.useEffect(() => {
    if (focusId === "tool-pins" || focusId === "server-name") setAdvanced(true);
  }, [focusId]);

  return (
    <div className="space-y-7">
      <div className="space-y-3">
        <ToggleGroup
          type="single"
          variant="outline"
          value={f.output}
          onValueChange={(v) => isSetupOutput(v) && f.setOutput(v)}
          aria-label={t.setup.tabs.label}
          className="grid w-full grid-cols-1 gap-2"
        >
          {SETUP_OUTPUTS.map((o) => (
            <ToggleGroupItem key={o} value={o} className={cn(RADIO_CARD, "py-3")}>
              <RadioCardText title={outputName(o, t)} detail={OUTPUT_DETAIL[o]} detailProgram />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="space-y-2 rounded-xl bg-muted/40 p-4 text-sm leading-relaxed text-muted-foreground">
          {f.output === "claude" && (
            <>
              <p className="text-pretty">{richFormat(t.setup.claude.run, { scopeFlag: SCOPE_FLAG, addCmd: ADD_CMD }, { code: inlineCode })}</p>
              <p className="text-pretty">
                {richFormat(t.setup.claude.change, { removeCmd: buildClaudeCodeRemoveCommand(f.shared), scopeFlag: SCOPE_FLAG }, { code: inlineCode })}
              </p>
            </>
          )}
          {f.output === "json" && (
            <>
              <p className="text-pretty">{richFormat(t.setup.json.where, JSON_FILES, { code: inlineCode })}</p>
              <p className="text-pretty">{t.setup.json.change}</p>
            </>
          )}
          {f.output === "shell" && <p className="text-pretty">{t.setup.shell.note}</p>}
        </div>
      </div>

      {f.usingListed && f.start.preset.gatewayId === PUBLIC_TEST_GATEWAY.id && (
        <p className="text-pretty border-l-2 border-primary pl-4 text-sm leading-relaxed text-foreground">{t.setup.tryIt}</p>
      )}

      <AdvancedSection
        label={t.advanced.title}
        value={`${name} · ${f.shared.toolPins.trim() || DEFAULT_TOOL_PINS}`}
        program
        open={advanced}
        onOpenChange={setAdvanced}
      >
        <Field id="server-name" label={t.advanced.serverName.trigger} hint={format(t.advanced.serverName.hint, { name })}>
          {(a) => (
            <Input
              id="server-name"
              value={f.shared.serverName}
              onChange={(e) => f.setOption("serverName", e.target.value)}
              spellCheck={false}
              autoComplete="off"
              className="h-10 max-w-xs font-mono text-xs"
              {...a}
            />
          )}
        </Field>
        <Field
          id="tool-pins"
          label={t.advanced.pins.trigger}
          setting="CASCET_TOOL_PINS"
          hint={richFormat(t.advanced.pins.hint, { default: DEFAULT_TOOL_PINS, flag: ACCEPT_FLAG }, { code: inlineCode })}
          error={f.form.pinsError ? t.errors.oneLine : null}
        >
          {(a) => (
            <Input
              id="tool-pins"
              value={f.shared.toolPins}
              onChange={(e) => f.setOption("toolPins", e.target.value)}
              placeholder={DEFAULT_TOOL_PINS}
              spellCheck={false}
              autoComplete="off"
              className="h-10 font-mono text-xs"
              {...a}
            />
          )}
        </Field>
        {pinsWarning && <Note>{format(t.warnings.pinPathRelative, { default: DEFAULT_TOOL_PINS })}</Note>}
      </AdvancedSection>
    </div>
  );
}
