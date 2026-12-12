import { BANNED_PHRASES, BANNED_PHRASES_TR } from "../site/constants";
import type { Lang } from "./config";

/**
 * Phrases no dictionary may contain (positioning and honesty rules, owner decisions of 2026-12-11), matched
 * case-insensitively (Turkish with toLocaleLowerCase("tr")). dictionaries.test.ts checks every string of every
 * language against the list of its language and the English list.
 */
const OWN: Record<Lang, readonly string[]> = {
  en: [
    "Stripe for MCP",
    "stripe-for-mcp",
    "Payments that cascade",
    "first on Casper",
    "live on Casper mainnet",
    "live on mainnet",
    "real funds",
    "Not a demo",
    "full security review",
    "Mainnet opens",
    "8dd4f1aa",
    "takes no fee",
    "always free",
    "free forever",
    "never charge",
    "take rate",
    "take-rate",
    "commission",
    "five minutes",
    "5 minutes",
    "external audit",
    "audited by",
    "Discord",
  ],
  tr: [
    "ana ağda yayında",
    "ana ağda canlı",
    "mainnet'te yayında",
    "mainnet'te canlı",
    "demo değil",
    "denetlendi",
    "denetimden geçti",
    "bağımsız denetim planlan",
    "denetim yaptıracağız",
    "stripe",
    "casper'da ilk",
    "casper'daki ilk",
    "ilk ve tek",
    "komisyon",
    "kesinti oranı",
    "beş dakika",
    "5 dakika",
    "her zaman ücretsiz",
    "sonsuza dek ücretsiz",
    "hiçbir zaman ücret",
    "kademeli ödeme",
    "kademelenen ödeme",
    "gerçek para",
    "8dd4f1aa",
    "discord",
  ],
};

/**
 * OWN plus lib/site/constants.ts's BANNED_PHRASES (en) and BANNED_PHRASES_TR (tr), so the two lists cannot drift.
 * lib/gateways/registry.ts is not scanned with it: its stCSPR venue text names a validator commission.
 */
export const BANNED: Record<Lang, readonly string[]> = {
  en: [...new Set([...OWN.en, ...BANNED_PHRASES])],
  tr: [...new Set([...OWN.tr, ...BANNED_PHRASES_TR])],
};
