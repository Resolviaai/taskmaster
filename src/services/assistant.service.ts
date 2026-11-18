import {
  isMissingSchemaError,
  normalizeSupabaseError,
  nowIso,
  subDecimalStrings,
  sumDecimalStrings,
  validateInput,
} from '@/lib/api';
import { formatInr } from '@/lib/format';
import { evaluateTaskPriority, sortByPriorityEvaluation } from '@/lib/priority-engine';
import { supabase } from '@/lib/supabase';
import {
  assertReadOnlyAssistantTool,
  ASSISTANT_TOOL_LABELS,
  assistantFeedbackSchema,
  classifyAssistantPrompt,
  confirmDraftTaskSchema,
  createMemoryItemSchema,
  detectUnsafeAssistantRequest,
  parseAssistantMessageMetadata,
  parseDraftTaskFromPrompt,
  renameConversationSchema,
  sendAssistantMessageSchema,
  toggleConversationArchiveTitle,
  updateMemoryItemSchema,
  type AiMemoryType,
  type AssistantFeedbackInput,
  type AssistantMessageMetadata,
  type AssistantSourceLink,
  type AssistantTaskDraft,
  type AssistantToolName,
  type AssistantToolSummary,
  type ConfirmDraftTaskInput,
  type CreateMemoryItemInput,
  type UpdateMemoryItemInput,
} from '@/schemas/assistant.schema';
import type { TaskPriority, TaskStatus } from '@/schemas/enums';
import { createTask } from '@/services/tasks.service';
import type { Database, Json } from '@/types/database.types';

/* ========================================================================== */
/* Exported Domain Types                                                      */
/* ========================================================================== */

export type AiConversationRow = Database['public']['Tables']['ai_conversations']['Row'];
export type AiMessageRow = Database['public']['Tables']['ai_messages']['Row'];
export type AiToolExecutionRow = Database['public']['Tables']['ai_tool_executions']['Row'];
export type AiFeedbackRow = Database['public']['Tables']['ai_feedback']['Row'];
export type AiMemoryItemRow = Database['public']['Tables']['ai_memory_items']['Row'];

export interface EnrichedAiMessage extends AiMessageRow {
  parsedMetadata: AssistantMessageMetadata;
  userRating: 1 | 5 | null;
}

export interface ConversationThreadData {
  messages: EnrichedAiMessage[];
  toolExecutions: AiToolExecutionRow[];
}

export interface SendPromptResult {
  conversation: AiConversationRow;
  userMessage: EnrichedAiMessage;
  assistantMessage: EnrichedAiMessage;
}

export interface ConfirmDraftTaskResult {
  taskId: string;
  taskTitle: string;
  updatedMessage: EnrichedAiMessage;
}

export interface EdgeAssistantReply {
  reply: string;
  model: string;
  provider: string;
  inputTokens: number;
  outputTokens: number;
}

/* ========================================================================== */
/* Optional Gemini Edge Function Bridge (Strict Server-Side API Key)          */
/* ========================================================================== */

const EDGE_AI_TIMEOUT_MS = 12_000;

/**
 * Session-scoped capability cache for the optional `ai-assistant` Edge Function.
 * Starts `null` (unknown); switches to `false` on 404/503/network unavailability
 * so subsequent prompts fall back instantly to the deterministic RLS engine.
 */
let edgeAiAvailable: boolean | null = null;

export function resetEdgeAiAvailabilityCache(): void {
  edgeAiAvailable = null;
}

export function parseEdgeAssistantResponse(raw: unknown): EdgeAssistantReply | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const reply = typeof obj.reply === 'string' ? obj.reply.trim() : '';
  if (!reply) return null;

  const model =
    typeof obj.model === 'string' && obj.model.trim().length > 0
      ? obj.model.trim()
      : 'gemini-2.5-flash';
  const provider =
    typeof obj.provider === 'string' && obj.provider.trim().length > 0
      ? obj.provider.trim()
      : 'gemini-edge';
  const inputTokens =
    typeof obj.inputTokens === 'number' && Number.isFinite(obj.inputTokens) && obj.inputTokens >= 0
      ? Math.round(obj.inputTokens)
      : 0;
  const outputTokens =
    typeof obj.outputTokens === 'number' && Number.isFinite(obj.outputTokens) && obj.outputTokens >= 0
      ? Math.round(obj.outputTokens)
      : 0;

  return { reply, model, provider, inputTokens, outputTokens };
}

function isPermanentEdgeUnavailable(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as Record<string, unknown>;
  const name = typeof rec.name === 'string' ? rec.name : '';
  const msg = typeof rec.message === 'string' ? rec.message.toLowerCase() : '';
  const ctx = rec.context as Record<string, unknown> | undefined;
  const status = typeof ctx?.status === 'number' ? ctx.status : undefined;

  if (status === 404 || status === 503) return true;
  if (name === 'FunctionsFetchError') return true;
  if (msg.includes('failed to send a request') || msg.includes('not configured')) return true;
  return false;
}

async function invokeEdgeAssistant(
  body: Record<string, unknown>,
): Promise<EdgeAssistantReply | null> {
  if (edgeAiAvailable === false) return null;

  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const invokePromise = supabase.functions.invoke('ai-assistant', { body });
    const timeoutPromise = new Promise<{ data: null; error: Error }>((resolve) => {
      timer = setTimeout(
        () => resolve({ data: null, error: new Error('Edge AI timeout') }),
        EDGE_AI_TIMEOUT_MS,
      );
    });

    const { data, error } = await Promise.race([invokePromise, timeoutPromise]);
    if (error) {
      if (isPermanentEdgeUnavailable(error)) {
        edgeAiAvailable = false;
      }
      return null;
    }

    const parsed = parseEdgeAssistantResponse(data);
    if (parsed) {
      edgeAiAvailable = true;
    }
    return parsed;
  } catch (err) {
    if (isPermanentEdgeUnavailable(err)) {
      edgeAiAvailable = false;
    }
    return null;
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

/**
 * Optional LLM task-priority advice via server-side Gemini Edge Function.
 * Always returns `null` cleanly if the Edge Function is not deployed or unavailable;
 * deterministic P0-P4 priority evaluation always works offline/locally.
 */
export async function requestAiTaskPriorityAdvice(params: {
  organizationId: string;
  taskContext: Record<string, unknown>;
}): Promise<{ advice: string; model: string } | null> {
  const result = await invokeEdgeAssistant({
    mode: 'prioritize',
    organizationId: params.organizationId,
    taskContext: params.taskContext,
  });
  if (!result) return null;
  return { advice: result.reply, model: result.model };
}

/* ========================================================================== */
/* Explicit Column Lists (Zero SELECT *)                                      */
/* ========================================================================== */

const CONVERSATION_COLUMNS = 'id, organization_id, user_id, title, created_at, updated_at';
const MESSAGE_COLUMNS = 'id, organization_id, conversation_id, role, content, metadata, created_at';
const TOOL_EXECUTION_COLUMNS =
  'id, organization_id, conversation_id, tool_name, input_data, output_data, status, created_at';
const FEEDBACK_COLUMNS = 'id, organization_id, message_id, user_id, rating, feedback, created_at';
const MEMORY_COLUMNS =
  'id, organization_id, content, memory_type, source, approved_by, created_at, updated_at';

const TASK_BASE_COLUMNS =
  'id, title, description, status, priority, task_type, due_at, estimated_minutes, created_at, updated_at';
const TASK_EXTENDED_COLUMNS =
  'id, title, description, status, priority, task_type, due_at, estimated_minutes, created_at, updated_at, client_id, last_acted_at';

/* ========================================================================== */
/* Internal Helpers                                                           */
/* ========================================================================== */

interface OpenTaskReadRow {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  task_type: string;
  due_at: string | null;
  estimated_minutes: number | null;
  created_at: string;
  updated_at: string;
  client_id?: string | null;
  last_acted_at?: string | null;
}

interface ToolRunOutput {
  toolName: AssistantToolName;
  markdown: string;
  itemCount: number;
  sources: AssistantSourceLink[];
  taskDraft?: AssistantTaskDraft;
  summaryData: Record<string, Json>;
}

function formatMoneyByCurrency(amount: string, currency: string): string {
  const code = currency.trim().toUpperCase();
  if (code === 'INR') return formatInr(amount);
  return `${code} ${amount}`;
}

function getCurrentMonthDateRange(now: Date): { startDate: string; endDate: string; label: string } {
  const year = now.getFullYear();
  const month = now.getMonth();
  const startDate = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const lastDay = new Date(year, month + 1, 0).getDate();
  const endDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  const label = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(now);
  return { startDate, endDate, label };
}

function formatShortDate(iso: string | null): string {
  if (!iso) return 'No due date';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'No due date';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms));
}

