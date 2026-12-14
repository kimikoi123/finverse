export function formatDisplayDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  if (!y || !m || !d) return iso;
  return `${m}/${d}/${y}`;
}

function toISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayISO(): string {
  return toISO(new Date());
}

export function yesterdayISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toISO(d);
}

// Parse a "YYYY-MM-DD" string as LOCAL midnight. Using `new Date(iso)` parses
// it as UTC midnight, which renders as the previous day in negative-UTC zones
// and shifts month/day membership in PHT (UTC+8). Always use this for stored
// calendar dates that should be interpreted in the user's local timezone.
// Full timestamps (e.g. "2026-08-31T10:00:00.000Z", as stored for settledAt)
// already carry a zone, so they're parsed natively and shown in local time.
export function parseISODateLocal(iso: string): Date {
  if (iso.includes('T')) return new Date(iso);
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return new Date(NaN);
  return new Date(y, m - 1, d);
}

// Current local time as "HH:mm" — the value format of <input type="time">.
export function nowTimeHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// "14:05" → "2:05 PM". Returns '' for anything that isn't HH:mm.
export function formatTime12(time: string): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!match) return '';
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return '';
  return `${h % 12 || 12}:${match[2]} ${h < 12 ? 'AM' : 'PM'}`;
}

interface TimedEntry {
  date?: string;
  time?: string;
  createdAt: string;
}

// The "HH:mm" an entry happened at: the time the user set, else the moment it
// was logged — but only when it was logged on its own date. A backdated entry
// with no time has no meaningful time of day, so it gets none.
export function entryTime(entry: TimedEntry): string {
  if (entry.time) return entry.time;
  const created = new Date(entry.createdAt);
  if (Number.isNaN(created.getTime())) return '';
  if (entry.date && toISO(created) !== entry.date) return '';
  return `${String(created.getHours()).padStart(2, '0')}:${String(created.getMinutes()).padStart(2, '0')}`;
}

// "Dec 14, 2026 · 2:05 PM" (time omitted when the entry has none).
export function formatEntryDateTime(entry: TimedEntry): string {
  const d = parseISODateLocal(entry.date || entry.createdAt);
  const dateStr = Number.isNaN(d.getTime())
    ? (entry.date ?? '')
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const timeStr = formatTime12(entryTime(entry));
  return timeStr ? `${dateStr} · ${timeStr}` : dateStr;
}
