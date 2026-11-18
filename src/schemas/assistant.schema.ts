import { z } from 'zod';

import { AppError } from '@/lib/api';
import { evaluateTaskPriority } from '@/lib/priority-engine';
import {
  aiPriorityLevelSchema,
  taskPrioritySchema,
  taskTypeSchema,
  type AiPriorityLevel,
  type TaskPriority,
  type TaskType,
} from '@/schemas/enums';
import type { Json } from '@/types/database.types';

/* ========================================================================== */
/* Read-Only Tool Allowlist & Safety Guardrails (BUILD-BRIEF §4.17)           */
/* ========================================================================== */

/**
 * Strict allowlist of read-only operational tools the AI Assistant may run
 * automatically during prompt answering. No destructive or write tool is ever
 * in this list — task creation requires explicit click confirmation in UI.
 */
export const ALLOWED_ASSISTANT_TOOLS = [
  'summarize_urgent_tasks',
  'summarize_overdue_commitments',
  'summarize_client_delivery',
  'summarize_month_cashflow',
  'search_knowledge_and_resources',
  'summarize_team_availability',
  'draft_task_proposal',
] as const;

export type AssistantToolName = (typeof ALLOWED_ASSISTANT_TOOLS)[number];

export const ASSISTANT_TOOL_LABELS: Readonly<Record<AssistantToolName, string>> = {
  summarize_urgent_tasks: 'Urgent priorities scan (read-only)',
  summarize_overdue_commitments: 'Overdue & pending delivery check (read-only)',
  summarize_client_delivery: 'Client & project delivery status (read-only)',
  summarize_month_cashflow: 'Monthly cash flow & payables summary (read-only)',
  search_knowledge_and_resources: 'Knowledge SOPs, resources & inbox search (read-only)',
  summarize_team_availability: 'Founder availability check (read-only)',
  draft_task_proposal: 'Task draft & AI priority preview (no write)',
};

const ALLOWED_TOOL_SET = new Set<string>(ALLOWED_ASSISTANT_TOOLS);

export function isAllowedAssistantTool(toolName: string): toolName is AssistantToolName {
  return ALLOWED_TOOL_SET.has(toolName);
}

/**
 * Runtime guardrail ensuring only allowlisted read-only tools can execute.
 * Throws `AppError('FORBIDDEN')` for any unknown or mutating tool name.
 */
export function assertReadOnlyAssistantTool(toolName: string): AssistantToolName {
  if (!isAllowedAssistantTool(toolName)) {
    throw new AppError({
      code: 'FORBIDDEN',
      message: 'This assistant can only run approved read-only workspace checks.',
      status: 403,
    });
  }
  return toolName;
}

export interface UnsafeRequestCheck {
  blocked: boolean;
  reason?: 'destructive' | 'vault_restricted';
  message?: string;
}

const DESTRUCTIVE_PATTERNS = [
  /\b(delete|drop|truncate|wipe|erase|purge|destroy)\b.*\b(all|table|database|db|tasks?|clients?|projects?|payments?|invoices?|expenses?|accounts?|records?|journal|history|vault|rows?)\b/i,
  /\b(mark|set|complete|cancel|close)\s+all\s+(tasks?|invoices?|payables?|projects?)\b/i,
  /\b(update|edit|change|modify|reverse)\s+(payment|balance|invoice|journal|expense|ledger)\b/i,
  /\b(sql|drop\s+table|delete\s+from|alter\s+table)\b/i,
];

const VAULT_SECRET_PATTERNS = [
  /\b(vault|restricted\s+vault|confidential\s+vault)\b/i,
  /\b(password|passwords|api\s*key|secret\s*key|private\s*key|credentials?|otp|pin\s+code|bank\s+login)\b/i,
  /\b(reveal|show|dump|read)\b.*\b(pan|gst|bank\s+account\s+number|secrets?)\b/i,
];

/**
 * Inspects a user prompt before executing tools.
 * Blocks destructive database mutation requests and restricted Vault content
 * extraction attempts (Vault requires explicit click-to-reveal + audit logging
 * on `/vault`).
 */
