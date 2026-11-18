import { z } from 'zod';

/**
 * Single source of truth for all PostgreSQL CHECK constraint values, Zod
 * validation schemas, human-readable display labels, and semantic badge tones.
 *
 * Verified against:
 * - docs/db/TABLES.md
 * - supabase/migrations/0004_notifications_availability.sql
 * - supabase/migrations/0005_ai_priority_and_finance_rpcs.sql
 * - docs/design/DESIGN-SYSTEM.md §2.5 & §2.6
 *
 * Never hand-type status strings or badge color mappings inside pages — always
 * import from this file (or render via StatusBadge / PriorityPill).
 */

/** Matches `BadgeProps['variant']` in `src/components/ui/badge.tsx`. */
export type BadgeTone = 'success' | 'completed' | 'warn' | 'muted' | 'danger' | 'info' | 'solid';

export interface EnumMeta {
  label: string;
  tone: BadgeTone;
  description?: string;
}

/* ========================================================================== */
/* Organization & Membership                                                  */
/* ========================================================================== */

export const ORG_MEMBER_ROLES = ['founder', 'admin', 'member'] as const;
export const orgMemberRoleSchema = z.enum(ORG_MEMBER_ROLES);
export type OrgMemberRole = z.infer<typeof orgMemberRoleSchema>;

export const ORG_MEMBER_ROLE_META: Record<OrgMemberRole, EnumMeta> = {
  founder: { label: 'Founder', tone: 'success' },
  admin: { label: 'Admin', tone: 'info' },
  member: { label: 'Member', tone: 'muted' },
};

export const ORG_MEMBER_STATUSES = ['active', 'invited', 'suspended'] as const;
export const orgMemberStatusSchema = z.enum(ORG_MEMBER_STATUSES);
export type OrgMemberStatus = z.infer<typeof orgMemberStatusSchema>;

export const ORG_MEMBER_STATUS_META: Record<OrgMemberStatus, EnumMeta> = {
  active: { label: 'Active', tone: 'success' },
  invited: { label: 'Invited', tone: 'warn' },
  suspended: { label: 'Suspended', tone: 'danger' },
};

/* ========================================================================== */
/* Tasks & AI Prioritization                                                  */
/* ========================================================================== */

export const TASK_STATUSES = [
  'inbox',
  'todo',
  'in_progress',
  'blocked',
  'waiting',
  'completed',
  'cancelled',
] as const;
export const taskStatusSchema = z.enum(TASK_STATUSES);
export type TaskStatus = z.infer<typeof taskStatusSchema>;

export const TASK_STATUS_META: Record<TaskStatus, EnumMeta> = {
  inbox: { label: 'Inbox', tone: 'muted' },
  todo: { label: 'To Do', tone: 'info' },
  in_progress: { label: 'In Progress', tone: 'success' },
  blocked: { label: 'Blocked', tone: 'danger' },
  waiting: { label: 'Waiting', tone: 'warn' },
  completed: { label: 'Completed', tone: 'completed' },
  cancelled: { label: 'Cancelled', tone: 'muted' },
};

/** Shared by tasks.priority, projects.priority, workflow_*_tasks.priority. */
export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export const taskPrioritySchema = z.enum(TASK_PRIORITIES);
export type TaskPriority = z.infer<typeof taskPrioritySchema>;

/** Per DESIGN-SYSTEM.md §2.6. */
export const TASK_PRIORITY_META: Record<TaskPriority, EnumMeta> = {
  low: { label: 'Low', tone: 'completed', description: 'Useful but not time-sensitive' },
  medium: { label: 'Medium', tone: 'warn', description: 'Important work that can be scheduled' },
  high: { label: 'High', tone: 'danger', description: 'Important and time-sensitive' },
  urgent: { label: 'Urgent', tone: 'solid', description: 'Critical commitment; act now' },
};

export const TASK_TYPES = [
  'general',
  'client_delivery',
  'sales',
  'finance',
  'operations',
  'content',
  'admin',
] as const;
export const taskTypeSchema = z.enum(TASK_TYPES);
export type TaskType = z.infer<typeof taskTypeSchema>;

