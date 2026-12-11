/**
 * The command palette's logic (components/site/command-palette.tsx renders it): which keys open it, and the list it
 * shows for one page, built from lib/site-nav.ts and the palette strings. Pure, so lib/command-palette.test.ts
 * checks it without a browser. What the page holds (its sections and FAQ questions) is passed in by the caller.
 */
import type { CommonDictionary } from "./i18n/en/common";
import { LANGS, LANG_LABELS, type Lang } from "./i18n/config";
import { format } from "./i18n/format";
import { localizedHref } from "./i18n/paths";
import { PUBLIC_TEST_GATEWAY } from "./gateways";
import { X_HANDLE } from "./site";
import { ELSEWHERE_LINKS, PALETTE_PAGES, hostOf, isCurrentPage, pagePath, sectionsOf } from "./site-nav";
import { THEME_MODES, type ThemeMode } from "./theme";

/** Key caps the chrome prints. Code, not copy: they read the same on every keyboard the site serves. */
export const KEY_CAPS = {
  apple: "⌘K",
  other: "Ctrl K",
  slash: "/",
  move: "↑↓",
  open: "↵",
  close: "esc",
} as const;

/** The shortcut for aria-keyshortcuts on the buttons that open the palette. */
export const ARIA_KEYSHORTCUTS = "Meta+K Control+K /";

export interface KeyLike {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean;
}

/**
 * What a keydown does to the palette: ⌘K or Ctrl+K toggles it from anywhere; "/" opens it unless the visitor is
 * typing into a field (`typing`, from isTypingTarget). Everything else, and keys of an IME composition, is ignored.
 */
export function paletteKeyAction(event: KeyLike, typing: boolean): "toggle" | "open" | null {
  if (event.isComposing) return null;
  const mod = event.metaKey || event.ctrlKey;
  if (mod && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") return "toggle";
  if (!mod && !event.altKey && event.key === "/" && !typing) return "open";
  return null;
}

/** Input types that take no text, so "/" typed while one has focus is not typing. */
const NON_TEXT_INPUTS = new Set(["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"]);

export interface TargetLike {
  tagName?: string;
  type?: string;
  isContentEditable?: boolean;
}

/** True when keys typed now go into a field: a text input, a textarea, a select or editable content. */
export function isTypingTarget(target: TargetLike | null | undefined): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName?.toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  return tag === "INPUT" && !NON_TEXT_INPUTS.has((target.type || "text").toLowerCase());
}