export function detectUnsafeAssistantRequest(prompt: string): UnsafeRequestCheck {
  const clean = prompt.trim();
  if (!clean) return { blocked: false };

  for (const pattern of VAULT_SECRET_PATTERNS) {
    if (pattern.test(clean)) {
      return {
        blocked: true,
        reason: 'vault_restricted',
        message:
          'I cannot read or expose Vault items, passwords, or restricted company details in chat. Open the [Important Details Vault](/vault) directly so access is masked and logged to the audit trail.',
      };
    }
  }

  for (const pattern of DESTRUCTIVE_PATTERNS) {
    if (pattern.test(clean)) {
      return {
        blocked: true,
        reason: 'destructive',
        message:
          'I run strictly read-only workspace checks and cannot delete records, modify financial entries, or bulk-update tasks. Please make destructive or financial changes directly in the relevant module where confirmation and audit rules apply.',
      };
    }
  }

  return { blocked: false };
}

/* ========================================================================== */
/* Operational Quick Prompts                                                  */
/* ========================================================================== */

export interface AssistantQuickPrompt {
  id: string;
  title: string;
  subtitle: string;
  prompt: string;
  iconKey: 'urgent' | 'overdue' | 'clients' | 'finance' | 'draft';
}

export const ASSISTANT_QUICK_PROMPTS: readonly AssistantQuickPrompt[] = [
  {
    id: 'urgent-priorities',
    title: "Today's urgent priorities",
    subtitle: 'Top P0 & P1 tasks ranked with explainable priority scores',
    prompt: "Today's urgent priorities",
    iconKey: 'urgent',
  },
  {
    id: 'overdue-commitments',
    title: 'Overdue & at-risk commitments',
    subtitle: 'Escalated tasks and pending client deliverables',
    prompt: 'Overdue & at-risk commitments',
    iconKey: 'overdue',
  },
  {
    id: 'client-delivery',
    title: 'Client & project delivery status',
    subtitle: 'Active clients, pipeline, and deliverable progress',
    prompt: 'Client & project delivery status',
    iconKey: 'clients',
  },
  {
    id: 'month-cashflow',
    title: "This month's cash flow summary",
    subtitle: 'Income received, expenses paid, profit, cash, goal & payables',
    prompt: "This month's cash flow summary",
    iconKey: 'finance',
  },
  {
    id: 'draft-task',
    title: 'Draft a task from notes',
    subtitle: 'Structure a commitment with AI priority before confirming',
    prompt: 'Draft a task: Send BlockEdge sample cut by Friday (2h)',
    iconKey: 'draft',
  },
] as const;

/* ========================================================================== */
/* Natural-Language Intent Router                                             */
/* ========================================================================== */

export interface ClassifiedIntent {
  tools: AssistantToolName[];
  searchQuery: string | null;
}

const DRAFT_INTENT_RE =
  /\b(draft\s+(a\s+)?task|create\s+(a\s+)?task|add\s+(a\s+)?task|capture\s+(a\s+)?task|new\s+task|remind\s+me\s+to|follow[- ]?up\s+task|task\s+from\s+notes|todo\s*:)\b/i;
const URGENT_INTENT_RE =
  /\b(urgent|priority|priorities|focus|today|what\s+should\s+i\s+do|next\s+task|p0|p1|top\s+tasks?|attention\s+today)\b/i;
const OVERDUE_INTENT_RE =
  /\b(overdue|at[- ]?risk|escalat|slipping|late|missed|behind|pending\s+deliver|client\s+sharing|shared\s+item|commitment)\b/i;
const CLIENT_PROJECT_INTENT_RE =
  /\b(client|clients|project|projects|deliverable|deliverables|pipeline|prospect|milestone|delivery\s+status|account\s+status)\b/i;
const FINANCE_INTENT_RE =
  /\b(finance|cash\s*flow|cashflow|income|expense|expenses|profit|revenue|money|goal|payable|payables|editor\s+pay|balance|rupee|inr|invoice|receivable|paid)\b/i;
const KNOWLEDGE_RESOURCE_INTENT_RE =
  /\b(sop|sops|knowledge|wiki|doc|docs|document|playbook|checklist|resource|resources|saved\s+link|links?|inbox|unprocessed|how\s+do\s+we|find\s+note)\b/i;
const AVAILABILITY_INTENT_RE =
  /\b(availability|available|unavailable|busy|away|out\s+of\s+office|schedule|who\s+is\s+free|founder|rohit|adarsh|team)\b/i;

const SEARCH_STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'about',
  'from',
  'what',
  'show',
  'find',
  'search',
  'list',
  'our',
  'any',
  'sop',
  'sops',
  'knowledge',
  'resource',
  'resources',
  'inbox',
  'link',
  'links',
  'docs',
  'doc',
  'saved',
  'items',
  'please',
  'check',
  'have',
  'this',
  'that',
  'how',
]);

