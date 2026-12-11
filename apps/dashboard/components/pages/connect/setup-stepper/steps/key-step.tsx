"use client";

import * as React from "react";
import { richFormat } from "@/components/i18n/rich-format";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DEFAULT_KEY_PATH } from "@/lib/connect-config";
import { warningText, type ConnectText } from "@/lib/connect-text";
import { AdvancedSection, Field, inlineCode, Note } from "../field";
import type { ConnectFormState } from "../use-connect-form";

/** Key types, as the CLI names them (program text). */
const KEY_TYPES = ["ed25519", "secp256k1"] as const;

/** Step 2: the key file the bridge signs with; its type under Advanced. */
export function KeyStep({ f, t }: { f: ConnectFormState; t: ConnectText }) {
  const [advanced, setAdvanced] = React.useState(f.shared.keyAlgorithm !== "ed25519");
  // A relative path works only from one folder: said here, where the path is typed (the JSON's own note is in the setup).
  const relative = f.form.warnings.find((w) => w.code === "keyPathRelative");
  return (
    <div className="space-y-6">
      <Field
        id="key-path"
        label={t.setup.keyPath.label}
        setting="CASCET_KEY_PATH"
        hint={t.setup.keyPath.hint}
        error={f.form.keyError ? t.errors[f.form.keyError] : null}
      >
        {(a) => (
          <Input
            id="key-path"
            value={f.shared.keyPath}
            onChange={(e) => f.setOption("keyPath", e.target.value)}
            placeholder={DEFAULT_KEY_PATH}
            spellCheck={false}
            autoComplete="off"
            className="h-10 font-mono text-xs"
            {...a}
          />
        )}
      </Field>
      {relative && <Note>{warningText(relative, t, "")}</Note>}

      <AdvancedSection label={t.advanced.title} value={f.shared.keyAlgorithm} program open={advanced} onOpenChange={setAdvanced}>
        <div className="space-y-3">
          <p id="key-type-label" className="text-sm font-medium">
            {t.advanced.keyType.trigger}
          </p>
          <ToggleGroup
            type="single"
            value={f.shared.keyAlgorithm}
            onValueChange={(k) => k && f.setOption("keyAlgorithm", k === "secp256k1" ? "secp256k1" : "ed25519")}
            aria-labelledby="key-type-label"
            aria-describedby="key-type-note"
          >
            {KEY_TYPES.map((k) => (
              <ToggleGroupItem key={k} value={k} lang="en" className="font-mono text-xs">
                {k}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <p id="key-type-note" className="text-pretty text-xs leading-relaxed text-muted-foreground">
            {f.shared.keyAlgorithm === "ed25519"
              ? t.advanced.keyType.ed25519
              : richFormat(t.advanced.keyType.secp256k1, { env: "CASCET_KEY_ALGO=secp256k1" }, { code: inlineCode })}
          </p>
        </div>
      </AdvancedSection>
    </div>
  );
}
