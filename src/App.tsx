import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useSession } from '@/hooks/use-session';
import { AuthPage } from '@/pages/auth';
import { TokenPreview } from '@/pages/token-preview';
import logoMark from '@/assets/brand/logo-mark.png';

/**
 * Session guard (docs/design/pages/auth.md §1, §5):
 * boot splash → (no session) auth page / (session) app view.
 * State-driven only — the router lands with the real pages milestone.
 */
export default function App() {
  const { loading, session, user, profile, signOut } = useSession();

  // Boot: minimal centered splash — never flash the auth form.
  if (loading) {
    return (
      <div
        role="status"
        className="flex min-h-dvh flex-col items-center justify-center bg-background"
      >
        <img
          src={logoMark}
          alt=""
          aria-hidden="true"
          className="h-14 w-14 animate-pulse motion-reduce:animate-none"
        />
        <span className="sr-only">Loading Taskmaster…</span>
      </div>
    );
  }

  if (!session) {
    return <AuthPage />;
  }

  // Temporary app placeholder until the real shell milestone.
  const displayName = profile?.full_name ?? user?.email ?? null;

  return (
    <div className="relative">
      <TokenPreview />
      <Card className="absolute right-4 top-16 z-20 flex flex-col gap-2 p-3 shadow-float sm:right-8 sm:flex-row sm:items-center">
        {displayName && (
          <p className="text-meta text-muted-foreground">
            Signed in as <span className="font-semibold text-foreground">{displayName}</span>
          </p>
        )}
        <Button variant="secondary" onClick={() => void signOut()}>
          Sign out
        </Button>
      </Card>
    </div>
  );
}