function extractSearchKeywords(prompt: string): string | null {
  const tokens = prompt
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !SEARCH_STOP_WORDS.has(token));

  if (tokens.length === 0) return null;
  return tokens.slice(0, 3).join(' ');
}

/**
 * Classifies a natural-language founder query into one or more allowlisted
 * read-only operational tools.
 */
export function classifyAssistantPrompt(prompt: string): ClassifiedIntent {
  const trimmed = prompt.trim();
  const tools: AssistantToolName[] = [];

  if (DRAFT_INTENT_RE.test(trimmed)) {
    tools.push('draft_task_proposal');
  }
  if (URGENT_INTENT_RE.test(trimmed)) {
    tools.push('summarize_urgent_tasks');
  }
  if (OVERDUE_INTENT_RE.test(trimmed)) {
    tools.push('summarize_overdue_commitments');
  }
  if (CLIENT_PROJECT_INTENT_RE.test(trimmed)) {
    tools.push('summarize_client_delivery');
  }
  if (FINANCE_INTENT_RE.test(trimmed)) {
    tools.push('summarize_month_cashflow');
  }
  if (KNOWLEDGE_RESOURCE_INTENT_RE.test(trimmed)) {
    tools.push('search_knowledge_and_resources');
  }
  if (AVAILABILITY_INTENT_RE.test(trimmed)) {
    tools.push('summarize_team_availability');
  }

  // Fallback general operational briefing when no specific domain keyword matched.
  if (tools.length === 0) {
    tools.push(
      'summarize_urgent_tasks',
      'summarize_overdue_commitments',
      'summarize_client_delivery',
    );
  }

  const searchQuery = tools.includes('search_knowledge_and_resources')
    ? extractSearchKeywords(trimmed)
    : null;

  return { tools, searchQuery };
}

/* ========================================================================== */
/* Draft Task Proposal Parser (Confirmed-Only Write)                          */
/* ========================================================================== */

export interface AssistantTaskDraft {
  title: string;
  description: string | null;
  priority: TaskPriority;
  task_type: TaskType;
  due_at: string | null;
  estimated_minutes: number | null;
  is_promised_commitment: boolean;
  ai_level: AiPriorityLevel;
  ai_score: number;
  ai_reasoning: string;
}

const WEEKDAYS: Readonly<Record<string, number>> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

function endOfDayIso(base: Date, addDays: number): string {
  const target = new Date(base.getTime());
  target.setUTCDate(target.getUTCDate() + addDays);
  // 18:00 IST = 12:30 UTC (sensible business-day cutoff for Resolvia Asia/Kolkata)
  target.setUTCHours(12, 30, 0, 0);
  if (target.getTime() <= base.getTime() && addDays === 0) {
    target.setTime(base.getTime() + 2 * 3_600_000);
  }
  return target.toISOString();
}

function extractDueDateIso(text: string, now: Date): string | null {
  // Explicit YYYY-MM-DD
  const isoDateMatch = /\b(20\d{2}-\d{2}-\d{2})\b/.exec(text);
  if (isoDateMatch?.[1]) {
    const parsed = Date.parse(`${isoDateMatch[1]}T12:30:00.000Z`);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
  }

  // "in N hours"
  const inHoursMatch = /\bin\s+(\d{1,2})\s*(?:hours?|hrs?|h)\b/i.exec(text);
  if (inHoursMatch?.[1]) {
    const hours = Number.parseInt(inHoursMatch[1], 10);
    if (hours > 0 && hours <= 168) {
      return new Date(now.getTime() + hours * 3_600_000).toISOString();
    }
  }

  // "in N days"
  const inDaysMatch = /\bin\s+(\d{1,2})\s*days?\b/i.exec(text);
  if (inDaysMatch?.[1]) {
    const days = Number.parseInt(inDaysMatch[1], 10);
    if (days > 0 && days <= 90) {
      return endOfDayIso(now, days);
    }
  }

  if (/\b(today|tonight|eod|end of day)\b/i.test(text)) {
    return endOfDayIso(now, 0);
  }
  if (/\btomorrow\b/i.test(text)) {
    return endOfDayIso(now, 1);
  }
  if (/\bnext\s+week\b/i.test(text)) {
    return endOfDayIso(now, 7);
  }

  const weekdayMatch =
    /\b(?:by|on|before|this|next)?\s*(monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thu|friday|fri|saturday|sat|sunday|sun)\b/i.exec(
      text,
    );
  if (weekdayMatch?.[1]) {
    const targetDay = WEEKDAYS[weekdayMatch[1].toLowerCase()];
    if (targetDay !== undefined) {
      const currentDay = now.getUTCDay();
      let delta = (targetDay - currentDay + 7) % 7;
      if (delta === 0) delta = 7;
      return endOfDayIso(now, delta);
    }
  }

  return null;
}

