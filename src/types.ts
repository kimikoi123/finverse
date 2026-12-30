// Tags rows in the sync engine's push queue. Must match the `ALLOWED_TYPES`
// whitelist in `api/sync/push.ts` on the server.
export type SyncEntityType =
  | 'trip'
  | 'transaction'
  | 'account'
  | 'budget'
  | 'goal'
  | 'debt'
  | 'debtPayment'
  | 'installment'
  | 'userPreferences'
  | 'receipt'
  | 'employee'
  | 'advance'
  | 'rule'
  | 'activity';

export interface CurrencyConfig {
  symbol: string;
  name: string;
  rate: number;
}

export interface Member {
  id: string;
  name: string;
}

export type SplitType = 'equal' | 'custom';

export interface Expense {
  id: string;
  description: string;
  amount: number;
  currency: string;
  paidBy: string;
  splitType: SplitType;
  participants: string[];
  customAmounts: Record<string, number>;
  category: string;
  date?: string;
  advancePayments?: Record<string, number>;
  isSettlement?: boolean;
  createdAt: string;
}

export interface Trip {
  id: string;
  name: string;
  baseCurrency: string;
  members: Member[];
  expenses: Expense[];
  customCategories?: string[];
  createdAt: string;
  updatedAt?: number;
  deletedAt?: number;
}

export interface Debt {
  from: string;
  to: string;
  amount: number;
}

export type Balances = Record<string, number>;

export type ExchangeRates = Record<string, number>;

export type RateSource = 'api' | 'cache' | 'fallback';

export interface ExchangeRateResult {
  rates: ExchangeRates;
  timestamp: number | null;
  source: RateSource;
}

export interface DeletedTrip {
  trip: Trip;
  deletedAt: string;
}

export interface TripState {
  trips: Trip[];
  activeTripId: string | null;
}

// Personal finance types
export type RecurringFrequency = 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom';

export interface Transaction {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  currency: string;
  category: string;
  description: string;
  date: string; // ISO date "2026-04-06"
  createdAt: string;
  accountId?: string;
  isRecurring?: boolean;
  recurringFrequency?: RecurringFrequency; // defaults to 'monthly' when absent
  recurringDay?: number;        // day of month 1-31 (monthly/quarterly/yearly)
  recurringDayOfWeek?: number;  // 0=Sun..6=Sat (weekly/biweekly)
  recurringMonth?: number;      // 1-12 (yearly)
  recurringCustomDates?: string[]; // ISO date strings (custom)
  recurringEndDate?: string;    // optional end date
  transferId?: string;      // links paired transfer transactions
  budgetId?: string;
  updatedAt?: number;
  deletedAt?: number;
}

// Account types
export type AccountType = 'debit' | 'credit' | 'ewallet' | 'stocks' | 'crypto';

export interface AccountGradient {
  id: string;
  from: string;
  to: string;
  angle?: number;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  institution?: string;
  currency: string;
  balance: number;
  color: string;
  gradient?: AccountGradient;
  creditLimit?: number;
  dueDay?: number;
  ticker?: string;
  units?: number;
  pricePerUnit?: number;
  interestRate?: number;
  notes?: string;
  sortOrder: number;
  createdAt: string;
  updatedAt?: number;
  deletedAt?: number;
}

// Budget types
export interface Budget {
  id: string;
  name: string;
  type: 'category' | 'custom';
  categoryKey?: string;
  monthlyLimit: number;
  currency: string;
  icon: string;
  color: string;
  preset?: string;
  createdAt: string;
  updatedAt?: number;
  deletedAt?: number;

  // Commitment fields — present iff isCommitment === true
  isCommitment?: boolean;
  dueDay?: number;             // 1-31; clamped to last day of month when rendered
  varies?: boolean;            // true => pending-confirm flow; false => auto-confirm
  sourceAccountId?: string;    // optional account the bill deducts from
  lastConfirmedMonth?: string; // "YYYY-MM" — most recent month auto-confirmed or user-confirmed
}

export type ThemePreference = 'light' | 'dark' | 'system';

export type PaydayFrequency = 'monthly' | 'semi-monthly' | 'biweekly' | 'weekly';

export interface PaydayConfigMonthly {
  frequency: 'monthly';
  day: number;
  amount: number;
  currency: string;
}

export interface PaydayConfigSemiMonthly {
  frequency: 'semi-monthly';
  day1: number;
  amount1: number;
  day2: number;
  amount2: number;
  currency: string;
}

export interface PaydayConfigBiweekly {
  frequency: 'biweekly';
  refDate: string;
  amount: number;
  currency: string;
}

export interface PaydayConfigWeekly {
  frequency: 'weekly';
  refDate: string;
  amount: number;
  currency: string;
}

export type PaydayConfig =
  | PaydayConfigMonthly
  | PaydayConfigSemiMonthly
  | PaydayConfigBiweekly
  | PaydayConfigWeekly;

export type Companion = 'ren' | 'mei' | 'sora' | 'yuki';
export type Outfit = 'classic' | 'frost' | 'solar';
export type QuestFrequency = 'daily' | 'weekly' | 'monthly' | 'once';
export type CosmeticSlot = 'scene' | 'aura';

export interface QuestReward {
  title: string;
  date: string;
  xp: number;
}

