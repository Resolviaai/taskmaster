import * as React from 'react';
import { CreditCard, Edit3, Landmark, Plus, Smartphone, Tag, Wallet } from 'lucide-react';

import {
  CardListSkeleton,
  EmptyState,
  ErrorState,
  ModalSheet,
  Money,
  StatusBadge,
  useToast,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { normalizeSupabaseError, sumDecimalStrings } from '@/lib/api';
import {
  FINANCIAL_ACCOUNT_TYPE_META,
  FINANCIAL_ACCOUNT_TYPES,
  FINANCIAL_CATEGORY_TYPE_META,
  FINANCIAL_CATEGORY_TYPES,
  type FinancialAccountType,
  type FinancialCategoryType,
} from '@/schemas/enums';
import { COMMON_CURRENCIES } from '@/schemas/finance.schema';
import type { FinancialAccountRow, FinancialCategoryRow } from '@/services/finance.service';
import {
  useCreateAccount,
  useCreateCategory,
  useUpdateAccount,
} from '../hooks/use-finance';
import { FINANCE_SELECT_CLASS } from '../utils/finance-display';

export interface AccountsTabProps {
  organizationId: string | undefined;
  defaultCurrency: string;
  accounts: FinancialAccountRow[] | undefined;
  accountsLoading: boolean;
  accountsError: unknown;
  onRetryAccounts: () => void;
  categories: FinancialCategoryRow[] | undefined;
  categoriesLoading: boolean;
  categoriesError: unknown;
  onRetryCategories: () => void;
}

function AccountIcon({ type }: { type: string }) {
  switch (type) {
    case 'bank':
      return <Landmark className="h-4 w-4" aria-hidden="true" />;
    case 'upi':
      return <Smartphone className="h-4 w-4" aria-hidden="true" />;
    case 'credit_card':
      return <CreditCard className="h-4 w-4" aria-hidden="true" />;
    default:
      return <Wallet className="h-4 w-4" aria-hidden="true" />;
  }
}

export function AccountsTab({
  organizationId,
  defaultCurrency,
  accounts,
  accountsLoading,
  accountsError,
  onRetryAccounts,
  categories,
  categoriesLoading,
  categoriesError,
  onRetryCategories,
}: AccountsTabProps) {
  const toast = useToast();
  const createAccountMut = useCreateAccount(organizationId);
  const updateAccountMut = useUpdateAccount(organizationId);
  const createCategoryMut = useCreateCategory(organizationId);

  const [accountModalOpen, setAccountModalOpen] = React.useState(false);
  const [editingAccount, setEditingAccount] = React.useState<FinancialAccountRow | null>(null);
  const [accName, setAccName] = React.useState('');
  const [accType, setAccType] = React.useState<FinancialAccountType>('bank');
  const [accCurrency, setAccCurrency] = React.useState(defaultCurrency || 'INR');
  const [accOpening, setAccOpening] = React.useState('0');
  const [accActive, setAccActive] = React.useState(true);
  const [accError, setAccError] = React.useState<string | null>(null);

  const [catModalOpen, setCatModalOpen] = React.useState(false);
  const [catName, setCatName] = React.useState('');
  const [catType, setCatType] = React.useState<FinancialCategoryType>('expense');
  const [catDesc, setCatDesc] = React.useState('');
  const [catError, setCatError] = React.useState<string | null>(null);

  // Active cash balance grouped honestly by currency (pure BigInt)
  const cashTotalsByCurrency = React.useMemo(() => {
    const active = (accounts ?? []).filter((a) => a.is_active);
    const map = new Map<string, string[]>();
    for (const acc of active) {
      const code = acc.currency.toUpperCase();
      const list = map.get(code) ?? [];
      list.push(acc.current_balance);
      map.set(code, list);
    }
    return Array.from(map.entries()).map(([currency, list]) => ({
      currency,
      total: sumDecimalStrings(list, 2),
    }));
  }, [accounts]);

  const openCreateAccount = () => {
    setEditingAccount(null);
    setAccName('');
    setAccType('bank');
    setAccCurrency(defaultCurrency || 'INR');
    setAccOpening('0');
    setAccActive(true);
    setAccError(null);
    setAccountModalOpen(true);
  };

  const openEditAccount = (acc: FinancialAccountRow) => {
    setEditingAccount(acc);
    setAccName(acc.name);
    setAccType(acc.account_type as FinancialAccountType);
    setAccCurrency(acc.currency);
    setAccOpening(acc.opening_balance);
    setAccActive(acc.is_active);
    setAccError(null);
    setAccountModalOpen(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccError(null);
    try {
      if (editingAccount) {
        await updateAccountMut.mutateAsync({
          id: editingAccount.id,
          name: accName,
          account_type: accType,
          is_active: accActive,
        });
        toast.success('Account updated.');
      } else {
        await createAccountMut.mutateAsync({
          name: accName,
          account_type: accType,
          currency: accCurrency,
          opening_balance: accOpening || '0',
          is_active: accActive,
        });
        toast.success('Financial account created.');
      }
      setAccountModalOpen(false);
    } catch (err) {
      setAccError(normalizeSupabaseError(err).message);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatError(null);
    try {
      await createCategoryMut.mutateAsync({
        name: catName,
        category_type: catType,
        description: catDesc || null,
      });
      toast.success('Category added.');
      setCatModalOpen(false);
      setCatName('');
      setCatDesc('');
    } catch (err) {
      setCatError(normalizeSupabaseError(err).message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cash balance stock summary */}
      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-caption text-muted-foreground">Cash balance (as of today)</p>
          {accountsLoading ? (
            <div role="status" aria-label="Loading cash balance" className="mt-1.5">
              <Skeleton className="h-8 w-36" />
            </div>
          ) : accountsError ? (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <p className="text-meta font-semibold text-pill-danger-text">
                Cash balance unavailable — could not load accounts.
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={onRetryAccounts}
                className="min-h-[44px]"
              >
                Retry
              </Button>
            </div>
          ) : cashTotalsByCurrency.length === 0 ? (
            <p className="mt-1 text-h1 text-foreground">
              <Money amount="0.00" currency={defaultCurrency} />
            </p>
          ) : (
            <div className="mt-1 flex flex-wrap items-baseline gap-4">
              {cashTotalsByCurrency.map((item) => (
                <p key={item.currency} className="text-h1 text-foreground">
                  <Money amount={item.total} currency={item.currency} />
                </p>
              ))}
            </div>
          )}
          <p className="mt-0.5 text-meta text-muted-foreground">
            Sum of current balances across active accounts. Accounts are never deleted — deactivate
            closed accounts instead.
          </p>
        </div>

        <Button onClick={openCreateAccount} className="min-h-[44px] shrink-0">
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add account</span>
        </Button>
      </Card>

      {/* Accounts grid */}
      <section aria-label="Financial accounts" className="space-y-3">
        <h2 className="text-h2 text-foreground">
          Accounts{' '}
          {accounts ? <span className="font-medium text-faint">({accounts.length})</span> : null}
        </h2>

        {accountsLoading ? (
          <CardListSkeleton rows={3} />
        ) : accountsError ? (
          <ErrorState error={accountsError} onRetry={onRetryAccounts} />
        ) : !accounts || accounts.length === 0 ? (
          <EmptyState
            icon={Landmark}
            title="No financial accounts yet"
            description="Create your bank, UPI, cash, or wallet accounts so transactions keep balances up to date."
            actionLabel="Add first account"
            onAction={openCreateAccount}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {accounts.map((acc) => (
              <Card
                key={acc.id}
                className="flex items-start justify-between gap-3 transition-shadow hover:shadow-float"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <IconTile tint={acc.is_active ? 'teal' : 'neutral'} size="md">
                    <AccountIcon type={acc.account_type} />
                  </IconTile>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-[15px] font-semibold text-foreground">
                        {acc.name}
                      </h3>
                      <StatusBadge
                        tone={acc.is_active ? 'success' : 'muted'}
                        label={acc.is_active ? 'Active' : 'Inactive'}
                      />
                    </div>
                    <p className="mt-0.5 text-meta text-muted-foreground">
                      {FINANCIAL_ACCOUNT_TYPE_META[acc.account_type as FinancialAccountType]
                        ?.label ?? acc.account_type}{' '}
                      · {acc.currency}
                    </p>
                    <p className="mt-2 text-stat text-foreground">
                      <Money amount={acc.current_balance} currency={acc.currency} />
                    </p>
                    <p className="text-[12px] text-faint tabular-nums">
                      Opening:{' '}
                      <Money amount={acc.opening_balance} currency={acc.currency} />
                    </p>
                  </div>
                </div>

                <Button
                  variant="ghost"
                  size="iconLg"
                  aria-label={`Edit ${acc.name}`}
                  onClick={() => openEditAccount(acc)}
                >
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Financial Categories */}
      <section aria-label="Financial categories" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-h2 text-foreground">
              Categories{' '}
              {categories ? (
                <span className="font-medium text-faint">({categories.length})</span>
              ) : null}
            </h2>
            <p className="text-meta text-muted-foreground">
              Used to organize company expenses and accounting lines.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => {
              setCatError(null);
              setCatModalOpen(true);
            }}
            className="min-h-[44px]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add category</span>
          </Button>
        </div>

        {categoriesLoading ? (
          <CardListSkeleton rows={2} />
        ) : categoriesError ? (
          <ErrorState error={categoriesError} onRetry={onRetryCategories} />
        ) : !categories || categories.length === 0 ? (
          <EmptyState
            compact
            icon={Tag}
            title="No categories configured"
            description="Add categories like Software, Contractors, Office Rent, or Retainers."
            actionLabel="Add category"
            onAction={() => setCatModalOpen(true)}
          />
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((cat) => (
              <Card key={cat.id} className="flex items-center justify-between gap-2 p-3.5">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-foreground">{cat.name}</p>
                  {cat.description ? (
                    <p className="truncate text-[12px] text-muted-foreground">{cat.description}</p>
                  ) : null}
                </div>
                <StatusBadge domain="financial_category_type" status={cat.category_type} />
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Account Create / Edit Modal */}
      <ModalSheet
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        title={editingAccount ? 'Edit financial account' : 'Add financial account'}
        description={
          editingAccount
            ? 'Rename, change type, or deactivate this account. Balances change through ledger transactions only.'
            : 'Create an organization account to track live cash balances.'
        }
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => setAccountModalOpen(false)}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="account-form"
              disabled={createAccountMut.isPending || updateAccountMut.isPending}
              className="min-h-[44px]"
            >
              {createAccountMut.isPending || updateAccountMut.isPending
                ? 'Saving…'
                : editingAccount
                  ? 'Save changes'
                  : 'Create account'}
            </Button>
          </div>
        }
      >
        <form id="account-form" onSubmit={handleSaveAccount} className="space-y-4">
          {accError ? (
            <div
              role="alert"
              className="rounded-sm border border-red-600/30 bg-red-100/70 px-3.5 py-2.5 text-meta text-pill-danger-text dark:bg-red-600/15"
            >
              {accError}
            </div>
          ) : null}

          <div>
            <label htmlFor="acc-name" className="mb-1.5 block text-[13px] font-semibold">
              Account name *
            </label>
            <Input
              id="acc-name"
              required
              placeholder="e.g. HDFC Current Account"
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="acc-type" className="mb-1.5 block text-[13px] font-semibold">
                Account type *
              </label>
              <select
                id="acc-type"
                value={accType}
                onChange={(e) => setAccType(e.target.value as FinancialAccountType)}
                className={FINANCE_SELECT_CLASS}
              >
                {FINANCIAL_ACCOUNT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {FINANCIAL_ACCOUNT_TYPE_META[t].label}
                  </option>
                ))}
              </select>
            </div>

            {!editingAccount ? (
              <div>
                <label htmlFor="acc-currency" className="mb-1.5 block text-[13px] font-semibold">
                  Currency *
                </label>
                <select
                  id="acc-currency"
                  value={accCurrency}
                  onChange={(e) => setAccCurrency(e.target.value)}
                  className={FINANCE_SELECT_CLASS}
                >
                  {COMMON_CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          {!editingAccount ? (
            <div>
              <label htmlFor="acc-opening" className="mb-1.5 block text-[13px] font-semibold">
                Opening balance ({accCurrency})
              </label>
              <Input
                id="acc-opening"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={accOpening}
                onChange={(e) => setAccOpening(e.target.value.replace(/,/g, ''))}
                className="tabular-nums"
              />
            </div>
          ) : null}

          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-body">
            <input
              type="checkbox"
              checked={accActive}
              onChange={(e) => setAccActive(e.target.checked)}
              className="h-5 w-5 rounded border-input accent-green-700"
            />
            <span>Active account (included in Cash balance as of today)</span>
          </label>
        </form>
      </ModalSheet>

      {/* Category Create Modal */}
      <ModalSheet
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Add financial category"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => setCatModalOpen(false)}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="category-form"
              disabled={createCategoryMut.isPending}
              className="min-h-[44px]"
            >
              {createCategoryMut.isPending ? 'Saving…' : 'Add category'}
            </Button>
          </div>
        }
      >
        <form id="category-form" onSubmit={handleSaveCategory} className="space-y-4">
          {catError ? (
            <div
              role="alert"
              className="rounded-sm border border-red-600/30 bg-red-100/70 px-3.5 py-2.5 text-meta text-pill-danger-text dark:bg-red-600/15"
            >
              {catError}
            </div>
          ) : null}

          <div>
            <label htmlFor="cat-name" className="mb-1.5 block text-[13px] font-semibold">
              Category name *
            </label>
            <Input
              id="cat-name"
              required
              placeholder="e.g. Editing Software & Subscriptions"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="cat-type" className="mb-1.5 block text-[13px] font-semibold">
              Type *
            </label>
            <select
              id="cat-type"
              value={catType}
              onChange={(e) => setCatType(e.target.value as FinancialCategoryType)}
              className={FINANCE_SELECT_CLASS}
            >
              {FINANCIAL_CATEGORY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {FINANCIAL_CATEGORY_TYPE_META[t].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cat-desc" className="mb-1.5 block text-[13px] font-semibold">
              Description
            </label>
            <Input
              id="cat-desc"
              placeholder="Optional note on when to use this category"
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
            />
          </div>
        </form>
      </ModalSheet>
    </div>
  );
}
