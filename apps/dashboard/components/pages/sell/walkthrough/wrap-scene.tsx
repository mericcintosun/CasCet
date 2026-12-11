"use client";

import * as React from "react";
import { Bot, Server } from "lucide-react";
import { LogoMark } from "@/components/logo";
import type { SellDictionary } from "@/lib/i18n/en/sell";
import { SceneHop, SceneNode, type SceneCue } from "./scene-parts";
import { useSceneStep } from "./use-scene-step";

/** 1: the payment travels to the gateway. 2: the gateway checks it. 3: the call travels on. 4: the server answers. */
const LAST = 4;
/** How long the gateway holds the call while it checks the payment, in ms. */
const CHECK_MS = 420;

/**
 * Wrap: an AI agent pays the CasCet gateway, which passes the call on to the seller's MCP server. The payment pulse
 * runs agent → gateway (lime), the gateway lights up, the call runs on to the server. Each node explains itself.
 */
export function WrapScene({ t, cue }: { t: SellDictionary["steps"]["wrap"]; cue: SceneCue }) {
  const { step, advance, run } = useSceneStep(cue, LAST);

  React.useEffect(() => {
    if (step !== 2) return;
    const timer = window.setTimeout(advance, CHECK_MS);
    return () => window.clearTimeout(timer);
  }, [step, advance]);

  return (
    <div className="flex items-start justify-between gap-1 sm:gap-3">
      <SceneNode glyph={<Bot aria-hidden />} label={t.nodes.agent.label} note={t.nodes.agent.note} tone={step >= 1 ? "signal" : "idle"} />
      <SceneHop label={t.hops.pay} travelling={step === 1} done={step >= 2} runKey={run} onArrive={advance} />
      <SceneNode
        glyph={<LogoMark />}
        label={t.nodes.gateway.label}
        note={t.nodes.gateway.note}
        tone={step >= 2 ? "signal" : "idle"}
        arrival={step >= 2 ? run : 0}
      />
      <SceneHop label={t.hops.forward} travelling={step === 3} done={step >= 4} runKey={run} onArrive={advance} />
      <SceneNode
        glyph={<Server aria-hidden />}
        label={t.nodes.server.label}
        note={t.nodes.server.note}
        tone={step >= 4 ? "signal" : "idle"}
        arrival={step >= 4 ? run : 0}
      />
    </div>
  );
}
