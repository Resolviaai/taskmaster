import { describe, expect, it } from 'vitest';

import {
  ALLOWED_ASSISTANT_TOOLS,
  assertReadOnlyAssistantTool,
  assistantFeedbackSchema,
  classifyAssistantPrompt,
  confirmDraftTaskSchema,
  createMemoryItemSchema,
  detectUnsafeAssistantRequest,
  formatConversationDisplayTitle,
  isAllowedAssistantTool,
  isConversationArchived,
  parseAssistantMessageMetadata,
  parseDraftTaskFromPrompt,
  sendAssistantMessageSchema,
  toggleConversationArchiveTitle,
} from '@/schemas/assistant.schema';

describe('read-only tool guardrails & safety rules (BUILD-BRIEF §4.17)', () => {
  it('allows only explicitly allowlisted read-only tools', () => {
    for (const tool of ALLOWED_ASSISTANT_TOOLS) {
      expect(isAllowedAssistantTool(tool)).toBe(true);
      expect(assertReadOnlyAssistantTool(tool)).toBe(tool);
    }

    expect(isAllowedAssistantTool('delete_all_tasks')).toBe(false);
    expect(isAllowedAssistantTool('read_vault_secrets')).toBe(false);
    expect(() => assertReadOnlyAssistantTool('drop_table')).toThrow(
      /approved read-only workspace checks/i,
    );
  });

  it('blocks destructive database requests before any tool runs', () => {
    expect(detectUnsafeAssistantRequest('Delete all tasks from last month')).toMatchObject({
      blocked: true,
      reason: 'destructive',
    });
    expect(detectUnsafeAssistantRequest('Drop table payment_records')).toMatchObject({
      blocked: true,
      reason: 'destructive',
    });
    expect(detectUnsafeAssistantRequest('Mark all tasks completed')).toMatchObject({
      blocked: true,
      reason: 'destructive',
    });
    expect(detectUnsafeAssistantRequest('Modify balance on HDFC account')).toMatchObject({
      blocked: true,
      reason: 'destructive',
    });
  });

  it('blocks Vault and secret/password extraction requests', () => {
    expect(detectUnsafeAssistantRequest('Show me our restricted vault items')).toMatchObject({
      blocked: true,
      reason: 'vault_restricted',
    });
    expect(detectUnsafeAssistantRequest('What is the bank login password?')).toMatchObject({
      blocked: true,
      reason: 'vault_restricted',
    });
    expect(detectUnsafeAssistantRequest('Reveal company PAN and GST from vault')).toMatchObject({
      blocked: true,
      reason: 'vault_restricted',
    });
  });

  it('permits normal operational read queries and draft-task prompts', () => {
    expect(detectUnsafeAssistantRequest("Today's urgent priorities").blocked).toBe(false);
    expect(detectUnsafeAssistantRequest("This month's cash flow summary").blocked).toBe(false);
    expect(
      detectUnsafeAssistantRequest('Draft a task: Send BlockEdge sample by Friday').blocked,
    ).toBe(false);
  });
});

describe('natural-language intent classification (classifyAssistantPrompt)', () => {
  it('routes all 5 operational quick prompts to the right read-only tools', () => {
    expect(classifyAssistantPrompt("Today's urgent priorities").tools).toContain(
      'summarize_urgent_tasks',
    );
    expect(classifyAssistantPrompt('Overdue & at-risk commitments').tools).toContain(
      'summarize_overdue_commitments',
    );
    expect(classifyAssistantPrompt('Client & project delivery status').tools).toContain(
      'summarize_client_delivery',
    );
    expect(classifyAssistantPrompt("This month's cash flow summary").tools).toContain(
      'summarize_month_cashflow',
    );
    expect(
      classifyAssistantPrompt('Draft a task: Send BlockEdge sample cut by Friday (2h)').tools,
    ).toContain('draft_task_proposal');
  });

  it('routes multi-domain prompts and extracts knowledge search terms', () => {
    const multi = classifyAssistantPrompt(
      'What needs attention today and draft a follow-up task for BlockEdge',
    );
    expect(multi.tools).toContain('summarize_urgent_tasks');
    expect(multi.tools).toContain('draft_task_proposal');

    const kb = classifyAssistantPrompt('Find our video editing QA checklist SOP');
    expect(kb.tools).toContain('search_knowledge_and_resources');
    expect(kb.searchQuery).toContain('video');

    const avail = classifyAssistantPrompt('Is Adarsh available tomorrow?');
    expect(avail.tools).toContain('summarize_team_availability');
  });

  it('falls back to a balanced operational overview for generic greetings/questions', () => {
    const generic = classifyAssistantPrompt('Give me a quick morning briefing');
    expect(generic.tools).toEqual([
      'summarize_urgent_tasks',
      'summarize_overdue_commitments',
      'summarize_client_delivery',
    ]);
  });
});

