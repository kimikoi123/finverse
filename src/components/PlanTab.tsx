import { ChevronRight, CreditCard, HandCoins, History, PieChart, Plane, ReceiptText, Target, TrendingUp, Users } from 'lucide-react';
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
import { IconTile } from './ui/CategoryIcon';

interface ExchangeRateState {
  rates: ExchangeRates;
  status: 'loading' | 'ready' | 'error';
  lastUpdated: number | null;
  source: RateSource;
  refresh: () => Promise<void>;
}

interface PlanTabProps {
  showTrips: boolean;
  setShowTrips: (value: boolean) => void;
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
  onOpenActivity: () => void;
  onOpenTripHistory: (trip: Trip) => void;
  showToast: (message: string, onUndo?: () => void) => string;
}

export default function PlanTab({
  showTrips,
  setShowTrips,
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

  if (showTrips) {
    return (
      <TripList
        showForm={showTripForm}
        setShowForm={setShowTripForm}
        trips={trips}
        deletedTrips={deletedTrips}
        onBack={() => {
          setShowTripForm(false);
          setShowTrips(false);
        }}
        onSelect={onSelectTrip}
        onCreate={onCreateTrip}
        onDelete={onDeleteTrip}
        onRestore={onRestoreTrip}
        onPermanentlyDelete={onPermanentlyDeleteTrip}
        onEmptyTrash={onEmptyTrash}
        showToast={showToast}
      />
    );
  }

  const today = todayISO();
  const planned = transactions.filter((t) => t.isRecurring || t.date > today).length;
  const count = (n: number, one: string, many = one) => (n === 0 ? 'None' : `${n} ${n === 1 ? one : many}`);

  const groups = [
    {
      title: 'Every month',
      about: 'What comes in and goes out',
      items: [
        { icon: PieChart, color: 'text-accent', label: 'Budgets', value: count(budgets.length, 'active'), onClick: onOpenBudgets },
        { icon: ReceiptText, color: 'text-success', label: 'Bills and planned payments', value: count(planned, 'planned'), onClick: onOpenPlannedPayments },
        { icon: TrendingUp, color: 'text-success', label: 'Cash flow forecast', value: 'Next 30 days', onClick: onOpenCashflow },
      ],
    },
    {
      title: 'Goals and debts',
      about: 'What you are working toward',
      items: [
        { icon: Target, color: 'text-accent', label: 'Savings goals', value: count(goals.length, 'goal', 'goals'), onClick: onOpenGoals },
        { icon: HandCoins, color: 'text-rose', label: 'Debts', value: count(debts.length, 'debt', 'debts'), onClick: onOpenDebts },
        { icon: CreditCard, color: 'text-rose', label: 'Installments', value: count(installments.length, 'plan', 'plans'), onClick: onOpenInstallments },
      ],
    },
    {
      title: 'Shared money',
      about: 'What you split or pay others',
      items: [
        { icon: Plane, color: 'text-primary', label: 'Trips', value: count(trips.length, 'trip', 'trips'), onClick: () => setShowTrips(true) },
        { icon: Users, color: 'text-primary', label: 'Payroll', value: count(employees.length, 'person', 'people'), onClick: onOpenPayroll },
      ],
    },
  ];

  return (
    <div className="workspace animate-fade-in">
      <div className="page-title">
        <h1>Plan</h1>
        <button type="button" className="history-tool" onClick={onOpenActivity}>
          <History size={16} /> Change history
        </button>
      </div>
      <div className="plan-groups">
        {groups.map(({ title, about, items }) => (
          <section key={title}>
            <h2>{title}</h2>
            <p>{about}</p>
            {items.map(({ icon, color, label, value, onClick }) => (
              <button key={label} type="button" onClick={onClick} className="plan-item">
                <IconTile icon={icon} color={color} />
                <b>{label}</b>
                <span>{value}</span>
                <ChevronRight size={16} />
              </button>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
