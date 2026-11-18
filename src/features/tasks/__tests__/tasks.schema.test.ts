import { describe, expect, it } from 'vitest';

import {
  aiPriorityOverrideSchema,
  createChecklistItemSchema,
  createChecklistSchema,
  createSubtaskSchema,
  createTaskCommentSchema,
  createTaskDependencySchema,
  quickAddTaskSchema,
  updateTaskSchema,
} from '@/schemas/tasks.schema';
import {
  computeAssigneeUnavailability,
  computeTaskChipCounts,
  enrichWorkspaceTasks,
  filterAndSortTasks,
  formatEstimatedMinutes,
  formatTaskDueLabel,
  getOrgDayBoundaries,
  getTaskBucket,
  groupTasksIntoBuckets,
} from '@/features/tasks/utils/task-helpers';
import type {
  AvailabilityEntryRow,
  TaskRow,
  TasksWorkspaceData,
} from '@/services/tasks.service';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const ROHIT_ID = '22222222-2222-4222-8222-222222222222';
const ADARSH_ID = '33333333-3333-4333-8333-333333333333';
const CLIENT_ID = '44444444-4444-4444-8444-444444444444';
const PROJECT_ID = '55555555-5555-4555-8555-555555555555';
const TASK_A_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const TASK_B_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const TASK_C_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const TASK_D_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const TASK_E_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const SUBTASK_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

/* ========================================================================== */
/* Zod Schema Tests                                                           */
/* ========================================================================== */

describe('tasks Zod schemas', () => {
  it('validates minimal quick-add task with safe defaults', () => {
    const parsed = quickAddTaskSchema.parse({
      title: '  Send BlockEdge crypto edit sample  ',
    });

    expect(parsed.title).toBe('Send BlockEdge crypto edit sample');
    expect(parsed.status).toBe('todo');
    expect(parsed.priority).toBe('medium');
    expect(parsed.task_type).toBe('general');
    expect(parsed.due_at).toBeNull();
    expect(parsed.estimated_minutes).toBeNull();
    expect(parsed.assignee_ids).toEqual([]);
    expect(parsed.is_promised_commitment).toBe(false);
  });

  it('rejects blank title and out-of-range estimated_minutes in quickAddTaskSchema', () => {
    const blankTitle = quickAddTaskSchema.safeParse({ title: '   ' });
    expect(blankTitle.success).toBe(false);

    const negativeEst = quickAddTaskSchema.safeParse({
      title: 'Valid title',
      estimated_minutes: -10,
    });
    expect(negativeEst.success).toBe(false);

    const hugeEst = quickAddTaskSchema.safeParse({
      title: 'Valid title',
      estimated_minutes: 99_999,
    });
    expect(hugeEst.success).toBe(false);
  });

  it('validates full quick-add payload including optional client & project UUIDs', () => {
    const parsed = quickAddTaskSchema.parse({
      title: 'Finalize crypto video delivery',
      priority: 'high',
      task_type: 'client_delivery',
      due_at: '2026-11-18T12:30:00.000Z',
      estimated_minutes: '120',
      assignee_ids: [ROHIT_ID, ADARSH_ID],
      client_id: CLIENT_ID,
      project_id: PROJECT_ID,
      is_promised_commitment: true,
    });

    expect(parsed.estimated_minutes).toBe(120);
    expect(parsed.client_id).toBe(CLIENT_ID);
    expect(parsed.project_id).toBe(PROJECT_ID);
    expect(parsed.is_promised_commitment).toBe(true);
  });

  it('rejects updateTaskSchema when due_at precedes start_at', () => {
    const res = updateTaskSchema.safeParse({
      start_at: '2026-11-20T10:00:00.000Z',
      due_at: '2026-11-19T10:00:00.000Z',
    });
    expect(res.success).toBe(false);
  });

  it('normalizes whitespace-only description to null in updateTaskSchema', () => {
    const parsed = updateTaskSchema.parse({
      description: '   ',
    });
    expect(parsed.description).toBeNull();
  });

  it('prevents self-dependency in createTaskDependencySchema', () => {
    const selfDep = createTaskDependencySchema.safeParse({
      task_id: TASK_A_ID,
      depends_on_task_id: TASK_A_ID,
    });
    expect(selfDep.success).toBe(false);

    const validDep = createTaskDependencySchema.safeParse({
      task_id: TASK_A_ID,
      depends_on_task_id: TASK_B_ID,
    });
    expect(validDep.success).toBe(true);
  });

  it('validates subtask, checklist, checklist item, and comment schemas', () => {
    expect(
      createSubtaskSchema.safeParse({ parent_task_id: TASK_A_ID, title: 'Render cut' }).success,
    ).toBe(true);
    expect(
      createChecklistSchema.safeParse({ task_id: TASK_A_ID, title: 'QA checks' }).success,
    ).toBe(true);
    expect(
      createChecklistItemSchema.safeParse({ checklist_id: TASK_B_ID, title: 'Audio levels' })
        .success,
    ).toBe(true);
    expect(
      createTaskCommentSchema.safeParse({ task_id: TASK_A_ID, content: 'Ready for review' })
        .success,
    ).toBe(true);
    expect(
      createTaskCommentSchema.safeParse({ task_id: TASK_A_ID, content: '   ' }).success,
    ).toBe(false);
  });

  it('enforces override reason on aiPriorityOverrideSchema while allowing accept without reason', () => {
    const accept = aiPriorityOverrideSchema.safeParse({
      task_id: TASK_A_ID,
      ai_priority_level: 'P0',
      ai_priority_score: 92,
      ai_suggested_priority: 'urgent',
      founder_priority: 'urgent',
      decision: 'accepted',
    });
    expect(accept.success).toBe(true);

    const overrideNoReason = aiPriorityOverrideSchema.safeParse({
      task_id: TASK_A_ID,
      ai_priority_level: 'P0',
      ai_priority_score: 92,
      ai_suggested_priority: 'urgent',
      founder_priority: 'medium',
      decision: 'overridden',
      reason: '  ',
    });
    expect(overrideNoReason.success).toBe(false);

    const overrideWithReason = aiPriorityOverrideSchema.safeParse({
      task_id: TASK_A_ID,
      ai_priority_level: 'P0',
      ai_priority_score: 92,
      ai_suggested_priority: 'urgent',
      founder_priority: 'medium',
      decision: 'overridden',
      reason: '  Client moved call to Friday  ',
    });
    expect(overrideWithReason.success).toBe(true);
    if (overrideWithReason.success) {
      expect(overrideWithReason.data.reason).toBe('Client moved call to Friday');
    }
  });
});

