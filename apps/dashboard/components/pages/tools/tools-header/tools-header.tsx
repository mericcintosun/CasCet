import { MediaFrame } from "@/components/motion/media-frame";
import { GlossaryTerm } from "@/components/shared/glossary-term";
import { PageHeader } from "@/components/shared/page-header";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import { LEDGER_IMAGE } from "../ledger-image";
import { LiveStatusPanel } from "./live-status-panel";

export interface ToolsHeaderProps {
  t: ToolsDictionary;
  /** The name of the gateway /api/status checks, or null when no listed gateway has live checks (no panel). */
  liveName: string | null;
}

/**
 * The /tools title block: the network as a glossary chip (a label, not a status pill), the h1, one plain lead,
 * and the live status panel beside it.
 *
 * The ledger image is the dark theme's backdrop from lg only, kept to the right half (56% from xl) behind the
 * panel: below lg it would run under the lead, where its lime streaks leave the text short of AA contrast. Narrower
 * screens and the light theme get the image inside the panel instead (LiveStatusPanel). Neither copy is `priority`:
 * a preload would fetch the hidden one too, while a lazy image that is not displayed is never fetched.
 */
export function ToolsHeader({ t, liveName }: ToolsHeaderProps) {
  return (
    <div className="relative isolate overflow-hidden">
      <MediaFrame
        src={LEDGER_IMAGE.src}
        width={LEDGER_IMAGE.width}
        height={LEDGER_IMAGE.height}
        sizes="(min-width: 1280px) 56vw, 50vw"
        position={LEDGER_IMAGE.position}
        mask="fade-l"
        framed="never"
        className="!absolute inset-y-0 right-0 -z-10 hidden w-1/2 opacity-60 lg:dark:block xl:w-[56%]"
      />
      <PageHeader
        id="tools-title"
        kicker={
          <GlossaryTerm term="testnet" variant="chip">
            {t.networks.testnet}
          </GlossaryTerm>
        }
        title={t.header.title}
        lead={t.header.lead}
        aside={liveName === null ? undefined : <LiveStatusPanel name={liveName} t={t.status} />}
      />
    </div>
  );
}
