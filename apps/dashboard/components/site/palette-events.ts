"use client";

/**
 * Opens the command palette from anywhere (the header's and the menu's search buttons, the 404 page) without a
 * provider around the page: the palette in the header listens for this window event. Keyboard shortcuts are
 * handled by the palette itself.
 */
export const OPEN_PALETTE_EVENT = "cascet:open-command-palette";

export function openCommandPalette(): void {
  window.dispatchEvent(new Event(OPEN_PALETTE_EVENT));
}
