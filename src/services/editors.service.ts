import {
  AppError,
  compareDecimalStrings,
  normalizeSupabaseError,
  nowIso,
  sumDecimalStrings,
  validateInput,
} from '@/lib/api';
import { supabase } from '@/lib/supabase';
import {
  computePayableAllocationProgress,
  createEditorPayableSchema,
  createEditorSchema,
  recordEditorPayoutSchema,
  updateEditorSchema,
  validatePayoutWithinRemaining,
  type CreateEditorInput,
  type CreateEditorPayableInput,
  type RecordEditorPayoutInput,
  type UpdateEditorInput,
} from '@/schemas/editors.schema';
import {
  recordTransaction,
  type CurrencyTotal,
  type PaymentRecordRow,
} from '@/services/finance.service';
import type { Tables } from '@/types/database.types';

/* ========================================================================== */
/* Public Return Types                                                        */
/* ========================================================================== */

export type EditorRow = Tables<'editors'>;
export type EditorPayableRow = Tables<'editor_payables'>;
export type PaymentAllocationRow = Tables<'payment_allocations'>;

export interface EnrichedEditor extends EditorRow {
  openPayablesCount: number;
  outstandingByCurrency: CurrencyTotal[];
}

export interface EditorPayableAllocationDetail {
  id: string;
  payment_id: string;
  amount: string;
  created_at: string;
  payment_date?: string;
  payment_method?: string | null;
  transaction_reference?: string | null;
}

export interface EnrichedEditorPayable extends EditorPayableRow {
  editorName: string;
  projectName: string | null;
  paidAmount: string;
  remainingAmount: string;
  progressPercent: number;
  allocations: EditorPayableAllocationDetail[];
}

export interface EditorProjectOption {
  id: string;
  name: string;
  status: string;
}

export interface RecordEditorPayoutResult {
  payable: EditorPayableRow;
  payment: PaymentRecordRow;
  allocation: PaymentAllocationRow;
  nextStatus: 'partially_paid' | 'paid';
  balanceWarning?: string;
}

/* ========================================================================== */
/* Internal Batched Helpers (Zero N+1 Queries)                                */
/* ========================================================================== */

function groupCurrencyTotals(rows: readonly { currency: string; amount: string }[]): CurrencyTotal[] {
  const map = new Map<string, string[]>();
  for (const row of rows) {
    if (compareDecimalStrings(row.amount, '0') <= 0) continue;
    const code = (row.currency || 'INR').trim().toUpperCase();
    const list = map.get(code) ?? [];
    list.push(row.amount);
    map.set(code, list);
  }
  return Array.from(map.entries())
    .map(([currency, amounts]) => ({
      currency,
      amount: sumDecimalStrings(amounts, 2),
    }))
    .sort((a, b) => (a.currency === 'INR' ? -1 : b.currency === 'INR' ? 1 : a.currency.localeCompare(b.currency)));
}

async function fetchCompletedAllocationsForPayables(
  organizationId: string,
  payableIds: string[],
): Promise<Map<string, EditorPayableAllocationDetail[]>> {
  const result = new Map<string, EditorPayableAllocationDetail[]>();
  if (payableIds.length === 0) return result;

  const { data: allocs, error: allocErr } = await supabase
    .from('payment_allocations')
    .select('id,payment_id,editor_payable_id,amount,created_at')
    .eq('organization_id', organizationId)
    .in('editor_payable_id', payableIds)
    .order('created_at', { ascending: false });

  if (allocErr) throw normalizeSupabaseError(allocErr);
  const rows = allocs ?? [];
  if (rows.length === 0) return result;

  const paymentIds = Array.from(new Set(rows.map((r) => r.payment_id)));
  const { data: payments, error: payErr } = await supabase
    .from('payment_records')
    .select('id,status,payment_date,payment_method,transaction_reference')
    .eq('organization_id', organizationId)
    .eq('status', 'completed')
    .in('id', paymentIds);

  if (payErr) throw normalizeSupabaseError(payErr);
  const completedMap = new Map((payments ?? []).map((p) => [p.id, p]));

  for (const row of rows) {
    if (!row.editor_payable_id) continue;
    const payment = completedMap.get(row.payment_id);
    if (!payment) continue;
    const list = result.get(row.editor_payable_id) ?? [];
    list.push({
      id: row.id,
      payment_id: row.payment_id,
      amount: row.amount,
      created_at: row.created_at,
      payment_date: payment.payment_date,
      payment_method: payment.payment_method,
      transaction_reference: payment.transaction_reference,
    });
    result.set(row.editor_payable_id, list);
  }

  return result;
}

