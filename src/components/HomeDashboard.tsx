import { useState, useMemo, useEffect } from 'react';
import { TrendingUp, ArrowRight, ArrowUpRight, ArrowDownLeft, CalendarDays, ReceiptText } from 'lucide-react';
import { Campaign, DailyQuests } from './QuestBoard';
import type { QuestBoardModel } from '../hooks/useQuests';
import type { Transaction, PaydayConfig, Goal } from '../types';
import { parseISODateLocal, toISO as isoDate } from '../utils/dates';
import { formatCurrency, isPrivacyMode } from '../utils/currencies';
import { getFinanceCategoryDef } from '../utils/categories';
import { getNextRecurringDate } from '../utils/forecast';
import { getNearestPayday } from '../utils/payday';
import QuickAddBar from './QuickAddBar';
import SpendingHeatmap from './SpendingHeatmap';
import type { ParsedTransaction } from '../utils/transactionParser';
import type { BudgetWithSpending } from '../hooks/useBudgets';

interface HomeDashboardProps {
  board: QuestBoardModel;
  onNewGoal: () => void;
  onManageGoals: () => void;
  onSaveMoney: (goal: Goal) => void;
  onShowQuests: () => void;
  onShowHistory: () => void;
  onAddIncome: () => void;
  onAddExpense: () => void;
  displayName: string;
  transactions: Transaction[];
  defaultCurrency: string;
  paydayConfig?: PaydayConfig;
  onQuickAdd?: (parsed: ParsedTransaction) => void;
  pendingCommitments: BudgetWithSpending[];
  onConfirmCommitment: (budget: BudgetWithSpending) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function formatHeaderDate(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function HomeDashboard({
  board,
  onNewGoal,
  onManageGoals,
  onSaveMoney,
  onShowQuests,
  onShowHistory,
  onAddIncome,
  onAddExpense,
  displayName,
  transactions,
  defaultCurrency,
  paydayConfig,
  onQuickAdd,
  pendingCommitments,
  onConfirmCommitment,
}: HomeDashboardProps) {
  const [period, setPeriod] = useState<'day' | 'week' | 'month'>(() => {
    try {
      const saved = localStorage.getItem('home-period');
      if (saved === 'day' || saved === 'week' || saved === 'month') return saved;
    } catch {
      // ignore
    }
    return 'day';
  });

  useEffect(() => {
    try {
      localStorage.setItem('home-period', period);
    } catch {
      // ignore
    }
  }, [period]);

  const todayISO = board.today;
  const now = parseISODateLocal(todayISO);

  // Filter transactions matching default currency
  const currencyTxns = useMemo(
    () => transactions.filter((t) => t.currency === defaultCurrency && !t.transferId),
    [transactions, defaultCurrency],
  );

  // --- Last 7 days bar chart data ---
  const last7Days = useMemo(() => {
    const today = parseISODateLocal(todayISO);
    const days: { iso: string; dayLabel: string }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      days.push({ iso: isoDate(d), dayLabel: DAY_LABELS[d.getDay()] ?? '' });
    }

    const expenseByDate: Record<string, number> = {};
    for (const t of currencyTxns) {
      if (t.type === 'expense') {
        expenseByDate[t.date] = (expenseByDate[t.date] ?? 0) + t.amount;
      }
    }

    const bars = days.map((d) => ({
      iso: d.iso,
      dayLabel: d.dayLabel,
      total: expenseByDate[d.iso] ?? 0,
    }));

    const maxVal = Math.max(...bars.map((b) => b.total), 1);
    return { bars, maxVal };
  }, [currencyTxns, todayISO]);

  // --- Period spending ---
  const periodTotal = useMemo(() => {
    const today = parseISODateLocal(todayISO);

    let startDate: Date;
    if (period === 'day') {
      startDate = today;
    } else if (period === 'week') {
      startDate = new Date(today);
      startDate.setDate(startDate.getDate() - 6);
    } else {
      startDate = new Date(today.getFullYear(), today.getMonth(), 1);
    }

    const startISO = isoDate(startDate);
    const endISO = todayISO;

    return currencyTxns
      .filter((t) => t.type === 'expense' && t.date >= startISO && t.date <= endISO)
      .reduce((sum, t) => sum + t.amount, 0);
  }, [currencyTxns, period, todayISO]);

  const periodLabel = period === 'day' ? 'Spent today' : period === 'week' ? 'Spent in 7 days' : 'Spent this month';

  // --- Monthly totals ---
  const { monthExpenses, monthIncome } = useMemo(() => {
    const monthStart = todayISO.slice(0, 7) + '-01';
    const monthEnd = todayISO;
    let expenses = 0;
    let income = 0;
    for (const t of currencyTxns) {
      if (t.date >= monthStart && t.date <= monthEnd) {
        if (t.type === 'expense') expenses += t.amount;
        else income += t.amount;
      }
    }
    return { monthExpenses: expenses, monthIncome: income };
  }, [currencyTxns, todayISO]);

  // --- Recent transactions (last 10) ---
  const recentTxns = useMemo(
    () => [...transactions].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10),
    [transactions],
  );

