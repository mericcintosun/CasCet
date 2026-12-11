import { ArrowDown, ShieldCheck } from "lucide-react";
import { MediaFrame } from "@/components/motion/media-frame";
import { GlossaryTerm } from "@/components/shared/glossary-term";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import type { ConnectDictionary } from "@/lib/i18n/en/connect";

/** The brand image of /connect (design-v5.md §5): the branching mark, its branches on the right. */
const BRANCHES = { src: "/media/sections/branches.webp", width: 1774, height: 887 } as const;

/**
 * The title block of /connect: the h1, the lead, a testnet chip that explains itself, the way to the setup and the
 * privacy line. The branches are a masked backdrop at half strength on the dark theme (faint below lg, where the
 * text runs over them) and a framed panel beside the title on the light one (from lg).
 */
export function ConnectHeader({ t }: { t: ConnectDictionary }) {
  return (
    <PageHeader
      id="connect-title"
      title={t.heading}
      lead={t.header.lead}
      kicker={
        <GlossaryTerm term="testnet" variant="chip">
          {t.names.testnet}
        </GlossaryTerm>
      }
      actions={
        <>
          <Button asChild size="lg" className="group">
            <a href="#setup">
              {t.header.start}
              <ArrowDown aria-hidden className="h-4 w-4 transition-transform duration-short ease-out-expo group-hover:translate-y-0.5" />
            </a>
          </Button>
          <p className="flex items-center gap-2 text-pretty text-sm text-muted-foreground">
            <ShieldCheck aria-hidden className="h-4 w-4 shrink-0 text-primary" />
            {t.header.privacy}
          </p>
        </>
      }
      aside={
        <div className="hidden lg:block dark:!hidden">
          <MediaFrame {...BRANCHES} sizes="(min-width: 1024px) 40vw, 1px" position="88% 50%" framed="always" className="aspect-[16/10]" />
        </div>
      }
    >
      {/* PageHeader's `media`, with one change: below lg the title and lead run over the whole image, so it stays faint. */}
      <MediaFrame
        {...BRANCHES}
        sizes="(min-width: 1024px) 60vw, 100vw"
        position="85% 50%"
        mask="fade-l"
        framed="never"
        className="!absolute inset-y-0 right-0 -z-10 hidden w-full opacity-20 dark:block lg:w-[60%] lg:opacity-50"
      />
    </PageHeader>
  );
}
