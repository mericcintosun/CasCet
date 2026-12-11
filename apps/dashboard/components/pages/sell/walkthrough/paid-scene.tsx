"use client";

import * as React from "react";
import { KeyRound, Wallet } from "lucide-react";
import { LogoMark } from "@/components/logo";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import { SceneHop, SceneNode, type SceneCue } from "./scene-parts";
import { useSceneStep } from "./use-scene-step";

/**
 * Get paid: one token transfer on Casper, straight from the buyer's key to the seller's account (a teal settle
 * pulse), with CasCet drawn beside the line, outside the money path.
 */
export function PaidScene({ t, cue }: { t: SellDictionary["steps"]["paid"]; cue: SceneCue }) {
  const { step, advance, run } = useSceneStep(cue, 2);

  return (
    <div>
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        <SceneNode glyph={<KeyRound aria-hidden />} label={t.nodes.buyer} tone={step >= 1 ? "settle" : "idle"} />
        <SceneHop label={t.transfer} tone="settle" travelling={step === 1} done={step >= 2} runKey={run} onArrive={advance} />
        <SceneNode glyph={<Wallet aria-hidden />} label={t.nodes.seller} tone={step >= 2 ? "settle" : "idle"} arrival={step >= 2 ? run : 0} />
      </div>
      {/* CasCet sits under the line, joined to nothing: it never holds the payment. */}
      <div className="mt-7 flex justify-center">
        <p className="inline-flex items-center gap-2 rounded-full border border-dashed border-border px-3.5 py-1.5 text-xs text-stage-muted">
          <LogoMark className="h-3.5 w-3.5 text-stage-muted" />
          <span className="font-medium text-stage-foreground/80">CasCet</span>
          <span aria-hidden>·</span>
          {t.nodes.cascetNote}
        </p>
      </div>
    </div>
  );
}