  // --- Payday countdown ---
  const paydayInfo = getNearestPayday(paydayConfig);

  // --- Upcoming recurring transactions ---
  const upcomingRecurring = useMemo(() => {
    const recurringTxns = transactions.filter((t) => t.isRecurring);
    if (recurringTxns.length === 0) return null;

    const withNext = recurringTxns
      .map((t) => ({ txn: t, nextDate: getNextRecurringDate(t) }))
      .filter((r): r is { txn: Transaction; nextDate: Date } => r.nextDate !== null);
    if (withNext.length === 0) return null;
    withNext.sort((a, b) => a.nextDate.getTime() - b.nextDate.getTime());

    const top = withNext.slice(0, 5);
    const income = top.filter((r) => r.txn.type === 'income');
    const expenses = top.filter((r) => r.txn.type === 'expense');
    return { income, expenses };
  }, [transactions]);

  const companion = board.preferences.companion ?? 'ren';
  return (
    <div className="workspace animate-fade-in">
      <div className="page-title">
        <h1 className="truncate">
          {getGreeting()}, {displayName}!
        </h1>
        <span className="header-date">
          <CalendarDays size={16} />
          {formatHeaderDate(now)}
        </span>
      </div>
      <div className="home-layout">
        <div className="home-column">
          <div className="overview">
            <section className="monthly art-panel">
              <img className={'buddy ' + companion} alt="" src={'/art/' + companion + '.webp'} />
              <div className="monthly-copy">
                <p className="eyebrow">
                  Net cash flow · {now.toLocaleDateString('en-US', { month: 'short' })} · {defaultCurrency}
                </p>
                <h2>{formatCurrency(monthIncome - monthExpenses, defaultCurrency)}</h2>
                <div className="totals">
                  <div>
                    <span>
                      <ArrowDownLeft size={16} /> Income
                    </span>
                    <b>{formatCurrency(monthIncome, defaultCurrency)}</b>
                  </div>
                  <div>
                    <span>
                      <ArrowUpRight size={16} /> Expenses
                    </span>
                    <b>{formatCurrency(monthExpenses, defaultCurrency)}</b>
                  </div>
                </div>
                <div className="flex gap-2 flex-wrap">
                  <button className="bright-btn" onClick={onAddExpense}>
                    <ArrowUpRight size={16} />
                    Add expense
                  </button>
                  <button className="ghost-btn" onClick={onAddIncome}>
                    <ArrowDownLeft size={16} />
                    Add income
                  </button>
                </div>
              </div>
            </section>
            {onQuickAdd && <QuickAddBar onParsed={onQuickAdd} />}

            {/* Pending Bills Banner */}
            {pendingCommitments.length > 0 && (
              <button
                type="button"
                onClick={() => onConfirmCommitment(pendingCommitments[0]!)}
                className="w-full mb-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3 flex items-center justify-between text-left hover:bg-amber-500/15 transition-colors"
              >
                <div>
                  <p className="text-sm font-semibold text-accent">
                    {pendingCommitments.length === 1
                      ? '1 bill needs confirmation'
                      : `${pendingCommitments.length} bills need confirmation`}
                  </p>
                  <p className="text-xs text-accent/80 mt-0.5">
                    {pendingCommitments[0]!.name}
                    {pendingCommitments.length > 1 ? ` + ${pendingCommitments.length - 1} more` : ''}
                  </p>
                </div>
                <span className="text-sm font-semibold text-accent">Review →</span>
              </button>
            )}

            {paydayInfo != null && (
              <div className="bg-surface rounded-2xl border border-border p-4 mb-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                      <TrendingUp size={18} className="text-primary" />
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-text-secondary font-semibold tracking-wider">
                        DAYS UNTIL PAYDAY
                      </p>
                      {paydayInfo.daysUntil === 0 ? (
                        <p className="text-xl font-bold text-primary">Payday!</p>
                      ) : (
                        <p className="text-xl font-bold text-text-primary">
                          {paydayInfo.daysUntil} day{paydayInfo.daysUntil !== 1 ? 's' : ''}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-primary">
                      {formatCurrency(paydayInfo.amount, paydayInfo.currency)}
                    </p>
                    <p className="text-xs text-text-secondary">{formatShortDate(paydayInfo.date)}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="home-activity">
            <div className="section-title">
              <h2>Recent transactions</h2>
              <button onClick={onShowHistory}>
                History <ArrowRight size={15} />
              </button>
            </div>
            {recentTxns.length === 0 ? (
              <div className="empty-activity">
                <ReceiptText size={26} />
                <b>No transactions yet</b>
                <p>Add an expense or income to see it here.</p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {recentTxns.map((txn) => {
                  const cat = getFinanceCategoryDef(txn.category);
                  const expense = txn.type === 'expense';
                  return (
                    <div key={txn.id} className="flex items-center gap-3 py-3">
                      <span className="quest-icon">{cat.emoji}</span>
                      <div className="flex-1 min-w-0 text-sm">
                        <p className="truncate font-semibold">{txn.description || cat.label}</p>
                        <p className="text-xs text-text-secondary">
                          {cat.label} · {formatShortDate(parseISODateLocal(txn.date))}
                        </p>
                      </div>
                      <b className={expense ? 'text-danger text-sm' : 'text-success text-sm'}>
                        {expense ? '−' : '+'}
                        {formatCurrency(txn.amount, txn.currency)}
                      </b>
                    </div>
                  );
                })}
              </div>
            )}
            <section className="trends">
              <div className="section-title">
                <h2>Spending</h2>
                <div className="flex gap-1">
                  {(['day', 'week', 'month'] as const).map((p) => (
                    <button key={p} aria-pressed={period === p} onClick={() => setPeriod(p)}>
                      {p === 'day' ? 'Day' : p === 'week' ? '7 days' : 'Month'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 wrap-anywhere">
                  <p className="text-sm text-text-secondary">{periodLabel}</p>
                  <b className="text-xl">{formatCurrency(periodTotal, defaultCurrency)}</b>
                </div>
                <div className="flex gap-2 text-[11px] text-text-secondary shrink-0" aria-label="Last seven days">
                  {last7Days.bars.map((bar) => (
                    <div
                      key={bar.iso}
                      className="flex flex-col items-center gap-1.5"
                      title={bar.iso + ' · ' + formatCurrency(bar.total, defaultCurrency)}
                    >
                      <div className="h-14 rounded w-3 flex items-end bg-surface-lighter">
                        <div
                          className="bg-primary rounded w-full"
                          style={{ height: isPrivacyMode() ? 0 : (bar.total / last7Days.maxVal) * 100 + '%' }}
                        />
                      </div>
                      {bar.dayLabel}
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Upcoming Recurring */}
            {upcomingRecurring != null && (
              <div className="mb-6">
                <div className="mb-3">
                  <h2 className="text-base font-semibold text-text-primary" data-heading>
                    Upcoming
                  </h2>
                  <p className="text-xs text-text-secondary">Planned and recurring money moves</p>
                </div>
                <div className="bg-surface rounded-2xl border border-border p-4">
                  {upcomingRecurring.income.length > 0 && (
                    <div className={upcomingRecurring.expenses.length > 0 ? 'mb-4' : ''}>
                      <p className="text-[10px] uppercase text-primary font-semibold tracking-wider mb-2">INCOME</p>
                      <div className="flex flex-col">
                        {upcomingRecurring.income.map((r, idx) => {
                          const catDef = getFinanceCategoryDef(r.txn.category);
                          return (
                            <div
                              key={r.txn.id}
                              className={`flex items-center gap-3 py-2.5 ${
                                idx < upcomingRecurring.income.length - 1 ? 'border-b border-border-subtle' : ''
                              }`}
                            >
                              <div className="w-9 h-9 rounded-xl bg-success/10 flex items-center justify-center text-base shrink-0">
                                {catDef.emoji}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm text-text-primary truncate">
                                  {r.txn.description || catDef.label}
                                </p>
                                <p className="text-xs text-text-secondary">{formatShortDate(r.nextDate)}</p>
                              </div>
                              <p className="text-sm font-semibold text-success shrink-0">
                                +{formatCurrency(r.txn.amount, r.txn.currency)}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {upcomingRecurring.expenses.length > 0 && (
                    <div>
                      <p className="text-[10px] uppercase text-danger font-semibold tracking-wider mb-2">
                        EXPENSES
                      </p>
                      <div className="flex flex-col">
                        {upcomingRecurring.expenses.map((r, idx) => {
                          const catDef = getFinanceCategoryDef(r.txn.category);
                          const today = new Date();
                          const diffMs = r.nextDate.getTime() - today.getTime();
                          const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
                          const showBadge = daysLeft >= 0 && daysLeft <= 7;
                          return (
                            <div
                              key={r.txn.id}
                              className={`flex items-center gap-3 py-2.5 ${
                                idx < upcomingRecurring.expenses.length - 1 ? 'border-b border-border-subtle' : ''
                              }`}
                            >
                              <div className="w-9 h-9 rounded-xl bg-danger/10 flex items-center justify-center text-base shrink-0">
                                {catDef.emoji}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className="text-sm text-text-primary truncate">
                                    {r.txn.description || catDef.label}
                                  </p>
                                  {showBadge && (
                                    <span className="text-[9px] bg-danger/10 text-danger px-1.5 py-0.5 rounded-md font-semibold whitespace-nowrap">
                                      {daysLeft === 0
                                        ? 'TODAY'
                                        : `${daysLeft} DAY${daysLeft !== 1 ? 'S' : ''} LEFT`}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-text-secondary">{formatShortDate(r.nextDate)}</p>
                              </div>
                              <p className="text-sm font-semibold text-danger shrink-0">
                                -{formatCurrency(r.txn.amount, r.txn.currency)}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="home-column">
          <aside className="home-quests">
            <DailyQuests board={board} onOpen={onShowQuests} />
            <Campaign board={board} onNewGoal={onNewGoal} onManageGoals={onManageGoals} onSaveMoney={onSaveMoney} />
          </aside>
          <div className="home-calendar">
            <SpendingHeatmap transactions={currencyTxns} defaultCurrency={defaultCurrency} />
          </div>
        </div>
      </div>
    </div>
  );
}
