import { ChevronDown, History } from 'lucide-react';
import { parseISODateLocal } from '../utils/dates';
import { appVersion, releases } from '../utils/releases';

const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export default function ReleaseHistory() {
  return (
    <details className="group rounded-2xl border border-border bg-surface">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold hover:bg-surface-light [&::-webkit-details-marker]:hidden">
        <History size={18} className="shrink-0 text-primary" />
        What's new
        <span className="ml-auto text-xs text-text-secondary">Finverse {appVersion}</span>
        <ChevronDown size={16} className="shrink-0 text-text-secondary group-open:rotate-180" />
      </summary>
      <div className="border-t border-border px-4">
        {releases.map(({ label, date, title, changes }) => (
          <article key={label} className="border-b border-border py-4 last:border-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-text-secondary">
              <span className={label === appVersion ? 'text-primary' : undefined}>
                {label}
                {label === appVersion && ' · Installed'}
              </span>
              <time className="ml-auto" dateTime={date}>
                {dateFormat.format(parseISODateLocal(date))}
              </time>
            </div>
            <h3 className="mt-2 font-bold">{title}</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm leading-relaxed text-text-secondary marker:text-primary">
              {changes.map((change) => (
                <li key={change}>{change}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </details>
  );
}
