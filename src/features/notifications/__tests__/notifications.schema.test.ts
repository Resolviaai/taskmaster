import { describe, expect, it } from 'vitest';

import { evaluateTaskPriority } from '@/lib/priority-engine';
import {
  buildOverdueEscalationCandidate,
  computeNotificationCounts,
  ESCALATION_DEDUP_WINDOW_MS,
  filterDeduplicatedNotifications,
  filterNotifications,
  formatRelativeTimestamp,
  getNotificationEntityActionLabel,
  getNotificationTypeMeta,
  isNotificationDuplicateWithinWindow,
  makeNotificationDedupKey,
  NOTIFICATION_PREFERENCE_FIELDS,
  resolveNotificationHref,
  sendFounderNudgeSchema,
  updateNotificationPreferencesSchema,
  type ExistingDedupNotification,
} from '@/schemas/notifications.schema';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const ROHIT_ID = '22222222-2222-4222-8222-222222222222';
const ADARSH_ID = '33333333-3333-4333-8333-333333333333';
const TASK_ID = '44444444-4444-4444-8444-444444444444';
const CLIENT_ID = '55555555-5555-4555-8555-555555555555';
const PROJECT_ID = '66666666-6666-4666-8666-666666666666';

describe('sendFounderNudgeSchema', () => {
  it('validates and trims a founder nudge with optional linked entity', () => {
    const parsed = sendFounderNudgeSchema.parse({
      recipient_user_id: ADARSH_ID,
      title: '  Confirm BlockEdge sample cut before 5 PM  ',
      body: '  Client asked for a quick turnaround.  ',
      priority: 'high',
      entity_type: 'task',
      entity_id: TASK_ID,
    });

    expect(parsed).toEqual({
      recipient_user_id: ADARSH_ID,
      title: 'Confirm BlockEdge sample cut before 5 PM',
      body: 'Client asked for a quick turnaround.',
      priority: 'high',
      entity_type: 'task',
      entity_id: TASK_ID,
    });
  });

  it('defaults priority to normal and normalizes empty optional strings to null', () => {
    const parsed = sendFounderNudgeSchema.parse({
      recipient_user_id: ADARSH_ID,
      title: 'Quick check-in on Q4 invoice',
      body: '   ',
      entity_id: '',
    });

    expect(parsed.priority).toBe('normal');
    expect(parsed.body).toBeNull();
    expect(parsed.entity_type).toBeNull();
    expect(parsed.entity_id).toBeNull();
  });

  it('rejects invalid recipient UUID, overly short headline, or entity_id without entity_type', () => {
    expect(
      sendFounderNudgeSchema.safeParse({
        recipient_user_id: 'not-a-uuid',
        title: 'Valid title',
      }).success,
    ).toBe(false);

    expect(
      sendFounderNudgeSchema.safeParse({
        recipient_user_id: ADARSH_ID,
        title: '!',
      }).success,
    ).toBe(false);

    const orphanEntity = sendFounderNudgeSchema.safeParse({
      recipient_user_id: ADARSH_ID,
      title: 'Check this record',
      entity_type: null,
      entity_id: TASK_ID,
    });
    expect(orphanEntity.success).toBe(false);
  });
});

describe('notification_preferences schema & 0004 columns', () => {
  it('covers all 6 boolean preference columns from Migration 0004', () => {
    const keys = NOTIFICATION_PREFERENCE_FIELDS.map((field) => field.key);
    expect(keys).toEqual([
      'task_updates',
      'due_reminders',
      'client_updates',
      'payment_alerts',
      'workflow_alerts',
      'system_alerts',
    ]);
  });

  it('accepts partial boolean updates and rejects empty patches', () => {
    expect(updateNotificationPreferencesSchema.parse({ system_alerts: false })).toEqual({
      system_alerts: false,
    });
    expect(
      updateNotificationPreferencesSchema.parse({
        due_reminders: true,
        payment_alerts: false,
      }),
    ).toEqual({
      due_reminders: true,
      payment_alerts: false,
    });
    expect(updateNotificationPreferencesSchema.safeParse({}).success).toBe(false);
    expect(
      updateNotificationPreferencesSchema.safeParse({ system_alerts: 'yes' }).success,
    ).toBe(false);
  });
});