function deriveConversationTitle(prompt: string): string {
  const clean = prompt.trim().replace(/\s+/g, ' ');
  if (clean.length <= 64) return clean;
  return `${clean.slice(0, 63).trimEnd()}…`;
}

function enrichMessage(row: AiMessageRow, userRating: 1 | 5 | null = null): EnrichedAiMessage {
  return {
    ...row,
    parsedMetadata: parseAssistantMessageMetadata(row.metadata),
    userRating,
  };
}

async function fetchOpenOrgTasks(organizationId: string): Promise<OpenTaskReadRow[]> {
  const extendedRes = await supabase
    .from('tasks')
    .select(TASK_EXTENDED_COLUMNS)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .not('status', 'in', '(completed,cancelled)')
    .order('due_at', { ascending: true, nullsFirst: false })
    .limit(60);

  if (!extendedRes.error) {
    return (extendedRes.data ?? []) as OpenTaskReadRow[];
  }

  if (isMissingSchemaError(extendedRes.error)) {
    const baseRes = await supabase
      .from('tasks')
      .select(TASK_BASE_COLUMNS)
      .eq('organization_id', organizationId)
      .is('deleted_at', null)
      .not('status', 'in', '(completed,cancelled)')
      .order('due_at', { ascending: true, nullsFirst: false })
      .limit(60);

    if (baseRes.error) throw baseRes.error;
    return (baseRes.data ?? []) as OpenTaskReadRow[];
  }

  throw extendedRes.error;
}

async function logToolExecution(params: {
  organizationId: string;
  conversationId: string;
  toolName: string;
  inputData: Json;
  outputData: Json;
  status: 'completed' | 'failed' | 'blocked';
}): Promise<void> {
  const { error } = await supabase.from('ai_tool_executions').insert({
    organization_id: params.organizationId,
    conversation_id: params.conversationId,
    tool_name: params.toolName,
    input_data: params.inputData,
    output_data: params.outputData,
    status: params.status,
    created_at: nowIso(),
  });

  if (error) {
    console.error('[assistant.service] failed to log ai_tool_executions:', error.message);
  }
}

/* ========================================================================== */
/* Strictly Read-Only Operational Tools (RLS-Scoped, Zero Vault Content)      */
/* ========================================================================== */

async function runSummarizeUrgentTasks(
  organizationId: string,
  now: Date,
): Promise<ToolRunOutput> {
  const tasks = await fetchOpenOrgTasks(organizationId);
  const evaluated = sortByPriorityEvaluation(
    tasks.map((task) => ({
      id: task.id,
      dueAt: task.due_at,
      createdAt: task.created_at,
      task,
      evaluation: evaluateTaskPriority({
        title: task.title,
        description: task.description,
        status: task.status as TaskStatus,
        currentPriority: task.priority as TaskPriority,
        taskType: task.task_type,
        dueAt: task.due_at,
        createdAt: task.created_at,
        lastActedAt: task.last_acted_at ?? task.updated_at,
        estimatedMinutes: task.estimated_minutes,
        hasClient: Boolean(task.client_id),
        now,
      }),
    })),
  );

  const urgentItems = evaluated.filter(
    (item) =>
      item.evaluation.level === 'P0' ||
      item.evaluation.level === 'P1' ||
      item.evaluation.shouldEscalate ||
      item.task.priority === 'urgent',
  );
  const topList = (urgentItems.length > 0 ? urgentItems : evaluated).slice(0, 6);

  const sources: AssistantSourceLink[] = topList.map((item) => ({
    label: item.task.title,
    href: `/tasks?task=${item.task.id}`,
    kind: item.evaluation.level,
  }));

  if (topList.length === 0) {
    return {
      toolName: 'summarize_urgent_tasks',
      markdown:
        '### Urgent priorities\n\nNo open tasks right now. Head to [Tasks](/tasks) when you are ready to capture new work.',
      itemCount: 0,
      sources: [{ label: 'Open Tasks', href: '/tasks', kind: 'module' }],
      summaryData: { openTasks: 0, urgentCount: 0 },
    };
  }

  const lines = topList.map((item, idx) => {
    const dueText = item.task.due_at ? `Due ${formatShortDate(item.task.due_at)}` : 'No due date';
    const escBadge =
      item.evaluation.escalationState === 'overdue'
        ? ' · **Overdue**'
        : item.evaluation.escalationState === 'escalated'
          ? ' · **Escalated**'
          : '';
    return `${idx + 1}. **[${item.task.title}](/tasks?task=${item.task.id})** — \`${item.evaluation.level} · ${item.evaluation.score}/100\` (${dueText}${escBadge})\n   - ${item.evaluation.summary}`;
  });

  const heading =
    urgentItems.length > 0
      ? `### Urgent priorities (${urgentItems.length} P0/P1 or escalated out of ${tasks.length} open)`
      : `### Top open tasks (${tasks.length} open, no P0/P1 alerts right now)`;

  return {
    toolName: 'summarize_urgent_tasks',
    markdown: `${heading}\n\n${lines.join('\n')}`,
    itemCount: topList.length,
    sources,
    summaryData: { openTasks: tasks.length, urgentCount: urgentItems.length },
  };
}

