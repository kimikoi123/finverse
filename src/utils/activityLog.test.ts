import { describe, expect, it } from 'vitest';
import type { ActivityEntry, Budget, Expense, Transaction } from '../types';
import {
  activityTitle,
  activityTone,
  applyAdjustment,
  budgetFields,
  createdEntry,
  diffFields,
  expenseFields,
  formatActivityValue,
  isPlannedTransaction,
  matchesActivitySearch,
  plannedPaymentFields,
  plannedPaymentView,
  snapshotFields,
  updatedEntry,
} from './activityLog';

const accounts: Record<string, string> = { acc1: 'BPI Savings', acc2: 'GCash' };
const lookupAccount = (id: string) => accounts[id];

const budget: Budget = {
  id: 'b1',
  name: 'Groceries',
  type: 'custom',
  monthlyLimit: 5000,
  currency: 'PHP',
  icon: '🛒',
  color: '#000',
  createdAt: '2026-12-01T00:00:00.000Z',
};

describe('applyAdjustment', () => {
  it('adds to the current value', () => {
    expect(applyAdjustment(5000, 500, 'increase', { allowZero: false })).toEqual({ next: 5500 });
  });

  it('reduces the current value', () => {
    expect(applyAdjustment(5000, 1200.5, 'decrease', { allowZero: false })).toEqual({ next: 3799.5 });
  });

  it('rounds to cents so float drift never reaches the stored value', () => {
    expect(applyAdjustment(0.1, 0.2, 'increase', { allowZero: true }).next).toBe(0.3);
  });

  it('refuses to reduce below zero', () => {
    const r = applyAdjustment(100, 150, 'decrease', { allowZero: true });
    expect(r.error).toBeDefined();
    expect(r.next).toBe(100);
  });

  it('refuses to reduce a budget to exactly zero, but allows it for savings', () => {
    expect(applyAdjustment(100, 100, 'decrease', { allowZero: false }).error).toBeDefined();
    expect(applyAdjustment(100, 100, 'decrease', { allowZero: true })).toEqual({ next: 0 });
  });

  it('rejects zero, negative and non-finite amounts', () => {
    for (const amount of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(applyAdjustment(100, amount, 'increase', { allowZero: true }).error).toBeDefined();
    }
  });
});

describe('diffFields', () => {
  it('lists only the tracked fields that changed, with ids mapped to names', () => {
    const changes = diffFields(
      { ...budget, sourceAccountId: 'acc1' },
      { ...budget, name: 'Food', monthlyLimit: 6000, sourceAccountId: 'acc2', color: '#fff' },
      budgetFields(lookupAccount),
    );
    expect(changes).toEqual([
      { label: 'Name', kind: 'text', from: 'Groceries', to: 'Food' },
      { label: 'Monthly limit', kind: 'money', from: 5000, to: 6000 },
      { label: 'Pay from', kind: 'text', from: 'BPI Savings', to: 'GCash' },
    ]);
  });

  it('ignores fields missing from a partial update', () => {
    expect(diffFields(budget, { monthlyLimit: 5000 }, budgetFields(lookupAccount))).toEqual([]);
  });

  it('records a field that was cleared as changing to null', () => {
    const changes = diffFields({ ...budget, sourceAccountId: 'acc1' }, { sourceAccountId: undefined }, budgetFields(lookupAccount));
    expect(changes).toEqual([{ label: 'Pay from', kind: 'text', from: 'BPI Savings', to: null }]);
  });

  it('treats an unset flag and false as the same', () => {
    expect(diffFields(budget, { varies: false }, budgetFields(lookupAccount))).toEqual([]);
  });

  it('does not log a reordering of the same trip participants', () => {
    const names: Record<string, string> = { m1: 'Ana', m2: 'Ben' };
    const expense = { participants: ['m1', 'm2'] } as Partial<Expense>;
    expect(diffFields(expense, { participants: ['m2', 'm1'] }, expenseFields((id) => names[id]))).toEqual([]);
  });
});

describe('snapshotFields / createdEntry', () => {
  it('captures the starting values of a new item and skips empty ones', () => {
    const entry = createdEntry('budget', 'b1', 'Groceries', budget, budgetFields(lookupAccount), 'PHP');
    expect(entry).toMatchObject({ feature: 'budget', action: 'created', entityId: 'b1', currency: 'PHP' });
    expect(entry.changes).toEqual([
      { label: 'Name', kind: 'text', from: null, to: 'Groceries' },
      { label: 'Monthly limit', kind: 'money', from: null, to: 5000 },
      { label: 'Currency', kind: 'text', from: null, to: 'PHP' },
    ]);
  });

  it('skips false flags', () => {
    expect(snapshotFields({ isCommitment: false } as Partial<Budget>, budgetFields(lookupAccount))).toEqual([]);
  });
});

