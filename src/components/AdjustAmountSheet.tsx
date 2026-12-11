import { useState } from 'react';
import { X, Plus, Minus, ArrowRight } from 'lucide-react';
import { formatCurrency } from '../utils/currencies';
import { parseAmountInput } from '../utils/amountParser';
import { applyAdjustment, type AdjustDirection } from '../utils/activityLog';
import { useEscapeKey } from '../hooks/useEscapeKey';

interface AdjustAmountSheetProps {
  title: string;             // e.g. "Adjust budget"
  entityName: string;        // e.g. "Groceries"
  valueLabel: string;        // e.g. "Monthly limit"
  currentValue: number;
  currency: string;
  initialDirection: AdjustDirection;
  increaseLabel: string;     // e.g. "Add"
  decreaseLabel: string;     // e.g. "Reduce"
  allowZero: boolean;        // may a reduction land exactly on zero?
  onConfirm: (direction: AdjustDirection, amount: number, nextValue: number, notes?: string) => Promise<void> | void;
  onClose: () => void;
}

const QUICK_AMOUNTS = [100, 500, 1000, 5000];

export default function AdjustAmountSheet({
  title,
  entityName,
  valueLabel,
  currentValue,
  currency,
  initialDirection,
  increaseLabel,
  decreaseLabel,
  allowZero,
  onConfirm,
  onClose,
}: AdjustAmountSheetProps) {
  const [direction, setDirection] = useState<AdjustDirection>(initialDirection);
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEscapeKey(onClose);

  const parsed = parseAmountInput(amount);
  const result = applyAdjustment(currentValue, parsed, direction, { allowZero });
  const hasAmount = parsed > 0;
  const canSubmit = hasAmount && !result.error && !submitting;
  const isIncrease = direction === 'increase';

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      await onConfirm(direction, parsed, result.next, notes.trim() || undefined);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="adjust-sheet-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-bg w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-border p-5 max-h-[90dvh] overflow-y-auto overscroll-contain animate-scale-in"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.25rem)' }}
      >
        <div className="flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-text-secondary"
          >
            <X size={20} />
          </button>
          <h2 id="adjust-sheet-title" className="text-base font-semibold text-text-primary">{title}</h2>
          <span className="min-w-[44px]" />
        </div>

        <div className="text-center mb-4">
          <p className="text-sm font-semibold text-text-primary truncate">{entityName}</p>
          <p className="text-xs text-text-secondary mt-0.5">
            Current {valueLabel.toLowerCase()}: {formatCurrency(currentValue, currency)}
          </p>
        </div>

        {/* Add / Reduce toggle */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-surface rounded-xl border border-border mb-4" role="radiogroup" aria-label="Adjustment type">
          <button
            type="button"
            role="radio"
            aria-checked={isIncrease}
            onClick={() => setDirection('increase')}
            className={`flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-sm font-semibold transition-all ${
              isIncrease ? 'bg-success/15 text-success' : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Plus size={15} /> {increaseLabel}
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!isIncrease}
            onClick={() => setDirection('decrease')}
            className={`flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-sm font-semibold transition-all ${
              !isIncrease ? 'bg-danger/15 text-danger' : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Minus size={15} /> {decreaseLabel}
          </button>
        </div>

        <label htmlFor="adjust-amount" className="text-[11px] text-text-secondary font-semibold uppercase tracking-wider mb-2 block">
          Amount to {isIncrease ? increaseLabel.toLowerCase() : decreaseLabel.toLowerCase()}
        </label>
        <input
          id="adjust-amount"
          type="text"
          inputMode="decimal"
          placeholder="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void handleSubmit(); }}
          autoFocus
          className="w-full bg-surface border border-border rounded-xl py-3 px-4 text-lg font-semibold text-text-primary placeholder:text-text-secondary/30 focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary/40"
        />
        <div className="flex gap-2 mt-2 mb-4">
          {QUICK_AMOUNTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setAmount(String(q))}
              className="flex-1 py-1.5 rounded-lg text-xs font-medium bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
            >
              {isIncrease ? '+' : '−'}{q.toLocaleString('en-US')}
            </button>
          ))}
        </div>

        {/* Live preview */}
        <div className="bg-surface rounded-xl border border-border p-3 mb-4">
          <p className="text-[11px] text-text-secondary font-semibold uppercase tracking-wider mb-1.5">New {valueLabel.toLowerCase()}</p>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-text-secondary">{formatCurrency(currentValue, currency)}</span>
            <ArrowRight size={14} className="text-text-secondary shrink-0" />
            <span className={`font-bold ${hasAmount && !result.error ? (isIncrease ? 'text-success' : 'text-danger') : 'text-text-primary'}`}>
              {formatCurrency(hasAmount && !result.error ? result.next : currentValue, currency)}
            </span>
          </div>
          {hasAmount && result.error && (
            <p className="text-xs text-danger mt-1.5" role="alert">{result.error}</p>
          )}
        </div>

        <label htmlFor="adjust-notes" className="text-[11px] text-text-secondary font-semibold uppercase tracking-wider mb-2 block">
          Note (optional)
        </label>
        <input
          id="adjust-notes"
          type="text"
          placeholder={isIncrease ? 'e.g. Extra for holidays' : 'e.g. Cutting back this month'}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full bg-surface border border-border rounded-xl py-3 px-4 text-sm text-text-primary placeholder:text-text-secondary/30 focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary/40"
        />

        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSubmit}
          className={`w-full mt-5 rounded-2xl py-3.5 font-semibold text-sm transition-all ${
            canSubmit
              ? `${isIncrease ? 'bg-success' : 'bg-danger'} text-white active:opacity-80`
              : 'bg-surface-hover text-text-secondary cursor-not-allowed'
          }`}
        >
          {isIncrease ? increaseLabel : decreaseLabel}
          {hasAmount && !result.error ? ` ${formatCurrency(parsed, currency)}` : ''}
        </button>
      </div>
    </div>
  );
}
