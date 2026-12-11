import { NumberTicker } from "@/components/motion/number-ticker";
import type { HomeView } from "@/lib/home-view";
import type { Lang } from "@/lib/i18n/config";
import { BentoCell } from "./bento-cell";
import { SettleBar } from "./settle-bar";

/**
 * "Paid in seconds": the median settle time counted up, the range of our testnet payments on a seconds axis and
 * the sentence that says the numbers (the drawing is a picture of that sentence).
 */
export function SettleCell({ t, lang, className }: { t: HomeView["sellers"]["paid"]; lang: Lang; className?: string }) {
  return (
    <BentoCell title={t.title} body={t.body} className={className}>
      <p aria-hidden className="flex items-baseline gap-1.5 font-mono tabular-nums">
        <NumberTicker value={t.scale.rounded.median} locale={lang} className="text-5xl font-semibold tracking-tight text-foreground" />
        <span className="text-xl text-muted-foreground">{t.unit}</span>
        <span className="ml-2 text-sm text-muted-foreground">{t.median}</span>
      </p>
      <SettleBar scale={t.scale} medianLabel={t.median} unit={t.unit} axisLabel={t.axis} className="mt-5" />
      <p className="mt-5 text-pretty text-sm text-muted-foreground">{t.stat}</p>
    </BentoCell>
  );
}