async function runSummarizeOverdueCommitments(
  organizationId: string,
  now: Date,
): Promise<ToolRunOutput> {
  const [tasks, pendingSharingRes, clientsRes] = await Promise.all([
    fetchOpenOrgTasks(organizationId),
    supabase
      .from('client_shared_items')
      .select('id, client_id, title, current_version, status, created_at')
      .eq('organization_id', organizationId)
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .limit(20),
    supabase
      .from('clients')
      .select('id, name')
      .eq('organization_id', organizationId)
      .is('deleted_at', null)
      .limit(100),
  ]);

  if (pendingSharingRes.error) throw pendingSharingRes.error;

  const clientNameById = new Map<string, string>(
    (clientsRes.data ?? []).map((c) => [c.id, c.name]),
  );

  const atRiskTasks = sortByPriorityEvaluation(
    tasks.map((task) => ({
      id: task.id,
      dueAt: task.due_at,
      createdAt: task.created_at,
      task,
      evaluation: evaluateTaskPriority({
        title: task.title,
        description: task.description,
        status: task.status as TaskStatus,
        currentPriority: task.priority as TaskPriority,
        taskType: task.task_type,
        dueAt: task.due_at,
        createdAt: task.created_at,
        lastActedAt: task.last_acted_at ?? task.updated_at,
        estimatedMinutes: task.estimated_minutes,
        hasClient: Boolean(task.client_id),
        now,
      }),
    })),
  ).filter(
    (item) =>
      item.evaluation.escalationState === 'overdue' ||
      item.evaluation.escalationState === 'escalated' ||
      item.evaluation.escalationState === 'at_risk',
  );

  const pendingShares = pendingSharingRes.data ?? [];
  const sections: string[] = [];
  const sources: AssistantSourceLink[] = [];

  if (atRiskTasks.length > 0) {
    const taskLines = atRiskTasks.slice(0, 6).map((item) => {
      sources.push({
        label: item.task.title,
        href: `/tasks?task=${item.task.id}`,
        kind: item.evaluation.escalationState,
      });
      return `- **[${item.task.title}](/tasks?task=${item.task.id})** (\`${item.evaluation.escalationState}\` · ${item.evaluation.level}) — ${item.evaluation.summary}`;
    });
    sections.push(`**Overdue or at-risk tasks (${atRiskTasks.length})**\n${taskLines.join('\n')}`);
  } else {
    sections.push('**Overdue or at-risk tasks:** None right now.');
  }

  if (pendingShares.length > 0) {
    const shareLines = pendingShares.slice(0, 6).map((item) => {
      const clientLabel = clientNameById.get(item.client_id) ?? 'Client';
      sources.push({
        label: `${clientLabel}: ${item.title}`,
        href: '/client-sharing',
        kind: 'pending_share',
      });
      return `- **${item.title}** for [${clientLabel}](/clients/${item.client_id}) — pending delivery${item.current_version ? ` (${item.current_version})` : ''}`;
    });
    sections.push(
      `**Pending client deliveries (${pendingShares.length})** · [Open Client Sharing](/client-sharing)\n${shareLines.join('\n')}`,
    );
  } else {
    sections.push('**Pending client deliveries:** All tracked client items have been shared.');
  }

  return {
    toolName: 'summarize_overdue_commitments',
    markdown: `### Overdue & at-risk commitments\n\n${sections.join('\n\n')}`,
    itemCount: atRiskTasks.length + pendingShares.length,
    sources:
      sources.length > 0
        ? sources
        : [{ label: 'Client Sharing', href: '/client-sharing', kind: 'module' }],
    summaryData: {
      atRiskTasks: atRiskTasks.length,
      pendingClientDeliveries: pendingShares.length,
    },
  };
}

async function runSummarizeClientDelivery(organizationId: string): Promise<ToolRunOutput> {
  const [clientsRes, projectsRes, deliverablesRes] = await Promise.all([
    supabase
      .from('clients')
      .select('id, name, company_name, status')
      .eq('organization_id', organizationId)
      .is('deleted_at', null)
      .order('name', { ascending: true })
      .limit(50),
    supabase
      .from('projects')
      .select('id, name, client_id, status, priority, due_date')
      .eq('organization_id', organizationId)
      .in('status', ['active', 'planning', 'on_hold'])
      .order('due_date', { ascending: true, nullsFirst: false })
      .limit(30),
    supabase
      .from('project_deliverables')
      .select('id, project_id, status')
      .eq('organization_id', organizationId)
      .limit(200),
  ]);

  if (clientsRes.error) throw clientsRes.error;
  if (projectsRes.error) throw projectsRes.error;
  if (deliverablesRes.error) throw deliverablesRes.error;

  const clients = clientsRes.data ?? [];
  const projects = projectsRes.data ?? [];
  const deliverables = deliverablesRes.data ?? [];

  const clientMap = new Map(clients.map((c) => [c.id, c.name]));
  const activeClients = clients.filter((c) => c.status === 'active');
  const pipelineClients = clients.filter((c) => c.status === 'prospect');

  const delivCounts = new Map<string, { total: number; delivered: number }>();
  for (const d of deliverables) {
    const entry = delivCounts.get(d.project_id) ?? { total: 0, delivered: 0 };
    entry.total += 1;
    if (d.status === 'delivered') entry.delivered += 1;
    delivCounts.set(d.project_id, entry);
  }

  const sources: AssistantSourceLink[] = [];
  const projectLines = projects.slice(0, 8).map((project) => {
    const clientName = project.client_id ? clientMap.get(project.client_id) : null;
    const progress = delivCounts.get(project.id) ?? { total: 0, delivered: 0 };
    const progressLabel =
      progress.total > 0
        ? `${progress.delivered}/${progress.total} deliverables`
        : 'No deliverables tracked';
    const dueLabel = project.due_date ? ` · due ${project.due_date}` : '';
    sources.push({
      label: project.name,
      href: `/projects/${project.id}`,
      kind: 'project',
    });
    return `- **[${project.name}](/projects/${project.id})**${clientName ? ` (${clientName})` : ''} — \`${project.status}\` · ${progressLabel}${dueLabel}`;
  });

  const summaryLine = `**Clients:** ${activeClients.length} active · ${pipelineClients.length} in pipeline · ${clients.length} total ([Clients CRM](/clients))`;
  const projectsBlock =
    projectLines.length > 0
      ? `**Active & upcoming projects (${projects.length})** · [All Projects](/projects)\n${projectLines.join('\n')}`
      : 'No active or planning projects right now ([Create a project](/projects)).';

  return {
    toolName: 'summarize_client_delivery',
    markdown: `### Client & project delivery status\n\n${summaryLine}\n\n${projectsBlock}`,
    itemCount: activeClients.length + projects.length,
    sources:
      sources.length > 0
        ? sources
        : [
            { label: 'Clients CRM', href: '/clients', kind: 'module' },
            { label: 'Projects', href: '/projects', kind: 'module' },
          ],
    summaryData: {
      activeClients: activeClients.length,
      pipelineClients: pipelineClients.length,
      activeProjects: projects.length,
    },
  };
}

