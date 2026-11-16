import { useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * Placeholder for modules whose wave hasn't landed yet (App.tsx routes them
 * here). Fills the shell content column with an honest "coming soon" card —
 * never fake data.
 */
export function PlaceholderPage({
  title,
  blurb,
  wave,
}: {
  title: string;
  blurb: string;
  wave?: number;
}) {
  const [params] = useSearchParams();

  return (
    <div className="flex min-h-[60vh] items-center justify-center py-10">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <CardTitle className="text-h2">{title}</CardTitle>
          <CardDescription>{blurb}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-3">
          <Badge variant="muted">{wave ? `Opens in wave ${wave}` : 'Opens in a later wave'}</Badge>
          {params.get('quick-add') !== null && (
            <p className="text-meta text-muted-foreground">
              Quick add lands with the Tasks milestone — new-task capture will live there.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