export const TASK_TYPE_META: Record<TaskType, EnumMeta> = {
  general: { label: 'General', tone: 'muted' },
  client_delivery: { label: 'Client Delivery', tone: 'info' },
  sales: { label: 'Sales', tone: 'warn' },
  finance: { label: 'Finance', tone: 'success' },
  operations: { label: 'Operations', tone: 'muted' },
  content: { label: 'Content', tone: 'info' },
  admin: { label: 'Admin', tone: 'muted' },
};

/** BUILD-BRIEF.md §5 AI priority levels (P0–P4). */
export const AI_PRIORITY_LEVELS = ['P0', 'P1', 'P2', 'P3', 'P4'] as const;
export const aiPriorityLevelSchema = z.enum(AI_PRIORITY_LEVELS);
export type AiPriorityLevel = z.infer<typeof aiPriorityLevelSchema>;

export const AI_PRIORITY_LEVEL_META: Record<
  AiPriorityLevel,
  EnumMeta & { dbPriority: TaskPriority; shortTitle: string }
> = {
  P0: {
    label: 'P0 · Immediate',
    shortTitle: 'Immediate',
    tone: 'solid',
    dbPriority: 'urgent',
    description: 'Critical commitment or high-cost delay. Needs action now.',
  },
  P1: {
    label: 'P1 · Urgent',
    shortTitle: 'Urgent',
    tone: 'danger',
    dbPriority: 'high',
    description: 'Important and time-sensitive. Should be handled next.',
  },
  P2: {
    label: 'P2 · Normal',
    shortTitle: 'Normal',
    tone: 'warn',
    dbPriority: 'medium',
    description: 'Important work that can be scheduled.',
  },
  P3: {
    label: 'P3 · Low',
    shortTitle: 'Low',
    tone: 'completed',
    dbPriority: 'low',
    description: 'Useful but not time-sensitive.',
  },
  P4: {
    label: 'P4 · Someday',
    shortTitle: 'Someday',
    tone: 'muted',
    dbPriority: 'low',
    description: 'Optional or exploratory work.',
  },
};

export const ESCALATION_STATES = ['on_track', 'at_risk', 'escalated', 'overdue'] as const;
export const escalationStateSchema = z.enum(ESCALATION_STATES);
export type EscalationState = z.infer<typeof escalationStateSchema>;

export const ESCALATION_STATE_META: Record<EscalationState, EnumMeta> = {
  on_track: { label: 'On Track', tone: 'success' },
  at_risk: { label: 'At Risk', tone: 'warn' },
  escalated: { label: 'Escalated', tone: 'danger' },
  overdue: { label: 'Overdue', tone: 'solid' },
};

/* ========================================================================== */
/* Shared Inbox                                                               */
/* ========================================================================== */

export const INBOX_STATUSES = [
  'unprocessed',
  'pending',
  'in_progress',
  'completed',
  'archived',
] as const;
export const inboxStatusSchema = z.enum(INBOX_STATUSES);
export type InboxStatus = z.infer<typeof inboxStatusSchema>;

export const INBOX_STATUS_META: Record<InboxStatus, EnumMeta> = {
  unprocessed: { label: 'Unprocessed', tone: 'warn' },
  pending: { label: 'Pending', tone: 'info' },
  in_progress: { label: 'In Progress', tone: 'success' },
  completed: { label: 'Completed', tone: 'completed' },
  archived: { label: 'Archived', tone: 'muted' },
};

export const INBOX_SOURCE_TYPES = [
  'manual',
  'whatsapp',
  'email',
  'call',
  'meeting',
  'voice_note',
  'other',
] as const;
export const inboxSourceTypeSchema = z.enum(INBOX_SOURCE_TYPES);
export type InboxSourceType = z.infer<typeof inboxSourceTypeSchema>;

