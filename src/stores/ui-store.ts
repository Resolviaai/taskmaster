import { create } from 'zustand';

/**
 * Shared UI state for cross-component shell interactions (zustand):
 * the More bottom sheet is owned by the AppShell (mobile), but page headers
 * (e.g. Dashboard's mobile menu button) must be able to open it too —
 * no prop drilling through the router.
 */
interface UiState {
  moreOpen: boolean;
  openMore(): void;
  closeMore(): void;
}

export const useUiStore = create<UiState>()((set) => ({
  moreOpen: false,
  openMore: () => set({ moreOpen: true }),
  closeMore: () => set({ moreOpen: false }),
}));
