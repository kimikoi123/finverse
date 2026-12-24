import {
  CalendarClock,
  CalendarRange,
  BarChart3,
  Target,
  Banknote,
  CreditCard,
  ChevronRight,
  Users,
  History,
} from 'lucide-react';
import TripList from './TripList';
import TripDashboard from './TripDashboard';
import type {
  Trip,
  DeletedTrip,
  Member,
  Expense,
  Transaction,
  Goal,
  DebtEntry,
  Installment,
  Employee,
  ExchangeRates,
  RateSource,
} from '../types';
import type { BudgetWithSpending } from '../hooks/useBudgets';
import { todayISO } from '../utils/dates';

interface ExchangeRateState {
  rates: ExchangeRates;
  status: 'loading' | 'ready' | 'error';
  lastUpdated: number | null;
  source: RateSource;
  refresh: () => Promise<void>;
}

interface PlanTabProps {
  showTripForm: boolean;
  setShowTripForm: (value: boolean) => void;
  trips: Trip[];
  activeTrip: Trip | null;
  deletedTrips: DeletedTrip[];
  exchangeRates: ExchangeRateState;
  transactions: Transaction[];
  budgets: BudgetWithSpending[];
  goals: Goal[];
  debts: DebtEntry[];
  installments: Installment[];
  employees: Employee[];
  onSelectTrip: (id: string | null) => void;
  onCreateTrip: (name: string, currency?: string) => Trip;
  onDeleteTrip: (id: string) => (() => void) | undefined; // returns the Undo
  onRestoreTrip: (id: string) => void;
  onPermanentlyDeleteTrip: (id: string) => void;
  onEmptyTrash: () => void;
  onAddMember: (name: string) => Member | undefined;
  onRemoveMember: (id: string) => (() => void) | undefined; // returns the Undo
  onAddExpense: (expense: Omit<Expense, 'id' | 'createdAt'>) => Expense | undefined;
  onRemoveExpense: (id: string) => (() => void) | undefined; // returns the Undo
  onEditExpense: (id: string, updates: Partial<Expense>) => void;
  onUpdateTrip: (updates: Partial<Trip>) => void;
  onOpenCashflow: () => void;
  onOpenPlannedPayments: () => void;
  onOpenBudgets: () => void;
  onOpenGoals: () => void;
  onOpenDebts: () => void;
  onOpenInstallments: () => void;
  onOpenPayroll: () => void;
  activityCount: number;
  onOpenActivity: () => void;
  onOpenTripHistory: (trip: Trip) => void;
  showToast: (message: string, onUndo?: () => void) => string;
}

