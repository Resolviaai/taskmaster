import {
  normalizeSupabaseError,
  nowIso,
  validateInput,
} from '@/lib/api';
import { supabase } from '@/lib/supabase';
import {
  computeGoalProgress,
  createGoalContributionSchema,
  createGoalMilestoneSchema,
  createMoneyGoalSchema,
  evaluateGoalMilestone,
  updateMoneyGoalSchema,
  updateMoneyGoalStatusSchema,
  type CreateGoalContributionInput,
  type CreateGoalMilestoneInput,
  type CreateMoneyGoalInput,
  type EvaluatedMilestone,
  type UpdateMoneyGoalInput,
} from '@/schemas/money-goals.schema';
import type { Tables } from '@/types/database.types';

/* ========================================================================== */
/* Public Return Types                                                        */
/* ========================================================================== */

export type MoneyGoalRow = Tables<'money_goals'>;
export type MoneyGoalContributionRow = Tables<'money_goal_contributions'>;
export type MoneyGoalMilestoneRow = Tables<'money_goal_milestones'>;

export interface EnrichedContribution extends MoneyGoalContributionRow {
  paymentDescription: string | null;
  paymentDate: string | null;
  paymentCurrency: string | null;
}

export interface EnrichedMoneyGoal extends MoneyGoalRow {
  ownerName: string | null;
  contributedAmount: string;
  remainingAmount: string;
  progressPercent: number;
  rawPercent: number;
  isTargetReached: boolean;
  contributions: EnrichedContribution[];
  milestones: EvaluatedMilestone<MoneyGoalMilestoneRow>[];
  reachedMilestonesCount: number;
}

export interface GoalFounderOption {
  id: string;
  full_name: string | null;
  email: string | null;
}

export interface GoalLinkablePayment {
  id: string;
  payment_type: string;
  amount: string;
  currency: string;
  payment_date: string;
  description: string | null;
}

/* ========================================================================== */
/* Queries (Batched, Org-Scoped, Zero N+1, Explicit Columns)                  */
/* ========================================================================== */