describe('updatedEntry', () => {
  it('returns null when nothing tracked changed, so no-op saves log nothing', () => {
    expect(updatedEntry('budget', 'b1', 'Groceries', budget, { ...budget }, budgetFields(lookupAccount))).toBeNull();
  });
});

describe('planned payments', () => {
  const txn: Transaction = {
    id: 't1',
    type: 'expense',
    amount: 1500,
    currency: 'PHP',
    category: 'bills',
    description: 'Internet',
    date: '2026-12-20',
    createdAt: '2026-12-01T00:00:00.000Z',
  };

  it('counts recurring or future-dated transactions as planned', () => {
    expect(isPlannedTransaction(txn, '2026-12-11')).toBe(true);
    expect(isPlannedTransaction({ ...txn, date: '2026-12-01' }, '2026-12-11')).toBe(false);
    expect(isPlannedTransaction({ ...txn, date: '2026-12-01', isRecurring: true }, '2026-12-11')).toBe(true);
  });

  it('does not claim a one-off payment repeats just because the form sent a frequency', () => {
    const view = plannedPaymentView({ ...txn, recurringFrequency: 'monthly' as const });
    const labels = snapshotFields(view, plannedPaymentFields(lookupAccount)).map((c) => c.label);
    expect(labels).not.toContain('Repeats');
  });

  it('logs turning off recurrence', () => {
    const before = plannedPaymentView({ ...txn, isRecurring: true, recurringFrequency: 'monthly' as const });
    const after = plannedPaymentView({ ...txn, isRecurring: undefined, recurringFrequency: 'monthly' as const });
    expect(diffFields(before, after, plannedPaymentFields(lookupAccount))).toEqual([
      { label: 'Recurring', kind: 'boolean', from: true, to: false },
      { label: 'Repeats', kind: 'text', from: 'Monthly', to: null },
    ]);
  });
});

describe('presentation', () => {
  it('words titles per feature', () => {
    expect(activityTitle({ feature: 'budget', action: 'increased' })).toBe('Budget increased');
    expect(activityTitle({ feature: 'budget', action: 'decreased' })).toBe('Budget reduced');
    expect(activityTitle({ feature: 'goal', action: 'increased' })).toBe('Money added');
    expect(activityTitle({ feature: 'debt', action: 'paid' })).toBe('Payment recorded');
    expect(activityTitle({ feature: 'installment', action: 'created' })).toBe('Installment created');
    expect(activityTitle({ feature: 'trip', action: 'paid' })).toBe('Settlement recorded');
    expect(activityTitle({ feature: 'payroll', action: 'advanceGiven' })).toBe('Advance given');
    expect(activityTitle({ feature: 'payroll', action: 'advanceReduced' })).toBe('Advance reduced');
  });

  it('colours additions, reductions and removals', () => {
    expect(activityTone({ action: 'increased' })).toBe('positive');
    expect(activityTone({ action: 'decreased' })).toBe('negative');
    expect(activityTone({ action: 'deleted' })).toBe('danger');
    expect(activityTone({ action: 'paid' })).toBe('neutral');
  });

  it('formats values by kind', () => {
    expect(formatActivityValue(5000, 'money', 'PHP')).toBe('₱5,000.00');
    expect(formatActivityValue(true, 'boolean')).toBe('Yes');
    expect(formatActivityValue('2026-12-25', 'date')).toBe('Dec 25, 2026');
    expect(formatActivityValue(null, 'text')).toBe('—');
  });

  it('searches names, titles, notes and details', () => {
    const entry: ActivityEntry = {
      id: 'a1',
      feature: 'budget',
      action: 'increased',
      entityId: 'b1',
      entityName: 'Groceries',
      notes: 'Holiday shopping',
      createdAt: '2026-12-11T00:00:00.000Z',
    };
    expect(matchesActivitySearch(entry, 'grocer')).toBe(true);
    expect(matchesActivitySearch(entry, 'holiday')).toBe(true);
    expect(matchesActivitySearch(entry, 'increased')).toBe(true);
    expect(matchesActivitySearch(entry, 'rent')).toBe(false);
    expect(matchesActivitySearch(entry, '  ')).toBe(true);
  });
});

describe('snapshotFields zero amounts', () => {
  it('leaves out money fields that start at zero', () => {
    const labels = snapshotFields({ name: 'Trip fund', targetAmount: 10000, savedAmount: 0 }, [
      { key: 'name', label: 'Name', kind: 'text' },
      { key: 'targetAmount', label: 'Target', kind: 'money' },
      { key: 'savedAmount', label: 'Saved', kind: 'money' },
    ]).map((c) => c.label);
    expect(labels).toEqual(['Name', 'Target']);
  });
});