/* ========================================================================== */
/* 1. Editors Roster CRUD (Internal Records Only — Never Auth/Invites)        */
/* ========================================================================== */

export async function listEditors(organizationId: string): Promise<EnrichedEditor[]> {
  const [editorsRes, openPayablesRes] = await Promise.all([
    supabase
      .from('editors')
      .select('id,organization_id,name,email,phone,status,notes,created_at,updated_at')
      .eq('organization_id', organizationId)
      .order('name', { ascending: true }),
    supabase
      .from('editor_payables')
      .select('id,editor_id,amount,currency,status')
      .eq('organization_id', organizationId)
      .in('status', ['pending', 'partially_paid']),
  ]);

  if (editorsRes.error) throw normalizeSupabaseError(editorsRes.error);
  if (openPayablesRes.error) throw normalizeSupabaseError(openPayablesRes.error);

  const editors = editorsRes.data ?? [];
  const openPayables = openPayablesRes.data ?? [];

  const allocMap = await fetchCompletedAllocationsForPayables(
    organizationId,
    openPayables.map((p) => p.id),
  );

  const remainingByEditor = new Map<string, { currency: string; amount: string }[]>();
  const countByEditor = new Map<string, number>();

  for (const p of openPayables) {
    const allocs = allocMap.get(p.id) ?? [];
    const progress = computePayableAllocationProgress(
      p.amount,
      allocs.map((a) => a.amount),
    );
    countByEditor.set(p.editor_id, (countByEditor.get(p.editor_id) ?? 0) + 1);
    const list = remainingByEditor.get(p.editor_id) ?? [];
    list.push({ currency: p.currency, amount: progress.remainingAmount });
    remainingByEditor.set(p.editor_id, list);
  }

  return editors.map((editor) => ({
    ...editor,
    openPayablesCount: countByEditor.get(editor.id) ?? 0,
    outstandingByCurrency: groupCurrencyTotals(remainingByEditor.get(editor.id) ?? []),
  }));
}

export async function createEditor(params: {
  organizationId: string;
  input: CreateEditorInput;
}): Promise<EditorRow> {
  const validated = validateInput(createEditorSchema, params.input);
  const now = nowIso();

  const { data, error } = await supabase
    .from('editors')
    .insert({
      organization_id: params.organizationId,
      name: validated.name,
      email: validated.email ?? null,
      phone: validated.phone ?? null,
      status: validated.status,
      notes: validated.notes ?? null,
      created_at: now,
      updated_at: now,
    })
    .select('id,organization_id,name,email,phone,status,notes,created_at,updated_at')
    .single();

  if (error || !data) throw normalizeSupabaseError(error ?? new Error('Unable to create editor.'));
  return data;
}

export async function updateEditor(params: {
  organizationId: string;
  input: UpdateEditorInput;
}): Promise<EditorRow> {
  const validated = validateInput(updateEditorSchema, params.input);

  const { data, error } = await supabase
    .from('editors')
    .update({
      name: validated.name,
      email: validated.email ?? null,
      phone: validated.phone ?? null,
      status: validated.status,
      notes: validated.notes ?? null,
      updated_at: nowIso(),
    })
    .eq('organization_id', params.organizationId)
    .eq('id', validated.id)
    .select('id,organization_id,name,email,phone,status,notes,created_at,updated_at')
    .single();

  if (error || !data) throw normalizeSupabaseError(error ?? new Error('Unable to update editor.'));
  return data;
}

/* ========================================================================== */
/* 2. Editor Payables & Finance-Linked Payouts (Zero DELETE!)                 */
/* ========================================================================== */

export interface ListEditorPayablesFilters {
  status?: string;
  editorId?: string;
}