async function runSummarizeMonthCashflow(
  organizationId: string,
  now: Date,
): Promise<ToolRunOutput> {
  const { startDate, endDate, label } = getCurrentMonthDateRange(now);

  const [monthRpcRes, goalRpcRes, accountsRes, payablesRes] = await Promise.all([
    supabase.rpc('get_month_money_summary', { p_organization_id: organizationId }),
    supabase.rpc('get_active_money_goal', { p_organization_id: organizationId }),
    supabase
      .from('financial_accounts')
      .select('id, name, current_balance, currency, is_active')
      .eq('organization_id', organizationId)
      .eq('is_active', true),
    supabase
      .from('editor_payables')
      .select('id, amount, currency, status')
      .eq('organization_id', organizationId)
      .in('status', ['pending', 'partially_paid']),
  ]);

  let incomeReceived: string | null = null;
  let expensesPaid: string | null = null;
  let profit: string | null = null;
  let monthFetchError = false;

  if (!monthRpcRes.error && Array.isArray(monthRpcRes.data) && monthRpcRes.data[0]) {
    incomeReceived = monthRpcRes.data[0].income_received;
    expensesPaid = monthRpcRes.data[0].expenses_paid;
    profit = monthRpcRes.data[0].profit;
  } else {
    // Exact BigInt fallback scoped to current month completed INR payments
    const paymentsRes = await supabase
      .from('payment_records')
      .select('payment_type, amount, currency, status, payment_date')
      .eq('organization_id', organizationId)
      .eq('status', 'completed')
      .gte('payment_date', startDate)
      .lte('payment_date', endDate);

    if (paymentsRes.error) {
      monthFetchError = true;
    } else {
      const rows = paymentsRes.data ?? [];
      const inflows = rows
        .filter(
          (r) =>
            r.currency.toUpperCase() === 'INR' &&
            (r.payment_type === 'client_payment' || r.payment_type === 'company_income'),
        )
        .map((r) => r.amount);
      const outflows = rows
        .filter(
          (r) =>
            r.currency.toUpperCase() === 'INR' &&
            (r.payment_type === 'company_expense' || r.payment_type === 'editor_payment'),
        )
        .map((r) => r.amount);
      incomeReceived = sumDecimalStrings(inflows, 2);
      expensesPaid = sumDecimalStrings(outflows, 2);
      profit = subDecimalStrings(incomeReceived, expensesPaid, 2);
    }
  }

  // Group cash balances by currency using exact BigInt math (never mix currencies)
  const cashByCurrency = new Map<string, string[]>();
  if (!accountsRes.error && accountsRes.data) {
    for (const acc of accountsRes.data) {
      const cur = acc.currency.trim().toUpperCase();
      const list = cashByCurrency.get(cur) ?? [];
      list.push(acc.current_balance);
      cashByCurrency.set(cur, list);
    }
  }
  const cashSummaryParts = Array.from(cashByCurrency.entries()).map(([cur, vals]) =>
    formatMoneyByCurrency(sumDecimalStrings(vals, 2), cur),
  );

  // Group open editor payables by currency using exact BigInt math
  const payablesByCurrency = new Map<string, string[]>();
  const openPayablesCount = payablesRes.data?.length ?? 0;
  if (!payablesRes.error && payablesRes.data) {
    for (const p of payablesRes.data) {
      const cur = p.currency.trim().toUpperCase();
      const list = payablesByCurrency.get(cur) ?? [];
      list.push(p.amount);
      payablesByCurrency.set(cur, list);
    }
  }
  const payableSummaryParts = Array.from(payablesByCurrency.entries()).map(([cur, vals]) =>
    formatMoneyByCurrency(sumDecimalStrings(vals, 2), cur),
  );

  const lines: string[] = [];
  if (monthFetchError || incomeReceived === null || expensesPaid === null || profit === null) {
    lines.push('- **Monthly cash flow:** Unable to load figures right now. Check [Finance](/finance).');
  } else {
    lines.push(`- **Income received (${label}):** ${formatInr(incomeReceived)}`);
    lines.push(`- **Expenses (paid):** ${formatInr(expensesPaid)}`);
    lines.push(`- **Profit (received − paid):** ${formatInr(profit)}`);
  }

  lines.push(
    `- **Cash balance (as of today):** ${cashSummaryParts.length > 0 ? cashSummaryParts.join(' · ') : 'No active accounts configured'}`,
  );
  lines.push(
    `- **Editor payments outstanding:** ${openPayablesCount > 0 ? `${payableSummaryParts.join(' · ')} (${openPayablesCount} open)` : 'None pending'} · [Editors](/editors)`,
  );

  const activeGoal =
    !goalRpcRes.error && Array.isArray(goalRpcRes.data) && goalRpcRes.data[0]
      ? goalRpcRes.data[0]
      : null;

  if (activeGoal) {
    lines.push(
      `- **Active money goal:** ${activeGoal.title} — ${formatMoneyByCurrency(activeGoal.contributed_amount, activeGoal.currency)} / ${formatMoneyByCurrency(activeGoal.target_amount, activeGoal.currency)} (${Math.round(activeGoal.progress_percent)}%) · [Money Goals](/money-goals)`,
    );
  }

  return {
    toolName: 'summarize_month_cashflow',
    markdown: `### Cash flow & financial snapshot (${label})\n\n${lines.join('\n')}\n\nOpen [Finance](/finance) for the full ledger, invoices, and account breakdown.`,
    itemCount: (accountsRes.data?.length ?? 0) + openPayablesCount,
    sources: [
      { label: 'Finance Overview', href: '/finance', kind: 'module' },
      { label: 'Editor Payables', href: '/editors', kind: 'module' },
      { label: 'Money Goals', href: '/money-goals', kind: 'module' },
    ],
    summaryData: {
      month: label,
      openEditorPayables: openPayablesCount,
      hasActiveGoal: Boolean(activeGoal),
    },
  };
}

