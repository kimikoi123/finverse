import { useState, useMemo } from 'react';
import { Pencil, Trash2, Inbox, RefreshCw } from 'lucide-react';
import type { Account, Transaction } from '../types';
import { formatCurrency } from '../utils/currencies';
import { isInvestment as isInvestmentAccount } from '../utils/wallet';
import { parseAmountInput } from '../utils/amountParser';
import { getFinanceCategoryDef } from '../utils/categories';
import { computeForecast } from '../utils/forecast';
import { formatDisplayDate } from '../utils/dates';
import AccountCharts from './AccountCharts';
import WalletCard from './WalletCard';
import ConfirmDialog from './ui/ConfirmDialog';
import CategoryIcon from './ui/CategoryIcon';

interface AccountDetailProps {
  account: Account;
  transactions: Transaction[];
  defaultCurrency: string;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onTransfer: () => void;
  onUpdatePrice: (price: number) => void;
  onRefreshCryptoPrice: () => void;
  refreshingPrice?: boolean;
}

function TransactionRow({ transaction }: { transaction: Transaction }) {
  const catDef = getFinanceCategoryDef(transaction.category);
  const isIncome = transaction.type === 'income';
  return (
    <div className="flex items-center gap-3 py-3">
      <CategoryIcon category={transaction.category} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-text-primary truncate">{transaction.description || catDef.label}</p>
        <p className="text-xs text-text-secondary">{catDef.label}</p>
      </div>
      <div className="text-right shrink-0">
        <p className={`text-sm font-semibold ${isIncome ? 'text-success' : 'text-danger'}`}>
          {isIncome ? '+' : '-'}{formatCurrency(transaction.amount, transaction.currency)}
        </p>
        <p className="text-[10px] text-text-secondary">{formatDisplayDate(transaction.date)}</p>
      </div>
    </div>
  );
}

export default function AccountDetail({
  account,
  transactions,
  defaultCurrency,
  onEdit,
  onDelete,
  onTransfer,
  onUpdatePrice,
  onRefreshCryptoPrice,
  refreshingPrice,
}: AccountDetailProps) {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showPriceInput, setShowPriceInput] = useState(false);
  const [priceInputValue, setPriceInputValue] = useState('');

  const linkedTransactions = useMemo(() =>
    transactions
      .filter((t) => t.accountId === account.id)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 20),
    [transactions, account.id]
  );

  const isInvestment = isInvestmentAccount(account);
  const showForecast = !isInvestment;

  const forecast = useMemo(() => {
    if (!showForecast) return null;
    return computeForecast(transactions, account.id, account.balance);
  }, [transactions, account.id, account.balance, showForecast]);

  const handlePriceSave = () => {
    const val = parseAmountInput(priceInputValue);
    if (val > 0) {
      onUpdatePrice(val);
      setShowPriceInput(false);
      setPriceInputValue('');
    }
  };

  return (
    <div className="workspace account-page animate-slide-in-right">
      <div className="grid gap-4 content-start min-w-0">
        <WalletCard account={account} />

        <div className="flex gap-2">
          {!isInvestment && (
            <button onClick={onTransfer} className="primary-btn grow">
              <RefreshCw size={16} /> Transfer money
            </button>
          )}
          <button onClick={onEdit} className="history-tool" aria-label="Edit account">
            <Pencil size={15} /> Edit
          </button>
          <button onClick={() => setShowDeleteConfirm(true)} className="history-tool text-danger" aria-label="Delete account">
            <Trash2 size={15} /> Delete
          </button>
        </div>

        {account.type === 'credit' && (
          <div className="bg-surface rounded-2xl border border-border p-4 flex items-center justify-between gap-3">
            <p className="text-sm text-text-secondary">Credit limit</p>
            <p className="font-bold text-text-primary min-w-0 wrap-anywhere">
              {formatCurrency(account.creditLimit ?? 0, account.currency)}
            </p>
          </div>
        )}

        {isInvestment && (
          <div className="bg-surface rounded-2xl border border-border p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-text-secondary">Price per unit</p>
              <p className="font-bold text-text-primary min-w-0 wrap-anywhere">
                {formatCurrency(account.pricePerUnit ?? 0, account.currency)}
              </p>
            </div>
            {account.currency !== defaultCurrency && (
              <p className="text-xs text-text-secondary mt-2">
                Values in {account.currency}. Default currency: {defaultCurrency}.
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {account.type === 'crypto' && (
                <button
                  onClick={onRefreshCryptoPrice}
                  disabled={refreshingPrice}
                  className="flex items-center gap-2 px-4 py-2.5 bg-primary/10 text-primary rounded-xl text-sm font-medium disabled:opacity-50"
                >
                  <RefreshCw size={14} className={refreshingPrice ? 'animate-spin' : ''} />
                  {refreshingPrice ? 'Refreshing...' : 'Refresh Price'}
                </button>
              )}
              <button
                onClick={() => { setShowPriceInput(true); setPriceInputValue(String(account.pricePerUnit ?? '')); }}
                className="flex items-center gap-2 px-4 py-2.5 bg-surface-light border border-border text-text-primary rounded-xl text-sm font-medium"
              >
                Update Price
              </button>
            </div>

            {showPriceInput && (
              <div className="mt-3 flex gap-2">
                <input
                  type="number"
                  value={priceInputValue}
                  onChange={(e) => setPriceInputValue(e.target.value)}
                  aria-label="New price per unit"
                  placeholder="New price per unit"
                  className="flex-1 min-w-0 bg-surface border border-border rounded-xl py-2.5 px-3 text-sm text-text-primary"
                  autoFocus
                />
                <button
                  onClick={handlePriceSave}
                  className="px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium"
                >
                  Save
                </button>
                <button
                  onClick={() => setShowPriceInput(false)}
                  className="px-3 py-2.5 bg-surface-light text-text-secondary rounded-xl text-sm"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}

        {forecast && (
          <div className="bg-surface rounded-2xl border border-border p-4 text-sm">
            <h2 className="font-semibold text-text-primary mb-1">Next 30 days</h2>
            {([
              ['Expected in', forecast.expectedIn, '+', 'text-success'],
              ['Expected out', forecast.expectedOut, '-', 'text-danger'],
              ['Spendable', forecast.spendable, '', 'text-text-primary'],
            ] as const).map(([label, amount, sign, color]) => (
              <div key={label} className="flex justify-between gap-3 py-2.5 border-b border-border-subtle last:border-0 last:pb-0">
                <span className="text-text-secondary">{label}</span>
                <b className={color + ' min-w-0 wrap-anywhere'}>{sign}{formatCurrency(amount, account.currency)}</b>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="min-w-0">
        <AccountCharts transactions={transactions} accountId={account.id} />

        <h2 className="text-base font-semibold text-text-primary">Linked Transactions</h2>
        {linkedTransactions.length > 0 ? (
          <div className="mt-2 divide-y divide-border">
            {linkedTransactions.map((t) => (
              <TransactionRow key={t.id} transaction={t} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-12">
            <Inbox className="w-10 h-10 text-text-secondary/40 mb-2" />
            <p className="text-sm text-text-secondary">No linked transactions</p>
          </div>
        )}
      </div>

      {showDeleteConfirm && (
        <ConfirmDialog
          title={`Delete ${account.name}?`}
          onConfirm={onDelete}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}
    </div>
  );
}
