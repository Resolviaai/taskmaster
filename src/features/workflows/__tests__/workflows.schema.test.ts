import { describe, expect, it } from 'vitest';

import {
  canPublishTemplateVersion,
  calculateRunProgress,
  createTemplateVersionSchema,
  createWorkflowStageSchema,
  createWorkflowStageTaskSchema,
  createWorkflowTemplateSchema,
  deriveStageStatusFromTasks,
  formatWorkflowEventLabel,
  startWorkflowRunSchema,
  updateWorkflowRunStageStatusSchema,
  updateWorkflowRunStatusSchema,
  updateWorkflowRunTaskSchema,
  updateWorkflowTemplateSchema,
} from '@/schemas/workflows.schema';

const TEMPLATE_UUID = '11111111-1111-4111-8111-111111111111';
const VERSION_UUID = '22222222-2222-4222-8222-222222222222';
const FOUNDER_UUID = '33333333-3333-4333-8333-333333333333';

describe('workflow template schemas', () => {
  it('validates template creation with draft default and normalizes empty strings to null', () => {
    const parsed = createWorkflowTemplateSchema.parse({
      name: '  Client Onboarding  ',
      description: '   ',
      category: '',
    });

    expect(parsed).toEqual({
      name: 'Client Onboarding',
      description: null,
      category: null,
      status: 'draft',
    });
  });

  it('rejects empty template names and invalid template statuses', () => {
    expect(createWorkflowTemplateSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(
      createWorkflowTemplateSchema.safeParse({ name: 'SOP', status: 'published' }).success,
    ).toBe(false);
    expect(updateWorkflowTemplateSchema.parse({ status: 'archived' }).status).toBe('archived');
  });

  it('validates template versions, stages, and stage tasks', () => {
    expect(
      createTemplateVersionSchema.parse({
        description: 'Added QA checklist',
        clone_from_version_id: VERSION_UUID,
      }),
    ).toEqual({
      description: 'Added QA checklist',
      clone_from_version_id: VERSION_UUID,
    });
    expect(
      createTemplateVersionSchema.safeParse({ clone_from_version_id: 'not-a-uuid' }).success,
    ).toBe(false);

    expect(createWorkflowStageSchema.parse({ name: 'Discovery' })).toEqual({
      name: 'Discovery',
      description: undefined,
      sort_order: 0,
    });
    expect(createWorkflowStageSchema.safeParse({ name: 'Discovery', sort_order: -1 }).success).toBe(
      false,
    );

    const task = createWorkflowStageTaskSchema.parse({
      title: 'Send kickoff form',
      default_priority: 'high',
    });
    expect(task.default_priority).toBe('high');
    expect(
      createWorkflowStageTaskSchema.safeParse({ title: 'X', default_priority: 'P0' }).success,
    ).toBe(false);
  });
});

describe('workflow run schemas', () => {
  it('validates startWorkflowRunSchema with template + published version UUIDs', () => {
    const parsed = startWorkflowRunSchema.parse({
      template_id: TEMPLATE_UUID,
      template_version_id: VERSION_UUID,
      name: '  Onboarding — BlockEdge  ',
      description: '',
    });

    expect(parsed).toEqual({
      template_id: TEMPLATE_UUID,
      template_version_id: VERSION_UUID,
      name: 'Onboarding — BlockEdge',
      description: null,
    });

    expect(
      startWorkflowRunSchema.safeParse({
        template_id: 'bad',
        template_version_id: VERSION_UUID,
        name: 'Run 1',
      }).success,
    ).toBe(false);
  });

  it('validates run status, stage status, and run task updates', () => {
    expect(updateWorkflowRunStatusSchema.parse({ status: 'paused' }).status).toBe('paused');
    expect(updateWorkflowRunStatusSchema.safeParse({ status: 'running' }).success).toBe(false);

    expect(updateWorkflowRunStageStatusSchema.parse({ status: 'blocked' }).status).toBe('blocked');
    expect(updateWorkflowRunStageStatusSchema.safeParse({ status: 'done' }).success).toBe(false);

    const taskPatch = updateWorkflowRunTaskSchema.parse({
      status: 'completed',
      assigned_to: FOUNDER_UUID,
      due_date: '2026-11-25T12:00:00.000Z',
    });
    expect(taskPatch.status).toBe('completed');
    expect(taskPatch.assigned_to).toBe(FOUNDER_UUID);

    expect(
      updateWorkflowRunTaskSchema.parse({ assigned_to: '', due_date: '' }),
    ).toEqual({ assigned_to: null, due_date: null });

    expect(updateWorkflowRunTaskSchema.safeParse({ due_date: 'not-a-date' }).success).toBe(false);
  });
});

describe('calculateRunProgress', () => {
  it('handles empty task lists without divide-by-zero', () => {
    expect(calculateRunProgress([])).toEqual({
      completed: 0,
      skipped: 0,
      resolved: 0,
      inProgress: 0,
      blocked: 0,
      total: 0,
      percentage: 0,
    });
  });

  it('counts completed and skipped tasks toward resolved progress and tracks blocked/inProgress', () => {
    const progress = calculateRunProgress([
      { status: 'completed' },
      { status: 'completed' },
      { status: 'skipped' },
      { status: 'in_progress' },
      { status: 'blocked' },
      { status: 'pending' },
    ]);

    expect(progress).toEqual({
      completed: 2,
      skipped: 1,
      resolved: 3,
      inProgress: 1,
      blocked: 1,
      total: 6,
      percentage: 50,
    });
  });

  it('returns 100% when every task is completed or skipped', () => {
    expect(
      calculateRunProgress([{ status: 'completed' }, { status: 'skipped' }]).percentage,
    ).toBe(100);
  });
});

describe('deriveStageStatusFromTasks', () => {
  it('derives accurate stage statuses across all execution states', () => {
    expect(deriveStageStatusFromTasks([])).toBe('pending');
    expect(deriveStageStatusFromTasks([{ status: 'pending' }, { status: 'pending' }])).toBe(
      'pending',
    );
    expect(deriveStageStatusFromTasks([{ status: 'pending' }, { status: 'in_progress' }])).toBe(
      'in_progress',
    );
    expect(deriveStageStatusFromTasks([{ status: 'completed' }, { status: 'pending' }])).toBe(
      'in_progress',
    );
    expect(deriveStageStatusFromTasks([{ status: 'blocked' }, { status: 'pending' }])).toBe(
      'blocked',
    );
    expect(deriveStageStatusFromTasks([{ status: 'blocked' }, { status: 'in_progress' }])).toBe(
      'in_progress',
    );
    expect(deriveStageStatusFromTasks([{ status: 'skipped' }, { status: 'skipped' }])).toBe(
      'skipped',
    );
    expect(deriveStageStatusFromTasks([{ status: 'completed' }, { status: 'skipped' }])).toBe(
      'completed',
    );
  });
});

describe('canPublishTemplateVersion & formatWorkflowEventLabel', () => {
  it('blocks publishing empty templates and allows versions with >=1 stage and >=1 task', () => {
    expect(canPublishTemplateVersion(0, 0).ok).toBe(false);
    expect(canPublishTemplateVersion(2, 0).ok).toBe(false);
    expect(canPublishTemplateVersion(1, 3)).toEqual({ ok: true });
  });

  it('formats known and fallback workflow event types cleanly', () => {
    expect(formatWorkflowEventLabel('run_started')).toBe('Run started');
    expect(formatWorkflowEventLabel('task_completed')).toBe('Task completed');
    expect(formatWorkflowEventLabel('custom_step_event')).toBe('Custom Step Event');
  });
});
