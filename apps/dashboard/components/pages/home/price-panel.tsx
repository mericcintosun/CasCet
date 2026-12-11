import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { rich } from "@/components/i18n/rich";
import { ExternalLink } from "@/components/links";
import { NumberTicker } from "@/components/motion/number-ticker";
import { GatewayStatusBadge } from "@/components/site/gateway-status-badge";
import { pricingUrlOf } from "@/lib/gateway-prices";
import { PUBLIC_TEST_GATEWAY } from "@/lib/gateways";
import { PUBLIC_TEST_GATEWAY_HREF, TESTNET_EXPLORER_URL, type HomeView } from "@/lib/home-view";
import type { Lang } from "@/lib/i18n/config";
import { localizedHref } from "@/lib/i18n/paths";

const QUIET_LINK = "underline decoration-border underline-offset-4 transition-colors duration-micro hover:text-foreground hover:decoration-primary";

/**
 * The public test gateway as an instrument: its live state (polled), one row per paid tool with what it returns and
 * its price per call (counting up when it scrolls into view), where the prices come from, and where a paid call
 * shows up. Live data from the server (homeView) and /api/status; nothing here is simulated.
 */
export function PricePanel({ card, lang }: { card: HomeView["try"]["card"]; lang: Lang }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 pb-4 pt-5">
        <div className="min-w-0">
          <h3 className="text-[15px] font-medium leading-snug">{card.title}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{card.subtitle}</p>
        </div>
        <GatewayStatusBadge label={card.title} className="pt-0.5" />
      </div>

      {card.rows ? (
        <ul aria-label={card.pricesSr} className="divide-y divide-border/70 border-y border-border">
          {card.rows.map((row) => (
            <li key={row.toolId} className="flex items-start justify-between gap-4 px-5 py-4 transition-colors duration-micro hover:bg-muted/40">
              <div className="min-w-0">
                <code lang="en" className="font-mono text-[13px] text-foreground [overflow-wrap:anywhere]">
                  {row.toolId}
                </code>
                {row.description && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{row.description}</p>}
              </div>
              <div className="shrink-0 text-right font-mono">
                {row.note ? (
                  <span className="text-xs text-muted-foreground">{row.note}</span>
                ) : (
                  <>
                    {row.usd ? (
                      <NumberTicker value={row.usd.value} decimals={row.usd.decimals} locale={lang} prefix="$" className="block text-base font-semibold text-primary" />
                    ) : null}
                    {row.amount && (
                      <span className={row.usd ? "mt-0.5 block text-[11px] text-muted-foreground" : "block text-sm text-foreground"}>
                        <NumberTicker value={row.amount.value} decimals={row.amount.decimals} locale={lang} /> {row.token}
                      </span>
                    )}
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-y border-border px-5 py-4 text-sm leading-relaxed text-muted-foreground">
          {rich(card.unread, {
            link: (s) => (
              <Link href={localizedHref(lang, PUBLIC_TEST_GATEWAY_HREF)} className={QUIET_LINK}>
                {s}
              </Link>
            ),
          })}
        </p>
      )}

      <div className="space-y-2 px-5 py-4 text-xs leading-relaxed text-muted-foreground">
        {card.asOf && (
          <p>
            {rich(card.asOf, {
              link: (s) => (
                <ExternalLink href={PUBLIC_TEST_GATEWAY.discoveryUrl} icon={false} className={QUIET_LINK}>
                  {s}
                </ExternalLink>
              ),
              link2: (s) => (
                <ExternalLink href={pricingUrlOf(PUBLIC_TEST_GATEWAY)} icon={false} className={QUIET_LINK}>
                  {s}
                </ExternalLink>
              ),
            })}
          </p>
        )}
        <p>
          {rich(card.explorer, {
            link: (s) => (
              <ExternalLink href={TESTNET_EXPLORER_URL} icon={false} className={QUIET_LINK}>
                {s}
              </ExternalLink>
            ),
          })}
        </p>
        {card.rows && (
          <Link
            href={localizedHref(lang, PUBLIC_TEST_GATEWAY_HREF)}
            className="group inline-flex items-center gap-1.5 pt-1 text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >
            {card.seeChecks}
            <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-short ease-out-expo group-hover:translate-x-0.5" />
          </Link>
        )}
      </div>
    </div>
  );
}