describe('entity deep-link resolution (resolveNotificationHref)', () => {
  it('resolves exact detail routes for task, client, and project entities', () => {
    expect(resolveNotificationHref('task', TASK_ID)).toBe(`/tasks?task=${TASK_ID}`);
    expect(resolveNotificationHref('task', null)).toBe('/tasks');
    expect(resolveNotificationHref('client', CLIENT_ID)).toBe(`/clients/${CLIENT_ID}`);
    expect(resolveNotificationHref('client', undefined)).toBe('/clients');
    expect(resolveNotificationHref('project', PROJECT_ID)).toBe(`/projects/${PROJECT_ID}`);
    expect(resolveNotificationHref('project', null)).toBe('/projects');
  });

  it('resolves module routes across finance, workflows, inbox, editors, and sharing', () => {
    expect(resolveNotificationHref('finance', null)).toBe('/finance');
    expect(resolveNotificationHref('payment_record', TASK_ID)).toBe('/finance');
    expect(resolveNotificationHref('invoice', TASK_ID)).toBe('/finance');
    expect(resolveNotificationHref('workflow', TASK_ID)).toBe('/workflows');
    expect(resolveNotificationHref('workflow_run', TASK_ID)).toBe(
      `/workflows?tab=runs&run=${TASK_ID}`,
    );
    expect(resolveNotificationHref('workflow_run', null)).toBe('/workflows');
    expect(resolveNotificationHref('workflow_template', TASK_ID)).toBe(
      `/workflows?tab=templates&template=${TASK_ID}`,
    );
    expect(resolveNotificationHref('workflow_template', null)).toBe('/workflows');
    expect(resolveNotificationHref('inbox', TASK_ID)).toBe('/inbox');
    expect(resolveNotificationHref('editor_payable', TASK_ID)).toBe('/editors');
    expect(resolveNotificationHref('client_shared_item', TASK_ID)).toBe('/client-sharing');
    expect(resolveNotificationHref('money_goal', TASK_ID)).toBe('/money-goals');
    expect(resolveNotificationHref('knowledge_document', TASK_ID)).toBe(`/knowledge/${TASK_ID}`);
    expect(resolveNotificationHref('knowledge_document', null)).toBe('/knowledge');
    expect(resolveNotificationHref('availability', null)).toBe('/availability');
  });

  it('rejects non-UUID entity_ids safely without path injection and returns null for unknown types', () => {
    expect(resolveNotificationHref('client', '../../settings')).toBe('/clients');
    expect(resolveNotificationHref('task', 'javascript:alert(1)')).toBe('/tasks');
    expect(resolveNotificationHref(null, TASK_ID)).toBeNull();
    expect(resolveNotificationHref('unknown_widget', TASK_ID)).toBeNull();
  });

  it('returns clear action labels for entity buttons', () => {
    expect(getNotificationEntityActionLabel('task')).toBe('Open task');
    expect(getNotificationEntityActionLabel('client')).toBe('Open client');
    expect(getNotificationEntityActionLabel('project')).toBe('Open project');
    expect(getNotificationEntityActionLabel('payment')).toBe('Open finance');
    expect(getNotificationEntityActionLabel('workflow_run')).toBe('Open workflows');
  });
});

describe('notification type metadata', () => {
  it('maps core notification types to semantic tinted icon tiles', () => {
    expect(getNotificationTypeMeta('task_assigned')).toMatchObject({
      tint: 'teal',
      iconKey: 'task_assigned',
    });
    expect(getNotificationTypeMeta('task_due')).toMatchObject({
      tint: 'amber',
      iconKey: 'task_due',
    });
    expect(getNotificationTypeMeta('task_escalated')).toMatchObject({
      tint: 'red',
      iconKey: 'task_escalated',
    });
    expect(getNotificationTypeMeta('nudge')).toMatchObject({
      tint: 'green',
      iconKey: 'nudge',
    });
    expect(getNotificationTypeMeta('finance')).toMatchObject({
      tint: 'green',
      iconKey: 'finance',
    });
    expect(getNotificationTypeMeta('system')).toMatchObject({
      tint: 'neutral',
      iconKey: 'system',
    });
    expect(getNotificationTypeMeta('custom_alert').tint).toBe('neutral');
  });
});

