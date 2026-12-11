"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { ChevronDown } from "lucide-react";
import { rich } from "@/components/i18n/rich";
import { richFormat } from "@/components/i18n/rich-format";
import { useI18n } from "@/components/i18n/i18n-provider";
import { ExternalLink } from "@/components/shared/links";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CLI_SPEC, DEFAULT_KEY_PATH, KEYGEN_COMMAND } from "@/lib/connect/cli";
import { buildClaudeCodeRemoveCommand, fullPathCommand, sanitizeServerName } from "@/lib/connect/config";
import { setupOutputText } from "@/lib/connect/preview";
import { warningText, type ConnectText } from "@/lib/connect/text";
import { gatewaysOn } from "@/lib/gateways/registry";
import { format } from "@/lib/i18n/format";
import { localizedHref } from "@/lib/i18n/paths";
import { DURATION, EASE } from "@/lib/motion/tokens";
import { DOCS_URL } from "@/lib/site/constants";
import { cn } from "@/lib/utils";
import { CommandChip } from "../command-chip";
import { CopyAction } from "../copy-action";
import { CodeLines } from "./code-lines";
import { Field, FIELD_EDGE, inlineCode, Note, SEGMENT_ON, Small } from "./field";
import { OptOuts } from "./opt-outs";
import { ADD_CMD, DEFAULT_TOOL_PINS, JSON_FILES, NODE_MIN, SCOPE_FLAG } from "./program-text";
import { outputName } from "./setup-box";
import type { ConnectFormState } from "./use-connect-form";

/** The id of the disclosure's panel. */
export const DETAILS_ID = "setup-details";

/** The network choice appears only once Paid tools lists a mainnet gateway; until then the page sets up testnet only. */
const MAINNET_LISTED = gatewaysOn("casper:casper").length > 0;

/** Key types, as the CLI names them (program text). */
const KEY_TYPES = ["ed25519", "secp256k1"] as const;

const linkClass =
  "rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export interface SetupDetailsProps {
  f: ConnectFormState;
  t: ConnectText;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * The one disclosure of /connect, "Show setup details": closed by default, it holds everything a developer may
 * want and a first-time visitor does not: the setup as text, the key command, every option, the checks that can
 * be turned off and what the limits are not. It opens with a short height reveal (instant with reduced motion).
 */