/* ========================================================================== */
/* Timezone Bucketing, Filtering, Unavailability & Enrichment Tests           */
/* ========================================================================== */

// Fixed instant: 2026-11-18 14:30:00 IST (09:00:00 UTC)
const FIXED_NOW = new Date('2026-11-18T09:00:00.000Z');

function makeTask(overrides: Partial<TaskRow> & { id: string; title: string }): TaskRow {
  return {
    organization_id: ORG_ID,
    description: null,
    status: 'todo',
    priority: 'medium',
    task_type: 'general',
    start_at: null,
    due_at: null,
    completed_at: null,
    estimated_minutes: 60,
    sort_order: 0,
    parent_task_id: null,
    created_by: ROHIT_ID,
    updated_by: ROHIT_ID,
    created_at: '2026-11-17T09:00:00.000Z',
    updated_at: '2026-11-17T09:00:00.000Z',
    deleted_at: null,
    ...overrides,
  };
}

describe('task-helpers: Asia/Kolkata bucketing, unavailability, filtering & sorting', () => {
  const boundaries = getOrgDayBoundaries('Asia/Kolkata', FIXED_NOW);

  it('buckets tasks accurately using Asia/Kolkata midnight boundaries', () => {
    expect(boundaries.todayKey).toBe('2026-11-18');
    expect(boundaries.tomorrowKey).toBe('2026-11-19');

    // 2026-11-17 23:30 IST = 2026-11-17T18:00:00Z -> Overdue
    expect(
      getTaskBucket({ status: 'todo', due_at: '2026-11-17T18:00:00.000Z' }, boundaries),
    ).toBe('overdue');

    // 2026-11-18 01:00 IST = 2026-11-17T19:30:00Z -> Today (even though UTC date is Nov 17!)
    expect(
      getTaskBucket({ status: 'todo', due_at: '2026-11-17T19:30:00.000Z' }, boundaries),
    ).toBe('today');

    // 2026-11-19 10:00 IST = 2026-11-19T04:30:00Z -> Upcoming
    expect(
      getTaskBucket({ status: 'todo', due_at: '2026-11-19T04:30:00.000Z' }, boundaries),
    ).toBe('upcoming');

    // Completed task always lands in completed bucket regardless of due date
    expect(
      getTaskBucket({ status: 'completed', due_at: '2026-11-15T10:00:00.000Z' }, boundaries),
    ).toBe('completed');

    // Open task without due_at -> no_date
    expect(getTaskBucket({ status: 'todo', due_at: null }, boundaries)).toBe('no_date');
  });

  it('detects overlapping founder unavailability windows and sums hours', () => {
    const entries: AvailabilityEntryRow[] = [
      {
        id: 'av-1',
        organization_id: ORG_ID,
        user_id: ADARSH_ID,
        status: 'unavailable',
        starts_at: '2026-11-18T10:00:00.000Z',
        ends_at: '2026-11-18T14:00:00.000Z',
        all_day: false,
        reason: 'Client shoot',
        created_at: '2026-11-17T00:00:00.000Z',
        updated_at: '2026-11-17T00:00:00.000Z',
      },
      {
        id: 'av-2',
        organization_id: ORG_ID,
        user_id: ADARSH_ID,
        status: 'available',
        starts_at: '2026-11-18T14:00:00.000Z',
        ends_at: '2026-11-18T18:00:00.000Z',
        all_day: false,
        reason: null,
        created_at: '2026-11-17T00:00:00.000Z',
        updated_at: '2026-11-17T00:00:00.000Z',
      },
    ];

    const adarshResult = computeAssigneeUnavailability(
      [ADARSH_ID],
      entries,
      '2026-11-18T16:00:00.000Z',
      FIXED_NOW,
    );
    expect(adarshResult.entries).toHaveLength(1);
    expect(adarshResult.hours).toBe(4);

    const rohitResult = computeAssigneeUnavailability(
      [ROHIT_ID],
      entries,
      '2026-11-18T16:00:00.000Z',
      FIXED_NOW,
    );
    expect(rohitResult.entries).toHaveLength(0);
    expect(rohitResult.hours).toBe(0);
  });

  it('enriches workspace tasks, computes chip counts, filters, and buckets cleanly', () => {
    const workspace: TasksWorkspaceData = {
      tasks: [
        makeTask({
          id: TASK_A_ID,
          title: 'Send promised sample for BlockEdge',
          status: 'todo',
          priority: 'high',
          task_type: 'sales',
          due_at: '2026-11-18T12:30:00.000Z', // Today 6:00 PM IST
          client_id: CLIENT_ID,
          project_id: PROJECT_ID,
        }),
        makeTask({
          id: TASK_B_ID,
          title: 'Follow up on overdue invoice',
          status: 'in_progress',
          priority: 'urgent',
          task_type: 'finance',
          due_at: '2026-11-17T12:00:00.000Z', // Overdue
        }),
        makeTask({
          id: TASK_C_ID,
          title: 'Plan next week content calendar',
          status: 'todo',
          priority: 'low',
          due_at: '2026-11-20T09:00:00.000Z', // Upcoming
          created_by: ADARSH_ID,
        }),
        makeTask({
          id: TASK_D_ID,
          title: 'Triage new client idea',
          status: 'inbox',
          priority: 'medium',
          due_at: null,
        }),
        makeTask({
          id: TASK_E_ID,
          title: 'Already completed deliverable',
          status: 'completed',
          priority: 'medium',
          completed_at: '2026-11-18T08:00:00.000Z',
        }),
        // Subtask of TASK_A — excluded from top-level chip counts
        makeTask({
          id: SUBTASK_ID,
          parent_task_id: TASK_A_ID,
          title: 'Color grade sample clip',
          status: 'completed',
          completed_at: '2026-11-18T07:00:00.000Z',
        }),
      ],
      assignees: [
        {
          id: 'as-1',
          organization_id: ORG_ID,
          task_id: TASK_A_ID,
          user_id: ROHIT_ID,
          assigned_by: ROHIT_ID,
          assigned_at: '2026-11-17T09:00:00.000Z',
          removed_at: null,
        },
        {
          id: 'as-2',
          organization_id: ORG_ID,
          task_id: TASK_C_ID,
          user_id: ADARSH_ID,
          assigned_by: ADARSH_ID,
          assigned_at: '2026-11-17T09:00:00.000Z',
          removed_at: null,
        },
      ],
      dependencies: [
        {
          id: 'dep-1',
          organization_id: ORG_ID,
          task_id: TASK_C_ID, // TASK_C is blocked by TASK_A
          depends_on_task_id: TASK_A_ID,
          created_at: '2026-11-17T10:00:00.000Z',
        },
      ],
      founders: [
        {
          userId: ROHIT_ID,
          fullName: 'Rohit Bag',
          email: 'rohit@resolvia.in',
          avatarUrl: null,
          role: 'founder',
        },
        {
          userId: ADARSH_ID,
          fullName: 'Adarsh Singh Chauhan',
          email: 'adarsh@resolvia.in',
          avatarUrl: null,
          role: 'founder',
        },
      ],
      clients: [{ id: CLIENT_ID, name: 'BlockEdge', status: 'prospect' }],
      projects: [{ id: PROJECT_ID, name: 'Q4 Crypto Series', clientId: CLIENT_ID, status: 'active' }],
      availability: [],
      supportsExtendedSchema: true,
    };

    const enriched = enrichWorkspaceTasks(workspace, FIXED_NOW);
    const taskA = enriched.find((e) => e.task.id === TASK_A_ID)!;
    const taskC = enriched.find((e) => e.task.id === TASK_C_ID)!;

    expect(taskA.clientName).toBe('BlockEdge');
    expect(taskA.projectName).toBe('Q4 Crypto Series');
    expect(taskA.downstreamDependencyCount).toBe(1);
    expect(taskA.subtaskCount).toBe(1);
    expect(taskA.completedSubtaskCount).toBe(1);
    expect(taskC.blockedByCount).toBe(1);

    const counts = computeTaskChipCounts(enriched, ROHIT_ID, boundaries);
    expect(counts.shared).toBe(4); // A, B, C, D (E is completed; SUBTASK excluded)
    expect(counts.my).toBe(3); // A (assigned Rohit), B & D (unassigned & created by Rohit)
    expect(counts.today).toBe(1); // A
    expect(counts.overdue).toBe(1); // B
    expect(counts.upcoming).toBe(1); // C
    expect(counts.inbox).toBe(1); // D
    expect(counts.completed).toBe(1); // E

    const searchResult = filterAndSortTasks(
      enriched,
      {
        chip: 'shared',
        currentUserId: ROHIT_ID,
        search: 'blockedge',
        statusFilter: 'all',
        priorityFilter: 'all',
        aiLevelFilter: 'all',
        clientFilter: 'all',
        sortMode: 'ai_priority',
      },
      boundaries,
    );
    expect(searchResult.map((r) => r.task.id)).toEqual([TASK_A_ID]);

    const sharedOpen = filterAndSortTasks(
      enriched,
      {
        chip: 'shared',
        currentUserId: ROHIT_ID,
        search: '',
        statusFilter: 'all',
        priorityFilter: 'all',
        aiLevelFilter: 'all',
        clientFilter: 'all',
        sortMode: 'ai_priority',
      },
      boundaries,
    );
    const buckets = groupTasksIntoBuckets(sharedOpen, boundaries, enriched, 'shared');
    expect(buckets.map((b) => b.key)).toEqual([
      'overdue',
      'today',
      'upcoming',
      'no_date',
      'completed',
    ]);
    expect(buckets.find((b) => b.key === 'completed')?.defaultCollapsed).toBe(true);
  });

  it('formats org-local due dates and estimated durations cleanly', () => {
    // 2026-11-18 18:00 IST = 2026-11-18T12:30:00Z
    expect(formatTaskDueLabel('2026-11-18T12:30:00.000Z', boundaries)).toBe('Today, 6:00 PM');
    // 2026-11-19 11:00 IST = 2026-11-19T05:30:00Z
    expect(formatTaskDueLabel('2026-11-19T05:30:00.000Z', boundaries)).toBe('Tomorrow, 11:00 AM');
    expect(formatTaskDueLabel(null, boundaries)).toBeNull();

    expect(formatEstimatedMinutes(45)).toBe('45m');
    expect(formatEstimatedMinutes(120)).toBe('2h');
    expect(formatEstimatedMinutes(150)).toBe('2h 30m');
    expect(formatEstimatedMinutes(null)).toBeNull();
  });
});
