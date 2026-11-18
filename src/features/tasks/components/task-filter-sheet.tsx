import { ModalSheet } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  AI_PRIORITY_LEVELS,
  AI_PRIORITY_LEVEL_META,
  TASK_PRIORITIES,
  TASK_PRIORITY_META,
  TASK_STATUSES,
  TASK_STATUS_META,
  type AiPriorityLevel,
  type TaskPriority,
  type TaskStatus,
} from '@/schemas/enums';
import type { TaskSortMode } from '@/schemas/tasks.schema';
import type { TaskClientOption } from '@/services/tasks.service';

export interface TaskFilterSheetProps {
  open: boolean;
  onClose: () => void;
  statusFilter: TaskStatus | 'all';
  onStatusFilterChange: (value: TaskStatus | 'all') => void;
  priorityFilter: TaskPriority | 'all';
  onPriorityFilterChange: (value: TaskPriority | 'all') => void;
  aiLevelFilter: AiPriorityLevel | 'escalated' | 'all';
  onAiLevelFilterChange: (value: AiPriorityLevel | 'escalated' | 'all') => void;
  clientFilter: string | 'all';
  onClientFilterChange: (value: string | 'all') => void;
  sortMode: TaskSortMode;
  onSortModeChange: (value: TaskSortMode) => void;
  clients: readonly TaskClientOption[];
  supportsExtendedSchema: boolean;
  onResetAll: () => void;
}

const SELECT_CLASSES =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

export function TaskFilterSheet({
  open,
  onClose,
  statusFilter,
  onStatusFilterChange,
  priorityFilter,
  onPriorityFilterChange,
  aiLevelFilter,
  onAiLevelFilterChange,
  clientFilter,
  onClientFilterChange,
  sortMode,
  onSortModeChange,
  clients,
  supportsExtendedSchema,
  onResetAll,
}: TaskFilterSheetProps) {
  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Filter & sort tasks"
      description="Narrow by lifecycle status, priority, AI urgency, or sort order."
      footer={
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              onResetAll();
              onClose();
            }}
          >
            Reset filters
          </Button>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="filter-sort-mode" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Sort order
          </label>
          <select
            id="filter-sort-mode"
            value={sortMode}
            onChange={(e) => onSortModeChange(e.target.value as TaskSortMode)}
            className={SELECT_CLASSES}
          >
            <option value="ai_priority">AI priority score (highest consequence first)</option>
            <option value="due_date">Due date (earliest first)</option>
            <option value="manual">Manual order</option>
          </select>
        </div>

        <div>
          <label htmlFor="filter-task-status" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Status
          </label>
          <select
            id="filter-task-status"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value as TaskStatus | 'all')}
            className={SELECT_CLASSES}
          >
            <option value="all">All statuses</option>
            {TASK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {TASK_STATUS_META[status].label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-task-priority" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Founder priority
          </label>
          <select
            id="filter-task-priority"
            value={priorityFilter}
            onChange={(e) => onPriorityFilterChange(e.target.value as TaskPriority | 'all')}
            className={SELECT_CLASSES}
          >
            <option value="all">All priorities</option>
            {TASK_PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {TASK_PRIORITY_META[priority].label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-ai-level" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            AI priority & escalation
          </label>
          <select
            id="filter-ai-level"
            value={aiLevelFilter}
            onChange={(e) =>
              onAiLevelFilterChange(e.target.value as AiPriorityLevel | 'escalated' | 'all')
            }
            className={SELECT_CLASSES}
          >
            <option value="all">All AI recommendations</option>
            <option value="escalated">At risk, escalated, or overdue only</option>
            {AI_PRIORITY_LEVELS.map((level) => (
              <option key={level} value={level}>
                {AI_PRIORITY_LEVEL_META[level].label}
              </option>
            ))}
          </select>
        </div>

        {supportsExtendedSchema && clients.length > 0 ? (
          <div>
            <label htmlFor="filter-client" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Client
            </label>
            <select
              id="filter-client"
              value={clientFilter}
              onChange={(e) => onClientFilterChange(e.target.value)}
              className={SELECT_CLASSES}
            >
              <option value="all">All clients</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
    </ModalSheet>
  );
}
