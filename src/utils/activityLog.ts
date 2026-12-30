import type {
  ActivityAction,
  ActivityEntry,
  ActivityFeature,
  ActivityFieldChange,
  ActivityValue,
  ActivityValueKind,
  Budget,
  DebtEntry,
  Employee,
  Expense,
  Goal,
  Installment,
  Transaction,
} from '../types';
import { formatCurrency } from './currencies';
import { getFinanceCategoryDef, getCategoryLabel } from './categories';
import { parseISODateLocal } from './dates';

// What callers hand to `logActivity`: everything but the bookkeeping fields.
// `id` is optional — pass a deterministic one when two devices could log the
// same event independently (auto-posted bills), so sync collapses them.
export type ActivityInput = Omit<ActivityEntry, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> & {
  id?: string;
};

// ---------------------------------------------------------------------------
// Field specs: which fields of an item are worth tracking, how to label them,
// and how to turn the stored value into something readable (ids → names).
// ---------------------------------------------------------------------------

export interface FieldSpec<T> {
  key: keyof T & string;
  label: string;
  kind: ActivityValueKind;
  // Maps the stored value to the value to log, e.g. an account id to its name.
  format?: (value: unknown) => ActivityValue;
}

type NameLookup = (id: string) => string | undefined;

function normalize(value: unknown, kind: ActivityValueKind): ActivityValue {
  if (kind === 'boolean') return value === true;
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  return JSON.stringify(value);
}

function readField<T>(obj: Partial<T>, spec: FieldSpec<T>): ActivityValue {
  const raw = (obj as Record<string, unknown>)[spec.key];
  const mapped = spec.format && raw !== undefined && raw !== null && raw !== '' ? spec.format(raw) : raw;
  return normalize(mapped, spec.kind);
}

// The non-empty fields of a newly created item, logged as "set" changes
// (from = null) so the log shows what the item started with.
export function snapshotFields<T>(obj: Partial<T>, specs: FieldSpec<T>[]): ActivityFieldChange[] {
  const out: ActivityFieldChange[] = [];
  for (const spec of specs) {
    const value = readField(obj, spec);
    // Skip unset fields, off flags and zero amounts ("Paid: ₱0.00" is noise).
    if (value === null || value === false || (spec.kind === 'money' && value === 0)) continue;
    out.push({ label: spec.label, kind: spec.kind, from: null, to: value });
  }
  return out;
}

// Fields that differ between `before` and `after`. Only keys present in
// `after` are compared: partial updates leave the other fields untouched.
export function diffFields<T>(before: Partial<T>, after: Partial<T>, specs: FieldSpec<T>[]): ActivityFieldChange[] {
  const out: ActivityFieldChange[] = [];
  for (const spec of specs) {
    if (!(spec.key in after)) continue;
    const from = readField(before, spec);
    const to = readField(after, spec);
    if (from === to) continue;
    out.push({ label: spec.label, kind: spec.kind, from, to });
  }
  return out;
}

const accountName = (lookup: NameLookup) => (id: unknown) => lookup(String(id)) ?? 'Deleted account';

export function budgetFields(lookupAccount: NameLookup): FieldSpec<Budget>[] {
  return [
    { key: 'name', label: 'Name', kind: 'text' },
    { key: 'categoryKey', label: 'Category', kind: 'text', format: (v) => getFinanceCategoryDef(String(v)).label },
    { key: 'monthlyLimit', label: 'Monthly limit', kind: 'money' },
    { key: 'currency', label: 'Currency', kind: 'text' },
    { key: 'isCommitment', label: 'Recurring bill', kind: 'boolean' },
    { key: 'dueDay', label: 'Due day', kind: 'number' },
    { key: 'varies', label: 'Amount varies', kind: 'boolean' },
    { key: 'sourceAccountId', label: 'Pay from', kind: 'text', format: accountName(lookupAccount) },
  ];
}

