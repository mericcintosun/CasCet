import type { HomeView } from "@/lib/home-view";
import type { Lang } from "@/lib/i18n/config";
import { BentoCell } from "./bento-cell";
import { PriceStepper } from "./price-stepper";

/** "Price each tool": the heading in the server HTML, the stepper as the cell's interactive island. */
export function PriceCell({ t, lang, className }: { t: HomeView["sellers"]["price"]; lang: Lang; className?: string }) {
  return (
    <BentoCell title={t.title} body={t.body} className={className}>
      <PriceStepper t={t} lang={lang} />
    </BentoCell>
  );
}
