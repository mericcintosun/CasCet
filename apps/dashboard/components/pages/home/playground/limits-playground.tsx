"use client";

import type { HomeView } from "@/lib/home-view";
import type { Lang } from "@/lib/i18n/config";
import type { PlaygroundDictionary } from "@/lib/i18n/en/playground";
import type { PlaygroundScenario } from "@/lib/playground/scenario";
import { cn } from "@/lib/utils";

export interface LimitsPlaygroundProps {
  /** getDictionary(lang).playground */
  t: PlaygroundDictionary;
  /** homeView(...).limits.items: the four limits ({ env, title, body }) in the bridge's order. */
  items: HomeView["limits"]["items"];
  /** playgroundScenario(prices) of lib/playground/scenario.ts, built on the server. */
  scenario: PlaygroundScenario;
  lang: Lang;
  className?: string;
}

/**
 * STUB from the design lead (feat/site-v5-base), filled by the home builder: the limits playground of design-v5.md
 * (home §3, #limits). Decisions come from lib/playground/policy-sim.ts (authorizeCall), the controls' values go
 * through simLimits/parseLimitAmount of lib/playground/scenario.ts. Until then it renders the limit list and the
 * simulation badge, so the page compiles and reads sensibly.
 */
export function LimitsPlayground({ t, items, scenario, className }: LimitsPlaygroundProps) {
  return (
    <div
      role="group"
      aria-label={t.label}
      data-calls={scenario.calls.length}
      className={cn("rounded-xl border border-dashed border-border p-6", className)}
    >
      <p className="text-label uppercase text-muted-foreground">{t.simulation}</p>
      <h3 className="mt-4 text-heading font-semibold text-foreground">{t.limits.title}</h3>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.env} className="text-sm">
            <span className="font-medium text-foreground">{item.title}</span>
            <code lang="en" className="mt-1 block font-mono text-xs text-muted-foreground">
              {item.env}
            </code>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-sm text-muted-foreground">{t.session.logEmpty}</p>
    </div>
  );
}
