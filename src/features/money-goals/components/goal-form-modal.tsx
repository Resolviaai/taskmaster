import * as React from 'react';

import { ModalSheet, useToast } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { normalizeSupabaseError } from '@/lib/api';
import {
  MONEY_GOAL_STATUS_META,
  MONEY_GOAL_STATUSES,
  MONEY_GOAL_TYPE_META,
  MONEY_GOAL_TYPES,
  type MoneyGoalStatus,
  type MoneyGoalType,
} from '@/schemas/enums';
import { COMMON_CURRENCIES } from '@/schemas/finance.schema';
import type { EnrichedMoneyGoal, GoalFounderOption } from '@/services/money-goals.service';
import { useCreateMoneyGoal, useUpdateMoneyGoal } from '../hooks/use-money-goals';

const SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const TEXTAREA_CLASS =
  'flex min-h-[88px] w-full rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

export interface GoalFormModalProps {
  open: boolean;
  onClose: () => void;
  organizationId: string | undefined;
  organizationName?: string;
  defaultCurrency: string;
  todayKey: string;
  editingGoal: EnrichedMoneyGoal | null;
  founders: GoalFounderOption[];
}

export function GoalFormModal({
  open,
  onClose,
  organizationId,
  organizationName,
  defaultCurrency,
  todayKey,
  editingGoal,
  founders,
}: GoalFormModalProps) {
  const toast = useToast();
  const createMut = useCreateMoneyGoal(organizationId);
  const updateMut = useUpdateMoneyGoal(organizationId);

  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [targetAmount, setTargetAmount] = React.useState('');
  const [currency, setCurrency] = React.useState(defaultCurrency || 'INR');
  const [goalType, setGoalType] = React.useState<MoneyGoalType>('company');
  const [ownerId, setOwnerId] = React.useState('');
  const [startDate, setStartDate] = React.useState(todayKey);
  const [targetDate, setTargetDate] = React.useState('');
  const [status, setStatus] = React.useState<MoneyGoalStatus>('active');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    if (editingGoal) {
      setTitle(editingGoal.title);
      setDescription(editingGoal.description ?? '');
      setTargetAmount(editingGoal.target_amount);
      setCurrency(editingGoal.currency);
      setGoalType(editingGoal.goal_type as MoneyGoalType);
      setOwnerId(editingGoal.owner_id ?? '');
      setStartDate(editingGoal.start_date ?? '');
      setTargetDate(editingGoal.target_date ?? '');
      setStatus(editingGoal.status as MoneyGoalStatus);
    } else {
      setTitle('');
      setDescription('');
      setTargetAmount('');
      setCurrency(defaultCurrency || 'INR');
      setGoalType('company');
      setOwnerId('');
      setStartDate(todayKey);
      setTargetDate('');
      setStatus('active');
    }
    setError(null);
  }, [open, editingGoal, defaultCurrency, todayKey]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (editingGoal) {
        await updateMut.mutateAsync({
          id: editingGoal.id,
          title,
          description: description || null,
          target_amount: targetAmount,
          currency,
          goal_type: goalType,
          owner_id: ownerId || null,
          start_date: startDate || null,
          target_date: targetDate || null,
          status,
        });
        toast.success('Money goal updated.');
      } else {
        await createMut.mutateAsync({
          title,
          description: description || null,
          target_amount: targetAmount,
          currency,
          goal_type: goalType,
          owner_id: ownerId || null,
          start_date: startDate || null,
          target_date: targetDate || null,
          status,
        });
        toast.success('Money goal created.');
      }
      onClose();
    } catch (err) {
      setError(normalizeSupabaseError(err).message);
    }
  };

  const isBusy = createMut.isPending || updateMut.isPending;

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={editingGoal ? 'Edit money goal' : 'Create money goal'}
      description="Goal progress is driven strictly by recorded contributions — never conflated with raw monthly income."
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={isBusy} className="min-h-[44px]">
            Cancel
          </Button>
          <Button type="submit" form="money-goal-form" disabled={isBusy} className="min-h-[44px]">
            {isBusy ? 'Saving…' : editingGoal ? 'Save changes' : 'Create goal'}
          </Button>
        </div>
      }
    >
      <form id="money-goal-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-sm border border-red-600/30 bg-red-100/70 px-3.5 py-2.5 text-meta text-pill-danger-text dark:bg-red-600/15"
          >
            {error}
          </div>
        ) : null}

        <div>
          <label htmlFor="mg-title" className="mb-1.5 block text-[13px] font-semibold">
            Goal title *
          </label>
          <Input
            id="mg-title"
            required
            autoFocus
            placeholder="e.g. Q4 Revenue Reserve — ₹25L"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label htmlFor="mg-target" className="mb-1.5 block text-[13px] font-semibold">
              Target amount *
            </label>
            <Input
              id="mg-target"
              type="text"
              inputMode="decimal"
              required
              placeholder="2500000"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value.replace(/,/g, ''))}
              className="tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="mg-currency" className="mb-1.5 block text-[13px] font-semibold">
              Currency
            </label>
            <select
              id="mg-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className={SELECT_CLASS}
            >
              {COMMON_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label htmlFor="mg-type" className="mb-1.5 block text-[13px] font-semibold">
              Goal type
            </label>
            <select
              id="mg-type"
              value={goalType}
              onChange={(e) => setGoalType(e.target.value as MoneyGoalType)}
              className={SELECT_CLASS}
            >
              {MONEY_GOAL_TYPES.map((t) => (
                <option key={t} value={t}>
                  {MONEY_GOAL_TYPE_META[t].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="mg-status" className="mb-1.5 block text-[13px] font-semibold">
              Status
            </label>
            <select
              id="mg-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as MoneyGoalStatus)}
              className={SELECT_CLASS}
            >
              {MONEY_GOAL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {MONEY_GOAL_STATUS_META[s].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="mg-owner" className="mb-1.5 block text-[13px] font-semibold">
              Owner (optional)
            </label>
            <select
              id="mg-owner"
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="">Shared ({organizationName ?? 'Workspace'})</option>
              {founders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.full_name || f.email}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="mg-start" className="mb-1.5 block text-[13px] font-semibold">
              Start date
            </label>
            <Input
              id="mg-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="mg-end" className="mb-1.5 block text-[13px] font-semibold">
              Target date
            </label>
            <Input
              id="mg-end"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label htmlFor="mg-desc" className="mb-1.5 block text-[13px] font-semibold">
            Description
          </label>
          <textarea
            id="mg-desc"
            placeholder="Purpose, funding plan, or reserve criteria…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={TEXTAREA_CLASS}
          />
        </div>
      </form>
    </ModalSheet>
  );
}