export async function listEditorPayables(
  organizationId: string,
  filters: ListEditorPayablesFilters = {},
): Promise<EnrichedEditorPayable[]> {
  let query = supabase
    .from('editor_payables')
    .select(
      'id,organization_id,editor_id,project_id,description,amount,currency,due_date,status,created_at,updated_at',
    )
    .eq('organization_id', organizationId)
    .order('due_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(150);

  if (filters.status && filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }
  if (filters.editorId && filters.editorId !== 'all') {
    query = query.eq('editor_id', filters.editorId);
  }

  const { data: payables, error } = await query;
  if (error) throw normalizeSupabaseError(error);
  const rows = payables ?? [];
  if (rows.length === 0) return [];

  const editorIds = Array.from(new Set(rows.map((r) => r.editor_id)));
  const projectIds = Array.from(
    new Set(rows.map((r) => r.project_id).filter((id): id is string => Boolean(id))),
  );
  const payableIds = rows.map((r) => r.id);

  const [editorsRes, projectsRes, allocMap] = await Promise.all([
    supabase
      .from('editors')
      .select('id,name')
      .eq('organization_id', organizationId)
      .in('id', editorIds),
    projectIds.length > 0
      ? supabase
          .from('projects')
          .select('id,name')
          .eq('organization_id', organizationId)
          .in('id', projectIds)
      : Promise.resolve({ data: [], error: null }),
    fetchCompletedAllocationsForPayables(organizationId, payableIds),
  ]);

  if (editorsRes.error) throw normalizeSupabaseError(editorsRes.error);
  if (projectsRes.error) throw normalizeSupabaseError(projectsRes.error);

  const editorMap = new Map((editorsRes.data ?? []).map((e) => [e.id, e.name]));
  const projectMap = new Map((projectsRes.data ?? []).map((p) => [p.id, p.name]));

  return rows.map((row) => {
    const allocs = allocMap.get(row.id) ?? [];
    const progress = computePayableAllocationProgress(
      row.amount,
      allocs.map((a) => a.amount),
    );
    return {
      ...row,
      editorName: editorMap.get(row.editor_id) ?? 'Unknown editor',
      projectName: row.project_id ? (projectMap.get(row.project_id) ?? null) : null,
      paidAmount: progress.paidAmount,
      remainingAmount: row.status === 'cancelled' ? '0.00' : progress.remainingAmount,
      progressPercent: row.status === 'cancelled' ? 0 : progress.progressPercent,
      allocations: allocs,
    };
  });
}

export async function createEditorPayable(params: {
  organizationId: string;
  input: CreateEditorPayableInput;
}): Promise<EditorPayableRow> {
  const validated = validateInput(createEditorPayableSchema, params.input);
  const now = nowIso();

  const { data, error } = await supabase
    .from('editor_payables')
    .insert({
      organization_id: params.organizationId,
      editor_id: validated.editor_id,
      project_id: validated.project_id ?? null,
      description: validated.description,
      amount: validated.amount,
      currency: validated.currency,
      due_date: validated.due_date ?? null,
      status: 'pending',
      created_at: now,
      updated_at: now,
    })
    .select(
      'id,organization_id,editor_id,project_id,description,amount,currency,due_date,status,created_at,updated_at',
    )
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to create editor payable.'));
  }
  return data;
}

export async function cancelEditorPayable(params: {
  organizationId: string;
  payableId: string;
}): Promise<EditorPayableRow> {
  const { organizationId, payableId } = params;

  const { data: existing, error: fetchErr } = await supabase
    .from('editor_payables')
    .select('id,status')
    .eq('organization_id', organizationId)
    .eq('id', payableId)
    .single();

  if (fetchErr || !existing) {
    throw normalizeSupabaseError(fetchErr ?? new Error('Editor payable not found.'));
  }
  if (existing.status === 'paid') {
    throw new AppError({
      code: 'VALIDATION',
      message: 'A fully paid payable cannot be cancelled. Reverse the payment in Finance instead.',
      status: 400,
    });
  }

  const { data, error } = await supabase
    .from('editor_payables')
    .update({ status: 'cancelled', updated_at: nowIso() })
    .eq('organization_id', organizationId)
    .eq('id', payableId)
    .select(
      'id,organization_id,editor_id,project_id,description,amount,currency,due_date,status,created_at,updated_at',
    )
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to cancel editor payable.'));
  }
  return data;
}

/**
 * Finance-linked payout flow (ED-02):
 * 1. Computes current remaining balance via pure BigInt allocations.
 * 2. Validates payout <= remaining.
 * 3. Creates `payment_records` (`payment_type='editor_payment'`, `status='completed'`)
 *    + atomic `financial_accounts` balance delta via `recordTransaction`.
 * 4. Creates `payment_allocations` row linking `payment_id` → `editor_payable_id`.
 * 5. Updates `editor_payables.status` (`partially_paid` or `paid`) with explicit `updated_at`.
 */
