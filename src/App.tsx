import { TokenPreview } from '@/pages/token-preview';

/**
 * Temporary root: renders the token-verification page so the design system
 * can be visually checked in light + dark before real screens land.
 * Replaced by the auth shell + routed app in the next milestone.
 */
export default function App() {
  return <TokenPreview />;
}
