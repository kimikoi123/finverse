import { History } from 'lucide-react';

interface HistoryButtonProps {
  onClick: () => void;
  label?: string;
  // 'onDark' for the gradient headers of detail screens.
  variant?: 'default' | 'onDark' | 'icon';
}

export default function HistoryButton({ onClick, label = 'History', variant = 'default' }: HistoryButtonProps) {
  if (variant === 'onDark') {
    return (
      <button
        type="button"
        onClick={onClick}
        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold transition-colors"
      >
        <History size={13} /> {label}
      </button>
    );
  }
  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onClick(); }}
        className="p-1.5 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-light transition-colors"
        aria-label={label}
        title={label}
      >
        <History className="w-4 h-4" />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-w-[44px] min-h-[44px] flex items-center justify-center gap-1.5 px-2 rounded-xl text-sm font-medium text-text-secondary hover:text-text-primary hover:bg-surface-light transition-colors"
      aria-label={label}
      title={label}
    >
      <History className="w-4 h-4" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
