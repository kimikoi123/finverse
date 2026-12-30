import { useMemo, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Search, X, History, CirclePlus, Pencil, Trash2, RotateCcw, TrendingUp,
  TrendingDown, CircleCheck, Undo2, HandCoins, Banknote, UserPlus, UserMinus, Receipt, Gift,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ActivityAction, ActivityEntry, ActivityFeature } from '../types';
import {
  FEATURE_LABELS,
  activityTitle,
  activityTone,
  formatActivityValue,
  matchesActivitySearch,
  type ActivityTone,
} from '../utils/activityLog';
import { formatCurrency } from '../utils/currencies';

interface ActivityLogProps {
  entries: ActivityEntry[];
  title: string;
  // Opened from a feature screen: start filtered to it (the user can widen).
  initialFeature?: ActivityFeature;
  // Opened for one item: only its entries, no feature filter.
  entityId?: string;
  onBack: () => void;
}

const PAGE_SIZE = 60;

const ACTION_ICONS: Record<ActivityAction, LucideIcon> = {
  created: CirclePlus,
  updated: Pencil,
  deleted: Trash2,
  restored: RotateCcw,
  purged: Trash2,
  increased: TrendingUp,
  decreased: TrendingDown,
  paid: CircleCheck,
  paymentEdited: Pencil,
  paymentRemoved: Undo2,
  advanceGiven: HandCoins,
  advanceRemoved: Undo2,
  advanceReduced: Gift,
  advanceReductionRemoved: Undo2,
  settled: Banknote,
  memberAdded: UserPlus,
  memberRemoved: UserMinus,
  expenseAdded: Receipt,
  expenseEdited: Pencil,
  expenseRemoved: Trash2,
};

const TONE_BADGE: Record<ActivityTone, string> = {
  positive: 'bg-success/15 text-success',
  negative: 'bg-danger/15 text-danger',
  danger: 'bg-danger/10 text-danger',
  neutral: 'bg-primary/10 text-primary',
};

const TONE_AMOUNT: Record<ActivityTone, string> = {
  positive: 'text-success',
  negative: 'text-danger',
  danger: 'text-text-secondary line-through',
  neutral: 'text-text-primary',
};

const FEATURE_ORDER: ActivityFeature[] = ['budget', 'goal', 'debt', 'installment', 'payroll', 'plannedPayment', 'trip'];

function localDayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const today = localDayKey(now.toISOString());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const key = localDayKey(iso);
  if (key === today) return 'Today';
  if (key === localDayKey(yesterday.toISOString())) return 'Yesterday';
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' as const } : {}),
  });
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function ActivityRow({ entry, showFeature }: { entry: ActivityEntry; showFeature: boolean }) {
  const tone = activityTone(entry);
  const Icon = ACTION_ICONS[entry.action] ?? History;
  const sign = tone === 'positive' ? '+' : tone === 'negative' ? '−' : '';

  return (
    <li className="flex gap-3 py-3">
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${TONE_BADGE[tone]}`}>
        <Icon size={16} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-text-primary">{activityTitle(entry)}</p>
            <p className="text-xs text-text-secondary truncate">
              {entry.entityName}
              {showFeature && <span className="text-text-secondary"> · {FEATURE_LABELS[entry.feature]}</span>}
            </p>
          </div>
          <div className="text-right shrink-0">
            {entry.amount !== undefined && entry.currency && (
              <p className={`text-sm font-bold tabular-nums ${TONE_AMOUNT[tone]}`}>
                {sign}{formatCurrency(entry.amount, entry.currency)}
              </p>
            )}
            <p className="text-[11px] text-text-secondary">{timeLabel(entry.createdAt)}</p>
          </div>
        </div>

        {entry.changes && entry.changes.length > 0 && (
          <ul className="mt-1.5 space-y-0.5">
            {entry.changes.map((c, i) => (
              <li key={`${c.label}-${i}`} className="text-xs text-text-secondary flex flex-wrap items-center gap-x-1.5">
                <span className="text-text-secondary">{c.label}:</span>
                {c.from === null ? (
                  <span className="text-text-primary font-medium">{formatActivityValue(c.to, c.kind, entry.currency)}</span>
                ) : (
                  <>
                    <span className="line-through decoration-text-secondary/40">{formatActivityValue(c.from, c.kind, entry.currency)}</span>
                    <ArrowRight size={11} className="shrink-0" aria-label="changed to" />
                    <span className="text-text-primary font-medium">{formatActivityValue(c.to, c.kind, entry.currency)}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        {entry.detail && <p className="text-xs text-text-secondary mt-1">{entry.detail}</p>}
        {entry.notes && (
          <p className="text-xs text-text-secondary mt-1.5 pl-2 border-l-2 border-border break-words">{entry.notes}</p>
        )}
      </div>
    </li>
  );
}

export default function ActivityLog({ entries, title, initialFeature, entityId, onBack }: ActivityLogProps) {
  const [feature, setFeature] = useState<ActivityFeature | 'all'>(initialFeature ?? 'all');
  const [search, setSearch] = useState('');
  const [visible, setVisible] = useState(PAGE_SIZE);

  const scoped = useMemo(
    () => (entityId ? entries.filter((e) => e.entityId === entityId) : entries),
    [entries, entityId],
  );

  const filtered = useMemo(
    () =>
      scoped.filter(
        (e) => (entityId || feature === 'all' || e.feature === feature) && matchesActivitySearch(e, search),
      ),
    [scoped, entityId, feature, search],
  );

  const groups = useMemo(() => {
    const out: { key: string; label: string; items: ActivityEntry[] }[] = [];
    for (const entry of filtered.slice(0, visible)) {
      const key = localDayKey(entry.createdAt);
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(entry);
      else out.push({ key, label: dayLabel(entry.createdAt), items: [entry] });
    }
    return out;
  }, [filtered, visible]);

  const showFeature = !entityId && feature === 'all';

  return (
    <div className="max-w-2xl mx-auto w-full p-4 sm:p-6 animate-slide-in-right">
      <div className="flex items-center gap-3 mb-4">
        <button
          type="button"
          onClick={onBack}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-surface-light transition-colors"
          aria-label="Go back"
        >
          <ArrowLeft className="w-5 h-5 text-text-secondary" />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-text-primary truncate" data-heading>{title}</h1>
          <p className="text-xs text-text-secondary">
            {filtered.length} action{filtered.length !== 1 ? 's' : ''} logged
          </p>
        </div>
      </div>

      {!entityId && (
        <div className="flex gap-2 overflow-x-auto pb-1 mb-3 -mx-1 px-1" role="tablist" aria-label="Filter by feature">
          {(['all', ...FEATURE_ORDER] as const).map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={feature === f}
              onClick={() => { setFeature(f); setVisible(PAGE_SIZE); }}
              className={`px-3 py-1.5 rounded-xl text-sm whitespace-nowrap transition-all ${
                feature === f
                  ? 'bg-primary text-white font-medium'
                  : 'bg-surface-light border border-border text-text-secondary hover:text-text-primary'
              }`}
            >
              {f === 'all' ? 'All' : FEATURE_LABELS[f]}
            </button>
          ))}
        </div>
      )}

      {scoped.length > 0 && (
        <div className="relative mb-4">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setVisible(PAGE_SIZE); }}
            placeholder="Search history"
            aria-label="Search history"
            className="w-full bg-surface border border-border rounded-xl py-2.5 pl-9 pr-9 text-sm text-text-primary placeholder:text-text-secondary/40 focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary/40"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-lg text-text-secondary hover:text-text-primary"
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="text-center py-16">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
            <History size={24} className="text-primary" />
          </div>
          <p className="text-text-secondary font-medium">
            {scoped.length === 0 ? 'No activity yet' : 'Nothing matches'}
          </p>
          <p className="text-sm text-text-secondary mt-1">
            {scoped.length === 0
              ? 'Every add, edit, payment and deletion will be listed here.'
              : 'Try another filter or search term.'}
          </p>
        </div>
      ) : (
        <>
          {groups.map((group) => (
            <section key={group.key} className="mb-4">
              <h2 className="text-[11px] font-semibold uppercase tracking-widest text-text-secondary mb-1">{group.label}</h2>
              <ul className="bg-surface rounded-2xl border border-border px-4 divide-y divide-border">
                {group.items.map((entry) => (
                  <ActivityRow key={entry.id} entry={entry} showFeature={showFeature} />
                ))}
              </ul>
            </section>
          ))}
          {filtered.length > visible && (
            <button
              type="button"
              onClick={() => setVisible((v) => v + PAGE_SIZE)}
              className="w-full py-3 rounded-2xl text-sm font-medium text-primary bg-primary/10 hover:bg-primary/15 transition-colors"
            >
              Show older activity ({filtered.length - visible} more)
            </button>
          )}
        </>
      )}
    </div>
  );
}