export const INBOX_SOURCE_TYPE_META: Record<InboxSourceType, EnumMeta> = {
  manual: { label: 'Manual', tone: 'muted' },
  whatsapp: { label: 'WhatsApp', tone: 'success' },
  email: { label: 'Email', tone: 'info' },
  call: { label: 'Call', tone: 'warn' },
  meeting: { label: 'Meeting', tone: 'info' },
  voice_note: { label: 'Voice Note', tone: 'info' },
  other: { label: 'Other', tone: 'muted' },
};

/* ========================================================================== */
/* Saved Links & Resources                                                    */
/* ========================================================================== */

export const RESOURCE_TYPES = [
  'link',
  'document',
  'video',
  'template',
  'tool',
  'note',
  'other',
] as const;
export const resourceTypeSchema = z.enum(RESOURCE_TYPES);
export type ResourceType = z.infer<typeof resourceTypeSchema>;

export const RESOURCE_TYPE_META: Record<ResourceType, EnumMeta> = {
  link: { label: 'Link', tone: 'info' },
  document: { label: 'Document', tone: 'muted' },
  video: { label: 'Video', tone: 'warn' },
  template: { label: 'Template', tone: 'success' },
  tool: { label: 'Tool', tone: 'info' },
  note: { label: 'Note', tone: 'muted' },
  other: { label: 'Other', tone: 'muted' },
};

/* ========================================================================== */
/* Voice Notes                                                                */
/* ========================================================================== */

export const VOICE_NOTE_STATUSES = [
  'uploading',
  'uploaded',
  'processing',
  'processed',
  'failed',
  'archived',
] as const;
export const voiceNoteStatusSchema = z.enum(VOICE_NOTE_STATUSES);
export type VoiceNoteStatus = z.infer<typeof voiceNoteStatusSchema>;

export const VOICE_NOTE_STATUS_META: Record<VoiceNoteStatus, EnumMeta> = {
  uploading: { label: 'Uploading', tone: 'info' },
  uploaded: { label: 'Uploaded', tone: 'success' },
  processing: { label: 'Processing', tone: 'warn' },
  processed: { label: 'Processed', tone: 'completed' },
  failed: { label: 'Failed', tone: 'danger' },
  archived: { label: 'Archived', tone: 'muted' },
};

export const VOICE_NOTE_TRANSCRIPT_STATUSES = [
  'pending',
  'processing',
  'completed',
  'failed',
] as const;
export const voiceNoteTranscriptStatusSchema = z.enum(VOICE_NOTE_TRANSCRIPT_STATUSES);
export type VoiceNoteTranscriptStatus = z.infer<typeof voiceNoteTranscriptStatusSchema>;

export const VOICE_NOTE_TRANSCRIPT_STATUS_META: Record<VoiceNoteTranscriptStatus, EnumMeta> = {
  pending: { label: 'Pending', tone: 'muted' },
  processing: { label: 'Processing', tone: 'warn' },
  completed: { label: 'Completed', tone: 'completed' },
  failed: { label: 'Failed', tone: 'danger' },
};

/* ========================================================================== */
/* Workflows (Templates vs Runs)                                              */
/* ========================================================================== */

export const WORKFLOW_TEMPLATE_STATUSES = ['draft', 'active', 'archived'] as const;
export const workflowTemplateStatusSchema = z.enum(WORKFLOW_TEMPLATE_STATUSES);
export type WorkflowTemplateStatus = z.infer<typeof workflowTemplateStatusSchema>;

export const WORKFLOW_TEMPLATE_STATUS_META: Record<WorkflowTemplateStatus, EnumMeta> = {
  draft: { label: 'Draft', tone: 'muted' },
  active: { label: 'Active', tone: 'success' },
  archived: { label: 'Archived', tone: 'muted' },
};

export const WORKFLOW_RUN_STATUSES = [
  'draft',
  'active',
  'paused',
  'completed',
  'cancelled',
] as const;
export const workflowRunStatusSchema = z.enum(WORKFLOW_RUN_STATUSES);
export type WorkflowRunStatus = z.infer<typeof workflowRunStatusSchema>;