export async function listMoneyGoals(organizationId: string): Promise<EnrichedMoneyGoal[]> {
  const { data: goals, error: goalsErr } = await supabase
    .from('money_goals')
    .select(
      'id,organization_id,title,description,target_amount,currency,goal_type,owner_id,start_date,target_date,status,created_at,updated_at',
    )
    .eq('organization_id', organizationId)
    .order('target_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (goalsErr) throw normalizeSupabaseError(goalsErr);
  const rows = goals ?? [];
  if (rows.length === 0) return [];

  const goalIds = rows.map((g) => g.id);
  const ownerIds = Array.from(
    new Set(rows.map((g) => g.owner_id).filter((id): id is string => Boolean(id))),
  );

  const [contribsRes, milestonesRes, ownersRes] = await Promise.all([
    supabase
      .from('money_goal_contributions')
      .select(
        'id,organization_id,goal_id,amount,currency,contribution_date,payment_id,notes,created_by,created_at',
      )
      .eq('organization_id', organizationId)
      .in('goal_id', goalIds)
      .order('contribution_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('money_goal_milestones')
      .select('id,organization_id,goal_id,title,target_amount,target_date,completed_at')
      .eq('organization_id', organizationId)
      .in('goal_id', goalIds)
      .order('target_amount', { ascending: true, nullsFirst: false })
      .order('target_date', { ascending: true, nullsFirst: false }),
    ownerIds.length > 0
      ? supabase.from('profiles').select('id,full_name,email').in('id', ownerIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (contribsRes.error) throw normalizeSupabaseError(contribsRes.error);
  if (milestonesRes.error) throw normalizeSupabaseError(milestonesRes.error);
  if (ownersRes.error) throw normalizeSupabaseError(ownersRes.error);

  const contribs = contribsRes.data ?? [];
  const milestones = milestonesRes.data ?? [];
  const ownerMap = new Map(
    (ownersRes.data ?? []).map((p) => [p.id, p.full_name || p.email || null]),
  );

  // Batch-load linked payment_records descriptions for contribution provenance
  const paymentIds = Array.from(
    new Set(contribs.map((c) => c.payment_id).filter((id): id is string => Boolean(id))),
  );
  const paymentMap = new Map<
    string,
    { description: string | null; payment_date: string; currency: string }
  >();
  if (paymentIds.length > 0) {
    const { data: payments, error: payErr } = await supabase
      .from('payment_records')
      .select('id,description,payment_date,currency')
      .eq('organization_id', organizationId)
      .in('id', paymentIds);
    if (payErr) throw normalizeSupabaseError(payErr);
    for (const p of payments ?? []) {
      paymentMap.set(p.id, p);
    }
  }

  const contribsByGoal = new Map<string, EnrichedContribution[]>();
  for (const c of contribs) {
    const pay = c.payment_id ? paymentMap.get(c.payment_id) : undefined;
    const list = contribsByGoal.get(c.goal_id) ?? [];
    list.push({
      ...c,
      paymentDescription: pay?.description ?? null,
      paymentDate: pay?.payment_date ?? null,
      paymentCurrency: pay?.currency ?? null,
    });
    contribsByGoal.set(c.goal_id, list);
  }

  const milestonesByGoal = new Map<string, MoneyGoalMilestoneRow[]>();
  for (const m of milestones) {
    const list = milestonesByGoal.get(m.goal_id) ?? [];
    list.push(m);
    milestonesByGoal.set(m.goal_id, list);
  }

  return rows.map((goal) => {
    const goalContribs = contribsByGoal.get(goal.id) ?? [];
    const progress = computeGoalProgress(
      goal.target_amount,
      goalContribs.map((c) => c.amount),
    );
    const goalMilestones = (milestonesByGoal.get(goal.id) ?? []).map((m) =>
      evaluateGoalMilestone(m, progress.contributedAmount),
    );

    return {
      ...goal,
      ownerName: goal.owner_id ? (ownerMap.get(goal.owner_id) ?? null) : null,
      contributedAmount: progress.contributedAmount,
      remainingAmount: progress.remainingAmount,
      progressPercent: progress.progressPercent,
      rawPercent: progress.rawPercent,
      isTargetReached: progress.isTargetReached,
      contributions: goalContribs,
      milestones: goalMilestones,
      reachedMilestonesCount: goalMilestones.filter((m) => m.reached).length,
    };
  });
}

export async function listGoalFounders(organizationId: string): Promise<GoalFounderOption[]> {
  const { data: members, error: memErr } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
    .eq('status', 'active');

  if (memErr) throw normalizeSupabaseError(memErr);
  const userIds = Array.from(new Set((members ?? []).map((m) => m.user_id)));
  if (userIds.length === 0) return [];

  const { data: profiles, error: profErr } = await supabase
    .from('profiles')
    .select('id,full_name,email')
    .in('id', userIds)
    .order('full_name', { ascending: true });

  if (profErr) throw normalizeSupabaseError(profErr);
  return profiles ?? [];
}

export async function listCompletedPaymentsForGoalLinking(
  organizationId: string,
): Promise<GoalLinkablePayment[]> {
  const { data, error } = await supabase
    .from('payment_records')
    .select('id,payment_type,amount,currency,payment_date,description')
    .eq('organization_id', organizationId)
    .eq('status', 'completed')
    .order('payment_date', { ascending: false })
    .limit(60);

  if (error) throw normalizeSupabaseError(error);
  return data ?? [];
}

/* ========================================================================== */
/* Mutations (Zero Delete on Goals/Contributions — Status Transitions Only)   */
/* ========================================================================== */

export async function createMoneyGoal(params: {
  organizationId: string;
  input: CreateMoneyGoalInput;
}): Promise<MoneyGoalRow> {
  const validated = validateInput(createMoneyGoalSchema, params.input);
  const now = nowIso();

  const { data, error } = await supabase
    .from('money_goals')
    .insert({
      organization_id: params.organizationId,
      title: validated.title,
      description: validated.description ?? null,
      target_amount: validated.target_amount,
      currency: validated.currency,
      goal_type: validated.goal_type,
      owner_id: validated.owner_id ?? null,
      start_date: validated.start_date ?? null,
      target_date: validated.target_date ?? null,
      status: validated.status,
      created_at: now,
      updated_at: now,
    })
    .select(
      'id,organization_id,title,description,target_amount,currency,goal_type,owner_id,start_date,target_date,status,created_at,updated_at',
    )
    .single();

  if (error || !data) throw normalizeSupabaseError(error ?? new Error('Unable to create goal.'));
  return data;
}

export async function updateMoneyGoal(params: {
  organizationId: string;
  input: UpdateMoneyGoalInput;
}): Promise<MoneyGoalRow> {
  const validated = validateInput(updateMoneyGoalSchema, params.input);

  const { data, error } = await supabase
    .from('money_goals')
    .update({
      title: validated.title,
      description: validated.description ?? null,
      target_amount: validated.target_amount,
      currency: validated.currency,
      goal_type: validated.goal_type,
      owner_id: validated.owner_id ?? null,
      start_date: validated.start_date ?? null,
      target_date: validated.target_date ?? null,
      status: validated.status,
      updated_at: nowIso(),
    })
    .eq('organization_id', params.organizationId)
    .eq('id', validated.id)
    .select(
      'id,organization_id,title,description,target_amount,currency,goal_type,owner_id,start_date,target_date,status,created_at,updated_at',
    )
    .single();

  if (error || !data) throw normalizeSupabaseError(error ?? new Error('Unable to update goal.'));
  return data;
}

export async function updateMoneyGoalStatus(params: {
  organizationId: string;
  goalId: string;
  status: string;
}): Promise<MoneyGoalRow> {
  const validated = validateInput(updateMoneyGoalStatusSchema, {
    goal_id: params.goalId,
    status: params.status,
  });

  const { data, error } = await supabase
    .from('money_goals')
    .update({
      status: validated.status,
      updated_at: nowIso(),
    })
    .eq('organization_id', params.organizationId)
    .eq('id', validated.goal_id)
    .select(
      'id,organization_id,title,description,target_amount,currency,goal_type,owner_id,start_date,target_date,status,created_at,updated_at',
    )
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update goal status.'));
  }
  return data;
}

export async function addGoalContribution(params: {
  organizationId: string;
  userId: string;
  input: CreateGoalContributionInput;
}): Promise<MoneyGoalContributionRow> {
  const validated = validateInput(createGoalContributionSchema, params.input);

  const { data, error } = await supabase
    .from('money_goal_contributions')
    .insert({
      organization_id: params.organizationId,
      goal_id: validated.goal_id,
      amount: validated.amount,
      currency: validated.currency,
      contribution_date: validated.contribution_date,
      payment_id: validated.payment_id ?? null,
      notes: validated.notes ?? null,
      created_by: params.userId,
      created_at: nowIso(),
    })
    .select(
      'id,organization_id,goal_id,amount,currency,contribution_date,payment_id,notes,created_by,created_at',
    )
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to record contribution.'));
  }
  return data;
}

export async function createGoalMilestone(params: {
  organizationId: string;
  input: CreateGoalMilestoneInput;
}): Promise<MoneyGoalMilestoneRow> {
  const validated = validateInput(createGoalMilestoneSchema, params.input);

  const { data, error } = await supabase
    .from('money_goal_milestones')
    .insert({
      organization_id: params.organizationId,
      goal_id: validated.goal_id,
      title: validated.title,
      target_amount: validated.target_amount ?? null,
      target_date: validated.target_date ?? null,
      completed_at: null,
    })
    .select('id,organization_id,goal_id,title,target_amount,target_date,completed_at')
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to create milestone.'));
  }
  return data;
}

export async function toggleGoalMilestoneComplete(params: {
  organizationId: string;
  milestoneId: string;
  completed: boolean;
}): Promise<MoneyGoalMilestoneRow> {
  const { data, error } = await supabase
    .from('money_goal_milestones')
    .update({
      completed_at: params.completed ? nowIso() : null,
    })
    .eq('organization_id', params.organizationId)
    .eq('id', params.milestoneId)
    .select('id,organization_id,goal_id,title,target_amount,target_date,completed_at')
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update milestone.'));
  }
  return data;
}
