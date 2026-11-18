export { CommandPalette, type CommandPaletteProps } from './components/command-palette';
export { useGlobalSearch } from './hooks/use-global-search';
export {
  buildGroupedSearchSections,
  filterNavigationCommands,
  runGlobalSearch,
  sanitizeSearchPattern,
  sanitizeVaultSearchRow,
  toVaultCommandItem,
  type CommandPaletteItem,
  type GlobalRemoteSearchResults,
  type SearchItemKind,
  type SearchSection,
} from './services/search.service';
