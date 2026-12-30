import { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { useTrip } from './hooks/useTrip';
import { useExchangeRates } from './hooks/useExchangeRates';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useToast } from './hooks/useToast';
import { useTheme } from './hooks/useTheme';
import { usePrivacyMode } from './hooks/usePrivacyMode';
import { useTransactions } from './hooks/useTransactions';
import { useUserPreferences } from './hooks/useUserPreferences';
import { useAccounts } from './hooks/useAccounts';
import { useBudgets } from './hooks/useBudgets';
import type { BudgetWithSpending } from './hooks/useBudgets';
import Header from './components/Header';
import QuestBoard from './components/QuestBoard';
import { useQuests } from './hooks/useQuests';
import type { TabId } from './components/BottomTabBar';
import ActionMenu from './components/ActionMenu';
import PlanTab from './components/PlanTab';
import WalletTab from './components/WalletTab';
import AccountDetail from './components/AccountDetail';
import AddAccountFlow from './components/AddAccountFlow';
import Onboarding, { type Setup } from './components/Onboarding';
import TransactionForm from './components/TransactionForm';
import HomeDashboard from './components/HomeDashboard';
import HistoryTab from './components/HistoryTab';
import BudgetList from './components/BudgetList';
import CreateBudgetFlow from './components/CreateBudgetFlow';
import ShareImportBanner from './components/ShareImportBanner';
import OfflineBanner from './components/OfflineBanner';
import ToastContainer from './components/Toast';
import UpdatePrompt from './components/UpdatePrompt';
import TransferForm from './components/TransferForm';
import { getSharedTripFromUrl } from './utils/sharing';
import type { ParsedTransaction } from './utils/transactionParser';
import { fetchCryptoPrice } from './utils/cryptoPrices';
import { convertToBase } from './utils/currencies';
import GoalList from './components/GoalList';
import GoalForm from './components/GoalForm';
import DebtList from './components/DebtList';
import DebtForm from './components/DebtForm';
import DebtDetail from './components/DebtDetail';
import InstallmentList from './components/InstallmentList';
import InstallmentForm from './components/InstallmentForm';
import PayrollList from './components/PayrollList';
import EmployeeForm from './components/EmployeeForm';
import EmployeeDetail from './components/EmployeeDetail';
import CashflowForecast from './components/CashflowForecast';
import PlannedPayments from './components/PlannedPayments';
import ConfirmBillDialog from './components/ConfirmBillDialog';
import SettingsScreen from './components/Settings';
import PHTaxCalculator from './components/PHTaxCalculator';
import RulesList from './components/RulesList';
import RuleForm from './components/RuleForm';
import { useRules } from './hooks/useRules';
import { useGoals } from './hooks/useGoals';
import { useDebts } from './hooks/useDebts';
import { useInstallments } from './hooks/useInstallments';
import { usePayroll } from './hooks/usePayroll';
import { start as startSyncEngine, stop as stopSyncEngine, whenInitialSyncSettled } from './sync/syncEngine';
import { commitmentTransactionId } from './utils/commitmentBudgets';
import { useActivityLog } from './hooks/useActivityLog';
import ActivityLog from './components/ActivityLog';
import AdjustAmountSheet from './components/AdjustAmountSheet';
import { formatCurrency } from './utils/currencies';
import { todayISO, parseISODateLocal } from './utils/dates';
import { isAdvanceReduced } from './utils/payroll';
import {
  budgetFields,
  goalFields,
  DEBT_FIELDS,
  installmentFields,
  EMPLOYEE_FIELDS,
  plannedPaymentFields,
  plannedPaymentView,
  transactionName,
  expenseFields,
  createdEntry,
  updatedEntry,
  deletedEntry,
  diffFields,
  isPlannedTransaction,
  type AdjustDirection,
} from './utils/activityLog';
import type { Trip, Account, Budget, Goal, DebtEntry, DebtPayment, Installment, Employee, Rule, Transaction, Expense, ActivityFeature, ActivityFieldChange } from './types';

// Which history screen is open, and what it is scoped to.
interface ActivityViewState {
  title: string;
  feature?: ActivityFeature;
  entityId?: string;
}

// The Add / Reduce sheet: which item, and which button opened it.
type AdjustTarget =
  | { kind: 'budget'; id: string; direction: AdjustDirection }
  | { kind: 'goal'; id: string; direction: AdjustDirection };