async function runSearchKnowledgeAndResources(
  organizationId: string,
  searchQuery: string | null,
): Promise<ToolRunOutput> {
  const [docsRes, resourcesRes, inboxRes] = await Promise.all([
    supabase
      .from('knowledge_documents')
      .select('id, title, description, status, updated_at')
      .eq('organization_id', organizationId)
      .neq('status', 'archived')
      .order('updated_at', { ascending: false })
      .limit(25),
    supabase
      .from('resources')
      .select('id, title, url, resource_type, is_favorite')
      .eq('organization_id', organizationId)
      .is('archived_at', null)
      .order('updated_at', { ascending: false })
      .limit(25),
    supabase
      .from('inbox_items')
      .select('id, title, sender, status, priority')
      .eq('organization_id', organizationId)
      .in('status', ['unprocessed', 'pending'])
      .order('created_at', { ascending: false })
      .limit(15),
  ]);

  if (docsRes.error) throw docsRes.error;
  if (resourcesRes.error) throw resourcesRes.error;
  if (inboxRes.error) throw inboxRes.error;

  const terms = searchQuery
    ? searchQuery
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length >= 2)
    : [];

  const matchesTerms = (haystack: string) =>
    terms.length === 0 || terms.some((t) => haystack.toLowerCase().includes(t));

  const docs = (docsRes.data ?? []).filter((d) =>
    matchesTerms(`${d.title} ${d.description ?? ''}`),
  );
  const resources = (resourcesRes.data ?? []).filter((r) =>
    matchesTerms(`${r.title} ${r.url ?? ''}`),
  );
  const inboxItems = (inboxRes.data ?? []).filter((i) =>
    matchesTerms(`${i.title} ${i.sender ?? ''}`),
  );

  const sources: AssistantSourceLink[] = [];
  const sections: string[] = [];

  if (docs.length > 0) {
    const docLines = docs.slice(0, 5).map((d) => {
      sources.push({ label: d.title, href: `/knowledge/${d.id}`, kind: 'sop' });
      return `- **[${d.title}](/knowledge/${d.id})** (\`${d.status}\`)${d.description ? ` — ${d.description}` : ''}`;
    });
    sections.push(`**Knowledge & SOPs (${docs.length})**\n${docLines.join('\n')}`);
  }

  if (resources.length > 0) {
    const resLines = resources.slice(0, 5).map((r) => {
      sources.push({ label: r.title, href: '/resources', kind: 'resource' });
      return `- **${r.title}** (\`${r.resource_type}\`) · [Open Resources](/resources)`;
    });
    sections.push(`**Saved resources (${resources.length})**\n${resLines.join('\n')}`);
  }

  if (inboxItems.length > 0) {
    const inboxLines = inboxItems.slice(0, 5).map((i) => {
      sources.push({ label: i.title, href: '/inbox', kind: 'inbox' });
      return `- **${i.title}**${i.sender ? ` (from ${i.sender})` : ''} — \`${i.status}\` · [Shared Inbox](/inbox)`;
    });
    sections.push(`**Unprocessed inbox items (${inboxItems.length})**\n${inboxLines.join('\n')}`);
  }

  const totalMatches = docs.length + resources.length + inboxItems.length;
  const body =
    sections.length > 0
      ? sections.join('\n\n')
      : searchQuery
        ? `No matching SOPs, saved resources, or open inbox items found for \`${searchQuery}\`. Note: restricted Vault contents are never searched by the assistant.`
        : 'No SOPs, saved resources, or unprocessed inbox items recorded yet.';

  return {
    toolName: 'search_knowledge_and_resources',
    markdown: `### Knowledge, resources & inbox${searchQuery ? ` (${searchQuery})` : ''}\n\n${body}`,
    itemCount: totalMatches,
    sources:
      sources.length > 0
        ? sources
        : [
            { label: 'Knowledge / SOPs', href: '/knowledge', kind: 'module' },
            { label: 'Resources', href: '/resources', kind: 'module' },
            { label: 'Shared Inbox', href: '/inbox', kind: 'module' },
          ],
    summaryData: {
      query: searchQuery,
      docs: docs.length,
      resources: resources.length,
      inbox: inboxItems.length,
    },
  };
}

async function runSummarizeTeamAvailability(
  organizationId: string,
  now: Date,
): Promise<ToolRunOutput> {
  const nextWeekIso = new Date(now.getTime() + 7 * 86_400_000).toISOString();

  const [entriesRes, membersRes] = await Promise.all([
    supabase
      .from('availability_entries')
      .select('id, user_id, status, starts_at, ends_at, all_day, reason')
      .eq('organization_id', organizationId)
      .gte('ends_at', now.toISOString())
      .lte('starts_at', nextWeekIso)
      .order('starts_at', { ascending: true })
      .limit(20),
    supabase
      .from('organization_members')
      .select('user_id')
      .eq('organization_id', organizationId)
      .eq('status', 'active'),
  ]);

  if (entriesRes.error) throw entriesRes.error;

  const memberIds = Array.from(new Set((membersRes.data ?? []).map((m) => m.user_id)));
  const profileNames = new Map<string, string>();
  if (memberIds.length > 0) {
    const profilesRes = await supabase
      .from('profiles')
      .select('id, full_name, email')
      .in('id', memberIds);
    for (const p of profilesRes.data ?? []) {
      profileNames.set(p.id, p.full_name?.trim() || p.email?.trim() || 'Founder');
    }
  }

  const entries = entriesRes.data ?? [];
  const lines = entries.map((entry) => {
    const name = profileNames.get(entry.user_id) ?? 'Founder';
    const windowText = `${formatShortDate(entry.starts_at)} – ${formatShortDate(entry.ends_at)}`;
    return `- **${name}** — \`${entry.status}\` (${windowText})${entry.reason ? `: ${entry.reason}` : ''}`;
  });

  const body =
    lines.length > 0
      ? lines.join('\n')
      : 'No scheduled availability changes or unavailable blocks in the next 7 days.';

  return {
    toolName: 'summarize_team_availability',
    markdown: `### Founder availability (next 7 days)\n\n${body}\n\nManage schedules in [Availability](/availability) or view workload in [Team](/team).`,
    itemCount: entries.length,
    sources: [
      { label: 'Availability', href: '/availability', kind: 'module' },
      { label: 'Team Overview', href: '/team', kind: 'module' },
    ],
    summaryData: { upcomingEntries: entries.length },
  };
}

function runDraftTaskProposal(prompt: string, now: Date): ToolRunOutput {
  const draft = parseDraftTaskFromPrompt(prompt, now);
  const dueLine = draft.due_at ? formatShortDate(draft.due_at) : 'Not set yet';

  return {
    toolName: 'draft_task_proposal',
    markdown: `### Draft task ready for review\n\nI prepared a task proposal below — **nothing has been written to Tasks yet**. Review or edit the details and click **Confirm & Create Task** when ready.\n\n- **Proposed title:** ${draft.title}\n- **AI recommendation:** \`${draft.ai_level} (${draft.ai_score}/100)\` → \`${draft.priority}\` priority\n- **Target due:** ${dueLine}\n- **Why:** ${draft.ai_reasoning}`,
    itemCount: 1,
    sources: [{ label: 'Tasks', href: '/tasks', kind: 'module' }],
    taskDraft: draft,
    summaryData: {
      aiLevel: draft.ai_level,
      aiScore: draft.ai_score,
      suggestedPriority: draft.priority,
    },
  };
}

