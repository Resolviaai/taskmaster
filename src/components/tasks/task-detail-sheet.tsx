import { BottomSheet } from '@/components/ui/bottom-sheet';
import type { DashboardDay } from '@/hooks/use-tasks-shared';
import { TaskDetailSurface, type TaskDetailSurfaceProps } from './task-detail-panel';

/**
 * Mobile task detail — the shared TaskDetailSurface mounted inside the
 * shell's BottomSheet primitive (portal, focus trap, Esc/backdrop close,
 * scroll lock). Desktop ≥1024 mounts the same surface as a persistent right
 * panel instead (see the Tasks page).
 */
export interface TaskDetailSheetProps {
  open: boolean;
  onClose: () => void;
  taskId: string;
  fallbackTask: TaskDetailSurfaceProps['fallbackTask'];
  organizationId: string;
  userId: string | null;
  day: DashboardDay;
  onNavigateToTask: (taskId: string) => void;
  onDeleted: () => void;
  onDismiss: () => void;
}

export function TaskDetailSheet({
  open,
  onClose,
  taskId,
  fallbackTask,
  organizationId,
  userId,
  day,
  onNavigateToTask,
  onDeleted,
  onDismiss,
}: TaskDetailSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} label="Task details" className="max-w-[560px]">
      <TaskDetailSurface
        taskId={taskId}
        fallbackTask={fallbackTask}
        organizationId={organizationId}
        userId={userId}
        day={day}
        onNavigateToTask={onNavigateToTask}
        onDeleted={onDeleted}
        onDismiss={onDismiss}
        inSheet
      />
    </BottomSheet>
  );
}

export type { TaskDetailSurfaceProps };
