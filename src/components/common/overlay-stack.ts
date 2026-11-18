/**
 * Shared LIFO overlay stack for dialogs, bottom sheets, and command palettes.
 *
 * Ensures that when overlays stack (e.g. ConfirmDialog or CommandPalette atop
 * ModalSheet), only the topmost layer handles Escape / Tab trapping, and
 * `document.body.style.overflow` is only unlocked when the last overlay closes.
 */

const openOverlayStack: string[] = [];

export function registerOverlay(id: string): void {
  const existingIndex = openOverlayStack.indexOf(id);
  if (existingIndex !== -1) {
    openOverlayStack.splice(existingIndex, 1);
  }
  openOverlayStack.push(id);
}

export function unregisterOverlay(id: string): void {
  const index = openOverlayStack.indexOf(id);
  if (index !== -1) {
    openOverlayStack.splice(index, 1);
  }
}

export function isTopOverlay(id: string): boolean {
  return (
    openOverlayStack.length > 0 &&
    openOverlayStack[openOverlayStack.length - 1] === id
  );
}

export function hasOpenOverlay(): boolean {
  return openOverlayStack.length > 0;
}
