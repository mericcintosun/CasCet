import { SectionHeading } from "@/components/shared/section-heading";
import type { Lang } from "@/lib/i18n/config";
import type { ToolsDictionary } from "@/lib/i18n/en/tools";
import type { CommandView } from "@/lib/tools-view";
import { CommandTabs } from "./command-tabs";

export interface CheckYourselfProps {
  id: string;
  commands: readonly CommandView[];
  lang: Lang;
  t: ToolsDictionary["checkYourself"];
}

/** "Check it yourself": the heading on the left, the same requests the checks send, as a terminal on the right. */
export function CheckYourself({ id, commands, lang, t }: CheckYourselfProps) {
  const titleId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={titleId} className="scroll-mt-20 border-t border-border">
      <div className="site-container section-y">
        <div className="site-grid items-start gap-y-10">
          <SectionHeading id={titleId} title={t.title} lead={t.lead} className="col-span-4 md:col-span-6 lg:col-span-5 lg:pt-2" />
          <div className="col-span-4 md:col-span-6 lg:col-span-7">
            <CommandTabs commands={commands} label={t.tabsLabel} lang={lang} />
          </div>
        </div>
      </div>
    </section>
  );
}
