/**
 * The theme settings next-themes stores (app/[lang]/layout.tsx sets class-based themes, dark by default):
 * light, dark, or follow the system. Shared by the header toggle, the three-way theme control and the palette.
 */
export const THEME_MODES = ["light", "dark", "system"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export function isThemeMode(value: unknown): value is ThemeMode {
  return typeof value === "string" && (THEME_MODES as readonly string[]).includes(value);
}

/** The setting after `mode` in the header toggle's cycle: light → dark → system → light. */
export function nextThemeMode(mode: ThemeMode): ThemeMode {
  return THEME_MODES[(THEME_MODES.indexOf(mode) + 1) % THEME_MODES.length]!;
}
