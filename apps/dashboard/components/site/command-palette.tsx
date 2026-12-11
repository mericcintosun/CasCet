"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, Check, Copy, Hash, Languages, MessageCircleQuestion } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { useRoute } from "@/components/i18n/use-route";
import { LogoMark } from "@/components/site/logo";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { KEY_CAPS, buildPalette, isTypingTarget, paletteFilter, paletteKeyAction, type PaletteItem } from "@/lib/command-palette";
import type { CommonDictionary } from "@/lib/i18n/en/common";
import { format } from "@/lib/i18n/format";
import { languageHref } from "@/lib/i18n/language-href";
import { localizedHref } from "@/lib/i18n/paths";
import { FAQ_SECTION_ID, sectionsOf } from "@/lib/site-nav";
import { cn } from "@/lib/utils";
import { OPEN_PALETTE_EVENT } from "./palette-events";
import { THEME_ICONS, useThemeMode } from "./theme-mode";

interface PageScan {
  present: ReadonlySet<string>;
  questions: { id: string; label: string }[];
}
const EMPTY_SCAN: PageScan = { present: new Set(), questions: [] };

/**
 * What the open page holds, read from the DOM when the palette opens: which of its sections (lib/site-nav.ts) are
 * rendered, and every FAQ answer with an id inside its FAQ section, named by the text of its accordion trigger.
 */
function scanPage(path: string): PageScan {
  const present = new Set(sectionsOf(path).map((s) => s.id).filter((id) => document.getElementById(id)));
  const faq = document.getElementById(FAQ_SECTION_ID);
  const questions = [...(faq?.querySelectorAll<HTMLElement>("[data-state][id]") ?? [])]
    .filter((el) => !el.id.startsWith("radix-"))
    .map((el) => ({ id: el.id, label: el.querySelector("button[aria-expanded]")?.textContent?.replace(/\s+/g, " ").trim() ?? "" }))
    .filter((q) => q.label);
  return { present, questions };
}

interface Jump {
  id: string;
  question: boolean;
}

/**
 * Scrolls to a section of this page and puts focus there, so keyboard and screen-reader users continue from it.
 * A FAQ answer focuses its accordion trigger; a section its first heading (or itself), focusable for the moment and
 * without a ring, like <main> after the skip link. Setting the hash also tells the FAQ to open the answer; CSS
 * scroll-behavior keeps the jump instant with reduced motion.
 */
function jumpTo({ id, question }: Jump) {
  const el = document.getElementById(id);
  if (!el) return;
  if (window.location.hash === `#${id}`) el.scrollIntoView({ block: "start" });
  else window.location.hash = id;
  const selector = question ? "button[aria-expanded]" : "h1, h2, h3";
  const target = el.querySelector<HTMLElement>(selector) ?? el;
  if (target.tabIndex < 0 && !target.hasAttribute("tabindex")) {
    target.setAttribute("tabindex", "-1");
    target.style.outline = "none";
    target.addEventListener(
      "blur",
      () => {
        target.removeAttribute("tabindex");
        target.style.removeProperty("outline");
      },
      { once: true },
    );
  }
  target.focus({ preventScroll: true });
}

/** Kinds whose hint is long (a FAQ anchor, the gateway URL): on phones the label gets the whole row. */
const LONG_HINTS: ReadonlySet<PaletteItem["kind"]> = new Set(["question", "copy"]);

const KIND_ICONS = {
  page: ArrowRight,
  section: Hash,
  question: MessageCircleQuestion,
  language: Languages,
  copy: Copy,
  external: ArrowUpRight,
} as const;

function ItemIcon({ item, copied }: { item: PaletteItem; copied: boolean }) {
  if (item.kind === "theme") {
    const Icon = THEME_ICONS[item.theme];
    return <Icon aria-hidden />;
  }
  if (item.kind === "copy" && copied) return <Check aria-hidden className="!text-success" />;
  const Icon = KIND_ICONS[item.kind];
  return <Icon aria-hidden />;
}

/**
 * The site's command palette (design-v5.md §9 Chrome): ⌘K / Ctrl+K from anywhere and "/" when not typing, or any
 * button that calls openCommandPalette(). It goes to the four pages, to the sections and FAQ answers of the open
 * page, switches the language or the theme, copies the public test gateway's MCP URL, and opens the docs, GitHub,
 * npm and X. The list comes from lib/command-palette.ts; cmdk filters it and moves with the arrow keys.
 */
