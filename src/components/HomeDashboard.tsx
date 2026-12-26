import { useMemo, type CSSProperties } from 'react';
import { TrendingUp, ArrowRight, ArrowUpRight, ArrowDownLeft, ReceiptText } from 'lucide-react';
import { CompanionArt } from './CompanionArt';
import { Campaign, DailyQuests } from './QuestBoard';
import type { QuestBoardModel } from '../hooks/useQuests';
import type { Transaction, PaydayConfig, Goal } from '../types';
import { parseISODateLocal } from '../utils/dates';
import { formatCurrency } from '../utils/currencies';
import { getFinanceCategoryDef } from '../utils/categories';
import { getNearestPayday } from '../utils/payday';
import CategoryIcon, { IconTile } from './ui/CategoryIcon';
import QuickAddBar from './QuickAddBar';
import type { ParsedTransaction } from '../utils/transactionParser';
import type { BudgetWithSpending } from '../hooks/useBudgets';

interface HomeDashboardProps {
  board: QuestBoardModel;
  onNewGoal: () => void;
  onManageGoals: () => void;
  onSaveMoney: (goal: Goal) => void;
  onShowQuests: () => void;
  onShowHistory: () => void;
  displayName: string;
  transactions: Transaction[];
  defaultCurrency: string;
  paydayConfig?: PaydayConfig;
  onQuickAdd: (parsed: ParsedTransaction) => void;
  pendingCommitments: BudgetWithSpending[];
  onConfirmCommitment: (budget: BudgetWithSpending) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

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
  displayName,
  transactions,
  defaultCurrency,
  paydayConfig,
  onQuickAdd,
  pendingCommitments,
  onConfirmCommitment,
}: HomeDashboardProps) {
  const todayISO = board.today;
  const now = parseISODateLocal(todayISO);

  // --- Monthly totals, in the default currency and without transfers ---
  const { monthExpenses, monthIncome } = useMemo(() => {
    const monthStart = todayISO.slice(0, 7) + '-01';
    let expenses = 0;
    let income = 0;
    for (const t of transactions) {
      if (t.currency !== defaultCurrency || t.transferId) continue;
      if (t.date >= monthStart && t.date <= todayISO) {
        if (t.type === 'expense') expenses += t.amount;
        else income += t.amount;
      }
    }
    return { monthExpenses: expenses, monthIncome: income };
  }, [transactions, defaultCurrency, todayISO]);

  const recentTxns = useMemo(
    () => [...transactions].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6),
    [transactions],
  );

  // The lengths let the stylesheet shrink a long amount instead of breaking it over two lines.
  const net = formatCurrency(monthIncome - monthExpenses, defaultCurrency);
  const income = formatCurrency(monthIncome, defaultCurrency);
  const expenses = formatCurrency(monthExpenses, defaultCurrency);
  const payday = getNearestPayday(paydayConfig);
  const bill = pendingCommitments[0];

  return (
    <div className="workspace animate-fade-in">
      <div className="page-title">
        <h1 className="truncate">
          {getGreeting()}, {displayName}!
        </h1>
      </div>
      <div className="home-layout">
        <section className="monthly art-panel" data-scene={board.adventure.scene.id}>
          <CompanionArt board={board} />
          <div className="monthly-copy">
            <p className="eyebrow">
              Net cash flow · {now.toLocaleDateString('en-US', { month: 'short' })} · {defaultCurrency}
            </p>
            <h2 style={{ '--length': net.length } as CSSProperties}>{net}</h2>
            <div className="totals" style={{ '--length': income.length + expenses.length } as CSSProperties}>
              <div>
                <span>
                  <ArrowDownLeft size={16} /> Income
                </span>
                <b>{income}</b>
              </div>
              <div>
                <span>
                  <ArrowUpRight size={16} /> Expenses
                </span>
                <b>{expenses}</b>
              </div>
            </div>
          </div>
        </section>

        {bill && (
          <button type="button" className="bill-notice" onClick={() => onConfirmCommitment(bill)}>
            <IconTile icon={ReceiptText} color="text-accent" />
            <span className="grow min-w-0">
              <b>
                {pendingCommitments.length === 1
                  ? '1 bill needs confirmation'
                  : `${pendingCommitments.length} bills need confirmation`}
              </b>
              <span className="block truncate text-xs">
                {bill.name}
                {pendingCommitments.length > 1 && ` + ${pendingCommitments.length - 1} more`}
              </span>
            </span>
            <span className="review">Review <ArrowRight size={15} /></span>
          </button>
        )}

        <QuickAddBar onParsed={onQuickAdd} />

        {payday && (
          <section className="payday" aria-label="Next payday">
            <IconTile icon={TrendingUp} color="text-primary" />
            <div className="grow">
              <p>Days until payday</p>
              <b>{payday.daysUntil === 0 ? 'Payday!' : `${payday.daysUntil} day${payday.daysUntil === 1 ? '' : 's'}`}</b>
            </div>
            <div className="text-right min-w-0 wrap-anywhere">
              <b className="text-primary">{formatCurrency(payday.amount, payday.currency)}</b>
              <p>{formatShortDate(payday.date)}</p>
            </div>
          </section>
        )}

        <aside className="home-quests">
          <Campaign compact board={board} onNewGoal={onNewGoal} onManageGoals={onManageGoals} onSaveMoney={onSaveMoney} />
          <DailyQuests board={board} onOpen={onShowQuests} />
        </aside>

        <section className="home-activity">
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
            <div className="divide-y divide-border-subtle">
              {recentTxns.map((txn) => {
                const cat = getFinanceCategoryDef(txn.category);
                const expense = txn.type === 'expense';
                return (
                  <div key={txn.id} className="flex items-center gap-3 py-3">
                    <CategoryIcon category={txn.category} />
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
        </section>
      </div>
    </div>
  );
}