function shortDate(iso: string): string {
  return parseISODateLocal(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function monthLabel(iso: string): string {
  return parseISODateLocal(iso.length === 7 ? `${iso}-01` : iso).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function App() {
  const {
    loading,
    state,
    activeTrip,
    createTrip,
    deleteTrip,
    deletedTrips,
    restoreTrip,
    permanentlyDeleteTrip,
    emptyTrash,
    setActiveTrip,
    updateTrip,
    addMember,
    removeMember,
    addExpense,
    removeExpense,
    editExpense,
    exportData,
    importData,
    importSharedTrip,
  } = useTrip();

  const exchangeRates = useExchangeRates();
  const { isOnline } = useOnlineStatus();
  const { toasts, showToast, undoToast, dismissToast, duration } = useToast();
  const { theme, setTheme } = useTheme();
  const { privacyMode, togglePrivacyMode } = usePrivacyMode();
  const { transactions, addTransaction, addTransactionIfAbsent, addTransactions, editTransaction, removeTransaction, restoreTransaction } = useTransactions();
  const { preferences, loading: prefsLoading, updatePreferences } = useUserPreferences();
  const { accounts, addAccount, editAccount, removeAccount, restoreAccount, reorderAccounts } = useAccounts();
  const { budgets: budgetsWithSpending, addBudget, editBudget, removeBudget, restoreBudget, runAutoConfirmOnce } = useBudgets(transactions);
  const { activityLog, logActivity, retractActivity } = useActivityLog();

  // Deletes take effect at once, so the item leaves the screen immediately;
  // the toast's Undo runs this to put it back. It also retracts the delete's
  // history entry (`logged`), so an undone delete leaves no trace there.
  const undoDelete = useCallback(
    (restore: () => unknown, logged?: Promise<string | null>) => () => {
      void restore();
      void logged?.then((logId) => { if (logId) void retractActivity(logId); });
    },
    [retractActivity],
  );

  // Auto-post due fixed bills once per launch, after the first sync pull so
  // a device that was offline sees bills another device already posted.
  const hasRunAutoConfirm = useRef(false);
  useEffect(() => {
    if (hasRunAutoConfirm.current) return;
    hasRunAutoConfirm.current = true;
    void (async () => {
      await whenInitialSyncSettled();
      const posted = await runAutoConfirmOnce(addTransactionIfAbsent);
      for (const bill of posted) {
        // Id derived from the bill's transaction: if two offline devices both
        // post the same month, their log entries collapse into one on sync.
        void logActivity({
          id: `activity-${bill.transactionId}`,
          feature: 'budget',
          action: 'paid',
          entityId: bill.budgetId,
          entityName: bill.transaction.description,
          amount: bill.transaction.amount,
          currency: bill.transaction.currency,
          detail: `Auto-posted for ${monthLabel(bill.newLastConfirmedMonth)}`,
        });
      }
    })();
  }, [runAutoConfirmOnce, addTransactionIfAbsent, logActivity]);
  const { goals, addGoal, editGoal, removeGoal, restoreGoal } = useGoals();
  const board = useQuests(preferences, updatePreferences, goals, accounts, message => showToast(message, undefined, true));
  const {
    debts, addDebt, editDebt, removeDebt, restoreDebt,
    paymentsFor, addPayment, editPayment, removePayment,
  } = useDebts();
  const { installments, addInstallment, editInstallment, removeInstallment, restoreInstallment } = useInstallments();
  const {
    employees, advances, addEmployee, editEmployee, removeEmployee, restoreEmployee,
    addAdvance, reduceAdvances, removeAdvance, settlePayday,
    currentMonthPendingAdvances, advancesForEmployee,
  } = usePayroll();

  const accountNameById = useCallback(
    (id: string) => accounts.find((a) => a.id === id)?.name,
    [accounts],
  );

  // Start the cloud sync engine once on mount. The engine is idempotent
  // (internal `started` flag), and we still return a cleanup so strict-mode
  // dev double-invocation cleanly tears down + re-installs its listeners
  // and intervals instead of leaving stale ones behind.
  useEffect(() => {
    startSyncEngine();
    return () => stopSyncEngine();
  }, []);

  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [showTrips, setShowTrips] = useState(false);
  const [showTripForm, setShowTripForm] = useState(false);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [showTransactionForm, setShowTransactionForm] = useState<{ type: 'income' | 'expense' } | null>(null);
  const [quickAddData, setQuickAddData] = useState<ParsedTransaction | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [showAddAccountFlow, setShowAddAccountFlow] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [frontAccountId, setFrontAccountId] = useState<string | null>(null);
  const [showTransferForm, setShowTransferForm] = useState(false);
  const [refreshingPrice, setRefreshingPrice] = useState(false);
  const [showBudgetList, setShowBudgetList] = useState(false);
  const [pendingConfirmBill, setPendingConfirmBill] = useState<BudgetWithSpending | null>(null);
  const [showCreateBudget, setShowCreateBudget] = useState<{ mode: 'category' | 'custom' } | null>(null);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [showGoalList, setShowGoalList] = useState(false);
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [showDebtList, setShowDebtList] = useState(false);
  const [showDebtForm, setShowDebtForm] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtEntry | null>(null);
  const [selectedDebtId, setSelectedDebtId] = useState<string | null>(null);
  const [showInstallmentList, setShowInstallmentList] = useState(false);
  const [showInstallmentForm, setShowInstallmentForm] = useState(false);
  const [showCashflowForecast, setShowCashflowForecast] = useState(false);
  const [showPlannedPayments, setShowPlannedPayments] = useState(false);
  const [editingInstallment, setEditingInstallment] = useState<Installment | null>(null);
  const [showPayrollList, setShowPayrollList] = useState(false);
  const [showEmployeeForm, setShowEmployeeForm] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showTaxCalculator, setShowTaxCalculator] = useState(false);
  const [showRulesList, setShowRulesList] = useState(false);
  const [showRuleForm, setShowRuleForm] = useState(false);
  const [editingRule, setEditingRule] = useState<Rule | null>(null);
  const { rules, addRule, editRule, removeRule } = useRules();
  const [pendingSharedTrip, setPendingSharedTrip] = useState<Trip | null>(getSharedTripFromUrl);
  const [activityView, setActivityView] = useState<ActivityViewState | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<AdjustTarget | null>(null);

  // A page opened from Wallet or Plan starts at its top, however far down the page before it was scrolled.
  const openPage = [
    selectedAccountId, showTrips, activeTrip?.id, showCashflowForecast, showPlannedPayments, showBudgetList, showGoalList,
    showDebtList, selectedDebtId, showInstallmentList, showPayrollList, selectedEmployee?.id, activityView?.title,
  ].join();
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' }); // not returned: React would run its result as the clean-up
  }, [openPage]);

  const handleAcceptSharedTrip = useCallback(() => {
    if (!pendingSharedTrip) return;
    const trip = importSharedTrip(pendingSharedTrip);
    void logActivity({
      feature: 'trip',
      action: 'created',
      entityId: trip.id,
      entityName: trip.name,
      detail: `Imported from a share link · ${trip.members.length} member${trip.members.length !== 1 ? 's' : ''}, ${trip.expenses.length} expense${trip.expenses.length !== 1 ? 's' : ''}`,
    });
    setPendingSharedTrip(null);
    setActiveTab('plan');
    setShowTrips(true);
    window.history.replaceState(null, '', window.location.pathname);
  }, [pendingSharedTrip, importSharedTrip, logActivity]);

  const handleDismissSharedTrip = useCallback(() => {
    setPendingSharedTrip(null);
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  function changeTab(tab: TabId) {
    setActiveTab(tab);
    setSelectedAccountId(null);
    setActivityView(null);
    setAdjustTarget(null);
    if (activeTrip) setActiveTrip(null);
    setShowTrips(false);
    setShowTripForm(false);
    setShowCashflowForecast(false);
    setShowPlannedPayments(false);
    setShowBudgetList(false);
    setShowGoalList(false);
    setShowDebtList(false);
    setSelectedDebtId(null);
    setShowInstallmentList(false);
    setShowPayrollList(false);
    setSelectedEmployee(null);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function handleNewTrip() {
    setShowActionMenu(false);
    changeTab('plan');
    setShowTrips(true);
    setShowTripForm(true);
  }

  function openSettings() {
    setShowSettings(true);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  const questProps = {
    board,
    onManageBudgets: () => { changeTab('plan'); setShowBudgetList(true); },
    onOpenAccount: (id: string) => { changeTab('wallet'); setSelectedAccountId(id); },
    onNewGoal: () => { setEditingGoal(null); setShowGoalForm(true); },
    onManageGoals: () => { changeTab('plan'); setShowGoalList(true); },
    onSaveMoney: (goal: Goal) => setAdjustTarget({ kind: 'goal', id: goal.id, direction: 'increase' }),
  };

  const handleAddExpense = useCallback(() => {
    setShowActionMenu(false);
    setShowTransactionForm({ type: 'expense' });
  }, []);

  const handleAddIncome = useCallback(() => {
    setShowActionMenu(false);
    setShowTransactionForm({ type: 'income' });
  }, []);

  const handleAddAccount = useCallback(() => {
    setShowActionMenu(false);
    setEditingAccount(null);
    setShowAddAccountFlow(true);
  }, []);

  const handleSaveTransaction = useCallback(async (txn: Omit<Transaction, 'id' | 'createdAt'>) => {
    const today = todayISO();
    const fields = plannedPaymentFields(accountNameById);
    if (editingTransaction) {
      await editTransaction(editingTransaction.id, txn);
      // Logged under Planned payments when it was, or now is, recurring or future-dated.
      if (isPlannedTransaction(editingTransaction, today) || isPlannedTransaction(txn, today)) {
        void logActivity(updatedEntry(
          'plannedPayment', editingTransaction.id, transactionName(txn),
          plannedPaymentView(editingTransaction), plannedPaymentView(txn), fields, txn.currency,
        ));
      }
      setEditingTransaction(null);
      setShowTransactionForm(null);
      showToast('Transaction updated');
    } else {
      const created = await addTransaction(txn);
      if (isPlannedTransaction(txn, today)) {
        void logActivity(createdEntry('plannedPayment', created.id, transactionName(txn), plannedPaymentView(txn), fields, txn.currency));
      }
      setShowTransactionForm(null);
      showToast(txn.type === 'expense' ? 'Expense added' : 'Income added');
    }
    setQuickAddData(null);
  }, [addTransaction, editTransaction, editingTransaction, showToast, accountNameById, logActivity]);

  const handleQuickAdd = useCallback((parsed: ParsedTransaction) => {
    setQuickAddData(parsed);
    setShowTransactionForm({ type: parsed.type });
  }, []);

  const handleSaveRule = useCallback(async (data: Omit<Rule, 'id' | 'createdAt'>) => {
    if (editingRule) {
      await editRule(editingRule.id, data);
      showToast('Rule updated');
    } else {
      await addRule(data);
      showToast('Rule saved');
    }
    setShowRuleForm(false);
    setEditingRule(null);
  }, [editingRule, editRule, addRule, showToast]);

  const handleApplyRulesToPast = useCallback(async (updates: { id: string; category: string }[]) => {
    for (const u of updates) {
      await editTransaction(u.id, { category: u.category });
    }
    showToast(`Recategorized ${updates.length} transaction${updates.length === 1 ? '' : 's'}`);
  }, [editTransaction, showToast]);

  const handleEditTransaction = useCallback((txn: Transaction) => {
    setEditingTransaction(txn);
    setShowTransactionForm({ type: txn.type });
  }, []);

  // Returns the Undo for callers that offer one (History's toast).
  const handleDeleteTransaction = useCallback((id: string) => {
    const txn = transactions.find((t) => t.id === id);
    void removeTransaction(id);
    const logged = txn && isPlannedTransaction(txn, todayISO())
      ? logActivity({ ...deletedEntry('plannedPayment', id, transactionName(txn)), amount: txn.amount, currency: txn.currency })
      : undefined;
    return undoDelete(() => restoreTransaction(id), logged);
  }, [removeTransaction, restoreTransaction, transactions, logActivity, undoDelete]);

  const handleSaveAccount = useCallback(async (data: Omit<Account, 'id' | 'createdAt' | 'sortOrder'>) => {
    if (editingAccount) {
      await editAccount(editingAccount.id, data);
      setShowAddAccountFlow(false);
      setEditingAccount(null);
      showToast('Account updated');
    } else {
      await addAccount(data);
      setShowAddAccountFlow(false);
      showToast('Account added');
    }
  }, [editingAccount, editAccount, addAccount, showToast]);

  const handleEditAccount = useCallback((account: Account) => {
    setEditingAccount(account);
    setShowAddAccountFlow(true);
  }, []);

  const handleDeleteAccount = useCallback((id: string) => {
    setSelectedAccountId(null);
    void removeAccount(id);
    showToast('Account deleted', undoDelete(() => restoreAccount(id)));
  }, [removeAccount, restoreAccount, showToast, undoDelete]);

  const handleTransfer = useCallback(async (fromId: string, toId: string, amount: number) => {
    const fromAcc = accounts.find((a) => a.id === fromId);
    const toAcc = accounts.find((a) => a.id === toId);
    if (!fromAcc || !toAcc) return;
    const tid = crypto.randomUUID();
    await addTransaction({
      type: 'expense',
      amount,
      currency: fromAcc.currency,
      category: 'other',
      description: `Transfer to ${toAcc.name}`,
      date: todayISO(),
      accountId: fromId,
      transferId: tid,
    });
    await addTransaction({
      type: 'income',
      amount,
      currency: toAcc.currency,
      category: 'other-income',
      description: `Transfer from ${fromAcc.name}`,
      date: todayISO(),
      accountId: toId,
      transferId: tid,
    });
    setShowTransferForm(false);
    showToast('Transfer completed');
  }, [accounts, addTransaction, showToast]);

  const handleRefreshCryptoPrice = useCallback(async () => {
    const account = selectedAccountId ? accounts.find((a) => a.id === selectedAccountId) : null;
    if (!account?.ticker) return;
    setRefreshingPrice(true);
    const usdPrice = await fetchCryptoPrice(account.ticker);
    setRefreshingPrice(false);
    if (usdPrice == null) {
      showToast('Could not fetch price, try again later');
      return;
    }
    // Convert USD price to account currency if needed
    let price = usdPrice;
    if (account.currency !== 'USD') {
      price = convertToBase(usdPrice, 'USD', account.currency, exchangeRates.rates);
    }
    await editAccount(account.id, { pricePerUnit: price });
    showToast('Price updated');
  }, [selectedAccountId, accounts, editAccount, exchangeRates.rates, showToast]);

  const handleUpdatePrice = useCallback(async (price: number) => {
    if (!selectedAccountId) return;
    await editAccount(selectedAccountId, { pricePerUnit: price });
    showToast('Price updated');
  }, [selectedAccountId, editAccount, showToast]);

  const handleSaveBudget = useCallback(async (data: Omit<Budget, 'id' | 'createdAt'>) => {
    const fields = budgetFields(accountNameById);
    if (editingBudget) {
      await editBudget(editingBudget.id, data);
      void logActivity(updatedEntry('budget', editingBudget.id, data.name, editingBudget, data, fields, data.currency));
      showToast('Budget updated');
    } else {
      const created = await addBudget(data);
      void logActivity(createdEntry('budget', created.id, data.name, data, fields, data.currency));
      showToast('Budget created');
    }
    setShowCreateBudget(null);
    setEditingBudget(null);
  }, [editingBudget, editBudget, addBudget, showToast, accountNameById, logActivity]);

  const handleDeleteBudget = useCallback((id: string) => {
    const budget = budgetsWithSpending.find((b) => b.id === id);
    void removeBudget(id);
    const logged = logActivity(budget ? deletedEntry('budget', id, budget.name) : null);
    showToast('Budget deleted', undoDelete(() => restoreBudget(id), logged));
  }, [removeBudget, restoreBudget, showToast, budgetsWithSpending, logActivity, undoDelete]);

  // Add / Reduce: moves a budget's monthly limit (or a fixed bill's amount)
  // up or down and records the change with an optional note.
  const handleAdjustBudget = useCallback(async (
    budget: Budget, direction: AdjustDirection, amount: number, next: number, notes?: string,
  ) => {
    await editBudget(budget.id, { monthlyLimit: next });
    void logActivity({
      feature: 'budget',
      action: direction === 'increase' ? 'increased' : 'decreased',
      entityId: budget.id,
      entityName: budget.name,
      amount,
      currency: budget.currency,
      changes: [{ label: budget.isCommitment ? 'Bill amount' : 'Monthly limit', kind: 'money', from: budget.monthlyLimit, to: next }],
      notes,
    });
    setAdjustTarget(null);
    showToast(`${budget.name} ${direction === 'increase' ? 'increased' : 'reduced'} to ${formatCurrency(next, budget.currency)}`);
  }, [editBudget, logActivity, showToast]);

  // Goal handlers
  const handleSaveGoal = useCallback(async (data: Omit<Goal, 'id' | 'createdAt'>) => {
    const fields = goalFields(accountNameById);
    if (editingGoal) {
      await editGoal(editingGoal.id, data);
      void logActivity(updatedEntry('goal', editingGoal.id, data.name, editingGoal, data, fields, data.currency));
      showToast('Goal updated');
    } else {
      const created = await addGoal(data);
      void logActivity(createdEntry('goal', created.id, data.name, data, fields, data.currency));
      showToast('Goal created');
    }
    setShowGoalForm(false); setEditingGoal(null);
  }, [editingGoal, editGoal, addGoal, showToast, accountNameById, logActivity]);

  const handleDeleteGoal = useCallback((id: string) => {
    const goal = goals.find((g) => g.id === id);
    void removeGoal(id);
    const logged = logActivity(goal ? deletedEntry('goal', id, goal.name) : null);
    showToast('Goal deleted', undoDelete(() => restoreGoal(id), logged));
  }, [goals, removeGoal, restoreGoal, showToast, logActivity, undoDelete]);

  // Add money / Withdraw on a goal's saved amount.
  const handleAdjustGoal = useCallback(async (
    goal: Goal, direction: AdjustDirection, amount: number, next: number, notes?: string,
  ) => {
    await editGoal(goal.id, { savedAmount: next });
    const progress = goal.targetAmount > 0 ? Math.round((next / goal.targetAmount) * 100) : 0;
    void logActivity({
      feature: 'goal',
      action: direction === 'increase' ? 'increased' : 'decreased',
      entityId: goal.id,
      entityName: goal.name,
      amount,
      currency: goal.currency,
      changes: [{ label: 'Saved', kind: 'money', from: goal.savedAmount, to: next }],
      detail: next >= goal.targetAmount && goal.targetAmount > 0 ? 'Goal reached' : `${progress}% of target`,
      notes,
    });
    setAdjustTarget(null);
    showToast(direction === 'increase' ? `Added to ${goal.name}` : `Withdrew from ${goal.name}`);
  }, [editGoal, logActivity, showToast]);

  // Debt handlers
  const handleSaveDebt = useCallback(async (data: Omit<DebtEntry, 'id' | 'createdAt'>) => {
    if (editingDebt) {
      await editDebt(editingDebt.id, data);
      void logActivity(updatedEntry('debt', editingDebt.id, data.personName, editingDebt, data, DEBT_FIELDS, data.currency));
      showToast('Debt updated');
    } else {
      // Create with zero paid; any "amount paid so far" becomes a seed payment
      // so the payment log is the single source of truth for paidAmount.
      const initialPaid = data.paidAmount;
      const debt = await addDebt({ ...data, paidAmount: 0 });
      if (initialPaid > 0) await addPayment(debt.id, initialPaid, 'Initial balance');
      void logActivity(createdEntry('debt', debt.id, data.personName, data, DEBT_FIELDS, data.currency));
      showToast('Debt added');
    }
    setShowDebtForm(false); setEditingDebt(null);
  }, [editingDebt, editDebt, addDebt, addPayment, showToast, logActivity]);

  const handleDeleteDebt = useCallback((id: string) => {
    const debt = debts.find((d) => d.id === id);
    void removeDebt(id);
    const logged = logActivity(debt ? deletedEntry('debt', id, debt.personName) : null);
    showToast('Debt deleted', undoDelete(() => restoreDebt(id), logged));
  }, [debts, removeDebt, restoreDebt, showToast, logActivity, undoDelete]);

  // Debt payments: record, edit and remove all log the remaining balance
  // before and after, so the history reads as a running statement.
  const handleAddDebtPayment = useCallback(async (debtId: string, amount: number, notes?: string): Promise<DebtPayment> => {
    const debt = debts.find((d) => d.id === debtId);
    const payment = await addPayment(debtId, amount, notes);
    if (debt) {
      const before = debt.amount - debt.paidAmount;
      const after = Math.max(0, before - amount);
      void logActivity({
        feature: 'debt',
        action: 'paid',
        entityId: debtId,
        entityName: debt.personName,
        amount,
        currency: debt.currency,
        changes: [{ label: 'Remaining', kind: 'money', from: before, to: after }],
        ...(after === 0 ? { detail: 'Debt fully paid' } : {}),
        notes: payment.notes,
      });
    }
    return payment;
  }, [debts, addPayment, logActivity]);

  const handleRecordPayment = useCallback(async (id: string, amount: number, notes?: string) => {
    await handleAddDebtPayment(id, amount, notes);
    showToast('Payment recorded');
  }, [handleAddDebtPayment, showToast]);

  const handleEditDebtPayment = useCallback(async (
    debt: DebtEntry, id: string, updates: { amount?: number; notes?: string },
  ) => {
    const existing = paymentsFor(debt.id).find((p) => p.id === id);
    await editPayment(id, updates);
    if (!existing) return;
    const changes: ActivityFieldChange[] = [];
    if (updates.amount !== undefined && updates.amount !== existing.amount) {
      const remainingBefore = debt.amount - debt.paidAmount;
      changes.push({ label: 'Amount', kind: 'money', from: existing.amount, to: updates.amount });
      changes.push({ label: 'Remaining', kind: 'money', from: remainingBefore, to: remainingBefore + existing.amount - updates.amount });
    }
    if ('notes' in updates && (updates.notes ?? null) !== (existing.notes ?? null)) {
      changes.push({ label: 'Note', kind: 'text', from: existing.notes ?? null, to: updates.notes ?? null });
    }
    if (changes.length === 0) return;
    void logActivity({
      feature: 'debt',
      action: 'paymentEdited',
      entityId: debt.id,
      entityName: debt.personName,
      currency: debt.currency,
      changes,
      detail: `Payment from ${shortDate(existing.date)}`,
    });
  }, [paymentsFor, editPayment, logActivity]);

  const handleRemoveDebtPayment = useCallback(async (debt: DebtEntry, id: string) => {
    const existing = paymentsFor(debt.id).find((p) => p.id === id);
    await removePayment(id);
    if (!existing) return;
    const remainingBefore = debt.amount - debt.paidAmount;
    void logActivity({
      feature: 'debt',
      action: 'paymentRemoved',
      entityId: debt.id,
      entityName: debt.personName,
      amount: existing.amount,
      currency: debt.currency,
      changes: [{ label: 'Remaining', kind: 'money', from: remainingBefore, to: remainingBefore + existing.amount }],
      detail: `Payment from ${shortDate(existing.date)}`,
      notes: existing.notes,
    });
  }, [paymentsFor, removePayment, logActivity]);

  // Installment handlers
  const handleSaveInstallment = useCallback(async (data: Omit<Installment, 'id' | 'createdAt'>) => {
    const fields = installmentFields(accountNameById);
    if (editingInstallment) {
      await editInstallment(editingInstallment.id, data);
      void logActivity(updatedEntry('installment', editingInstallment.id, data.itemName, editingInstallment, data, fields, data.currency));
      showToast('Installment updated');
    } else {
      const created = await addInstallment(data);
      void logActivity(createdEntry('installment', created.id, data.itemName, data, fields, data.currency));
      showToast('Installment added');
    }
    setShowInstallmentForm(false); setEditingInstallment(null);
  }, [editingInstallment, editInstallment, addInstallment, showToast, accountNameById, logActivity]);

  const handleDeleteInstallment = useCallback((id: string) => {
    const inst = installments.find((i) => i.id === id);
    void removeInstallment(id);
    const logged = logActivity(inst ? deletedEntry('installment', id, inst.itemName) : null);
    showToast('Installment deleted', undoDelete(() => restoreInstallment(id), logged));
  }, [installments, removeInstallment, restoreInstallment, showToast, logActivity, undoDelete]);

  const handleMarkInstallmentPaid = useCallback(async (id: string) => {
    const inst = installments.find((i) => i.id === id);
    if (!inst || inst.paidMonths >= inst.totalMonths) return;
    const paidMonths = inst.paidMonths + 1;
    await editInstallment(id, { paidMonths });
    void logActivity({
      feature: 'installment',
      action: 'paid',
      entityId: id,
      entityName: inst.itemName,
      amount: inst.monthlyPayment,
      currency: inst.currency,
      changes: [
        { label: 'Months paid', kind: 'number', from: inst.paidMonths, to: paidMonths },
        { label: 'Remaining', kind: 'money', from: (inst.totalMonths - inst.paidMonths) * inst.monthlyPayment, to: (inst.totalMonths - paidMonths) * inst.monthlyPayment },
      ],
      detail: paidMonths >= inst.totalMonths ? `Month ${paidMonths} of ${inst.totalMonths} · Completed` : `Month ${paidMonths} of ${inst.totalMonths}`,
    });
    showToast('Month marked as paid');
  }, [installments, editInstallment, showToast, logActivity]);

  const formatAmount = useCallback((amount: number, currency: string) => {
    return new Intl.NumberFormat('en-PH', { style: 'currency', currency }).format(amount);
  }, []);

  // Employee handlers
  const handleSaveEmployee = useCallback(async (data: Omit<Employee, 'id' | 'createdAt'>) => {
    if (editingEmployee) {
      await editEmployee(editingEmployee.id, data);
      void logActivity(updatedEntry('payroll', editingEmployee.id, data.name, editingEmployee, data, EMPLOYEE_FIELDS, data.currency));
      // Keep the open detail screen in step with the edit.
      setSelectedEmployee((prev) => (prev && prev.id === editingEmployee.id ? { ...prev, ...data } : prev));
      showToast('Employee updated');
    } else {
      const created = await addEmployee(data);
      void logActivity(createdEntry('payroll', created.id, data.name, data, EMPLOYEE_FIELDS, data.currency));
      showToast('Employee added');
    }
    setShowEmployeeForm(false);
    setEditingEmployee(null);
  }, [editingEmployee, editEmployee, addEmployee, showToast, logActivity]);

  const handleDeleteEmployee = useCallback((id: string) => {
    const employee = employees.find((e) => e.id === id);
    setSelectedEmployee(null);
    void removeEmployee(id);
    const logged = logActivity(employee ? deletedEntry('payroll', id, employee.name) : null);
    showToast('Employee deleted', undoDelete(() => restoreEmployee(id), logged));
  }, [employees, removeEmployee, restoreEmployee, showToast, logActivity, undoDelete]);

  const handleAddAdvance = useCallback(async (employeeId: string, amount: number, notes?: string) => {
    const employee = employees.find((e) => e.id === employeeId);
    const created = await addAdvance(employeeId, amount, notes);
    if (employee && created.length > 0) {
      // An advance larger than what's left of this month's salary is split:
      // the overflow is dated to next payday. Show both parts.
      const [thisMonth, carried] = created;
      const changes: ActivityFieldChange[] = carried
        ? [
            { label: `Deducted ${monthLabel(thisMonth!.date)}`, kind: 'money', from: null, to: thisMonth!.amount },
            { label: `Carried to ${monthLabel(carried.date)}`, kind: 'money', from: null, to: carried.amount },
          ]
        : [];
      void logActivity({
        feature: 'payroll',
        action: 'advanceGiven',
        entityId: employeeId,
        entityName: employee.name,
        amount,
        currency: employee.currency,
        ...(changes.length > 0 ? { changes } : {}),
        notes: notes?.trim() || undefined,
      });
    }
    return created;
  }, [employees, addAdvance, logActivity]);

  const handleReduceAdvances = useCallback(async (employeeId: string, amount: number, notes?: string) => {
    const employee = employees.find((e) => e.id === employeeId);
    const parts = await reduceAdvances(employeeId, amount, notes);
    if (!employee || parts.length === 0) return;
    const reduced = parts.reduce((sum, p) => sum + p.amount, 0);
    void logActivity({
      feature: 'payroll',
      action: 'advanceReduced',
      entityId: employeeId,
      entityName: employee.name,
      amount: reduced,
      currency: employee.currency,
      changes: parts.map((p) => ({ label: monthLabel(p.date), kind: 'money', from: p.before, to: p.after })),
      notes: notes?.trim() || undefined,
    });
    showToast(`Advance reduced by ${formatCurrency(reduced, employee.currency)}`);
  }, [employees, reduceAdvances, logActivity, showToast]);

  const handleRemoveAdvance = useCallback(async (id: string) => {
    const advance = advances.find((a) => a.id === id);
    const employee = advance ? employees.find((e) => e.id === advance.employeeId) : undefined;
    if (advance && isAdvanceReduced(advances, advance)) {
      showToast('This advance was reduced. Delete the reduction first.');
      return;
    }
    await removeAdvance(id);
    if (advance && employee) {
      void logActivity({
        feature: 'payroll',
        action: advance.amount < 0 ? 'advanceReductionRemoved' : 'advanceRemoved',
        entityId: employee.id,
        entityName: employee.name,
        amount: Math.abs(advance.amount),
        currency: employee.currency,
        detail: `${advance.amount < 0 ? 'Reduction' : 'Advance'} from ${shortDate(advance.date)}`,
        notes: advance.notes,
      });
    }
  }, [advances, employees, removeAdvance, logActivity, showToast]);

  const handleSettlePayday = useCallback(async (employeeId: string) => {
    const employee = employees.find((e) => e.id === employeeId);
    const deducted = currentMonthPendingAdvances(employeeId);
    const settledCount = await settlePayday(employeeId);
    if (employee && settledCount > 0) {
      const netPay = Math.max(0, employee.salary - deducted);
      void logActivity({
        feature: 'payroll',
        action: 'settled',
        entityId: employeeId,
        entityName: employee.name,
        amount: netPay,
        currency: employee.currency,
        changes: [
          { label: 'Salary', kind: 'money', from: null, to: employee.salary },
          { label: 'Advances deducted', kind: 'money', from: null, to: deducted },
          { label: 'Net pay', kind: 'money', from: null, to: netPay },
        ],
        detail: `Payday for ${monthLabel(todayISO())}`,
      });
      showToast(`Paid ${employee.name} ${formatCurrency(netPay, employee.currency)}`);
    }
  }, [employees, currentMonthPendingAdvances, settlePayday, logActivity, showToast]);

  // Trips: every change is logged against the trip itself, so a trip's
  // history lists its members, expenses and settlements in one place.
  const handleCreateTrip = useCallback((name: string, currency?: string) => {
    const trip = createTrip(name, currency);
    void logActivity({
      feature: 'trip',
      action: 'created',
      entityId: trip.id,
      entityName: trip.name,
      changes: [{ label: 'Currency', kind: 'text', from: null, to: trip.baseCurrency }],
    });
    return trip;
  }, [createTrip, logActivity]);

  // The trip, member and expense deletes below return their Undo; the list
  // that offers it shows the toast.
  const handleDeleteTrip = useCallback((id: string) => {
    const trip = state.trips.find((t) => t.id === id);
    const undo = deleteTrip(id);
    if (!trip || !undo) return undefined;
    const logged = logActivity({ ...deletedEntry('trip', id, trip.name), detail: 'Moved to Recently deleted' });
    return undoDelete(undo, logged);
  }, [state.trips, deleteTrip, logActivity, undoDelete]);

  const handleRestoreTrip = useCallback((id: string) => {
    const entry = deletedTrips.find((d) => d.trip.id === id);
    restoreTrip(id);
    if (entry) void logActivity({ feature: 'trip', action: 'restored', entityId: id, entityName: entry.trip.name });
  }, [deletedTrips, restoreTrip, logActivity]);

  const handlePermanentlyDeleteTrip = useCallback((id: string) => {
    const entry = deletedTrips.find((d) => d.trip.id === id);
    permanentlyDeleteTrip(id);
    if (entry) void logActivity({ feature: 'trip', action: 'purged', entityId: id, entityName: entry.trip.name });
  }, [deletedTrips, permanentlyDeleteTrip, logActivity]);

  const handleEmptyTrash = useCallback(() => {
    for (const { trip } of deletedTrips) {
      void logActivity({ feature: 'trip', action: 'purged', entityId: trip.id, entityName: trip.name, detail: 'Emptied Recently deleted' });
    }
    emptyTrash();
  }, [deletedTrips, emptyTrash, logActivity]);

  const handleAddMember = useCallback((name: string) => {
    const member = addMember(name);
    if (member && activeTrip) {
      void logActivity({ feature: 'trip', action: 'memberAdded', entityId: activeTrip.id, entityName: activeTrip.name, detail: member.name });
    }
    return member;
  }, [addMember, activeTrip, logActivity]);

  const handleRemoveMember = useCallback((id: string) => {
    const member = activeTrip?.members.find((m) => m.id === id);
    const undo = removeMember(id);
    if (!undo || !member || !activeTrip) return undo;
    const logged = logActivity({ feature: 'trip', action: 'memberRemoved', entityId: activeTrip.id, entityName: activeTrip.name, detail: member.name });
    return undoDelete(undo, logged);
  }, [removeMember, activeTrip, logActivity, undoDelete]);

  const handleAddTripExpense = useCallback((expense: Omit<Expense, 'id' | 'createdAt'>) => {
    const created = addExpense(expense);
    if (created && activeTrip) {
      const payer = activeTrip.members.find((m) => m.id === expense.paidBy)?.name;
      void logActivity({
        feature: 'trip',
        action: expense.isSettlement ? 'paid' : 'expenseAdded',
        entityId: activeTrip.id,
        entityName: activeTrip.name,
        amount: expense.amount,
        currency: expense.currency,
        detail: expense.description,
        ...(!expense.isSettlement && payer ? { changes: [{ label: 'Paid by', kind: 'text' as const, from: null, to: payer }] } : {}),
      });
    }
    return created;
  }, [addExpense, activeTrip, logActivity]);

  const handleEditTripExpense = useCallback((id: string, updates: Partial<Expense>) => {
    const before = activeTrip?.expenses.find((e) => e.id === id);
    editExpense(id, updates);
    if (!before || !activeTrip) return;
    const memberName = (memberId: string) => activeTrip.members.find((m) => m.id === memberId)?.name;
    const changes = diffFields(before, updates, expenseFields(memberName, activeTrip.customCategories));
    if (changes.length === 0) return;
    void logActivity({
      feature: 'trip',
      action: 'expenseEdited',
      entityId: activeTrip.id,
      entityName: activeTrip.name,
      currency: updates.currency ?? before.currency,
      detail: updates.description ?? before.description,
      changes,
    });
  }, [editExpense, activeTrip, logActivity]);

  const handleRemoveTripExpense = useCallback((id: string) => {
    const before = activeTrip?.expenses.find((e) => e.id === id);
    const undo = removeExpense(id);
    if (!undo || !before || !activeTrip) return undo;
    const logged = logActivity({
      feature: 'trip',
      action: before.isSettlement ? 'paymentRemoved' : 'expenseRemoved',
      entityId: activeTrip.id,
      entityName: activeTrip.name,
      amount: before.amount,
      currency: before.currency,
      detail: before.description,
    });
    return undoDelete(undo, logged);
  }, [removeExpense, activeTrip, logActivity, undoDelete]);

  const handleOnboardingComplete = useCallback(async (prefs: Setup) => {
    setTheme(prefs.theme);
    await updatePreferences({
      ...prefs,
      onboardingComplete: true,
    });
  }, [setTheme, updatePreferences]);

  if (loading || prefsLoading) {
    return (
      <div className="min-h-screen">
        <div className="bg-surface px-4 py-3.5 sm:px-6 border-b border-border/50">
          <div className="max-w-2xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl animate-shimmer" />
              <div className="space-y-2">
                <div className="h-4 w-20 rounded-lg animate-shimmer" />
                <div className="h-3 w-28 rounded-lg animate-shimmer" />
              </div>
            </div>
            <div className="flex gap-1.5">
              <div className="w-10 h-10 rounded-xl animate-shimmer" />
            </div>
          </div>
        </div>
        <div className="max-w-2xl mx-auto w-full p-4 sm:p-6 space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-surface rounded-2xl border border-border p-4">
              <div className="h-4 w-36 rounded-lg animate-shimmer mb-2.5" />
              <div className="h-3 w-48 rounded-lg animate-shimmer" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!preferences.onboardingComplete) {
    return <Onboarding onComplete={handleOnboardingComplete} />;
  }

  const selectedAccount = selectedAccountId ? accounts.find((a) => a.id === selectedAccountId) ?? null : null;
  const showTripNav = activeTab === 'plan' && activeTrip !== null;
  const showAccountDetail = activeTab === 'wallet' && selectedAccount !== null;

  return (
    <div className="min-h-screen" style={{ paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
      <Header
        activeTab={activeTab}
        onTabChange={changeTab}
        settingsOpen={showSettings}
        rewards={Object.keys(board.ready).length}
        onAdd={() => setShowActionMenu(true)}
        onBack={() => {
          if (showRulesList) { setShowRulesList(false); }
          else if (showSettings) { setShowSettings(false); }
          else if (activityView) { setActivityView(null); }
          else if (showAccountDetail) { setSelectedAccountId(null); }
          else { setActiveTrip(null); }
        }}
        onOpenSettings={openSettings}
        backLabel={showSettings ? 'Settings' : showAccountDetail ? selectedAccount?.name : showTripNav ? activeTrip?.name : undefined}
        privacyMode={privacyMode}
        onTogglePrivacy={togglePrivacyMode}
      />
      {!isOnline && <OfflineBanner />}
      {pendingSharedTrip && (
        <ShareImportBanner
          tripName={pendingSharedTrip.name}
          memberCount={pendingSharedTrip.members.length}
          expenseCount={pendingSharedTrip.expenses.length}
          onAccept={handleAcceptSharedTrip}
          onDismiss={handleDismissSharedTrip}
        />
      )}

      <main className={showSettings ? '' : 'main-content'}>
        {!showSettings && activeTab === 'quests' && <QuestBoard {...questProps} />}
        {showSettings && !showRulesList && (
          <SettingsScreen
            preferences={preferences}
            onUpdate={updatePreferences}
            theme={theme}
            onThemeChange={setTheme}
            onExport={exportData}
            onImport={importData}
            onBack={() => setShowSettings(false)}
            privacyMode={privacyMode}
            onTogglePrivacy={togglePrivacyMode}
            onOpenTaxCalculator={() => setShowTaxCalculator(true)}
            onOpenRules={() => setShowRulesList(true)}
          />
        )}
        {showRulesList && (
          <RulesList
            rules={rules}
            accounts={accounts}
            transactions={transactions}
            onAdd={() => { setEditingRule(null); setShowRuleForm(true); }}
            onEdit={(r) => { setEditingRule(r); setShowRuleForm(true); }}
            onDelete={(id) => { void removeRule(id); }}
            onToggle={(id, enabled) => { void editRule(id, { enabled }); }}
            onApplyToPast={(updates) => { void handleApplyRulesToPast(updates); }}
            onNotify={(msg) => showToast(msg)}
            onBack={() => setShowRulesList(false)}
          />
        )}
        {showRuleForm && (
          <RuleForm
            editingRule={editingRule ?? undefined}
            accounts={accounts}
            nextPriority={rules.length === 0 ? 100 : Math.max(...rules.map((r) => r.priority)) + 10}
            onSave={handleSaveRule}
            onCancel={() => { setShowRuleForm(false); setEditingRule(null); }}
          />
        )}
        {showTaxCalculator && (
          <div className="fixed inset-0 z-50 bg-bg">
            <PHTaxCalculator onBack={() => setShowTaxCalculator(false)} />
          </div>
        )}
        {!showSettings && activeTab === 'home' && (
          <HomeDashboard
            {...questProps}
            onShowQuests={() => changeTab('quests')}
            onShowHistory={() => changeTab('history')}
            displayName={preferences.displayName}
            transactions={transactions}
            defaultCurrency={preferences.defaultCurrency}
            paydayConfig={preferences.paydayConfig}
            onQuickAdd={handleQuickAdd}
            pendingCommitments={budgetsWithSpending.filter((b) => b.isPendingThisMonth === true)}
            onConfirmCommitment={(b) => setPendingConfirmBill(b)}
          />
        )}
        {!showSettings && activeTab === 'wallet' && (
          selectedAccount ? (
            <AccountDetail
              account={selectedAccount}
              transactions={transactions}
              defaultCurrency={preferences.defaultCurrency}
              onBack={() => setSelectedAccountId(null)}
              onEdit={() => handleEditAccount(selectedAccount)}
              onDelete={() => handleDeleteAccount(selectedAccount.id)}
              onTransfer={() => setShowTransferForm(true)}
              onUpdatePrice={handleUpdatePrice}
              onRefreshCryptoPrice={handleRefreshCryptoPrice}
              refreshingPrice={refreshingPrice}
            />
          ) : (
            <WalletTab
              accounts={accounts}
              exchangeRates={exchangeRates.rates}
              rateSource={exchangeRates.source}
              defaultCurrency={preferences.defaultCurrency}
              frontId={frontAccountId}
              onBringForward={setFrontAccountId}
              onAddAccount={handleAddAccount}
              onSelectAccount={setSelectedAccountId}
              onReorderAccounts={reorderAccounts}
            />
          )
        )}
        {!showSettings && activeTab === 'plan' && (
          activityView ? (
            <ActivityLog
              key={`${activityView.feature ?? 'all'}-${activityView.entityId ?? ''}`}
              entries={activityLog}
              title={activityView.title}
              initialFeature={activityView.feature}
              entityId={activityView.entityId}
              onBack={() => setActivityView(null)}
            />
          ) : showCashflowForecast ? (
            <CashflowForecast
              transactions={transactions}
              installments={installments}
              debts={debts}
              accounts={accounts}
              budgets={budgetsWithSpending}
              defaultCurrency={preferences.defaultCurrency}
              paydayConfig={preferences.paydayConfig}
              exchangeRates={exchangeRates.rates}
              onBack={() => setShowCashflowForecast(false)}
            />
          ) : showPlannedPayments ? (
            <PlannedPayments
              transactions={transactions}
              onEdit={handleEditTransaction}
              onDelete={handleDeleteTransaction}
              onOpenHistory={() => setActivityView({ title: 'Planned payment history', feature: 'plannedPayment' })}
              onBack={() => setShowPlannedPayments(false)}
            />
          ) : showBudgetList ? (
            <BudgetList
              budgets={budgetsWithSpending}
              onCreateCategory={() => { setEditingBudget(null); setShowCreateBudget({ mode: 'category' }); }}
              onCreateCustom={() => { setEditingBudget(null); setShowCreateBudget({ mode: 'custom' }); }}
              onEdit={(b) => { setEditingBudget(b); setShowCreateBudget({ mode: b.type }); }}
              onDelete={handleDeleteBudget}
              onConfirmBill={(budget) => setPendingConfirmBill(budget)}
              onAdjust={(b, direction) => setAdjustTarget({ kind: 'budget', id: b.id, direction })}
              onOpenHistory={() => setActivityView({ title: 'Budget history', feature: 'budget' })}
              onOpenItemHistory={(b) => setActivityView({ title: `${b.name} history`, entityId: b.id })}
              onBack={() => setShowBudgetList(false)}
            />
          ) : showGoalList ? (
            <GoalList
              goals={goals}
              accounts={accounts}
              onAdd={() => { setEditingGoal(null); setShowGoalForm(true); }}
              onEdit={(g) => { setEditingGoal(g); setShowGoalForm(true); }}
              onDelete={handleDeleteGoal}
              onAdjust={(g, direction) => setAdjustTarget({ kind: 'goal', id: g.id, direction })}
              onOpenHistory={() => setActivityView({ title: 'Goal history', feature: 'goal' })}
              onOpenItemHistory={(g) => setActivityView({ title: `${g.name} history`, entityId: g.id })}
              onBack={() => setShowGoalList(false)}
            />
          ) : showDebtList && selectedDebtId ? (
            (() => {
              const selectedDebt = debts.find((d) => d.id === selectedDebtId);
              if (!selectedDebt) { setSelectedDebtId(null); return null; }
              return (
                <DebtDetail
                  debt={selectedDebt}
                  payments={paymentsFor(selectedDebt.id)}
                  onBack={() => setSelectedDebtId(null)}
                  onEdit={() => { setEditingDebt(selectedDebt); setShowDebtForm(true); }}
                  onDelete={() => { setSelectedDebtId(null); handleDeleteDebt(selectedDebt.id); }}
                  onAddPayment={handleAddDebtPayment}
                  onEditPayment={(id, updates) => handleEditDebtPayment(selectedDebt, id, updates)}
                  onRemovePayment={(id) => handleRemoveDebtPayment(selectedDebt, id)}
                  onOpenHistory={() => setActivityView({ title: `${selectedDebt.personName} history`, entityId: selectedDebt.id })}
                />
              );
            })()
          ) : showDebtList ? (
            <DebtList
              debts={debts}
              onAdd={() => { setEditingDebt(null); setShowDebtForm(true); }}
              onEdit={(d) => { setEditingDebt(d); setShowDebtForm(true); }}
              onOpen={(d) => setSelectedDebtId(d.id)}
              onDelete={handleDeleteDebt}
              onRecordPayment={handleRecordPayment}
              onOpenHistory={() => setActivityView({ title: 'Debt history', feature: 'debt' })}
              onBack={() => setShowDebtList(false)}
            />
          ) : showInstallmentList ? (
            <InstallmentList
              installments={installments}
              accounts={accounts}
              onAdd={() => { setEditingInstallment(null); setShowInstallmentForm(true); }}
              onEdit={(i) => { setEditingInstallment(i); setShowInstallmentForm(true); }}
              onDelete={handleDeleteInstallment}
              onMarkPaid={handleMarkInstallmentPaid}
              onOpenHistory={() => setActivityView({ title: 'Installment history', feature: 'installment' })}
              onOpenItemHistory={(i) => setActivityView({ title: `${i.itemName} history`, entityId: i.id })}
              onBack={() => setShowInstallmentList(false)}
            />
          ) : showPayrollList && !selectedEmployee ? (
            <PayrollList
              employees={employees}
              currentMonthPendingAdvances={currentMonthPendingAdvances}
              onAdd={() => { setEditingEmployee(null); setShowEmployeeForm(true); }}
              onSelect={(emp) => setSelectedEmployee(emp)}
              onOpenHistory={() => setActivityView({ title: 'Payroll history', feature: 'payroll' })}
              onBack={() => setShowPayrollList(false)}
              formatAmount={formatAmount}
            />
          ) : selectedEmployee ? (
            <EmployeeDetail
              employee={selectedEmployee}
              advances={advancesForEmployee(selectedEmployee.id)}
              onBack={() => setSelectedEmployee(null)}
              onEdit={() => { setEditingEmployee(selectedEmployee); setShowEmployeeForm(true); }}
              onDelete={() => handleDeleteEmployee(selectedEmployee.id)}
              onAddAdvance={handleAddAdvance}
              onReduceAdvances={handleReduceAdvances}
              onRemoveAdvance={handleRemoveAdvance}
              onSettle={handleSettlePayday}
              onOpenHistory={() => setActivityView({ title: `${selectedEmployee.name} history`, entityId: selectedEmployee.id })}
              formatAmount={formatAmount}
            />
          ) : (
            <PlanTab
              showTrips={showTrips}
              setShowTrips={setShowTrips}
              showTripForm={showTripForm}
              setShowTripForm={setShowTripForm}
              trips={state.trips}
              activeTrip={activeTrip}
              deletedTrips={deletedTrips}
              exchangeRates={exchangeRates}
              transactions={transactions}
              budgets={budgetsWithSpending}
              goals={goals}
              debts={debts}
              installments={installments}
              employees={employees}
              onSelectTrip={setActiveTrip}
              onCreateTrip={handleCreateTrip}
              onDeleteTrip={handleDeleteTrip}
              onRestoreTrip={handleRestoreTrip}
              onPermanentlyDeleteTrip={handlePermanentlyDeleteTrip}
              onEmptyTrash={handleEmptyTrash}
              onAddMember={handleAddMember}
              onRemoveMember={handleRemoveMember}
              onAddExpense={handleAddTripExpense}
              onRemoveExpense={handleRemoveTripExpense}
              onEditExpense={handleEditTripExpense}
              onUpdateTrip={(updates) => activeTrip && updateTrip(activeTrip.id, updates)}
              onOpenCashflow={() => setShowCashflowForecast(true)}
              onOpenPlannedPayments={() => setShowPlannedPayments(true)}
              onOpenBudgets={() => setShowBudgetList(true)}
              onOpenGoals={() => setShowGoalList(true)}
              onOpenDebts={() => setShowDebtList(true)}
              onOpenInstallments={() => setShowInstallmentList(true)}
              onOpenPayroll={() => setShowPayrollList(true)}
              onOpenActivity={() => setActivityView({ title: 'Change history' })}
              onOpenTripHistory={(trip) => setActivityView({ title: `${trip.name} history`, entityId: trip.id })}
              showToast={showToast}
            />
          )
        )}
        {!showSettings && activeTab === 'history' && (
          <HistoryTab
            transactions={transactions}
            accounts={accounts}
            defaultCurrency={preferences.defaultCurrency}
            displayName={preferences.displayName}
            onEdit={handleEditTransaction}
            onDelete={handleDeleteTransaction}
            onImport={addTransactions}
            onAddExpense={handleAddExpense}
            showToast={showToast}
          />
        )}
      </main>

      {showActionMenu && (
        <ActionMenu
          onAddExpense={handleAddExpense}
          onAddIncome={handleAddIncome}
          onNewTrip={handleNewTrip}
          onAddAccount={handleAddAccount}
          onClose={() => setShowActionMenu(false)}
        />
      )}

      {showTransactionForm && (
        <TransactionForm
          type={showTransactionForm.type}
          defaultCurrency={preferences.defaultCurrency}
          accounts={accounts}
          customBudgets={budgetsWithSpending.filter((b) => b.type === 'custom')}
          editingTransaction={editingTransaction ?? undefined}
          quickAddData={quickAddData ?? undefined}
          onSave={handleSaveTransaction}
          onCancel={() => { setShowTransactionForm(null); setEditingTransaction(null); setQuickAddData(null); }}
        />
      )}

      {showAddAccountFlow && (
        <AddAccountFlow
          defaultCurrency={preferences.defaultCurrency}
          onSave={handleSaveAccount}
          onCancel={() => { setShowAddAccountFlow(false); setEditingAccount(null); }}
          editingAccount={editingAccount ?? undefined}
        />
      )}

      {showTransferForm && selectedAccount && (
        <TransferForm
          fromAccount={selectedAccount}
          accounts={accounts}
          onSave={handleTransfer}
          onCancel={() => setShowTransferForm(false)}
        />
      )}

      {showCreateBudget && (
        <CreateBudgetFlow
          mode={showCreateBudget.mode}
          existingBudgets={budgetsWithSpending}
          accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
          onSave={handleSaveBudget}
          onCancel={() => { setShowCreateBudget(null); setEditingBudget(null); }}
          editingBudget={editingBudget ?? undefined}
        />
      )}

      {pendingConfirmBill && (
        <ConfirmBillDialog
          budget={pendingConfirmBill}
          accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
          onClose={() => setPendingConfirmBill(null)}
          onSkip={() => {
            const remaining = budgetsWithSpending.filter(
              (b) => b.isPendingThisMonth && b.id !== pendingConfirmBill.id
            );
            setPendingConfirmBill(remaining[0] ?? null);
          }}
          onConfirm={async (txn, newLastConfirmedMonth) => {
            // Same id as the auto-posted bill for this month, so confirming on
            // two devices updates one transaction instead of adding two.
            const transactionId = commitmentTransactionId(pendingConfirmBill.id, newLastConfirmedMonth);
            await addTransaction({ ...txn, id: transactionId });
            await editBudget(pendingConfirmBill.id, { lastConfirmedMonth: newLastConfirmedMonth });
            void logActivity({
              id: `activity-${transactionId}`,
              feature: 'budget',
              action: 'paid',
              entityId: pendingConfirmBill.id,
              entityName: pendingConfirmBill.name,
              amount: txn.amount,
              currency: txn.currency,
              changes: txn.amount !== pendingConfirmBill.monthlyLimit
                ? [{ label: 'Estimated', kind: 'money', from: null, to: pendingConfirmBill.monthlyLimit }]
                : undefined,
              detail: `Confirmed for ${monthLabel(newLastConfirmedMonth)} · paid ${shortDate(txn.date)}`,
            });
            const remaining = budgetsWithSpending.filter(
              (b) => b.isPendingThisMonth && b.id !== pendingConfirmBill.id
            );
            setPendingConfirmBill(remaining[0] ?? null);
          }}
        />
      )}

      {adjustTarget?.kind === 'budget' && (() => {
        const budget = budgetsWithSpending.find((b) => b.id === adjustTarget.id);
        if (!budget) return null;
        const label = budget.isCommitment ? 'Bill amount' : 'Monthly limit';
        return (
          <AdjustAmountSheet
            key={`budget-${budget.id}`}
            title={budget.isCommitment ? 'Adjust bill amount' : 'Adjust budget'}
            entityName={budget.name}
            valueLabel={label}
            currentValue={budget.monthlyLimit}
            currency={budget.currency}
            initialDirection={adjustTarget.direction}
            increaseLabel="Add"
            decreaseLabel="Reduce"
            allowZero={false}
            onConfirm={(direction, amount, next, notes) => handleAdjustBudget(budget, direction, amount, next, notes)}
            onClose={() => setAdjustTarget(null)}
          />
        );
      })()}

      {adjustTarget?.kind === 'goal' && (() => {
        const goal = goals.find((g) => g.id === adjustTarget.id);
        if (!goal) return null;
        return (
          <AdjustAmountSheet
            key={`goal-${goal.id}`}
            title="Update savings"
            entityName={goal.name}
            valueLabel="Saved"
            currentValue={goal.savedAmount}
            currency={goal.currency}
            initialDirection={adjustTarget.direction}
            increaseLabel="Add money"
            decreaseLabel="Withdraw"
            allowZero
            onConfirm={(direction, amount, next, notes) => handleAdjustGoal(goal, direction, amount, next, notes)}
            onClose={() => setAdjustTarget(null)}
          />
        );
      })()}

      {showGoalForm && (
        <GoalForm
          defaultCurrency={preferences.defaultCurrency}
          accounts={accounts}
          onSave={handleSaveGoal}
          onCancel={() => { setShowGoalForm(false); setEditingGoal(null); }}
          editingGoal={editingGoal ?? undefined}
        />
      )}

      {showDebtForm && (
        <DebtForm
          onSave={handleSaveDebt}
          onCancel={() => { setShowDebtForm(false); setEditingDebt(null); }}
          editingDebt={editingDebt ?? undefined}
        />
      )}

      {showInstallmentForm && (
        <InstallmentForm
          accounts={accounts}
          onSave={handleSaveInstallment}
          onCancel={() => { setShowInstallmentForm(false); setEditingInstallment(null); }}
          editingInstallment={editingInstallment ?? undefined}
        />
      )}

      {showEmployeeForm && (
        <EmployeeForm
          onSave={handleSaveEmployee}
          onCancel={() => { setShowEmployeeForm(false); setEditingEmployee(null); }}
          editingEmployee={editingEmployee ?? undefined}
          defaultCurrency={preferences.defaultCurrency}
        />
      )}

      <ToastContainer
        toasts={toasts}
        duration={duration}
        onUndo={undoToast}
        onDismiss={dismissToast}
      />
      <UpdatePrompt />
    </div>
  );
}

export default App;