export function SetupDetails({ f, t, open, onOpenChange }: SetupDetailsProps) {
  const reduce = useReducedMotion();
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={DETAILS_ID}
        onClick={() => onOpenChange(!open)}
        className="group flex w-full items-center justify-between gap-4 rounded-2xl border border-border bg-card px-5 py-4 text-left transition-colors duration-micro hover:border-primary/40 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-6"
      >
        <span className="min-w-0">
          <span className="block font-medium">{open ? t.details.hide : t.details.show}</span>
          <span className="mt-0.5 block text-pretty text-sm text-muted-foreground">{t.details.lead}</span>
        </span>
        <span
          aria-hidden
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border transition-colors duration-micro group-hover:border-primary/50"
        >
          <ChevronDown className={cn("h-4 w-4 transition-transform duration-short ease-out-expo", open && "rotate-180")} />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <m.div
            id={DETAILS_ID}
            key="details"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1, transition: { duration: reduce ? 0 : DURATION.base, ease: EASE.out } }}
            exit={{ height: 0, opacity: 0, transition: { duration: reduce ? 0 : DURATION.short, ease: EASE.standard } }}
            className="overflow-hidden"
          >
            <DetailsBody f={f} t={t} />
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DetailsBody({ f, t }: { f: ConnectFormState; t: ConnectText }) {
  const { lang } = useI18n();
  const d = t.details;
  const settings = f.form.settings;
  const text = settings ? setupOutputText(f.output, settings) : null;
  const fullPath = fullPathCommand(f.shared.keyPath);
  const name = sanitizeServerName(f.shared.serverName);
  const relativeKey = f.form.warnings.find((w) => w.code === "keyPathRelative");
  const relativePins = f.form.warnings.find((w) => w.code === "pinPathRelative");
  const toolsLink = (s: string) => (
    <Link href={localizedHref(lang, "/tools#mainnet")} className={linkClass}>
      {s}
    </Link>
  );

  return (
    <div className="site-grid gap-y-10 pb-2 pt-8">
      <div className="col-span-4 min-w-0 space-y-8 md:col-span-6 lg:col-span-7">
        <section aria-labelledby="details-text-title" className="space-y-3">
          <h3 id="details-text-title" className="text-sm font-semibold tracking-tight">
            {d.textTitle}
          </h3>
          <div className="dark stage overflow-hidden rounded-2xl border border-stage-border ring-1 ring-border dark:ring-0">
            <div className="flex min-h-11 items-center justify-between gap-3 border-b border-stage-border py-1.5 pl-4 pr-1.5">
              <span className="truncate text-xs font-medium text-stage-muted">{outputName(f.output, t)}</span>
              {text !== null && (
                <CopyAction key={f.output} text={text} label={t.box.copyLabels[f.output]} copyText={d.copy} copiedText={t.box.copied} />
              )}
            </div>
            <div
              tabIndex={text !== null ? 0 : undefined}
              role="group"
              aria-label={d.textTitle}
              className="max-h-[28rem] overflow-auto overscroll-contain focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              {text !== null ? (
                <CodeLines key={f.output} text={text} />
              ) : (
                <p className="px-4 py-6 text-pretty text-sm text-stage-muted">{settings ? t.box.jsonKey.title : d.empty}</p>
              )}
            </div>
          </div>
          <div className="space-y-1.5">
            {f.output === "claude" && (
              <>
                <Small>{richFormat(d.claude.run, { scopeFlag: SCOPE_FLAG, addCmd: ADD_CMD }, { code: inlineCode })}</Small>
                <Small>{richFormat(d.claude.change, { removeCmd: buildClaudeCodeRemoveCommand(f.shared) }, { code: inlineCode })}</Small>
              </>
            )}
            {f.output === "json" && (
              <>
                <Small>{richFormat(d.json.where, JSON_FILES, { code: inlineCode })}</Small>
                <Small>{d.json.change}</Small>
              </>
            )}
            {f.output === "shell" && <Small>{d.shell}</Small>}
          </div>
        </section>

        <section aria-labelledby="details-key-title" className="space-y-3">
          <h3 id="details-key-title" className="text-sm font-semibold tracking-tight">
            {d.keyCommand.title}
          </h3>
          <Small>{richFormat(d.keyCommand.line, { path: DEFAULT_KEY_PATH, node: NODE_MIN }, { code: inlineCode })}</Small>
          <CommandChip command={KEYGEN_COMMAND} copyLabel={t.preflight.key.copyLabel} copyText={d.copy} copiedText={t.box.copied} />
          {fullPath && (
            <>
              <Small>{d.keyCommand.fullPath}</Small>
              <CommandChip command={fullPath} copyLabel={d.keyCommand.fullPathLabel} copyText={d.copy} copiedText={t.box.copied} />
            </>
          )}
        </section>

        <section aria-labelledby="details-honest-title" className="space-y-3">
          <h3 id="details-honest-title" className="text-sm font-semibold tracking-tight">
            {d.honest.title}
          </h3>
          <ul className="space-y-2 text-sm leading-relaxed text-muted-foreground">
            {[d.honest.items.bridge, d.honest.items.session, d.honest.items.ceiling].map((line) => (
              <li key={line} className="flex gap-3">
                <span aria-hidden className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-primary" />
                <span className="text-pretty">{line}</span>
              </li>
            ))}
          </ul>
          <Small>{format(d.pinNote, { version: CLI_SPEC })}</Small>
          <p className="text-sm">
            <ExternalLink href={DOCS_URL} className={linkClass}>
              {d.docs}
            </ExternalLink>
          </p>
        </section>
      </div>

      <section aria-labelledby="details-options-title" className="col-span-4 min-w-0 space-y-6 md:col-span-6 lg:col-span-5">
        <h3 id="details-options-title" className="text-sm font-semibold tracking-tight">
          {d.settingsTitle}
        </h3>

        {MAINNET_LISTED ? (
          <div className="space-y-3">
            <p id="network-label" className="text-sm font-medium">
              {d.network.label}
            </p>
            <ToggleGroup
              type="single"
              value={f.network}
              onValueChange={(n) => n && f.setNetwork(n === "mainnet" ? "mainnet" : "testnet")}
              aria-labelledby="network-label"
            >
              <ToggleGroupItem value="testnet" className={SEGMENT_ON}>
                {d.network.testnet}
              </ToggleGroupItem>
              <ToggleGroupItem value="mainnet" className={SEGMENT_ON}>
                {d.network.mainnet}
              </ToggleGroupItem>
            </ToggleGroup>
            {f.network === "mainnet" && <Small>{rich(d.network.mainnetBody, { link: toolsLink })}</Small>}
          </div>
        ) : (
          <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{rich(d.network.planned, { link: toolsLink })}</p>
        )}

        <Field id="key-path" label={d.keyPath.label} hint={d.keyPath.hint} error={f.form.keyError ? t.errors[f.form.keyError] : null}>
          {(a) => (
            <Input
              id="key-path"
              value={f.shared.keyPath}
              onChange={(e) => f.setOption("keyPath", e.target.value)}
              placeholder={DEFAULT_KEY_PATH}
              spellCheck={false}
              autoComplete="off"
              className={cn("h-10 font-mono text-xs", FIELD_EDGE)}
              {...a}
            />
          )}
        </Field>
        {relativeKey && <Note>{warningText(relativeKey, t, DEFAULT_TOOL_PINS)}</Note>}

        <div className="space-y-2">
          <p id="key-type-label" className="text-sm font-medium">
            {d.keyType.label}
          </p>
          <ToggleGroup
            id="key-type"
            type="single"
            value={f.shared.keyAlgorithm}
            onValueChange={(k) => k && f.setOption("keyAlgorithm", k === "secp256k1" ? "secp256k1" : "ed25519")}
            aria-labelledby="key-type-label"
            aria-describedby="key-type-note"
          >
            {KEY_TYPES.map((k) => (
              <ToggleGroupItem key={k} value={k} lang="en" className={cn("font-mono text-xs", SEGMENT_ON)}>
                {k}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Small>
            <span id="key-type-note">{f.shared.keyAlgorithm === "ed25519" ? d.keyType.ed25519 : d.keyType.secp256k1}</span>
          </Small>
        </div>

        <Field id="decimals" label={d.decimals.label} hint={d.decimals.hint} error={f.form.decimalsOk ? null : t.errors.decimals}>
          {(a) => (
            <Input
              id="decimals"
              value={f.values.decimals}
              onChange={(e) => f.setValue("decimals", e.target.value)}
              inputMode="numeric"
              autoComplete="off"
              className={cn("h-10 max-w-[8rem] font-mono", FIELD_EDGE)}
              {...a}
            />
          )}
        </Field>

        <Field
          id="tool-pins"
          label={d.pins.label}
          hint={richFormat(d.pins.hint, { default: DEFAULT_TOOL_PINS }, { code: inlineCode })}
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
              className={cn("h-10 font-mono text-xs", FIELD_EDGE)}
              {...a}
            />
          )}
        </Field>
        {relativePins && <Note>{warningText(relativePins, t, DEFAULT_TOOL_PINS)}</Note>}

        <Field id="server-name" label={d.serverName.label} hint={format(d.serverName.hint, { name })}>
          {(a) => (
            <Input
              id="server-name"
              value={f.shared.serverName}
              onChange={(e) => f.setOption("serverName", e.target.value)}
              spellCheck={false}
              autoComplete="off"
              className={cn("h-10 max-w-xs font-mono text-xs", FIELD_EDGE)}
              {...a}
            />
          )}
        </Field>

        <div className="space-y-3">
          <p className="text-sm font-medium">{d.optOuts.title}</p>
          <OptOuts f={f} t={t} />
        </div>
      </section>
    </div>
  );
}
