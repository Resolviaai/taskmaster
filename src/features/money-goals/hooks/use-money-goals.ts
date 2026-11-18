import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api';
import type {
  CreateGoalContributionInput,
  CreateGoalMilestoneInput,
  CreateMoneyGoalInput,
  UpdateMoneyGoalInput,
} from '@/schemas/money-goals.schema';
import {
  addGoalContribution,
  createGoalMilestone,
  createMoneyGoal,
  listCompletedPaymentsForGoalLinking,
  listGoalFounders,
  listMoneyGoals,
  toggleGoalMilestoneComplete,
  updateMoneyGoal,
  updateMoneyGoalStatus,
} from '@/services/money-goals.service';

export function useMoneyGoals(organizationId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.moneyGoals.list(organizationId ?? 'none'),
    enabled: Boolean(organizationId),
    queryFn: () => listMoneyGoals(organizationId!),
  });
}

export function useGoalFoundersLookup(organizationId: string | undefined) {
  return useQuery({
    queryKey: ['money-goals', 'founders-lookup', organizationId ?? 'none'] as const,
    enabled: Boolean(organizationId),
    queryFn: () => listGoalFounders(organizationId!),
    staleTime: 5 * 60_000,
  });
}

export function useGoalLinkablePayments(organizationId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['money-goals', 'linkable-payments', organizationId ?? 'none'] as const,
    enabled: Boolean(organizationId) && enabled,
    queryFn: () => listCompletedPaymentsForGoalLinking(organizationId!),
  });
}

function invalidateGoalCaches(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: queryKeys.moneyGoals.all });
  void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
  void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
}

export function useCreateMoneyGoal(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateMoneyGoalInput) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return createMoneyGoal({ organizationId, input });
    },
    onSuccess: () => invalidateGoalCaches(qc),
  });
}

export function useUpdateMoneyGoal(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateMoneyGoalInput) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return updateMoneyGoal({ organizationId, input });
    },
    onSuccess: () => invalidateGoalCaches(qc),
  });
}

export function useUpdateMoneyGoalStatus(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { goalId: string; status: string }) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return updateMoneyGoalStatus({
        organizationId,
        goalId: vars.goalId,
        status: vars.status,
      });
    },
    onSuccess: () => invalidateGoalCaches(qc),
  });
}

export function useAddGoalContribution(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateGoalContributionInput) => {
      if (!organizationId || !userId) throw new Error('Workspace session is not ready.');
      return addGoalContribution({ organizationId, userId, input });
    },
    onSuccess: () => invalidateGoalCaches(qc),
  });
}

export function useCreateGoalMilestone(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateGoalMilestoneInput) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return createGoalMilestone({ organizationId, input });
    },
    onSuccess: () => invalidateGoalCaches(qc),
  });
}

export function useToggleGoalMilestone(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { milestoneId: string; completed: boolean }) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return toggleGoalMilestoneComplete({
        organizationId,
        milestoneId: vars.milestoneId,
        completed: vars.completed,
      });
    },
    onSuccess: () => invalidateGoalCaches(qc),
  });
}
