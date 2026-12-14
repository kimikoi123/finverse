import { describe, it, expect } from 'vitest';
import { parseISODateLocal, formatTime12, entryTime, formatEntryDateTime } from './dates';

describe('parseISODateLocal', () => {
  it('parses a calendar date as local midnight', () => {
    const d = parseISODateLocal('2026-08-31');
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 7, 31, 0]);
  });

  it('parses a full timestamp (e.g. settledAt) instead of returning Invalid Date', () => {
    const iso = '2026-08-31T04:00:00.000Z';
    const d = parseISODateLocal(iso);
    expect(Number.isNaN(d.getTime())).toBe(false);
    expect(d.getTime()).toBe(new Date(iso).getTime());
  });

  it('returns Invalid Date for malformed input', () => {
    expect(Number.isNaN(parseISODateLocal('nope').getTime())).toBe(true);
  });
});

describe('formatTime12', () => {
  it('formats 24-hour times as 12-hour', () => {
    expect(formatTime12('00:05')).toBe('12:05 AM');
    expect(formatTime12('09:30')).toBe('9:30 AM');
    expect(formatTime12('12:00')).toBe('12:00 PM');
    expect(formatTime12('14:05')).toBe('2:05 PM');
  });

  it('returns an empty string for anything that is not a time', () => {
    expect(formatTime12('')).toBe('');
    expect(formatTime12('25:00')).toBe('');
    expect(formatTime12('nope')).toBe('');
  });
});

describe('entryTime', () => {
  const loggedAt = new Date(2026, 11, 14, 14, 5).toISOString();

  it('prefers the time the user set', () => {
    expect(entryTime({ date: '2026-12-14', time: '08:15', createdAt: loggedAt })).toBe('08:15');
  });

  it('falls back to when it was logged, if logged on its own date', () => {
    expect(entryTime({ date: '2026-12-14', createdAt: loggedAt })).toBe('14:05');
  });

  it('gives a backdated entry no time', () => {
    expect(entryTime({ date: '2026-12-01', createdAt: loggedAt })).toBe('');
  });
});

describe('formatEntryDateTime', () => {
  it('shows date and time together', () => {
    expect(formatEntryDateTime({ date: '2026-12-14', time: '14:05', createdAt: '2026-12-14T00:00:00.000Z' }))
      .toBe('Dec 14, 2026 · 2:05 PM');
  });

  it('shows only the date when there is no time', () => {
    const loggedAt = new Date(2026, 11, 14, 14, 5).toISOString();
    expect(formatEntryDateTime({ date: '2026-12-01', createdAt: loggedAt })).toBe('Dec 1, 2026');
  });
});
