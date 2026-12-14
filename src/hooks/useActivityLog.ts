import { useState, useEffect, useCallback } from 'react';
import type { ActivityEntry } from '../types';
import { loadActivityLog, addActivityEntry, retractActivityEntry } from '../db/storage';
import type { ActivityInput } from '../utils/activityLog';
import { useRefreshOnRemote } from './useRefreshOnRemote';

export function useActivityLog() {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);

  const refresh = useCallback(async () => {
    setEntries(await loadActivityLog());
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  useRefreshOnRemote(refresh);

  // Records one action and resolves to the entry's id (null if nothing was
  // recorded). Accepts null (e.g. an edit that changed nothing) so callers
  // can pass a builder's result straight through. A failed write is logged
  // and swallowed: the history must never block the action itself.
  const logActivity = useCallback(async (input: ActivityInput | null): Promise<string | null> => {
    if (!input) return null;
    const entry: ActivityEntry = {
      ...input,
      id: input.id ?? crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };
    try {
      await addActivityEntry(entry);
      setEntries((prev) => [entry, ...prev.filter((e) => e.id !== entry.id)]);
      return entry.id;
    } catch (err) {
      console.error('Failed to record activity:', err);
      return null;
    }
  }, []);

  // Takes an entry back: used when a delete is undone, so the history
  // doesn't show a delete that didn't stick.
  const retractActivity = useCallback(async (id: string): Promise<void> => {
    try {
      await retractActivityEntry(id);
      setEntries((prev) => prev.filter((e) => e.id !== id));
    } catch (err) {
      console.error('Failed to retract activity:', err);
    }
  }, []);

  return { activityLog: entries, logActivity, retractActivity };
}
