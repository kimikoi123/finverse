import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { parseTransactionInput, type ParsedTransaction } from '../utils/transactionParser';
import { useRules } from '../hooks/useRules';

interface QuickAddBarProps {
  onParsed: (parsed: ParsedTransaction) => void;
}

export default function QuickAddBar({ onParsed }: QuickAddBarProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);
  const { rules } = useRules();

  const parsed = value.trim() ? parseTransactionInput(value, rules) : null;

  const handleSubmit = () => {
    if (parsed) {
      onParsed(parsed);
      setValue('');
      setError(false);
    } else if (value.trim()) {
      setError(true);
      setTimeout(() => setError(false), 4000);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="quick-add">
      <div className="relative">
        <input
          type="text"
          inputMode="text"
          enterKeyHint="go"
          aria-label="Quick add transaction"
          value={value}
          onChange={(e) => { setValue(e.target.value); setError(false); }}
          onKeyDown={handleKeyDown}
          placeholder="Quick add, e.g. Coffee 150"
          className={`w-full bg-surface border text-sm text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-1 transition-all ${
            error
              ? 'border-danger/50 focus:ring-danger/30 focus:border-danger/40'
              : 'border-border focus:ring-primary/30 focus:border-primary/40'
          }`}
        />
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!parsed}
          aria-label="Submit quick add"
          className="flex items-center justify-center bg-primary text-white transition-all active:scale-95 disabled:opacity-30"
        >
          <ArrowRight size={18} />
        </button>
      </div>
      {error && (
        <p className="text-danger text-xs mt-1.5 ml-1">
          Include an amount, e.g. "Coffee 150"
        </p>
      )}
    </div>
  );
}