/* ========================================================================== */
/* Conversations CRUD                                                         */
/* ========================================================================== */

export async function listConversations(
  organizationId: string,
  userId: string,
): Promise<AiConversationRow[]> {
  try {
    const { data, error } = await supabase
      .from('ai_conversations')
      .select(CONVERSATION_COLUMNS)
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .order('updated_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) throw error;
    return (data ?? []) as AiConversationRow[];
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

export async function createConversation(
  organizationId: string,
  userId: string,
  title?: string,
): Promise<AiConversationRow> {
  try {
    const now = nowIso();
    const { data, error } = await supabase
      .from('ai_conversations')
      .insert({
        organization_id: organizationId,
        user_id: userId,
        title: title?.trim() || 'New conversation',
        created_at: now,
        updated_at: now,
      })
      .select(CONVERSATION_COLUMNS)
      .single();

    if (error) throw error;
    return data as AiConversationRow;
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

export async function renameConversation(
  organizationId: string,
  conversationId: string,
  rawTitle: string,
): Promise<AiConversationRow> {
  const { title } = validateInput(renameConversationSchema, { title: rawTitle });

  try {
    const { data, error } = await supabase
      .from('ai_conversations')
      .update({ title, updated_at: nowIso() })
      .eq('id', conversationId)
      .eq('organization_id', organizationId)
      .select(CONVERSATION_COLUMNS)
      .single();

    if (error) throw error;
    return data as AiConversationRow;
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

export async function toggleArchiveConversation(
  organizationId: string,
  conversationId: string,
  currentTitle: string | null,
  archive: boolean,
): Promise<AiConversationRow> {
  try {
    const nextTitle = toggleConversationArchiveTitle(currentTitle, archive);
    const { data, error } = await supabase
      .from('ai_conversations')
      .update({ title: nextTitle, updated_at: nowIso() })
      .eq('id', conversationId)
      .eq('organization_id', organizationId)
      .select(CONVERSATION_COLUMNS)
      .single();

    if (error) throw error;
    return data as AiConversationRow;
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

export async function deleteConversation(
  organizationId: string,
  conversationId: string,
): Promise<void> {
  try {
    // Clean up child rows first to satisfy strict FKs safely
    const msgIdsRes = await supabase
      .from('ai_messages')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('conversation_id', conversationId);

    if (msgIdsRes.error) throw msgIdsRes.error;
    const msgIds = (msgIdsRes.data ?? []).map((m) => m.id);

    if (msgIds.length > 0) {
      const fbDel = await supabase
        .from('ai_feedback')
        .delete()
        .eq('organization_id', organizationId)
        .in('message_id', msgIds);
      if (fbDel.error) throw fbDel.error;
    }

    const [msgDel, toolDel] = await Promise.all([
      supabase
        .from('ai_messages')
        .delete()
        .eq('organization_id', organizationId)
        .eq('conversation_id', conversationId),
      supabase
        .from('ai_tool_executions')
        .delete()
        .eq('organization_id', organizationId)
        .eq('conversation_id', conversationId),
    ]);

    if (msgDel.error) throw msgDel.error;
    if (toolDel.error) throw toolDel.error;

    const convDel = await supabase
      .from('ai_conversations')
      .delete()
      .eq('id', conversationId)
      .eq('organization_id', organizationId);

    if (convDel.error) throw convDel.error;
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

/* ========================================================================== */
/* Thread Messages, Feedback & Prompt Orchestration                           */
/* ========================================================================== */

export async function listConversationThread(
  organizationId: string,
  conversationId: string,
  userId: string,
): Promise<ConversationThreadData> {
  try {
    const [messagesRes, toolsRes] = await Promise.all([
      supabase
        .from('ai_messages')
        .select(MESSAGE_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true })
        .limit(100),
      supabase
        .from('ai_tool_executions')
        .select(TOOL_EXECUTION_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    if (messagesRes.error) throw messagesRes.error;
    if (toolsRes.error) throw toolsRes.error;

    const rows = (messagesRes.data ?? []) as AiMessageRow[];
    const assistantMsgIds = rows.filter((r) => r.role === 'assistant').map((r) => r.id);

    const ratingByMessageId = new Map<string, 1 | 5>();
    if (assistantMsgIds.length > 0) {
      const feedbackRes = await supabase
        .from('ai_feedback')
        .select(FEEDBACK_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('user_id', userId)
        .in('message_id', assistantMsgIds);

      if (!feedbackRes.error && feedbackRes.data) {
        for (const fb of feedbackRes.data) {
          if (fb.rating === 1 || fb.rating === 5) {
            ratingByMessageId.set(fb.message_id, fb.rating);
          }
        }
      }
    }

    return {
      messages: rows.map((row) => enrichMessage(row, ratingByMessageId.get(row.id) ?? null)),
      toolExecutions: (toolsRes.data ?? []) as AiToolExecutionRow[],
    };
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

export async function sendAssistantPrompt(params: {
  organizationId: string;
  userId: string;
  conversationId?: string | null;
  prompt: string;
}): Promise<SendPromptResult> {
  const { content } = validateInput(sendAssistantMessageSchema, { content: params.prompt });

  try {
    const now = new Date();
    const nowTimestamp = now.toISOString();

    let conversation: AiConversationRow;
    if (params.conversationId) {
      const existingRes = await supabase
        .from('ai_conversations')
        .select(CONVERSATION_COLUMNS)
        .eq('id', params.conversationId)
        .eq('organization_id', params.organizationId)
        .single();
      if (existingRes.error) throw existingRes.error;
      conversation = existingRes.data as AiConversationRow;

      // Auto-title an untitled conversation from its first prompt
      if (!conversation.title || conversation.title === 'New conversation') {
        const renamed = await supabase
          .from('ai_conversations')
          .update({ title: deriveConversationTitle(content), updated_at: nowTimestamp })
          .eq('id', conversation.id)
          .eq('organization_id', params.organizationId)
          .select(CONVERSATION_COLUMNS)
          .single();
        if (!renamed.error && renamed.data) {
          conversation = renamed.data as AiConversationRow;
        }
      }
    } else {
      conversation = await createConversation(
        params.organizationId,
        params.userId,
        deriveConversationTitle(content),
      );
    }

    // 1. Persist user message
    const userMsgRes = await supabase
      .from('ai_messages')
      .insert({
        organization_id: params.organizationId,
        conversation_id: conversation.id,
        role: 'user',
        content,
        metadata: {},
        created_at: nowTimestamp,
      })
      .select(MESSAGE_COLUMNS)
      .single();

    if (userMsgRes.error) throw userMsgRes.error;
    const userMessage = enrichMessage(userMsgRes.data as AiMessageRow);

    // 2. Guardrail check: block destructive DB requests and Vault secret reads
    const safetyCheck = detectUnsafeAssistantRequest(content);
    if (safetyCheck.blocked && safetyCheck.message) {
      await logToolExecution({
        organizationId: params.organizationId,
        conversationId: conversation.id,
        toolName: 'safety_guardrail',
        inputData: { promptPreview: content.slice(0, 120) },
        outputData: { reason: safetyCheck.reason ?? 'blocked' },
        status: 'blocked',
      });

      const blockedMetadata: AssistantMessageMetadata = {
        toolsUsed: [
          {
            toolName: 'safety_guardrail',
            label:
              safetyCheck.reason === 'vault_restricted'
                ? 'Vault privacy guardrail (blocked)'
                : 'Read-only safety guardrail (blocked)',
            status: 'blocked',
          },
        ],
        sources:
          safetyCheck.reason === 'vault_restricted'
            ? [{ label: 'Open Vault', href: '/vault', kind: 'module' }]
            : [],
        taskDraft: null,
        createdTaskId: null,
        createdTaskTitle: null,
        memoryAppliedCount: 0,
        guardrailBlocked: safetyCheck.reason,
      };

      const assistantBlockedRes = await supabase
        .from('ai_messages')
        .insert({
          organization_id: params.organizationId,
          conversation_id: conversation.id,
          role: 'assistant',
          content: safetyCheck.message,
          metadata: blockedMetadata as unknown as Json,
          created_at: nowIso(),
        })
        .select(MESSAGE_COLUMNS)
        .single();

      if (assistantBlockedRes.error) throw assistantBlockedRes.error;

      return {
        conversation,
        userMessage,
        assistantMessage: enrichMessage(assistantBlockedRes.data as AiMessageRow),
      };
    }

    // 3. Load active workspace memory items (approved context)
    const memoryRes = await supabase
      .from('ai_memory_items')
      .select('id, content, memory_type')
      .eq('organization_id', params.organizationId)
      .neq('memory_type', 'archived')
      .order('updated_at', { ascending: false })
      .limit(10);

    const activeMemories = !memoryRes.error && memoryRes.data ? memoryRes.data : [];

    // 4. Classify intent & run allowlisted read-only tools
    const { tools, searchQuery } = classifyAssistantPrompt(content);
    const toolsUsed: AssistantToolSummary[] = [];
    const collectedSources: AssistantSourceLink[] = [];
    const markdownSections: string[] = [];
    let taskDraft: AssistantTaskDraft | null = null;

    for (const rawToolName of tools) {
      const toolName = assertReadOnlyAssistantTool(rawToolName);
      const label = ASSISTANT_TOOL_LABELS[toolName];

      try {
        let output: ToolRunOutput;
        switch (toolName) {
          case 'summarize_urgent_tasks':
            output = await runSummarizeUrgentTasks(params.organizationId, now);
            break;
          case 'summarize_overdue_commitments':
            output = await runSummarizeOverdueCommitments(params.organizationId, now);
            break;
          case 'summarize_client_delivery':
            output = await runSummarizeClientDelivery(params.organizationId);
            break;
          case 'summarize_month_cashflow':
            output = await runSummarizeMonthCashflow(params.organizationId, now);
            break;
          case 'search_knowledge_and_resources':
            output = await runSearchKnowledgeAndResources(params.organizationId, searchQuery);
            break;
          case 'summarize_team_availability':
            output = await runSummarizeTeamAvailability(params.organizationId, now);
            break;
          case 'draft_task_proposal':
            output = runDraftTaskProposal(content, now);
            break;
        }

        markdownSections.push(output.markdown);
        collectedSources.push(...output.sources);
        if (output.taskDraft) {
          taskDraft = output.taskDraft;
        }

        toolsUsed.push({
          toolName,
          label,
          status: 'completed',
          itemCount: output.itemCount,
        });

        await logToolExecution({
          organizationId: params.organizationId,
          conversationId: conversation.id,
          toolName,
          inputData: { searchQuery },
          outputData: output.summaryData,
          status: 'completed',
        });
      } catch (toolErr) {
        const normalizedErr = normalizeSupabaseError(toolErr);
        toolsUsed.push({
          toolName,
          label,
          status: 'failed',
        });
        markdownSections.push(
          `### ${label}\n\nUnable to load this section right now (${normalizedErr.message}).`,
        );
        await logToolExecution({
          organizationId: params.organizationId,
          conversationId: conversation.id,
          toolName,
          inputData: { searchQuery },
          outputData: { errorCode: normalizedErr.code },
          status: 'failed',
        });
      }
    }

    // Deduplicate source links by href
    const uniqueSources: AssistantSourceLink[] = [];
    const seenHrefs = new Set<string>();
    for (const src of collectedSources) {
      if (seenHrefs.has(src.href)) continue;
      seenHrefs.add(src.href);
      uniqueSources.push(src);
    }

    // Append concise note when workspace memory items exist and match prompt keywords
    const relevantMemories = activeMemories.filter((m) => {
      const words = content
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length >= 4);
      return words.some((w) => m.content.toLowerCase().includes(w));
    });
    if (relevantMemories.length > 0) {
      const memLines = relevantMemories
        .slice(0, 3)
        .map((m) => `- ${m.content}`);
      markdownSections.push(`### Relevant workspace memory\n\n${memLines.join('\n')}`);
    }

    const deterministicMarkdown = markdownSections.join('\n\n');

    // Optional server-side Gemini synthesis via Supabase Edge Function (`ai-assistant`).
    // Automatically falls back to the deterministic RLS summary if not deployed or unavailable.
    const edgeReply = await invokeEdgeAssistant({
      mode: 'chat',
      organizationId: params.organizationId,
      prompt: content,
      contextMarkdown: deterministicMarkdown,
      memories: activeMemories.slice(0, 10).map((m) => m.content),
    });

    const assistantText = edgeReply ? edgeReply.reply : deterministicMarkdown;
    const metadata: AssistantMessageMetadata = {
      toolsUsed,
      sources: uniqueSources.slice(0, 10),
      taskDraft,
      createdTaskId: null,
      createdTaskTitle: null,
      memoryAppliedCount: activeMemories.length,
    };

    const assistantNow = nowIso();
    const assistantMsgRes = await supabase
      .from('ai_messages')
      .insert({
        organization_id: params.organizationId,
        conversation_id: conversation.id,
        role: 'assistant',
        content: assistantText,
        metadata: metadata as unknown as Json,
        created_at: assistantNow,
      })
      .select(MESSAGE_COLUMNS)
      .single();

    if (assistantMsgRes.error) throw assistantMsgRes.error;

    // Update conversation timestamp + append-only ai_usage_logs (best effort)
    const approxInputTokens =
      edgeReply && edgeReply.inputTokens > 0
        ? edgeReply.inputTokens
        : Math.max(1, Math.ceil(content.length / 4));
    const approxOutputTokens =
      edgeReply && edgeReply.outputTokens > 0
        ? edgeReply.outputTokens
        : Math.max(1, Math.ceil(assistantText.length / 4));

    await Promise.all([
      supabase
        .from('ai_conversations')
        .update({ updated_at: assistantNow })
        .eq('id', conversation.id)
        .eq('organization_id', params.organizationId),
      supabase.from('ai_usage_logs').insert({
        organization_id: params.organizationId,
        user_id: params.userId,
        model: edgeReply?.model ?? 'resolvia-ops-copilot-v1',
        provider: edgeReply?.provider ?? 'internal-rls-readonly',
        input_tokens: approxInputTokens,
        output_tokens: approxOutputTokens,
        cost: '0.00',
        created_at: assistantNow,
      }),
    ]);

    return {
      conversation: { ...conversation, updated_at: assistantNow },
      userMessage,
      assistantMessage: enrichMessage(assistantMsgRes.data as AiMessageRow),
    };
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

/**
 * Confirmed-only write action: ONLY invoked after the founder clicks the
 * explicit "Confirm & Create Task" button on a draft card.
 */
export async function confirmAndCreateDraftTask(params: {
  organizationId: string;
  userId: string;
  conversationId: string;
  messageId: string;
  draft: ConfirmDraftTaskInput;
}): Promise<ConfirmDraftTaskResult> {
  const validated = validateInput(confirmDraftTaskSchema, params.draft);

  try {
    const createdTask = await createTask({
      organizationId: params.organizationId,
      userId: params.userId,
      input: {
        title: validated.title,
        description: validated.description ?? undefined,
        status: 'todo',
        priority: validated.priority,
        task_type: validated.task_type,
        due_at: validated.due_at,
        estimated_minutes: validated.estimated_minutes,
        assignee_ids: [params.userId],
        is_promised_commitment: validated.is_promised_commitment,
      },
    });

    await logToolExecution({
      organizationId: params.organizationId,
      conversationId: params.conversationId,
      toolName: 'confirm_create_task',
      inputData: {
        title: validated.title,
        priority: validated.priority,
        confirmedByUser: true,
      },
      outputData: {
        taskId: createdTask.id,
      },
      status: 'completed',
    });

    // Update the assistant message metadata so the card reflects creation cleanly
    const existingMsgRes = await supabase
      .from('ai_messages')
      .select(MESSAGE_COLUMNS)
      .eq('id', params.messageId)
      .eq('organization_id', params.organizationId)
      .single();

    if (existingMsgRes.error) throw existingMsgRes.error;
    const existingMsg = existingMsgRes.data as AiMessageRow;
    const prevMeta = parseAssistantMessageMetadata(existingMsg.metadata);
    const nextMeta: AssistantMessageMetadata = {
      ...prevMeta,
      createdTaskId: createdTask.id,
      createdTaskTitle: createdTask.title,
    };

    const updatedRes = await supabase
      .from('ai_messages')
      .update({ metadata: nextMeta as unknown as Json })
      .eq('id', params.messageId)
      .eq('organization_id', params.organizationId)
      .select(MESSAGE_COLUMNS)
      .single();

    if (updatedRes.error) throw updatedRes.error;

    return {
      taskId: createdTask.id,
      taskTitle: createdTask.title,
      updatedMessage: enrichMessage(updatedRes.data as AiMessageRow),
    };
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

/**
 * Persists a founder's thumbs-up (`5`) or thumbs-down (`1`) rating in
 * `ai_feedback` (strictly honoring `CHECK (rating >= 1 AND rating <= 5)`).
 */
export async function submitMessageFeedback(
  organizationId: string,
  userId: string,
  rawInput: AssistantFeedbackInput,
): Promise<AiFeedbackRow> {
  const input = validateInput(assistantFeedbackSchema, rawInput);

  try {
    const existingRes = await supabase
      .from('ai_feedback')
      .select(FEEDBACK_COLUMNS)
      .eq('organization_id', organizationId)
      .eq('message_id', input.message_id)
      .eq('user_id', userId)
      .maybeSingle();

    if (existingRes.error) throw existingRes.error;

    if (existingRes.data) {
      const { data, error } = await supabase
        .from('ai_feedback')
        .update({
          rating: input.rating,
          feedback: input.feedback,
        })
        .eq('id', existingRes.data.id)
        .eq('organization_id', organizationId)
        .select(FEEDBACK_COLUMNS)
        .single();

      if (error) throw error;
      return data as AiFeedbackRow;
    }

    const { data, error } = await supabase
      .from('ai_feedback')
      .insert({
        organization_id: organizationId,
        message_id: input.message_id,
        user_id: userId,
        rating: input.rating,
        feedback: input.feedback,
        created_at: nowIso(),
      })
      .select(FEEDBACK_COLUMNS)
      .single();

    if (error) throw error;
    return data as AiFeedbackRow;
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

/* ========================================================================== */
/* Workspace Memory CRUD (`ai_memory_items`)                                  */
/* ========================================================================== */

export async function listMemoryItems(organizationId: string): Promise<AiMemoryItemRow[]> {
  try {
    const { data, error } = await supabase
      .from('ai_memory_items')
      .select(MEMORY_COLUMNS)
      .eq('organization_id', organizationId)
      .order('updated_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) throw error;
    return (data ?? []) as AiMemoryItemRow[];
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

export async function createMemoryItem(
  organizationId: string,
  userId: string,
  rawInput: CreateMemoryItemInput,
): Promise<AiMemoryItemRow> {
  const input = validateInput(createMemoryItemSchema, rawInput);

  try {
    const now = nowIso();
    const { data, error } = await supabase
      .from('ai_memory_items')
      .insert({
        organization_id: organizationId,
        content: input.content,
        memory_type: input.memory_type,
        source: input.source ?? 'founder_approved',
        approved_by: userId,
        created_at: now,
        updated_at: now,
      })
      .select(MEMORY_COLUMNS)
      .single();

    if (error) throw error;
    return data as AiMemoryItemRow;
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

export async function updateMemoryItem(
  organizationId: string,
  memoryId: string,
  rawInput: UpdateMemoryItemInput,
): Promise<AiMemoryItemRow> {
  const input = validateInput(updateMemoryItemSchema, rawInput);

  try {
    const { data, error } = await supabase
      .from('ai_memory_items')
      .update({
        ...input,
        updated_at: nowIso(),
      })
      .eq('id', memoryId)
      .eq('organization_id', organizationId)
      .select(MEMORY_COLUMNS)
      .single();

    if (error) throw error;
    return data as AiMemoryItemRow;
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

export async function toggleMemoryItemActive(
  organizationId: string,
  memoryId: string,
  activate: boolean,
  restoreType: AiMemoryType = 'general',
): Promise<AiMemoryItemRow> {
  const nextType: AiMemoryType = activate
    ? restoreType === 'archived'
      ? 'general'
      : restoreType
    : 'archived';

  return updateMemoryItem(organizationId, memoryId, { memory_type: nextType });
}
