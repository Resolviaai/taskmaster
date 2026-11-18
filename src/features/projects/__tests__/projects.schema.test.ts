import { describe, expect, it } from 'vitest';

import {
  advanceDeliverableStatusSchema,
  assignProjectMembersSchema,
  calculateDeliverableProgress,
  changeProjectStatusSchema,
  createDeliverableSchema,
  createMilestoneSchema,
  createProjectSchema,
  createProjectUpdateSchema,
  extractStorageFileName,
  getNextDeliverableStatus,
  isDateOverdue,
  updateDeliverableSchema,
  updateMilestoneSchema,
  updateProjectSchema,
} from '@/schemas/projects.schema';

const CLIENT_UUID = '11111111-1111-4111-8111-111111111111';
const FOUNDER_A_UUID = '22222222-2222-4222-8222-222222222222';
const FOUNDER_B_UUID = '33333333-3333-4333-8333-333333333333';

describe('createProjectSchema & updateProjectSchema', () => {
  it('accepts minimal valid input with defaults and normalizes empty strings to null', () => {
    const parsed = createProjectSchema.parse({
      name: '  BlockEdge YouTube Retainer  ',
      description: '   ',
      client_id: '',
      start_date: '',
      due_date: '',
    });

    expect(parsed).toEqual({
      name: 'BlockEdge YouTube Retainer',
      description: null,
      client_id: null,
      status: 'active',
      priority: 'medium',
      start_date: null,
      due_date: null,
      member_user_ids: [],
    });
  });

  it('accepts all valid statuses, priorities, dates, and deduplicates member_user_ids', () => {
    const parsed = createProjectSchema.parse({
      name: 'WealthScript Documentary',
      description: '12-episode monthly series',
      client_id: CLIENT_UUID,
      status: 'planning',
      priority: 'urgent',
      start_date: '2026-11-18',
      due_date: '2026-12-31',
      member_user_ids: [FOUNDER_A_UUID, FOUNDER_B_UUID, FOUNDER_A_UUID],
    });

    expect(parsed.status).toBe('planning');
    expect(parsed.priority).toBe('urgent');
    expect(parsed.member_user_ids).toEqual([FOUNDER_A_UUID, FOUNDER_B_UUID]);
  });

  it('allows single-day projects where due_date equals start_date', () => {
    const result = createProjectSchema.safeParse({
      name: 'Urgent Sample Cut',
      start_date: '2026-11-18',
      due_date: '2026-11-18',
    });
    expect(result.success).toBe(true);
  });

  it('rejects blank names, invalid statuses/priorities, invalid dates, and due_date < start_date', () => {
    expect(createProjectSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(
      createProjectSchema.safeParse({ name: 'Test', status: 'archived' }).success,
    ).toBe(false);
    expect(
      createProjectSchema.safeParse({ name: 'Test', priority: 'P0' }).success,
    ).toBe(false);
    expect(
      createProjectSchema.safeParse({ name: 'Test', client_id: 'not-a-uuid' }).success,
    ).toBe(false);
    expect(
      createProjectSchema.safeParse({ name: 'Test', due_date: '2026-02-30' }).success,
    ).toBe(false);

    const badRange = createProjectSchema.safeParse({
      name: 'Inverted Dates',
      start_date: '2026-12-10',
      due_date: '2026-12-01',
    });
    expect(badRange.success).toBe(false);
    if (!badRange.success) {
      expect(badRange.error.issues[0]?.path).toEqual(['due_date']);
    }
  });

  it('validates partial updates and status transitions', () => {
    const partial = updateProjectSchema.parse({
      status: 'on_hold',
      priority: 'high',
    });
    expect(partial.status).toBe('on_hold');
    expect(partial.priority).toBe('high');

    expect(changeProjectStatusSchema.parse({ status: 'completed' }).status).toBe('completed');
    expect(changeProjectStatusSchema.safeParse({ status: 'deleted' }).success).toBe(false);
  });
});

describe('milestone schemas', () => {
  it('validates milestone creation with default pending status', () => {
    const parsed = createMilestoneSchema.parse({
      title: '  Script lock  ',
      description: '',
      due_date: '2026-11-25',
    });

    expect(parsed).toEqual({
      title: 'Script lock',
      description: null,
      due_date: '2026-11-25',
      status: 'pending',
    });
  });

  it('rejects invalid milestone statuses and blank titles', () => {
    expect(createMilestoneSchema.safeParse({ title: '' }).success).toBe(false);
    expect(
      createMilestoneSchema.safeParse({ title: 'Cut 1', status: 'delivered' }).success,
    ).toBe(false);
    expect(
      updateMilestoneSchema.safeParse({ status: 'completed' }).success,
    ).toBe(true);
  });
});

describe('deliverable schemas', () => {
  it('accepts all five deliverable pipeline statuses and optional ISO due_at', () => {
    for (const status of ['pending', 'in_progress', 'review', 'approved', 'delivered'] as const) {
      const result = createDeliverableSchema.safeParse({
        title: `Video (${status})`,
        status,
        due_at: '2026-11-22T18:00:00.000Z',
      });
      expect(result.success).toBe(true);
    }
  });

  it('rejects invalid deliverable statuses and malformed due_at timestamps', () => {
    expect(createDeliverableSchema.safeParse({ title: '  ' }).success).toBe(false);
    expect(
      createDeliverableSchema.safeParse({ title: 'Cut', status: 'done' }).success,
    ).toBe(false);
    expect(
      createDeliverableSchema.safeParse({ title: 'Cut', due_at: 'not-a-date' }).success,
    ).toBe(false);
    expect(advanceDeliverableStatusSchema.safeParse({ status: 'delivered' }).success).toBe(true);
    expect(updateDeliverableSchema.safeParse({ title: 'Updated cut', status: 'review' }).success).toBe(true);
  });
});

describe('project update & member assignment schemas', () => {
  it('validates narrative updates and rejects empty or oversized text', () => {
    expect(createProjectUpdateSchema.parse({ content: '  Sent v2 cut to client.  ' }).content).toBe(
      'Sent v2 cut to client.',
    );
    expect(createProjectUpdateSchema.safeParse({ content: '   ' }).success).toBe(false);
    expect(createProjectUpdateSchema.safeParse({ content: 'x'.repeat(5001) }).success).toBe(false);
  });

  it('deduplicates founder member UUIDs and rejects non-UUIDs', () => {
    const res = assignProjectMembersSchema.parse({
      user_ids: [FOUNDER_A_UUID, FOUNDER_A_UUID, FOUNDER_B_UUID],
    });
    expect(res.user_ids).toEqual([FOUNDER_A_UUID, FOUNDER_B_UUID]);
    expect(assignProjectMembersSchema.safeParse({ user_ids: ['abc'] }).success).toBe(false);
  });
});

describe('calculateDeliverableProgress', () => {
  it('returns 0% safely when there are zero deliverables (no divide-by-zero)', () => {
    expect(calculateDeliverableProgress([])).toEqual({
      delivered: 0,
      total: 0,
      percentage: 0,
    });
  });

  it('computes rounded integer percentage accurately for partial and complete sets', () => {
    // 8 / 12 -> 66.666... -> 67%
    const eightOfTwelve = [
      ...Array.from({ length: 8 }, () => ({ status: 'delivered' })),
      { status: 'approved' },
      { status: 'review' },
      { status: 'in_progress' },
      { status: 'pending' },
    ];
    expect(calculateDeliverableProgress(eightOfTwelve)).toEqual({
      delivered: 8,
      total: 12,
      percentage: 67,
    });

    // 3 / 4 -> 75%
    expect(
      calculateDeliverableProgress([
        { status: 'delivered' },
        { status: 'delivered' },
        { status: 'delivered' },
        { status: 'approved' },
      ]),
    ).toEqual({ delivered: 3, total: 4, percentage: 75 });

    // 4 / 4 -> 100%
    expect(
      calculateDeliverableProgress([
        { status: 'delivered' },
        { status: 'delivered' },
        { status: 'delivered' },
        { status: 'delivered' },
      ]),
    ).toEqual({ delivered: 4, total: 4, percentage: 100 });
  });

  it('treats null or non-delivered pipeline stages as not delivered', () => {
    expect(
      calculateDeliverableProgress([
        { status: null },
        { status: 'pending' },
        { status: 'in_progress' },
        { status: 'review' },
        { status: 'approved' },
      ]),
    ).toEqual({ delivered: 0, total: 5, percentage: 0 });
  });
});

describe('pipeline, overdue, and storage helpers', () => {
  it('walks the deliverable pipeline in exact order and returns null at delivered', () => {
    expect(getNextDeliverableStatus('pending')).toBe('in_progress');
    expect(getNextDeliverableStatus('in_progress')).toBe('review');
    expect(getNextDeliverableStatus('review')).toBe('approved');
    expect(getNextDeliverableStatus('approved')).toBe('delivered');
    expect(getNextDeliverableStatus('delivered')).toBeNull();
    expect(getNextDeliverableStatus(null)).toBe('in_progress');
  });

  it('flags overdue dates only for open projects/items relative to org todayKey', () => {
    expect(isDateOverdue('2026-11-17', 'active', '2026-11-18')).toBe(true);
    expect(isDateOverdue('2026-11-18', 'active', '2026-11-18')).toBe(false);
    expect(isDateOverdue('2026-11-20', 'planning', '2026-11-18')).toBe(false);
    expect(isDateOverdue('2026-11-10', 'completed', '2026-11-18')).toBe(false);
    expect(isDateOverdue('2026-11-10', 'cancelled', '2026-11-18')).toBe(false);
    expect(isDateOverdue('2026-11-10', 'delivered', '2026-11-18')).toBe(false);
    expect(isDateOverdue(null, 'active', '2026-11-18')).toBe(false);
  });

  it('extracts human-readable filename from org-scoped deliverable storage path', () => {
    const path = `${CLIENT_UUID}/deliverables/${FOUNDER_A_UUID}/a1b2c3d4-e5f6-4789-abcd-1234567890ab-final-cut-v2.pdf`;
    expect(extractStorageFileName(path)).toBe('final-cut-v2.pdf');
    expect(extractStorageFileName(null)).toBe('');
  });
});