export default function PlanTab({
  showTripForm,
  setShowTripForm,
  trips,
  activeTrip,
  deletedTrips,
  exchangeRates,
  transactions,
  budgets,
  goals,
  debts,
  installments,
  employees,
  onSelectTrip,
  onCreateTrip,
  onDeleteTrip,
  onRestoreTrip,
  onPermanentlyDeleteTrip,
  onEmptyTrash,
  onAddMember,
  onRemoveMember,
  onAddExpense,
  onRemoveExpense,
  onEditExpense,
  onUpdateTrip,
  onOpenCashflow,
  onOpenPlannedPayments,
  onOpenBudgets,
  onOpenGoals,
  onOpenDebts,
  onOpenInstallments,
  onOpenPayroll,
  activityCount,
  onOpenActivity,
  onOpenTripHistory,
  showToast,
}: PlanTabProps) {
  if (activeTrip) {
    return (
      <TripDashboard
        trip={activeTrip}
        exchangeRates={exchangeRates}
        onAddMember={onAddMember}
        onRemoveMember={onRemoveMember}
        onAddExpense={onAddExpense}
        onRemoveExpense={onRemoveExpense}
        onEditExpense={onEditExpense}
        onUpdateTrip={onUpdateTrip}
        showToast={showToast}
        onOpenHistory={() => onOpenTripHistory(activeTrip)}
      />
    );
  }

  const today = todayISO();
  const plannedCount = transactions.filter((t) => t.isRecurring || t.date > today).length;

  const groups = [
    {
      title: 'Cash flow & bills',
      items: [
        {
          icon: CalendarClock,
          label: 'Cashflow forecast',
          desc: 'Upcoming payments vs expected income',
          onClick: onOpenCashflow,
        },
        {
          icon: CalendarRange,
          label: 'Planned payments',
          desc:
            plannedCount === 0
              ? 'Recurring and scheduled transactions'
              : `${plannedCount} planned payment${plannedCount !== 1 ? 's' : ''}`,
          onClick: onOpenPlannedPayments,
        },
      ],
    },
    {
      title: 'Budgets & savings',
      items: [
        {
          icon: BarChart3,
          label: 'Budgets & commitments',
          desc:
            budgets.length === 0
              ? 'Set spending limits by category'
              : `${budgets.length} active budget${budgets.length !== 1 ? 's' : ''}`,
          onClick: onOpenBudgets,
        },
        {
          icon: Target,
          label: 'Personal goals',
          desc:
            goals.length === 0
              ? 'Save toward your targets'
              : `${goals.length} goal${goals.length !== 1 ? 's' : ''} tracked`,
          onClick: onOpenGoals,
        },
      ],
    },
    {
      title: 'Borrowing & lending',
      items: [
        {
          icon: Banknote,
          label: 'Debts',
          desc:
            debts.length === 0
              ? 'Track money owed'
              : `${debts.length} debt${debts.length !== 1 ? 's' : ''} tracked`,
          onClick: onOpenDebts,
        },
        {
          icon: CreditCard,
          label: 'Installments',
          desc:
            installments.length === 0
              ? 'Track credit card installment plans'
              : `${installments.length} installment${installments.length !== 1 ? 's' : ''}`,
          onClick: onOpenInstallments,
        },
      ],
    },
    {
      title: 'Management',
      items: [
        {
          icon: Users,
          label: 'Payroll',
          desc:
            employees.length === 0
              ? 'Track employee payments'
              : `${employees.length} employee${employees.length !== 1 ? 's' : ''}`,
          onClick: onOpenPayroll,
        },
        {
          icon: History,
          label: 'Activity history',
          desc:
            activityCount === 0
              ? 'Review changes to plans and trips'
              : `${activityCount} action${activityCount !== 1 ? 's' : ''} logged`,
          onClick: onOpenActivity,
        },
      ],
    },
  ];

  return (
    <div className="workspace animate-fade-in">
      <div className="page-title">
        <h1>Plan</h1>
        <button className="primary-btn" onClick={onOpenGoals}>
          <Target size={17} /> My goals
        </button>
      </div>
      <div className="plan-groups">
        {groups.map(({ title, items }) => (
          <section key={title}>
            <h2>{title}</h2>
            <div className="divide-y divide-border">
              {items.map(({ icon: Icon, label, desc, onClick }) => (
                <button key={label} onClick={onClick} className="plan-item">
                  <span className="quest-icon">
                    <Icon size={20} />
                  </span>
                  <span className="grow">
                    <b className="text-sm">{label}</b>
                    <span className="block text-xs text-text-secondary mt-0.5">{desc}</span>
                  </span>
                  <ChevronRight size={17} className="text-text-secondary" />
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      <TripList
        showForm={showTripForm}
        setShowForm={setShowTripForm}
        trips={trips}
        deletedTrips={deletedTrips}
        onSelect={onSelectTrip}
        onCreate={onCreateTrip}
        onDelete={onDeleteTrip}
        onRestore={onRestoreTrip}
        onPermanentlyDelete={onPermanentlyDeleteTrip}
        onEmptyTrash={onEmptyTrash}
        showToast={showToast}
      />
    </div>
  );
}