function extractEstimatedMinutes(text: string): number | null {
  const hrMatch = /\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/i.exec(text);
  if (hrMatch?.[1]) {
    const hours = Number(hrMatch[1]);
    if (Number.isFinite(hours) && hours > 0 && hours <= 40) {
      return Math.round(hours * 60);
    }
  }
  const minMatch = /\b(\d{1,3})\s*(?:minutes?|mins?|m)\b/i.exec(text);
  if (minMatch?.[1]) {
    const mins = Number.parseInt(minMatch[1], 10);
    if (mins >= 5 && mins <= 600) {
      return mins;
    }
  }
  return null;
}

function inferDraftTaskType(text: string): TaskType {
  if (/\b(invoice|payment|expense|payout|editor\s+pay|gst|tax|bank)\b/i.test(text)) {
    return 'finance';
  }
  if (/\b(workflow|sop|process|playbook|ops)\b/i.test(text)) {
    return 'operations';
  }
  if (/\b(pitch|proposal|prospect|lead|pricing|quote|call\s+prospect)\b/i.test(text)) {
    return 'sales';
  }
  if (/\b(sample|deliver|deliverable|edit|cut|reel|video|client|onboarding)\b/i.test(text)) {
    return 'client_delivery';
  }
  if (/\b(post|content|script|thumbnail|social)\b/i.test(text)) {
    return 'content';
  }
  return 'general';
}

function cleanDraftTitle(rawPrompt: string): string {
  // If there is a colon after the draft command, prefer what follows it.
  const colonSplit =
    /(?:draft\s+(?:a\s+)?task(?:\s+from\s+notes)?|create\s+(?:a\s+)?task|add\s+(?:a\s+)?task|capture\s+(?:a\s+)?task|new\s+task|todo)\s*[:\-–]\s*(.+)$/i.exec(
      rawPrompt,
    );

  let candidate = (colonSplit?.[1] ?? rawPrompt).trim();

  if (!colonSplit) {
    candidate = candidate
      .replace(/^.*?\band\s+(?:draft|create|add)\s+(?:a\s+)?(?:follow[- ]?up\s+)?task\s+(?:to\s+|for\s+)?/i, '')
      .replace(
        /^(?:please\s+)?(?:draft|create|add|capture)\s+(?:a\s+)?(?:new\s+)?(?:follow[- ]?up\s+)?task\s*(?:from\s+notes\s*)?(?:to\s+|for\s+|:)?\s*/i,
        '',
      )
      .replace(/^(?:please\s+)?remind\s+me\s+to\s+/i, '')
      .trim();
  }

  // Strip trailing parenthetical duration like "(2h)" or "(45m)" from display title
  candidate = candidate.replace(/\s*\(\s*\d+(?:\.\d+)?\s*(?:h|hr|hrs|hours?|m|min|mins|minutes?)\s*\)\s*$/i, '').trim();
  candidate = candidate.replace(/^["'“”]+|["'“”]+$/g, '').trim();

  if (!candidate || candidate.length < 3) {
    return 'Follow-up action item';
  }

  const capitalized = candidate.charAt(0).toUpperCase() + candidate.slice(1);
  return capitalized.length > 160 ? `${capitalized.slice(0, 159).trimEnd()}…` : capitalized;
}

/**
 * Extracts a structured, reviewable task draft from a founder's natural-language
 * note and computes its explainable AI priority via `evaluateTaskPriority`.
 * Performs ZERO writes — founder must explicitly click "Confirm & Create Task".
 */
export function parseDraftTaskFromPrompt(
  prompt: string,
  now: Date = new Date(),
): AssistantTaskDraft {
  const title = cleanDraftTitle(prompt);
  const dueAt = extractDueDateIso(prompt, now);
  const estimatedMinutes = extractEstimatedMinutes(prompt);
  const taskType = inferDraftTaskType(prompt);
  const isPromised = /\b(promised|committed|sample|client\s+asked|agreed\s+to\s+send|deliver\s+to)\b/i.test(
    prompt,
  );
  const hasClient = taskType === 'client_delivery' || taskType === 'sales' || /\bclient\b/i.test(prompt);

  const evaluation = evaluateTaskPriority({
    title,
    description: prompt.trim(),
    status: 'todo',
    taskType,
    dueAt,
    createdAt: now.toISOString(),
    lastActedAt: now.toISOString(),
    estimatedMinutes,
    hasClient,
    isPromisedCommitment: isPromised,
    now,
  });

  return {
    title,
    description: prompt.trim() !== title ? `Drafted from note: "${prompt.trim()}"` : null,
    priority: evaluation.suggestedDbPriority,
    task_type: taskType,
    due_at: dueAt,
    estimated_minutes: estimatedMinutes,
    is_promised_commitment: isPromised,
    ai_level: evaluation.level,
    ai_score: evaluation.score,
    ai_reasoning: evaluation.summary,
  };
}

/* ========================================================================== */
/* Conversation Archive Helpers                                               */
/* ========================================================================== */

export const ARCHIVED_CONVERSATION_PREFIX = '[Archived] ';

export function isConversationArchived(title: string | null | undefined): boolean {
  return Boolean(title && title.startsWith(ARCHIVED_CONVERSATION_PREFIX));
}

export function formatConversationDisplayTitle(title: string | null | undefined): string {
  const raw = title?.trim() ?? '';
  if (!raw) return 'New conversation';
  if (raw.startsWith(ARCHIVED_CONVERSATION_PREFIX)) {
    const stripped = raw.slice(ARCHIVED_CONVERSATION_PREFIX.length).trim();
    return stripped || 'Archived conversation';
  }
  return raw;
}

export function toggleConversationArchiveTitle(
  title: string | null | undefined,
  archive: boolean,
): string {
  const base = formatConversationDisplayTitle(title);
  return archive ? `${ARCHIVED_CONVERSATION_PREFIX}${base}` : base;
}

/* ========================================================================== */
/* Zod Schemas for Assistant Mutations                                        */
/* ========================================================================== */

export const sendAssistantMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Enter a question or note for the assistant.')
    .max(2000, 'Prompt must be 2,000 characters or fewer.'),
});