export function CommandPalette({ t }: { t: CommonDictionary["palette"] }) {
  const { lang, ui } = useI18n();
  const { path } = useRoute();
  const router = useRouter();
  const { mode, setMode } = useThemeMode();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [scan, setScan] = React.useState<PageScan>(EMPTY_SCAN);
  const [copied, setCopied] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState("");
  const jumpAfterClose = React.useRef<Jump | null>(null);
  const closeTimer = React.useRef<number | undefined>(undefined);

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const action = paletteKeyAction(event, isTypingTarget(event.target as HTMLElement | null));
      if (!action) return;
      event.preventDefault();
      setOpen((wasOpen) => (action === "toggle" ? !wasOpen : true));
    };
    const onOpen = () => setOpen(true);
    document.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen);
    };
  }, []);

  // Read the page each time the palette opens; start every opening with an empty search.
  React.useEffect(() => {
    if (open) {
      setScan(scanPage(path));
      return;
    }
    window.clearTimeout(closeTimer.current);
    setQuery("");
    setCopied(false);
  }, [open, path]);
  React.useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const groups = React.useMemo(
    () => buildPalette({ t, lang, path, theme: mode, present: (id) => scan.present.has(id), questions: scan.questions }),
    [t, lang, path, mode, scan],
  );

  const run = async (item: PaletteItem) => {
    switch (item.kind) {
      case "page":
        setOpen(false);
        router.push(localizedHref(lang, item.href));
        return;
      case "section":
      case "question":
        jumpAfterClose.current = { id: item.id, question: item.kind === "question" };
        setOpen(false);
        return;
      case "language":
        setOpen(false);
        window.location.assign(languageHref(item.lang, window.location));
        return;
      case "theme":
        setMode(item.theme);
        setAnnouncement(format(ui.theme.announce, { current: ui.theme[item.theme] }));
        setOpen(false);
        return;
      case "external":
        setOpen(false);
        window.open(item.href, "_blank", "noopener,noreferrer");
        return;
      case "copy":
        try {
          await navigator.clipboard.writeText(item.text);
          setCopied(true);
          setAnnouncement(t.actions.copied);
          // Long enough to see the check, then out of the way.
          closeTimer.current = window.setTimeout(() => setOpen(false), 900);
        } catch {
          setAnnouncement(ui.copy.blocked);
        }
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="top-[10vh] max-w-xl translate-y-0 gap-0 overflow-hidden p-0 sm:top-[14vh]"
          onCloseAutoFocus={(event) => {
            const jump = jumpAfterClose.current;
            jumpAfterClose.current = null;
            if (!jump) return;
            // Focus goes to the section instead of back to the opener (which could scroll the page away from it).
            event.preventDefault();
            jumpTo(jump);
          }}
        >
          <DialogTitle className="sr-only">{t.title}</DialogTitle>
          <DialogDescription className="sr-only">{t.description}</DialogDescription>
          <Command label={t.title} loop filter={paletteFilter}>
            <CommandInput value={query} onValueChange={setQuery} placeholder={t.placeholder} />
            <CommandList className="max-h-[min(56vh,440px)] scroll-py-2">
              <CommandEmpty>{format(t.empty, { query: query.trim() })}</CommandEmpty>
              {groups.map((group) => (
                <CommandGroup key={group.key} heading={group.heading}>
                  {group.items.map((item) => {
                    const current = (item.kind === "page" || item.kind === "theme") && item.current;
                    return (
                      <CommandItem
                        key={item.value}
                        value={item.value}
                        onSelect={() => void run(item)}
                        aria-current={item.kind === "page" && item.current ? "page" : undefined}
                        className="data-[selected=true]:shadow-[inset_2px_0_0_hsl(var(--primary))]"
                      >
                        <ItemIcon item={item} copied={copied} />
                        <span className="min-w-0 flex-1 truncate">
                          {item.kind === "copy" && copied ? t.actions.copied : item.label}
                        </span>
                        {current && (
                          <span className="shrink-0 rounded border border-primary/40 bg-primary/10 px-1.5 text-[11px] font-medium leading-4 text-primary">
                            {t.current}
                          </span>
                        )}
                        {item.hint && (
                          <CommandShortcut
                            lang="en"
                            className={cn("max-w-[45%] shrink truncate", LONG_HINTS.has(item.kind) && "hidden sm:block")}
                          >
                            {item.hint}
                          </CommandShortcut>
                        )}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              ))}
            </CommandList>
            <div className="flex items-center justify-between gap-4 border-t border-border bg-muted/30 px-4 py-2.5">
              <span className="flex items-center gap-2 text-sm font-medium">
                <span className="h-4 w-4 text-primary">
                  <LogoMark />
                </span>
                CasCet
              </span>
              <span aria-hidden className="hidden items-center gap-3 text-label text-muted-foreground sm:flex">
                <span className="flex items-center gap-1.5">
                  <Kbd>{KEY_CAPS.move}</Kbd>
                  {t.hints.move}
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>{KEY_CAPS.open}</Kbd>
                  {t.hints.open}
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>{KEY_CAPS.close}</Kbd>
                  {t.hints.close}
                </span>
              </span>
            </div>
          </Command>
        </DialogContent>
      </Dialog>
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </>
  );
}