export function goalFields(lookupAccount: NameLookup): FieldSpec<Goal>[] {
  return [
    { key: 'name', label: 'Name', kind: 'text' },
    { key: 'targetAmount', label: 'Target', kind: 'money' },
    { key: 'savedAmount', label: 'Saved', kind: 'money' },
    { key: 'currency', label: 'Currency', kind: 'text' },
    { key: 'deadline', label: 'Deadline', kind: 'date' },
    { key: 'linkedAccountId', label: 'Linked account', kind: 'text', format: accountName(lookupAccount) },
  ];
}

export const DEBT_FIELDS: FieldSpec<DebtEntry>[] = [
  { key: 'personName', label: 'Person', kind: 'text' },
  { key: 'direction', label: 'Direction', kind: 'text', format: (v) => (v === 'i_owe' ? 'I owe' : 'Owed to me') },
  { key: 'amount', label: 'Total', kind: 'money' },
  { key: 'paidAmount', label: 'Paid', kind: 'money' },
  { key: 'currency', label: 'Currency', kind: 'text' },
  { key: 'dueDate', label: 'Due date', kind: 'date' },
  { key: 'notes', label: 'Notes', kind: 'text' },
];

export function installmentFields(lookupAccount: NameLookup): FieldSpec<Installment>[] {
  return [
    { key: 'itemName', label: 'Item', kind: 'text' },
    { key: 'totalAmount', label: 'Total', kind: 'money' },
    { key: 'monthlyPayment', label: 'Monthly payment', kind: 'money' },
    { key: 'totalMonths', label: 'Months', kind: 'number' },
    { key: 'paidMonths', label: 'Months paid', kind: 'number' },
    { key: 'startDate', label: 'Start date', kind: 'date' },
    { key: 'currency', label: 'Currency', kind: 'text' },
    { key: 'creditCardAccountId', label: 'Card', kind: 'text', format: accountName(lookupAccount) },
    { key: 'notes', label: 'Notes', kind: 'text' },
  ];
}

export const EMPLOYEE_FIELDS: FieldSpec<Employee>[] = [
  { key: 'name', label: 'Name', kind: 'text' },
  { key: 'salary', label: 'Salary', kind: 'money' },
  { key: 'currency', label: 'Currency', kind: 'text' },
  { key: 'payDay', label: 'Pay day', kind: 'number' },
];

const FREQUENCY_LABELS: Record<string, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  biweekly: 'Every 2 weeks',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
  custom: 'Custom dates',
};

// The transaction form always sends a frequency, even for one-off scheduled
// payments. Drop it unless the payment actually repeats, so the log doesn't
// claim "Repeats: Monthly" for a single future-dated payment.
export function plannedPaymentView<T extends Partial<Transaction>>(t: T): T {
  return { ...t, recurringFrequency: t.isRecurring ? (t.recurringFrequency ?? 'monthly') : undefined };
}

export function transactionName(t: Pick<Transaction, 'description' | 'category'>): string {
  return t.description.trim() || getFinanceCategoryDef(t.category).label;
}

export function plannedPaymentFields(lookupAccount: NameLookup): FieldSpec<Transaction>[] {
  return [
    { key: 'description', label: 'Description', kind: 'text' },
    { key: 'type', label: 'Type', kind: 'text', format: (v) => (v === 'income' ? 'Income' : 'Expense') },
    { key: 'amount', label: 'Amount', kind: 'money' },
    { key: 'currency', label: 'Currency', kind: 'text' },
    { key: 'category', label: 'Category', kind: 'text', format: (v) => getFinanceCategoryDef(String(v)).label },
    { key: 'date', label: 'Date', kind: 'date' },
    { key: 'isRecurring', label: 'Recurring', kind: 'boolean' },
    { key: 'recurringFrequency', label: 'Repeats', kind: 'text', format: (v) => FREQUENCY_LABELS[String(v)] ?? String(v) },
    { key: 'recurringEndDate', label: 'Ends', kind: 'date' },
    { key: 'accountId', label: 'Account', kind: 'text', format: accountName(lookupAccount) },
  ];
}

