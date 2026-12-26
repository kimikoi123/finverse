import { useEffect, useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import type { Transaction } from '../types';
import { parseISODateLocal, toISO, todayISO } from '../utils/dates';
import { formatCurrency, isPrivacyMode } from '../utils/currencies';
import SpendingHeatmap from './SpendingHeatmap';

interface SpendingTrendsProps {
  transactions: Transaction[];
  defaultCurrency: string;
}

const PERIODS = {
  day: { label: 'Day', heading: 'Spent today' },
  week: { label: '7 days', heading: 'Spent in 7 days' },
  month: { label: 'Month', heading: 'Spent this month' },
};
type Period = keyof typeof PERIODS;

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

function readPeriod(): Period {
  try {
    const saved = localStorage.getItem('home-period');
    if (saved && saved in PERIODS) return saved as Period;
  } catch {
    // ignore
  }
  return 'day';
}

export default function SpendingTrends({ transactions, defaultCurrency }: SpendingTrendsProps) {
  const [period, setPeriod] = useState<Period>(readPeriod);
  const [showCalendar, setShowCalendar] = useState(false); // on a phone; a wide window always shows it
  const today = todayISO();

  useEffect(() => {
    try {
      localStorage.setItem('home-period', period);
    } catch {
      // ignore
    }
  }, [period]);

  const spending = useMemo(
    () => transactions.filter((t) => t.type === 'expense' && t.currency === defaultCurrency && !t.transferId),
    [transactions, defaultCurrency],
  );

  const { bars, highest } = useMemo(() => {
    const byDate: Record<string, number> = {};
    for (const t of spending) byDate[t.date] = (byDate[t.date] ?? 0) + t.amount;
    const bars = Array.from({ length: 7 }, (_, i) => {
      const day = parseISODateLocal(today);
      day.setDate(day.getDate() - 6 + i);
      const iso = toISO(day);
      return { iso, label: DAY_LABELS[day.getDay()], total: byDate[iso] ?? 0 };
    });
    return { bars, highest: Math.max(...bars.map((b) => b.total), 1) };
  }, [spending, today]);

  const start = period === 'day' ? today : period === 'week' ? bars[0]!.iso : today.slice(0, 7) + '-01';
  const total = spending.filter((t) => t.date >= start && t.date <= today).reduce((sum, t) => sum + t.amount, 0);

  return (
    <aside className="history-side">
      <section className="trends">
        <div className="section-title">
          <h2>Spending</h2>
          <div className="flex gap-1">
            {(Object.keys(PERIODS) as Period[]).map((p) => (
              <button key={p} aria-pressed={period === p} onClick={() => setPeriod(p)}>
                {PERIODS[p].label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 wrap-anywhere">
            <p className="text-sm text-text-secondary">{PERIODS[period].heading}</p>
            <b className="text-xl">{formatCurrency(total, defaultCurrency)}</b>
          </div>
          <div className="flex gap-2 text-[11px] text-text-secondary shrink-0" aria-label="Last seven days">
            {bars.map((bar) => (
              <div
                key={bar.iso}
                className="flex flex-col items-center gap-1.5"
                title={bar.iso + ' · ' + formatCurrency(bar.total, defaultCurrency)}
              >
                <div className="h-14 rounded w-3 flex items-end bg-surface-lighter">
                  <div
                    className="bg-primary rounded w-full"
                    style={{ height: isPrivacyMode() ? 0 : (bar.total / highest) * 100 + '%' }}
                  />
                </div>
                {bar.label}
              </div>
            ))}
          </div>
        </div>
        <button className="calendar-toggle" aria-expanded={showCalendar} onClick={() => setShowCalendar(!showCalendar)}>
          <CalendarDays size={15} /> {showCalendar ? 'Hide calendar' : 'Show calendar'}
        </button>
      </section>
      <div className={showCalendar ? 'history-calendar open' : 'history-calendar'}>
        <SpendingHeatmap transactions={spending} defaultCurrency={defaultCurrency} />
      </div>
    </aside>
  );
}