describe('24-hour escalation deduplication logic (NF-02)', () => {
  const NOW = new Date('2026-11-18T12:00:00.000Z');

  it('produces stable composite keys per (recipient_user_id, entity_id, type)', () => {
    expect(makeNotificationDedupKey(ROHIT_ID, TASK_ID, 'task_escalated')).toBe(
      `${ROHIT_ID}::${TASK_ID}::task_escalated`,
    );
    expect(makeNotificationDedupKey(ROHIT_ID, TASK_ID, 'TASK_ESCALATED')).toBe(
      `${ROHIT_ID}::${TASK_ID}::task_escalated`,
    );
  });

  it('detects duplicates within the 24-hour window and allows re-alerting after 24 hours', () => {
    const existingWithin24h: ExistingDedupNotification[] = [
      {
        recipient_user_id: ROHIT_ID,
        entity_id: TASK_ID,
        type: 'task_due',
        created_at: new Date(NOW.getTime() - 23 * 3_600_000).toISOString(),
      },
    ];

    expect(
      isNotificationDuplicateWithinWindow(
        existingWithin24h,
        { recipient_user_id: ROHIT_ID, entity_id: TASK_ID, type: 'task_due' },
        NOW.getTime(),
        ESCALATION_DEDUP_WINDOW_MS,
      ),
    ).toBe(true);

    // Different type on same task is NOT blocked
    expect(
      isNotificationDuplicateWithinWindow(
        existingWithin24h,
        { recipient_user_id: ROHIT_ID, entity_id: TASK_ID, type: 'task_escalated' },
        NOW.getTime(),
      ),
    ).toBe(false);

    // Different recipient is NOT blocked
    expect(
      isNotificationDuplicateWithinWindow(
        existingWithin24h,
        { recipient_user_id: ADARSH_ID, entity_id: TASK_ID, type: 'task_due' },
        NOW.getTime(),
      ),
    ).toBe(false);

    // Older than 24 hours is allowed to surface again
    const existingOlderThan24h: ExistingDedupNotification[] = [
      {
        recipient_user_id: ROHIT_ID,
        entity_id: TASK_ID,
        type: 'task_due',
        created_at: new Date(NOW.getTime() - 24 * 3_600_000 - 60_000).toISOString(),
      },
    ];

    expect(
      isNotificationDuplicateWithinWindow(
        existingOlderThan24h,
        { recipient_user_id: ROHIT_ID, entity_id: TASK_ID, type: 'task_due' },
        NOW.getTime(),
      ),
    ).toBe(false);
  });

  it('deduplicates against both existing recent notifications and intra-batch duplicates', () => {
    const existing: ExistingDedupNotification[] = [
      {
        recipient_user_id: ROHIT_ID,
        entity_id: TASK_ID,
        type: 'task_due',
        created_at: new Date(NOW.getTime() - 2 * 3_600_000).toISOString(),
      },
    ];

    const secondTaskId = '77777777-7777-4777-8777-777777777777';
    const candidates = [
      { recipient_user_id: ROHIT_ID, entity_id: TASK_ID, type: 'task_due' }, // blocked by existing
      { recipient_user_id: ROHIT_ID, entity_id: secondTaskId, type: 'task_escalated' }, // kept
      { recipient_user_id: ROHIT_ID, entity_id: secondTaskId, type: 'task_escalated' }, // intra-batch dup
    ];

    const result = filterDeduplicatedNotifications(candidates, existing, NOW);
    expect(result.toInsert).toHaveLength(1);
    expect(result.toInsert[0]?.entity_id).toBe(secondTaskId);
    expect(result.skippedCount).toBe(2);
  });
});