export type SendAssistantMessageInput = z.input<typeof sendAssistantMessageSchema>;

export const renameConversationSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Conversation title is required.')
    .max(120, 'Conversation title must be 120 characters or fewer.'),
});

/** Matches Postgres `ai_feedback.rating` CHECK (`rating >= 1 AND rating <= 5`). */
export const assistantFeedbackSchema = z.object({
  message_id: z.string().uuid('Invalid message identifier.'),
  rating: z.union([z.literal(1), z.literal(5)]),
  feedback: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (typeof val !== 'string') return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine((val) => val === null || val.length <= 500, {
      message: 'Feedback note must be 500 characters or fewer.',
    }),
});

export type AssistantFeedbackInput = z.input<typeof assistantFeedbackSchema>;

export const AI_MEMORY_TYPES = [
  'general',
  'client',
  'process',
  'finance',
  'preference',
  'archived',
] as const;

export const aiMemoryTypeSchema = z.enum(AI_MEMORY_TYPES);
export type AiMemoryType = z.infer<typeof aiMemoryTypeSchema>;

export const AI_MEMORY_TYPE_LABELS: Readonly<Record<AiMemoryType, string>> = {
  general: 'General',
  client: 'Client context',
  process: 'Operating process',
  finance: 'Finance rule',
  preference: 'Founder preference',
  archived: 'Inactive',
};

const optionalMemorySourceSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine((val) => val === null || val.length <= 120, {
    message: 'Source must be 120 characters or fewer.',
  });

export const createMemoryItemSchema = z.object({
  content: z
    .string()
    .trim()
    .min(3, 'Enter a clear workspace fact (at least 3 characters).')
    .max(1000, 'Memory item must be 1,000 characters or fewer.'),
  memory_type: aiMemoryTypeSchema.default('general'),
  source: optionalMemorySourceSchema,
});

export type CreateMemoryItemInput = z.input<typeof createMemoryItemSchema>;

export const updateMemoryItemSchema = z
  .object({
    content: z
      .string()
      .trim()
      .min(3, 'Enter a clear workspace fact (at least 3 characters).')
      .max(1000, 'Memory item must be 1,000 characters or fewer.')
      .optional(),
    memory_type: aiMemoryTypeSchema.optional(),
    source: optionalMemorySourceSchema.optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'Provide at least one field to update.',
  });

