import { initialsOf } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { FounderMember } from '@/services/tasks.service';

export interface FounderAvatarsProps {
  members: readonly FounderMember[];
  size?: 'xs' | 'sm';
  className?: string;
}

const AVATAR_TONES = [
  'bg-green-900 text-white dark:bg-green-600 dark:text-white',
  'bg-teal-600 text-white dark:bg-teal-600 dark:text-white',
];

/**
 * Compact overlapping circular founder avatars (matching Reference Screen 2
 * bottom-right of each task card). Renders photo if present, else monogram.
 */
export function FounderAvatars({
  members,
  size = 'sm',
  className,
}: FounderAvatarsProps) {
  if (members.length === 0) return null;

  const sizeClass = size === 'xs' ? 'h-6 w-6 text-[10px]' : 'h-7 w-7 text-[11px]';

  return (
    <div
      className={cn('flex items-center -space-x-1.5', className)}
      aria-label={`Assigned to ${members.map((m) => m.fullName ?? m.email ?? 'Founder').join(', ')}`}
    >
      {members.slice(0, 3).map((member, index) => {
        const label = member.fullName ?? member.email ?? 'Founder';
        const tone = AVATAR_TONES[index % AVATAR_TONES.length];

        if (member.avatarUrl) {
          return (
            <img
              key={member.userId}
              src={member.avatarUrl}
              alt={label}
              title={label}
              className={cn(
                'rounded-full object-cover ring-2 ring-card',
                sizeClass,
              )}
            />
          );
        }

        return (
          <span
            key={member.userId}
            title={label}
            className={cn(
              'inline-flex shrink-0 items-center justify-center rounded-full font-bold ring-2 ring-card select-none',
              sizeClass,
              tone,
            )}
          >
            {initialsOf(member.fullName, member.email)}
          </span>
        );
      })}
    </div>
  );
}
