import * as React from 'react';

import { useSession } from '@/hooks/use-session';
import { resolveFounderIdentity } from '@/lib/mascots';
import { useSendFounderNudge } from '@/features/notifications/hooks/use-notifications';
import { SendNudgeModal } from '@/features/notifications/components/send-nudge-modal';

export const OPEN_SEND_NOTIFICATION_EVENT = 'taskmaster:open-send-notification';

/**
 * Triggers the global Send Notification modal from anywhere in the application.
 */
export function openSendNotificationModal(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_SEND_NOTIFICATION_EVENT));
  }
}

/**
 * Global provider mounted in AppShell. Listens for `taskmaster:open-send-notification`
 * and mounts the SendNudgeModal with the founder's active session and co-founder recipient.
 */
export function GlobalSendNotificationDialog() {
  const [open, setOpen] = React.useState(false);
  const { organization, user, profile, orgMembers } = useSession();

  const organizationId = organization?.id;
  const currentUserId = user?.id;
  const senderFounder = resolveFounderIdentity(profile?.full_name, user?.email);
  const senderName = profile?.full_name ?? user?.email ?? null;

  const sendNudgeMutation = useSendFounderNudge(organizationId, currentUserId, senderName);

  React.useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener(OPEN_SEND_NOTIFICATION_EVENT, handler);
    return () => window.removeEventListener(OPEN_SEND_NOTIFICATION_EVENT, handler);
  }, []);

  if (!organizationId || !currentUserId) return null;

  return (
    <SendNudgeModal
      open={open}
      onClose={() => setOpen(false)}
      organizationId={organizationId}
      currentUserId={currentUserId}
      senderFounder={senderFounder}
      orgMembers={orgMembers}
      isSubmitting={sendNudgeMutation.isPending}
      onSubmit={async (payload) => {
        await sendNudgeMutation.mutateAsync(payload);
        setOpen(false);
      }}
    />
  );
}