describe('buildOverdueEscalationCandidate + evaluateTaskPriority integration', () => {
  const NOW = new Date('2026-11-18T12:00:00.000Z');

  it('surfaces an overdue task as task_due with urgent/high priority', () => {
    const evaluation = evaluateTaskPriority({
      title: 'Send BlockEdge crypto edit sample',
      status: 'todo',
      currentPriority: 'high',
      taskType: 'client_delivery',
      hasClient: true,
      dueAt: '2026-11-18T08:00:00.000Z',
      createdAt: '2026-11-17T08:00:00.000Z',
      estimatedMinutes: 120,
      now: NOW,
    });

    const draft = buildOverdueEscalationCandidate({
      organizationId: ORG_ID,
      recipientUserId: ROHIT_ID,
      task: {
        id: TASK_ID,
        title: 'Send BlockEdge crypto edit sample',
        status: 'todo',
        priority: 'high',
        due_at: '2026-11-18T08:00:00.000Z',
      },
      evaluation,
    });

    expect(draft).not.toBeNull();
    expect(draft?.type).toBe('task_due');
    expect(draft?.entity_type).toBe('task');
    expect(draft?.entity_id).toBe(TASK_ID);
    expect(draft?.title).toContain('Overdue:');
    expect(['high', 'urgent']).toContain(draft?.priority);
  });

  it('surfaces an escalated pre-deadline commitment as task_escalated', () => {
    const evaluation = evaluateTaskPriority({
      title: 'Deliver promised client sample reel',
      status: 'todo',
      currentPriority: 'urgent',
      taskType: 'client_delivery',
      hasClient: true,
      isPromisedCommitment: true,
      blockingType: 'delivery',
      dueAt: '2026-11-18T14:00:00.000Z', // 2h left, 180m work -> past latest safe start
      createdAt: '2026-11-17T12:00:00.000Z',
      estimatedMinutes: 180,
      now: NOW,
    });

    const draft = buildOverdueEscalationCandidate({
      organizationId: ORG_ID,
      recipientUserId: ROHIT_ID,
      task: {
        id: TASK_ID,
        title: 'Deliver promised client sample reel',
        status: 'todo',
        priority: 'urgent',
        due_at: '2026-11-18T14:00:00.000Z',
      },
      evaluation,
    });

    expect(evaluation.escalationState).toBe('escalated');
    expect(draft).not.toBeNull();
    expect(draft?.type).toBe('task_escalated');
    expect(draft?.title).toContain('Escalated');
    expect(draft?.priority).toBe('urgent');
  });

  it('returns null for on-track tasks and completed/cancelled tasks', () => {
    const onTrackEval = evaluateTaskPriority({
      title: 'Organize internal reference folder',
      status: 'todo',
      currentPriority: 'low',
      taskType: 'admin',
      dueAt: '2026-11-28T12:00:00.000Z',
      createdAt: '2026-11-18T11:00:00.000Z',
      estimatedMinutes: 30,
      now: NOW,
    });

    expect(
      buildOverdueEscalationCandidate({
        organizationId: ORG_ID,
        recipientUserId: ROHIT_ID,
        task: {
          id: TASK_ID,
          title: 'Organize internal reference folder',
          status: 'todo',
          priority: 'low',
          due_at: '2026-11-28T12:00:00.000Z',
        },
        evaluation: onTrackEval,
      }),
    ).toBeNull();

    const completedOverdueEval = evaluateTaskPriority({
      title: 'Already finished client deck',
      status: 'completed',
      currentPriority: 'urgent',
      dueAt: '2026-11-17T12:00:00.000Z',
      now: NOW,
    });

    expect(
      buildOverdueEscalationCandidate({
        organizationId: ORG_ID,
        recipientUserId: ROHIT_ID,
        task: {
          id: TASK_ID,
          title: 'Already finished client deck',
          status: 'completed',
          priority: 'urgent',
          due_at: '2026-11-17T12:00:00.000Z',
        },
        evaluation: completedOverdueEval,
      }),
    ).toBeNull();
  });
});

describe('feed filtering, counts, and relative timestamps', () => {
  const sample = [
    { id: '1', read_at: null, priority: 'urgent' },
    { id: '2', read_at: null, priority: 'normal' },
    { id: '3', read_at: '2026-11-18T10:00:00.000Z', priority: 'high' },
    { id: '4', read_at: '2026-11-18T09:00:00.000Z', priority: 'low' },
  ];

  it('computes inline filter chip counts and filters accurately', () => {
    expect(computeNotificationCounts(sample)).toEqual({
      unread: 2,
      all: 4,
      urgent_high: 2,
    });

    expect(filterNotifications(sample, 'unread').map((n) => n.id)).toEqual(['1', '2']);
    expect(filterNotifications(sample, 'all').map((n) => n.id)).toEqual(['1', '2', '3', '4']);
    expect(filterNotifications(sample, 'urgent_high').map((n) => n.id)).toEqual(['1', '3']);
  });

  it('formats relative timestamps concisely', () => {
    const now = new Date('2026-11-18T12:00:00.000Z');
    expect(formatRelativeTimestamp('2026-11-18T11:59:30.000Z', now)).toBe('Just now');
    expect(formatRelativeTimestamp('2026-11-18T11:45:00.000Z', now)).toBe('15m ago');
    expect(formatRelativeTimestamp('2026-11-18T09:00:00.000Z', now)).toBe('3h ago');
    expect(formatRelativeTimestamp('2026-11-17T10:00:00.000Z', now)).toBe('Yesterday');
    expect(formatRelativeTimestamp('2026-11-15T10:00:00.000Z', now)).toBe('3d ago');
  });
});