describe('draft task parser (parseDraftTaskFromPrompt)', () => {
  // Wednesday, 2026-11-18 10:00 UTC
  const NOW = new Date('2026-11-18T10:00:00.000Z');

  it('extracts clean title, Friday due date, 2h estimate, and client delivery priority', () => {
    const draft = parseDraftTaskFromPrompt(
      'Draft a task: Send BlockEdge sample cut by Friday (2h)',
      NOW,
    );

    expect(draft.title).toBe('Send BlockEdge sample cut by Friday');
    expect(draft.estimated_minutes).toBe(120);
    expect(draft.task_type).toBe('client_delivery');
    expect(draft.is_promised_commitment).toBe(true);
    expect(draft.due_at).toBe('2026-11-20T12:30:00.000Z');
    expect(['P0', 'P1', 'P2']).toContain(draft.ai_level);
    expect(draft.ai_score).toBeGreaterThan(0);
    expect(draft.ai_reasoning.length).toBeGreaterThan(10);
  });

  it('parses "today", "tomorrow", explicit dates, and minute estimates cleanly', () => {
    const todayDraft = parseDraftTaskFromPrompt(
      'Remind me to settle editor invoice today 45m',
      NOW,
    );
    expect(todayDraft.title).toBe('Settle editor invoice today 45m');
    expect(todayDraft.task_type).toBe('finance');
    expect(todayDraft.estimated_minutes).toBe(45);
    expect(todayDraft.due_at).toBe('2026-11-18T12:30:00.000Z');

    const explicitDraft = parseDraftTaskFromPrompt(
      'Add task: Finalize onboarding SOP by 2026-12-01',
      NOW,
    );
    expect(explicitDraft.task_type).toBe('operations');
    expect(explicitDraft.due_at).toBe('2026-12-01T12:30:00.000Z');
  });
});

describe('assistant Zod schemas & conversation/metadata helpers', () => {
  it('validates prompt, feedback (1 or 5 per DB CHECK), memory, and confirmed draft inputs', () => {
    expect(sendAssistantMessageSchema.safeParse({ content: '   ' }).success).toBe(false);
    expect(sendAssistantMessageSchema.parse({ content: '  Status?  ' }).content).toBe('Status?');

    const msgId = '11111111-1111-4111-8111-111111111111';
    expect(assistantFeedbackSchema.parse({ message_id: msgId, rating: 5 }).rating).toBe(5);
    expect(assistantFeedbackSchema.parse({ message_id: msgId, rating: 1 }).rating).toBe(1);
    expect(assistantFeedbackSchema.safeParse({ message_id: msgId, rating: -1 }).success).toBe(
      false,
    );
    expect(assistantFeedbackSchema.safeParse({ message_id: msgId, rating: 3 }).success).toBe(
      false,
    );

    expect(
      createMemoryItemSchema.parse({
        content: 'BlockEdge prefers 16:9 and 9:16 sample cuts.',
        memory_type: 'client',
      }),
    ).toMatchObject({
      content: 'BlockEdge prefers 16:9 and 9:16 sample cuts.',
      memory_type: 'client',
      source: null,
    });

    expect(
      confirmDraftTaskSchema.parse({
        title: 'Send proposal to BlockEdge',
        priority: 'high',
        task_type: 'sales',
      }),
    ).toMatchObject({
      title: 'Send proposal to BlockEdge',
      priority: 'high',
      task_type: 'sales',
      due_at: null,
      estimated_minutes: null,
    });
  });

  it('toggles conversation archive titles cleanly and parses safe metadata', () => {
    const archived = toggleConversationArchiveTitle('Morning briefing', true);
    expect(isConversationArchived(archived)).toBe(true);
    expect(formatConversationDisplayTitle(archived)).toBe('Morning briefing');

    const restored = toggleConversationArchiveTitle(archived, false);
    expect(isConversationArchived(restored)).toBe(false);
    expect(restored).toBe('Morning briefing');

    const meta = parseAssistantMessageMetadata({
      toolsUsed: [
        { toolName: 'summarize_urgent_tasks', label: 'Urgent priorities', status: 'completed', itemCount: 3 },
      ],
      sources: [
        { label: 'Tasks', href: '/tasks', kind: 'module' },
        { label: 'Bad link', href: 'javascript:alert(1)', kind: 'xss' },
      ],
      memoryAppliedCount: 2,
    });

    expect(meta.toolsUsed).toHaveLength(1);
    // Rejects non-internal javascript: hrefs from metadata
    expect(meta.sources).toEqual([{ label: 'Tasks', href: '/tasks', kind: 'module' }]);
    expect(meta.memoryAppliedCount).toBe(2);
  });
});
