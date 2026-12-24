import { describe, expect, it } from 'vitest';
import { appVersion, releases } from './releases';
import { parseISODateLocal, toISO } from './dates';

describe('release history', () => {
  it('shows the package version first and lists each update once', () => {
    expect(appVersion).toMatch(/^v\d+\.\d+\.\d+$/);
    expect(releases[0]?.label).toBe(appVersion);
    expect(new Set(releases.map((entry) => entry.label)).size).toBe(releases.length);
  });

  it('has dated, readable entries in reverse chronological order', () => {
    for (const [index, entry] of releases.entries()) {
      expect(entry.label).toMatch(/^(v\d+\.\d+\.\d+|PR #\d+)$/);
      expect(toISO(parseISODateLocal(entry.date))).toBe(entry.date);
      if (index > 0) expect(releases[index - 1]!.date >= entry.date).toBe(true);
      expect(entry.title.trim()).not.toBe('');
      expect(entry.changes.length).toBeGreaterThan(0);
      expect(entry.changes.every((change) => change.trim().length > 0)).toBe(true);
    }
  });
});