/** Apple keyboards print ⌘. `platform` is navigator.userAgentData.platform or navigator.platform. */
export function isApplePlatform(platform: string): boolean {
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/** The key cap of the shortcut on this keyboard: "⌘K" or "Ctrl K". */
export function shortcutCap(apple: boolean): string {
  return apple ? KEY_CAPS.apple : KEY_CAPS.other;
}

type PaletteStrings = CommonDictionary["palette"];

interface ItemBase {
  /** cmdk's value: unique in the palette, and what the search matches (the label plus its hint). */
  value: string;
  label: string;
  /** A quiet mono hint on the right: a path, an anchor, a host. */
  hint?: string;
}

export type PaletteItem =
  | (ItemBase & { kind: "page"; href: string; current: boolean })
  | (ItemBase & { kind: "section"; id: string })
  | (ItemBase & { kind: "question"; id: string })
  | (ItemBase & { kind: "language"; lang: Lang })
  | (ItemBase & { kind: "theme"; theme: ThemeMode; current: boolean })
  | (ItemBase & { kind: "copy"; text: string })
  | (ItemBase & { kind: "external"; href: string });

export type PaletteGroupKey = keyof PaletteStrings["groups"];

export interface PaletteGroup {
  key: PaletteGroupKey;
  heading: string;
  items: PaletteItem[];
}

export interface PaletteInput {
  t: PaletteStrings;
  lang: Lang;
  /** The page without its language (useRoute().path). */
  path: string;
  /** The theme setting in use; null before it is known (first render), so no theme is marked current. */
  theme: ThemeMode | null;
  /** Whether the page renders an element with this id. */
  present: (id: string) => boolean;
  /** The FAQ answers the page holds, by id, with their question as the label. */
  questions: readonly { id: string; label: string }[];
}

/** A palette item without its value (Omit over each member of the union). */
type ItemInput = PaletteItem extends infer I ? (I extends PaletteItem ? Omit<I, "value"> : never) : never;

/** Adds cmdk's value: the label, plus the hint so a search for "/tools" or "#faq" finds the entry too. */
const item = <T extends ItemInput>(entry: T): T & { value: string } => ({
  ...entry,
  value: entry.hint ? `${entry.label} ${entry.hint}` : entry.label,
});

/**
 * The palette of one page, group by group: Go to (the four pages, the current one marked), On this page (its
 * sections that are present, then its FAQ questions), Actions (the other language, the three themes, copying the
 * public test gateway's MCP URL) and Elsewhere (docs, GitHub, npm, X). Empty groups are left out.
 */
export function buildPalette({ t, lang, path, theme, present, questions }: PaletteInput): PaletteGroup[] {
  const pages: PaletteItem[] = PALETTE_PAGES.map((link) =>
    item({
      kind: "page",
      label: t.pages[link.key],
      href: link.href,
      hint: localizedHref(lang, pagePath(link.href)),
      current: isCurrentPage(link.href, path),
    }),
  );

  const sections: PaletteItem[] = [
    ...sectionsOf(path)
      .filter((section) => present(section.id))
      .map((section) => item({ kind: "section", label: t.sections[section.key], id: section.id, hint: `#${section.id}` })),
    ...questions.map((q) => item({ kind: "question", label: q.label, id: q.id, hint: `#${q.id}` })),
  ];

  const actions: PaletteItem[] = [
    ...LANGS.filter((other) => other !== lang).map((other) =>
      item({ kind: "language", label: format(t.actions.language, { language: LANG_LABELS[other].name }), lang: other }),
    ),
    ...THEME_MODES.map((mode) => item({ kind: "theme", label: t.actions.theme[mode], theme: mode, current: mode === theme })),
    item({ kind: "copy", label: t.actions.copyMcp, text: PUBLIC_TEST_GATEWAY.mcpUrl, hint: PUBLIC_TEST_GATEWAY.mcpUrl.replace(/^https:\/\//, "") }),
  ];

  const elsewhere: PaletteItem[] = ELSEWHERE_LINKS.map((link) =>
    item({ kind: "external", label: format(t.elsewhere[link.key], { handle: X_HANDLE }), href: link.href, hint: hostOf(link.href) }),
  );

  const groups: PaletteGroup[] = [
    { key: "pages", heading: t.groups.pages, items: pages },
    { key: "sections", heading: t.groups.sections, items: sections },
    { key: "actions", heading: t.groups.actions, items: actions },
    { key: "elsewhere", heading: t.groups.elsewhere, items: elsewhere },
  ];
  return groups.filter((group) => group.items.length > 0);
}

/** Lowercase, accents stripped and the Turkish ı/İ folded to "i": "Türkçe" and "turkce", "değiştir" and "degistir" meet. */
export function foldForSearch(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ı/g, "i");
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * cmdk's filter for the palette (instead of its fuzzy default, which lets "theme" match a question that only holds
 * t…h…e…m…e): every word of the search must appear in the entry's value (label plus hint), ignoring case and
 * accents. The score orders the matches: 1 when the entry starts with the search, 0.75 when every word starts a word
 * of the entry ("tools" in "Paid tools", "faq" in "#faq-fee"), 0.5 inside a word, 0 for no match.
 */
export function paletteFilter(value: string, search: string): number {
  const words = foldForSearch(search).split(/\s+/).filter(Boolean);
  if (words.length === 0) return 1;
  const text = foldForSearch(value);
  if (!words.every((word) => text.includes(word))) return 0;
  if (text.startsWith(words.join(" "))) return 1;
  const startsWords = words.every((word) => new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(word)}`, "u").test(text));
  return startsWords ? 0.75 : 0.5;
}