export interface QuestProgress {
  checked: Record<string, QuestReward>;
  claims: Record<string, QuestReward>;
  custom: { id: string; title: string; frequency: QuestFrequency }[];
  featuredGoalId?: string;
  outfits?: Partial<Record<Companion, Outfit>>;
  pinnedBadge?: string;
  // Keep the price actually paid so later shop changes never alter the balance.
  purchases?: Record<string, number>;
  equipped?: Partial<Record<CosmeticSlot, string>>;
}

export interface UserPreferences {
  id: string;
  displayName: string;
  defaultCurrency: string;
  theme: ThemePreference;
  onboardingComplete: boolean;
  companion?: Companion;
  quests?: QuestProgress;
  paydayConfig?: PaydayConfig;
  privacyMode?: boolean;
  updatedAt?: number;
}

// Goal types
export interface Goal {
  id: string;
  name: string;
  targetAmount: number;
  savedAmount: number;
  linkedAccountId?: string;
  currency: string;
  deadline?: string;
  color: string;
  createdAt: string;
  updatedAt?: number;
  deletedAt?: number;
}

// Debt types
export type DebtDirection = 'i_owe' | 'owed_to_me';

export interface DebtEntry {
  id: string;
  personName: string;
  direction: DebtDirection;
  amount: number;
  paidAmount: number;
  currency: string;
  dueDate?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: number;
  deletedAt?: number;
}

// A single payment recorded against a debt. Debts keep a running `paidAmount`,
// but each payment is also logged here so history is preserved and individual
// payments can be edited or removed. `paidAmount` on the debt is the sum of its
// non-deleted payments.
export interface DebtPayment {
  id: string;
  debtId: string;
  amount: number;
  date: string; // ISO date the payment was recorded
  notes?: string;
  editedAt?: string; // ISO datetime, set when an existing payment is edited
  createdAt: string;
  updatedAt?: number;
  deletedAt?: number;
}

// Installment types
export interface Installment {
  id: string;
  itemName: string;
  totalAmount: number;
  monthlyPayment: number;
  totalMonths: number;
  paidMonths: number;
  startDate: string;
  creditCardAccountId?: string;
  currency: string;
  notes?: string;
  createdAt: string;
  updatedAt?: number;
  deletedAt?: number;
}

// Payroll types
export interface Employee {
  id: string;
  name: string;
  salary: number;
  currency: string;
  payDay: number; // day of month 1-31
  createdAt: string;
  updatedAt?: number;
  deletedAt?: number;
}

export interface Advance {
  id: string;
  employeeId: string;
  amount: number; // negative for a reduction, e.g. a gift taken off what is owed
  date: string; // ISO date when advance was given
  settled: boolean;
  settledAt?: string; // ISO date when deducted from paycheck
  notes?: string;
  createdAt: string;
  updatedAt?: number;
  deletedAt?: number;
}

// Auto-categorization rule. When a new transaction's description contains
// `pattern` (case-insensitive substring), and any optional filters match,
// the `category` (and `type` if set) override the default. Rules are applied
// in ascending `priority` order — the first match wins.
export interface Rule {
  id: string;
  pattern: string;
  category: string;
  type?: 'income' | 'expense';
  accountId?: string;
  priority: number;
  enabled: boolean;
  createdAt: string;
  updatedAt?: number;
  deletedAt?: number;
}

// Activity log for the Plan section. Every user action on a budget, goal,
// debt, installment, employee, planned payment or trip appends one entry, so
// the history of each item can be traced. Entries are append-only (never
// edited) and carry raw values rather than formatted strings, so amounts are
// formatted — and hidden in privacy mode — when the log is rendered.
export type ActivityFeature =
  | 'budget'
  | 'goal'
  | 'debt'
  | 'installment'
  | 'payroll'
  | 'plannedPayment'
  | 'trip';

export type ActivityAction =
  | 'created'
  | 'updated'
  | 'deleted'
  | 'restored'
  | 'purged'
  | 'increased'
  | 'decreased'
  | 'paid'
  | 'paymentEdited'
  | 'paymentRemoved'
  | 'advanceGiven'
  | 'advanceRemoved'
  | 'advanceReduced'
  | 'advanceReductionRemoved'
  | 'settled'
  | 'memberAdded'
  | 'memberRemoved'
  | 'expenseAdded'
  | 'expenseEdited'
  | 'expenseRemoved';

export type ActivityValueKind = 'money' | 'number' | 'text' | 'date' | 'boolean';

// JSON-safe (no undefined) so the value survives the sync round-trip.
// `null` means "not set".
export type ActivityValue = string | number | boolean | null;

export interface ActivityFieldChange {
  label: string;
  kind: ActivityValueKind;
  from: ActivityValue;
  to: ActivityValue;
}

export interface ActivityEntry {
  id: string;
  feature: ActivityFeature;
  action: ActivityAction;
  entityId: string;        // the budget / goal / debt / … the action touched
  entityName: string;      // its name at the time, so renamed/deleted items still read well
  amount?: number;         // money moved by this action (always >= 0)
  currency?: string;       // currency for `amount` and money-kind changes
  changes?: ActivityFieldChange[];
  detail?: string;         // non-monetary context, e.g. "Month 4 of 12"
  notes?: string;          // note the user typed with the action
  createdAt: string;       // ISO datetime of the action
  updatedAt?: number;
  deletedAt?: number;
}