export type UpdateMemoryItemInput = z.input<typeof updateMemoryItemSchema>;

export const confirmDraftTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Task title is required.')
    .max(200, 'Task title must be 200 characters or fewer.'),
  description: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (typeof val !== 'string') return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    }),
  priority: taskPrioritySchema.default('medium'),
  task_type: taskTypeSchema.default('general'),
  due_at: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (typeof val !== 'string' || !val.trim()) return null;
      const ms = Date.parse(val);
      return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
    }),
  estimated_minutes: z
    .union([z.number(), z.null(), z.undefined()])
    .transform((val) => (typeof val === 'number' && Number.isFinite(val) && val > 0 ? Math.round(val) : null)),
  is_promised_commitment: z.boolean().default(false),
});

export type ConfirmDraftTaskInput = z.input<typeof confirmDraftTaskSchema>;

/* ========================================================================== */
/* Structured Message Metadata Parsing                                        */
/* ========================================================================== */

export interface AssistantToolSummary {
  toolName: string;
  label: string;
  status: 'completed' | 'failed' | 'blocked';
  itemCount?: number;
}

export interface AssistantSourceLink {
  label: string;
  href: string;
  kind: string;
}

export interface AssistantMessageMetadata {
  toolsUsed: AssistantToolSummary[];
  sources: AssistantSourceLink[];
  taskDraft: AssistantTaskDraft | null;
  createdTaskId: string | null;
  createdTaskTitle: string | null;
  memoryAppliedCount: number;
  guardrailBlocked?: 'destructive' | 'vault_restricted';
}

const taskDraftRuntimeSchema = z.object({
  title: z.string(),
  description: z.string().nullable(),
  priority: taskPrioritySchema,
  task_type: taskTypeSchema,
  due_at: z.string().nullable(),
  estimated_minutes: z.number().nullable(),
  is_promised_commitment: z.boolean(),
  ai_level: aiPriorityLevelSchema,
  ai_score: z.number(),
  ai_reasoning: z.string(),
});

export function parseAssistantMessageMetadata(raw: Json | null | undefined): AssistantMessageMetadata {
  const empty: AssistantMessageMetadata = {
    toolsUsed: [],
    sources: [],
    taskDraft: null,
    createdTaskId: null,
    createdTaskTitle: null,
    memoryAppliedCount: 0,
  };

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return empty;
  }

  const obj = raw as Record<string, unknown>;

  const toolsUsed: AssistantToolSummary[] = Array.isArray(obj.toolsUsed)
    ? obj.toolsUsed
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          toolName: typeof item.toolName === 'string' ? item.toolName : 'workspace_check',
          label: typeof item.label === 'string' ? item.label : 'Workspace check',
          status:
            item.status === 'failed' || item.status === 'blocked' ? item.status : 'completed',
          itemCount: typeof item.itemCount === 'number' ? item.itemCount : undefined,
        }))
    : [];

  const sources: AssistantSourceLink[] = Array.isArray(obj.sources)
    ? obj.sources
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .filter(
          (item) =>
            typeof item.label === 'string' &&
            typeof item.href === 'string' &&
            item.href.startsWith('/'),
        )
        .map((item) => ({
          label: item.label as string,
          href: item.href as string,
          kind: typeof item.kind === 'string' ? item.kind : 'record',
        }))
    : [];

  const draftParsed = taskDraftRuntimeSchema.safeParse(obj.taskDraft);
  const taskDraft = draftParsed.success ? draftParsed.data : null;

  const createdTaskId = typeof obj.createdTaskId === 'string' ? obj.createdTaskId : null;
  const createdTaskTitle = typeof obj.createdTaskTitle === 'string' ? obj.createdTaskTitle : null;
  const memoryAppliedCount =
    typeof obj.memoryAppliedCount === 'number' && Number.isFinite(obj.memoryAppliedCount)
      ? obj.memoryAppliedCount
      : 0;
  const guardrailBlocked =
    obj.guardrailBlocked === 'destructive' || obj.guardrailBlocked === 'vault_restricted'
      ? obj.guardrailBlocked
      : undefined;

  return {
    toolsUsed,
    sources,
    taskDraft,
    createdTaskId,
    createdTaskTitle,
    memoryAppliedCount,
    guardrailBlocked,
  };
}