export function expenseFields(lookupMember: NameLookup, customCategories?: string[]): FieldSpec<Expense>[] {
  return [
    { key: 'description', label: 'Description', kind: 'text' },
    { key: 'amount', label: 'Amount', kind: 'money' },
    { key: 'currency', label: 'Currency', kind: 'text' },
    { key: 'category', label: 'Category', kind: 'text', format: (v) => getCategoryLabel(String(v), customCategories) },
    { key: 'paidBy', label: 'Paid by', kind: 'text', format: (v) => lookupMember(String(v)) ?? 'Removed member' },
    { key: 'date', label: 'Date', kind: 'date' },
    { key: 'splitType', label: 'Split', kind: 'text', format: (v) => (v === 'equal' ? 'Equally' : 'Custom amounts') },
    {
      key: 'participants',
      label: 'Split between',
      kind: 'text',
      // Sorted so reordering the same people isn't logged as a change.
      format: (v) => (Array.isArray(v) ? v.map((id) => lookupMember(String(id)) ?? 'Removed member').sort().join(', ') : null),
    },
  ];
}

// ---------------------------------------------------------------------------
// Entry builders
// ---------------------------------------------------------------------------

export function createdEntry<T>(
  feature: ActivityFeature,
  entityId: string,
  entityName: string,
  item: Partial<T>,
  specs: FieldSpec<T>[],
  currency?: string,
): ActivityInput {
  const changes = snapshotFields(item, specs);
  return { feature, action: 'created', entityId, entityName, currency, ...(changes.length > 0 ? { changes } : {}) };
}

// Null when nothing tracked changed, so a no-op save logs nothing.
export function updatedEntry<T>(
  feature: ActivityFeature,
  entityId: string,
  entityName: string,
  before: Partial<T>,
  after: Partial<T>,
  specs: FieldSpec<T>[],
  currency?: string,
): ActivityInput | null {
  const changes = diffFields(before, after, specs);
  if (changes.length === 0) return null;
  return { feature, action: 'updated', entityId, entityName, currency, changes };
}

export function deletedEntry(feature: ActivityFeature, entityId: string, entityName: string): ActivityInput {
  return { feature, action: 'deleted', entityId, entityName };
}

// ---------------------------------------------------------------------------
// Add / reduce
// ---------------------------------------------------------------------------

export type AdjustDirection = 'increase' | 'decrease';

export interface AdjustResult {
  next: number;
  error?: string;
}

const roundMoney = (n: number) => Math.round(n * 100) / 100;

// New value after adding or removing `amount`. Reducing below zero is never
// allowed; with `allowZero: false` (budgets) the result must stay above zero —
// a budget with no limit should be deleted instead.
export function applyAdjustment(
  current: number,
  amount: number,
  direction: AdjustDirection,
  { allowZero }: { allowZero: boolean },
): AdjustResult {
  if (!(amount > 0) || !Number.isFinite(amount)) {
    return { next: current, error: 'Enter an amount greater than zero' };
  }
  if (direction === 'increase') return { next: roundMoney(current + amount) };
  const next = roundMoney(current - amount);
  if (next < 0) return { next: current, error: 'That is more than the current amount' };
  if (next === 0 && !allowZero) return { next: current, error: 'The result must stay above zero' };
  return { next };
}

// A transaction belongs to "Planned payments" when it repeats or is dated
// in the future — the same rule the Planned payments screen lists by.
export function isPlannedTransaction(t: Pick<Transaction, 'isRecurring' | 'date'>, today: string): boolean {
  return t.isRecurring === true || t.date > today;
}

// ---------------------------------------------------------------------------
// Presentation
// ---------------------------------------------------------------------------

export const FEATURE_LABELS: Record<ActivityFeature, string> = {
  budget: 'Budgets',
  goal: 'Goals',
  debt: 'Debts',
  installment: 'Installments',
  payroll: 'Payroll',
  plannedPayment: 'Planned',
  trip: 'Trips',
};

const NOUNS: Record<ActivityFeature, string> = {
  budget: 'Budget',
  goal: 'Goal',
  debt: 'Debt',
  installment: 'Installment',
  payroll: 'Employee',
  plannedPayment: 'Planned payment',
  trip: 'Trip',
};

