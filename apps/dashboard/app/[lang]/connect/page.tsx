import type { Metadata } from "next";
import { readLang } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { pageMetadata } from "@/lib/i18n/metadata";

/** /connect and /tr/connect. Placeholder of the bilingual shell: the connect page builder replaces the body. */
export const dynamicParams = false;

type PageParams = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const lang = await readLang(params);
  const t = getDictionary(lang).connect.meta;
  return pageMetadata({ lang, path: "/connect", title: t.title, description: t.description });
}

export default async function ConnectPage({ params }: PageParams) {
  const d = getDictionary(await readLang(params));
  return (
    <section className="mx-auto max-w-6xl px-6 py-24">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{d.common.facts.statusLine}</p>
      <h1 className="mt-3 max-w-3xl text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{d.connect.heading}</h1>
    </section>
  );
}