export const WORKFLOW_RUN_STATUS_META: Record<WorkflowRunStatus, EnumMeta> = {
  draft: { label: 'Draft', tone: 'muted' },
  active: { label: 'Active', tone: 'success' },
  paused: { label: 'Paused', tone: 'warn' },
  completed: { label: 'Completed', tone: 'completed' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

export const WORKFLOW_STEP_STATUSES = [
  'pending',
  'in_progress',
  'completed',
  'skipped',
  'blocked',
] as const;
export const workflowStepStatusSchema = z.enum(WORKFLOW_STEP_STATUSES);
export type WorkflowStepStatus = z.infer<typeof workflowStepStatusSchema>;

export const WORKFLOW_STEP_STATUS_META: Record<WorkflowStepStatus, EnumMeta> = {
  pending: { label: 'Pending', tone: 'muted' },
  in_progress: { label: 'In Progress', tone: 'info' },
  completed: { label: 'Completed', tone: 'completed' },
  skipped: { label: 'Skipped', tone: 'muted' },
  blocked: { label: 'Blocked', tone: 'danger' },
};

/* ========================================================================== */
/* Clients & Client Info-Sharing                                              */
/* ========================================================================== */

export const CLIENT_STATUSES = ['prospect', 'active', 'paused', 'completed', 'lost'] as const;
export const clientStatusSchema = z.enum(CLIENT_STATUSES);
export type ClientStatus = z.infer<typeof clientStatusSchema>;

/** Per DESIGN-SYSTEM.md §2.5 & §15: `prospect` renders as "Pipeline". */
export const CLIENT_STATUS_META: Record<ClientStatus, EnumMeta> = {
  prospect: { label: 'Pipeline', tone: 'warn' },
  active: { label: 'Active', tone: 'success' },
  paused: { label: 'Paused', tone: 'muted' },
  completed: { label: 'Completed', tone: 'completed' },
  lost: { label: 'Lost', tone: 'danger' },
};

export const CLIENT_SHARED_ITEM_STATUSES = [
  'pending',
  'shared',
  'updated',
  'withdrawn',
] as const;
export const clientSharedItemStatusSchema = z.enum(CLIENT_SHARED_ITEM_STATUSES);
export type ClientSharedItemStatus = z.infer<typeof clientSharedItemStatusSchema>;

export const CLIENT_SHARED_ITEM_STATUS_META: Record<ClientSharedItemStatus, EnumMeta> = {
  pending: { label: 'Pending', tone: 'warn' },
  shared: { label: 'Shared', tone: 'success' },
  updated: { label: 'Updated', tone: 'info' },
  withdrawn: { label: 'Withdrawn', tone: 'danger' },
};

/* ========================================================================== */
/* Projects                                                                   */
/* ========================================================================== */

export const PROJECT_STATUSES = [
  'planning',
  'active',
  'on_hold',
  'completed',
  'cancelled',
] as const;
export const projectStatusSchema = z.enum(PROJECT_STATUSES);
export type ProjectStatus = z.infer<typeof projectStatusSchema>;

/** Per DESIGN-SYSTEM.md §2.5. */
export const PROJECT_STATUS_META: Record<ProjectStatus, EnumMeta> = {
  planning: { label: 'Planning', tone: 'info' },
  active: { label: 'Active', tone: 'success' },
  on_hold: { label: 'On Hold', tone: 'muted' },
  completed: { label: 'Completed', tone: 'completed' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

export const PROJECT_MILESTONE_STATUSES = ['pending', 'in_progress', 'completed'] as const;
export const projectMilestoneStatusSchema = z.enum(PROJECT_MILESTONE_STATUSES);
export type ProjectMilestoneStatus = z.infer<typeof projectMilestoneStatusSchema>;

export const PROJECT_MILESTONE_STATUS_META: Record<ProjectMilestoneStatus, EnumMeta> = {
  pending: { label: 'Pending', tone: 'muted' },
  in_progress: { label: 'In Progress', tone: 'info' },
  completed: { label: 'Completed', tone: 'completed' },
};

export const PROJECT_DELIVERABLE_STATUSES = [
  'pending',
  'in_progress',
  'review',
  'approved',
  'delivered',
] as const;
export const projectDeliverableStatusSchema = z.enum(PROJECT_DELIVERABLE_STATUSES);
export type ProjectDeliverableStatus = z.infer<typeof projectDeliverableStatusSchema>;

export const PROJECT_DELIVERABLE_STATUS_META: Record<ProjectDeliverableStatus, EnumMeta> = {
  pending: { label: 'Pending', tone: 'muted' },
  in_progress: { label: 'In Progress', tone: 'info' },
  review: { label: 'In Review', tone: 'warn' },
  approved: { label: 'Approved', tone: 'success' },
  delivered: { label: 'Delivered', tone: 'completed' },
};

/* ========================================================================== */
/* Editors & Editor Payables                                                  */
/* ========================================================================== */

export const EDITOR_STATUSES = ['active', 'inactive', 'on_leave', 'blacklisted'] as const;
export const editorStatusSchema = z.enum(EDITOR_STATUSES);
export type EditorStatus = z.infer<typeof editorStatusSchema>;

export const EDITOR_STATUS_META: Record<EditorStatus, EnumMeta> = {
  active: { label: 'Active', tone: 'success' },
  inactive: { label: 'Inactive', tone: 'muted' },
  on_leave: { label: 'On Leave', tone: 'warn' },
  blacklisted: { label: 'Blacklisted', tone: 'danger' },
};

export const EDITOR_PAYABLE_STATUSES = [
  'pending',
  'partially_paid',
  'paid',
  'cancelled',
] as const;
export const editorPayableStatusSchema = z.enum(EDITOR_PAYABLE_STATUSES);
export type EditorPayableStatus = z.infer<typeof editorPayableStatusSchema>;

export const EDITOR_PAYABLE_STATUS_META: Record<EditorPayableStatus, EnumMeta> = {
  pending: { label: 'Pending', tone: 'warn' },
  partially_paid: { label: 'Partially Paid', tone: 'info' },
  paid: { label: 'Paid', tone: 'completed' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

/* ========================================================================== */
/* Finance                                                                    */
/* ========================================================================== */

export const FINANCIAL_ACCOUNT_TYPES = [
  'cash',
  'bank',
  'upi',
  'wallet',
  'credit_card',
  'other',
] as const;
export const financialAccountTypeSchema = z.enum(FINANCIAL_ACCOUNT_TYPES);
export type FinancialAccountType = z.infer<typeof financialAccountTypeSchema>;

export const FINANCIAL_ACCOUNT_TYPE_META: Record<FinancialAccountType, EnumMeta> = {
  cash: { label: 'Cash', tone: 'success' },
  bank: { label: 'Bank Account', tone: 'info' },
  upi: { label: 'UPI', tone: 'success' },
  wallet: { label: 'Wallet', tone: 'warn' },
  credit_card: { label: 'Credit Card', tone: 'danger' },
  other: { label: 'Other', tone: 'muted' },
};

export const FINANCIAL_CATEGORY_TYPES = ['income', 'expense', 'transfer', 'other'] as const;
export const financialCategoryTypeSchema = z.enum(FINANCIAL_CATEGORY_TYPES);
export type FinancialCategoryType = z.infer<typeof financialCategoryTypeSchema>;

export const FINANCIAL_CATEGORY_TYPE_META: Record<FinancialCategoryType, EnumMeta> = {
  income: { label: 'Income', tone: 'success' },
  expense: { label: 'Expense', tone: 'danger' },
  transfer: { label: 'Transfer', tone: 'info' },
  other: { label: 'Other', tone: 'muted' },
};

export const INVOICE_STATUSES = [
  'draft',
  'sent',
  'partially_paid',
  'paid',
  'overdue',
  'cancelled',
] as const;
export const invoiceStatusSchema = z.enum(INVOICE_STATUSES);
export type InvoiceStatus = z.infer<typeof invoiceStatusSchema>;

export const INVOICE_STATUS_META: Record<InvoiceStatus, EnumMeta> = {
  draft: { label: 'Draft', tone: 'muted' },
  sent: { label: 'Sent', tone: 'info' },
  partially_paid: { label: 'Partially Paid', tone: 'warn' },
  paid: { label: 'Paid', tone: 'completed' },
  overdue: { label: 'Overdue', tone: 'solid' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

export const PAYMENT_TYPES = [
  'client_payment',
  'editor_payment',
  'company_income',
  'company_expense',
  'founder_transaction',
  'transfer',
  'other',
] as const;
export const paymentTypeSchema = z.enum(PAYMENT_TYPES);
export type PaymentType = z.infer<typeof paymentTypeSchema>;

export const PAYMENT_TYPE_META: Record<
  PaymentType,
  EnumMeta & { flow: 'inflow' | 'outflow' | 'neutral' }
> = {
  client_payment: { label: 'Client Payment', tone: 'success', flow: 'inflow' },
  company_income: { label: 'Company Income', tone: 'success', flow: 'inflow' },
  editor_payment: { label: 'Editor Payment', tone: 'danger', flow: 'outflow' },
  company_expense: { label: 'Company Expense', tone: 'danger', flow: 'outflow' },
  founder_transaction: { label: 'Founder Transaction', tone: 'info', flow: 'neutral' },
  transfer: { label: 'Transfer', tone: 'muted', flow: 'neutral' },
  other: { label: 'Other', tone: 'muted', flow: 'neutral' },
};

export const PAYMENT_STATUSES = ['pending', 'completed', 'failed', 'refunded'] as const;
export const paymentStatusSchema = z.enum(PAYMENT_STATUSES);
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;

export const PAYMENT_STATUS_META: Record<PaymentStatus, EnumMeta> = {
  pending: { label: 'Pending', tone: 'warn' },
  completed: { label: 'Completed', tone: 'completed' },
  failed: { label: 'Failed', tone: 'danger' },
  refunded: { label: 'Reversed', tone: 'muted' },
};

export const COMPANY_EXPENSE_STATUSES = [
  'recorded',
  'pending',
  'reimbursed',
  'cancelled',
] as const;
export const companyExpenseStatusSchema = z.enum(COMPANY_EXPENSE_STATUSES);
export type CompanyExpenseStatus = z.infer<typeof companyExpenseStatusSchema>;

export const COMPANY_EXPENSE_STATUS_META: Record<CompanyExpenseStatus, EnumMeta> = {
  recorded: { label: 'Recorded', tone: 'completed' },
  pending: { label: 'Pending', tone: 'warn' },
  reimbursed: { label: 'Reimbursed', tone: 'info' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

export const FOUNDER_TRANSACTION_TYPES = [
  'withdrawal',
  'contribution',
  'reimbursement',
  'salary',
  'other',
] as const;
export const founderTransactionTypeSchema = z.enum(FOUNDER_TRANSACTION_TYPES);
export type FounderTransactionType = z.infer<typeof founderTransactionTypeSchema>;

export const FOUNDER_TRANSACTION_TYPE_META: Record<FounderTransactionType, EnumMeta> = {
  withdrawal: { label: 'Withdrawal', tone: 'warn' },
  contribution: { label: 'Contribution', tone: 'success' },
  reimbursement: { label: 'Reimbursement', tone: 'info' },
  salary: { label: 'Salary', tone: 'muted' },
  other: { label: 'Other', tone: 'muted' },
};

export const JOURNAL_ENTRY_STATUSES = ['draft', 'posted', 'reversed'] as const;
export const journalEntryStatusSchema = z.enum(JOURNAL_ENTRY_STATUSES);
export type JournalEntryStatus = z.infer<typeof journalEntryStatusSchema>;

export const JOURNAL_ENTRY_STATUS_META: Record<JournalEntryStatus, EnumMeta> = {
  draft: { label: 'Draft', tone: 'muted' },
  posted: { label: 'Posted', tone: 'completed' },
  reversed: { label: 'Reversed', tone: 'danger' },
};

/* ========================================================================== */
/* Vault, Money Goals, Knowledge, AI, Notifications, Availability             */
/* ========================================================================== */

export const VAULT_SENSITIVITIES = ['normal', 'confidential', 'restricted'] as const;
export const vaultSensitivitySchema = z.enum(VAULT_SENSITIVITIES);
export type VaultSensitivity = z.infer<typeof vaultSensitivitySchema>;

export const VAULT_SENSITIVITY_META: Record<VaultSensitivity, EnumMeta> = {
  normal: { label: 'Normal', tone: 'muted' },
  confidential: { label: 'Confidential', tone: 'warn' },
  restricted: { label: 'Restricted', tone: 'danger' },
};

export const MONEY_GOAL_TYPES = ['company', 'founder', 'savings', 'revenue', 'other'] as const;
export const moneyGoalTypeSchema = z.enum(MONEY_GOAL_TYPES);
export type MoneyGoalType = z.infer<typeof moneyGoalTypeSchema>;

export const MONEY_GOAL_TYPE_META: Record<MoneyGoalType, EnumMeta> = {
  company: { label: 'Company', tone: 'success' },
  founder: { label: 'Founder', tone: 'info' },
  savings: { label: 'Savings', tone: 'completed' },
  revenue: { label: 'Revenue', tone: 'warn' },
  other: { label: 'Other', tone: 'muted' },
};

export const MONEY_GOAL_STATUSES = ['active', 'completed', 'paused', 'cancelled'] as const;
export const moneyGoalStatusSchema = z.enum(MONEY_GOAL_STATUSES);
export type MoneyGoalStatus = z.infer<typeof moneyGoalStatusSchema>;

export const MONEY_GOAL_STATUS_META: Record<MoneyGoalStatus, EnumMeta> = {
  active: { label: 'Active', tone: 'success' },
  completed: { label: 'Completed', tone: 'completed' },
  paused: { label: 'Paused', tone: 'muted' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

export const KNOWLEDGE_DOCUMENT_STATUSES = ['draft', 'published', 'archived'] as const;
export const knowledgeDocumentStatusSchema = z.enum(KNOWLEDGE_DOCUMENT_STATUSES);
export type KnowledgeDocumentStatus = z.infer<typeof knowledgeDocumentStatusSchema>;

export const KNOWLEDGE_DOCUMENT_STATUS_META: Record<KnowledgeDocumentStatus, EnumMeta> = {
  draft: { label: 'Draft', tone: 'warn' },
  published: { label: 'Published', tone: 'success' },
  archived: { label: 'Archived', tone: 'muted' },
};

export const AI_MESSAGE_ROLES = ['system', 'user', 'assistant', 'tool'] as const;
export const aiMessageRoleSchema = z.enum(AI_MESSAGE_ROLES);
export type AiMessageRole = z.infer<typeof aiMessageRoleSchema>;

export const NOTIFICATION_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export const notificationPrioritySchema = z.enum(NOTIFICATION_PRIORITIES);
export type NotificationPriority = z.infer<typeof notificationPrioritySchema>;

export const NOTIFICATION_PRIORITY_META: Record<NotificationPriority, EnumMeta> = {
  low: { label: 'Low', tone: 'muted' },
  normal: { label: 'Normal', tone: 'info' },
  high: { label: 'High', tone: 'warn' },
  urgent: { label: 'Urgent', tone: 'solid' },
};

export const NOTIFICATION_TYPES = [
  'task',
  'project',
  'client',
  'payment',
  'workflow',
  'inbox',
  'system',
] as const;
export const notificationTypeSchema = z.enum(NOTIFICATION_TYPES);
export type NotificationType = z.infer<typeof notificationTypeSchema>;

export const NOTIFICATION_TYPE_META: Record<NotificationType, EnumMeta> = {
  task: { label: 'Task', tone: 'info' },
  project: { label: 'Project', tone: 'warn' },
  client: { label: 'Client', tone: 'info' },
  payment: { label: 'Payment', tone: 'success' },
  workflow: { label: 'Workflow', tone: 'info' },
  inbox: { label: 'Inbox', tone: 'warn' },
  system: { label: 'System', tone: 'muted' },
};

export const AVAILABILITY_STATUSES = ['available', 'unavailable'] as const;
export const availabilityStatusSchema = z.enum(AVAILABILITY_STATUSES);
export type AvailabilityStatus = z.infer<typeof availabilityStatusSchema>;

export const AVAILABILITY_STATUS_META: Record<AvailabilityStatus, EnumMeta> = {
  available: { label: 'Available', tone: 'success' },
  unavailable: { label: 'Unavailable', tone: 'danger' },
};

/* ========================================================================== */
/* Unified Registry for StatusBadge / PriorityPill                            */
/* ========================================================================== */

export const STATUS_DOMAINS = {
  org_member_role: ORG_MEMBER_ROLE_META,
  org_member: ORG_MEMBER_STATUS_META,
  task: TASK_STATUS_META,
  task_priority: TASK_PRIORITY_META,
  task_type: TASK_TYPE_META,
  ai_priority: AI_PRIORITY_LEVEL_META,
  escalation: ESCALATION_STATE_META,
  inbox: INBOX_STATUS_META,
  inbox_source: INBOX_SOURCE_TYPE_META,
  resource_type: RESOURCE_TYPE_META,
  voice_note: VOICE_NOTE_STATUS_META,
  voice_note_transcript: VOICE_NOTE_TRANSCRIPT_STATUS_META,
  workflow_template: WORKFLOW_TEMPLATE_STATUS_META,
  workflow_run: WORKFLOW_RUN_STATUS_META,
  workflow_step: WORKFLOW_STEP_STATUS_META,
  client: CLIENT_STATUS_META,
  client_shared_item: CLIENT_SHARED_ITEM_STATUS_META,
  project: PROJECT_STATUS_META,
  project_milestone: PROJECT_MILESTONE_STATUS_META,
  project_deliverable: PROJECT_DELIVERABLE_STATUS_META,
  editor: EDITOR_STATUS_META,
  editor_payable: EDITOR_PAYABLE_STATUS_META,
  financial_account_type: FINANCIAL_ACCOUNT_TYPE_META,
  financial_category_type: FINANCIAL_CATEGORY_TYPE_META,
  invoice: INVOICE_STATUS_META,
  payment_type: PAYMENT_TYPE_META,
  payment: PAYMENT_STATUS_META,
  company_expense: COMPANY_EXPENSE_STATUS_META,
  founder_transaction_type: FOUNDER_TRANSACTION_TYPE_META,
  journal_entry: JOURNAL_ENTRY_STATUS_META,
  vault_sensitivity: VAULT_SENSITIVITY_META,
  money_goal_type: MONEY_GOAL_TYPE_META,
  money_goal: MONEY_GOAL_STATUS_META,
  knowledge_document: KNOWLEDGE_DOCUMENT_STATUS_META,
  notification_priority: NOTIFICATION_PRIORITY_META,
  notification_type: NOTIFICATION_TYPE_META,
  availability: AVAILABILITY_STATUS_META,
} as const;

export type StatusDomain = keyof typeof STATUS_DOMAINS;

/** Title-cases unknown fallback values like `in_review` → `In Review`. */
function fallbackLabel(value: string): string {
  if (!value) return 'Unknown';
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Looks up display label & semantic badge tone for any domain/value pair.
 * Falls back gracefully to a muted badge if a newer DB status appears before
 * the client updates.
 */
export function getStatusMeta(domain: StatusDomain, value: string): EnumMeta {
  const table = STATUS_DOMAINS[domain] as Record<string, EnumMeta>;
  return table[value] ?? { label: fallbackLabel(value), tone: 'muted' };
}

/** Looks up the canonical §2.6 priority pill metadata. */
export function getPriorityMeta(priority: string): EnumMeta {
  return (
    (TASK_PRIORITY_META as Record<string, EnumMeta>)[priority] ?? {
      label: fallbackLabel(priority),
      tone: 'muted',
    }
  );
}