// Feature-specific wording where the generic "<Noun> <verb>" reads wrong.
const SPECIAL_TITLES: Partial<Record<`${ActivityFeature}:${ActivityAction}`, string>> = {
  'budget:increased': 'Budget increased',
  'budget:decreased': 'Budget reduced',
  'budget:paid': 'Bill paid',
  'goal:increased': 'Money added',
  'goal:decreased': 'Money withdrawn',
  'debt:paid': 'Payment recorded',
  'installment:paid': 'Month paid',
  'payroll:created': 'Employee added',
  'payroll:deleted': 'Employee removed',
  'payroll:settled': 'Payday settled',
  'trip:paid': 'Settlement recorded',
  'trip:paymentRemoved': 'Settlement undone',
};

const VERBS: Record<ActivityAction, string> = {
  created: 'created',
  updated: 'edited',
  deleted: 'deleted',
  restored: 'restored',
  purged: 'permanently deleted',
  increased: 'increased',
  decreased: 'reduced',
  paid: 'paid',
  paymentEdited: 'payment edited',
  paymentRemoved: 'payment removed',
  advanceGiven: 'advance',
  advanceRemoved: 'advance removed',
  advanceReduced: 'advance reduced',
  advanceReductionRemoved: 'reduction removed',
  settled: 'settled',
  memberAdded: 'member added',
  memberRemoved: 'member removed',
  expenseAdded: 'expense added',
  expenseEdited: 'expense edited',
  expenseRemoved: 'expense removed',
};

const STANDALONE_TITLES: Partial<Record<ActivityAction, string>> = {
  paymentEdited: 'Payment edited',
  paymentRemoved: 'Payment removed',
  advanceGiven: 'Advance given',
  advanceRemoved: 'Advance removed',
  advanceReduced: 'Advance reduced',
  advanceReductionRemoved: 'Reduction removed',
  memberAdded: 'Member added',
  memberRemoved: 'Member removed',
  expenseAdded: 'Expense added',
  expenseEdited: 'Expense edited',
  expenseRemoved: 'Expense removed',
};

export function activityTitle(entry: Pick<ActivityEntry, 'feature' | 'action'>): string {
  const special = SPECIAL_TITLES[`${entry.feature}:${entry.action}`];
  if (special) return special;
  const standalone = STANDALONE_TITLES[entry.action];
  if (standalone) return standalone;
  // Fallbacks cover entries synced from a newer app version.
  return `${NOUNS[entry.feature] ?? 'Item'} ${VERBS[entry.action] ?? 'changed'}`;
}

export type ActivityTone = 'positive' | 'negative' | 'neutral' | 'danger';

// Colour/sign of an entry: "positive" adds money (shown +), "negative" takes
// it away (shown −), "danger" is a destructive action without an amount.
export function activityTone(entry: Pick<ActivityEntry, 'action'>): ActivityTone {
  switch (entry.action) {
    case 'increased':
      return 'positive';
    case 'decreased':
      return 'negative';
    case 'deleted':
    case 'purged':
    case 'paymentRemoved':
    case 'advanceRemoved':
    case 'advanceReductionRemoved':
    case 'expenseRemoved':
    case 'memberRemoved':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function formatActivityValue(value: ActivityValue, kind: ActivityValueKind, currency?: string): string {
  if (value === null) return '—';
  switch (kind) {
    case 'money':
      return typeof value === 'number' && currency ? formatCurrency(value, currency) : String(value);
    case 'boolean':
      return value === true ? 'Yes' : 'No';
    case 'date': {
      const d = parseISODateLocal(String(value));
      return Number.isNaN(d.getTime())
        ? String(value)
        : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }
    default:
      return String(value);
  }
}

// Case-insensitive match on the visible text of an entry.
export function matchesActivitySearch(entry: ActivityEntry, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    entry.entityName,
    activityTitle(entry),
    entry.detail ?? '',
    entry.notes ?? '',
    ...(entry.changes ?? []).map((c) => c.label),
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
}
