import { cn } from '@/lib/utils';
import { getClientMonogram } from '@/features/clients/utils';

export interface ClientMonogramProps {
  name: string;
  companyName?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ClientMonogramProps['size']>, string> = {
  sm: 'h-10 w-10 text-[13px] rounded-sm',
  md: 'h-12 w-12 text-[15px] rounded-sm',
  lg: 'h-14 w-14 text-[18px] rounded-md',
};

/**
 * Dark forest-green (#1D3B2A) client monogram tile matching Reference Screen 3
 * and DESIGN-SYSTEM.md §8 ("44–48px green-900 rounded-square with white 700 monogram").
 */
export function ClientMonogram({
  name,
  companyName,
  size = 'md',
  className,
}: ClientMonogramProps) {
  const initials = getClientMonogram(name, companyName);

  return (
    <div
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center bg-green-900 font-bold tracking-tight text-white shadow-card dark:border dark:border-white/10',
        SIZE_CLASSES[size],
        className,
      )}
    >
      {initials}
    </div>
  );
}
