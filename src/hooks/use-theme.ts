import { create } from 'zustand';

/**
 * Theme state — DESIGN-SYSTEM.md §11 (both themes ship from day one).
 *
 * Class-based (`darkMode: ['class']`): this hook owns the `dark` class on
 * `<html>` and the `theme` localStorage key, matching the pre-paint script in
 * index.html (which resolves the class before first paint) and the pattern it
 * was extracted from in token-preview.tsx.
 *
 * A shared store instead of per-component `useState` keeps every toggle
 * affordance (sidebar foot, More-sheet footer, avatar dropdown) in sync —
 * toggling one updates the glyph in all of them.
 */
interface ThemeState {
  dark: boolean;
  toggleTheme(): void;
}

/** Reads the class the pre-paint script already applied (no flash, no IO). */
function initialDark(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

export const useTheme = create<ThemeState>()((set, get) => ({
  dark: initialDark(),
  toggleTheme: () => {
    const next = !get().dark;
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('theme', next ? 'dark' : 'light');
    } catch {
      // storage unavailable (private mode) — theme simply won't persist
    }
    set({ dark: next });
  },
}));