export async function recordEditorPayout(params: {
  organizationId: string;
  userId: string;
  input: RecordEditorPayoutInput;
}): Promise<RecordEditorPayoutResult> {
  const { organizationId, userId } = params;
  const validated = validateInput(recordEditorPayoutSchema, params.input);

  // Fetch payable + editor name + existing completed allocations
  const [payableRes, allocMap] = await Promise.all([
    supabase
      .from('editor_payables')
      .select(
        'id,organization_id,editor_id,project_id,description,amount,currency,due_date,status,created_at,updated_at',
      )
      .eq('organization_id', organizationId)
      .eq('id', validated.payable_id)
      .single(),
    fetchCompletedAllocationsForPayables(organizationId, [validated.payable_id]),
  ]);

  if (payableRes.error || !payableRes.data) {
    throw normalizeSupabaseError(payableRes.error ?? new Error('Editor payable not found.'));
  }

  const payable = payableRes.data;
  if (payable.status !== 'pending' && payable.status !== 'partially_paid') {
    throw new AppError({
      code: 'VALIDATION',
      message: `Cannot record a payout for a ${payable.status} payable.`,
      status: 400,
    });
  }

  const existingAllocs = allocMap.get(payable.id) ?? [];
  const beforeProgress = computePayableAllocationProgress(
    payable.amount,
    existingAllocs.map((a) => a.amount),
  );

  const check = validatePayoutWithinRemaining(validated.amount, beforeProgress.remainingAmount);
  if (!check.valid) {
    throw new AppError({
      code: 'VALIDATION',
      message: check.reason ?? 'Payout exceeds remaining balance.',
      status: 400,
    });
  }

  const { data: accountRow, error: accErr } = await supabase
    .from('financial_accounts')
    .select('id,currency,is_active')
    .eq('organization_id', organizationId)
    .eq('id', validated.account_id)
    .single();

  if (accErr || !accountRow) {
    throw normalizeSupabaseError(accErr ?? new Error('Selected financial account was not found.'));
  }
  if (!accountRow.is_active) {
    throw new AppError({
      code: 'VALIDATION',
      message: 'Selected financial account is inactive. Choose an active account.',
      status: 400,
    });
  }
  if (accountRow.currency.trim().toUpperCase() !== payable.currency.trim().toUpperCase()) {
    throw new AppError({
      code: 'VALIDATION',
      message: `Account currency (${accountRow.currency}) must match payable currency (${payable.currency}) to avoid cross-currency balance distortion.`,
      status: 400,
    });
  }

  const { data: editorRow } = await supabase
    .from('editors')
    .select('name')
    .eq('organization_id', organizationId)
    .eq('id', payable.editor_id)
    .maybeSingle();

  const editorName = editorRow?.name ?? 'Editor';
  const ledgerDescription = payable.description
    ? `Editor Payment — ${editorName} (${payable.description})`
    : `Editor Payment — ${editorName}`;

  // Step 1: Record canonical Finance ledger payment + atomic account balance update
  const { payment, balanceWarning } = await recordTransaction({
    organizationId,
    userId,
    input: {
      payment_type: 'editor_payment',
      amount: validated.amount,
      currency: payable.currency,
      payment_date: validated.payment_date,
      account_id: validated.account_id,
      payment_method: validated.payment_method ?? null,
      transaction_reference: validated.transaction_reference ?? null,
      status: 'completed',
      description: ledgerDescription,
      notes: validated.notes ?? null,
      confirm_duplicate: true,
    },
  });

  // Step 2: Allocate payment to this editor payable
  const { data: allocation, error: allocErr } = await supabase
    .from('payment_allocations')
    .insert({
      organization_id: organizationId,
      payment_id: payment.id,
      invoice_id: null,
      editor_payable_id: payable.id,
      amount: validated.amount,
      created_at: nowIso(),
    })
    .select('id,organization_id,payment_id,invoice_id,editor_payable_id,amount,created_at')
    .single();

  if (allocErr || !allocation) {
    throw normalizeSupabaseError(allocErr ?? new Error('Unable to link payout allocation.'));
  }

  // Step 3: Compute new BigInt progress and transition payable status
  const afterProgress = computePayableAllocationProgress(payable.amount, [
    ...existingAllocs.map((a) => a.amount),
    validated.amount,
  ]);
  const nextStatus: 'partially_paid' | 'paid' =
    afterProgress.derivedStatus === 'paid' ? 'paid' : 'partially_paid';

  const { data: updatedPayable, error: updErr } = await supabase
    .from('editor_payables')
    .update({
      status: nextStatus,
      updated_at: nowIso(),
    })
    .eq('organization_id', organizationId)
    .eq('id', payable.id)
    .select(
      'id,organization_id,editor_id,project_id,description,amount,currency,due_date,status,created_at,updated_at',
    )
    .single();

  if (updErr || !updatedPayable) {
    throw normalizeSupabaseError(updErr ?? new Error('Unable to update payable status.'));
  }

  return {
    payable: updatedPayable,
    payment,
    allocation,
    nextStatus,
    balanceWarning,
  };
}

export async function listProjectsForEditors(
  organizationId: string,
): Promise<EditorProjectOption[]> {
  const { data, error } = await supabase
    .from('projects')
    .select('id,name,status')
    .eq('organization_id', organizationId)
    .order('name', { ascending: true });

  if (error) throw normalizeSupabaseError(error);
  return data ?? [];
}
