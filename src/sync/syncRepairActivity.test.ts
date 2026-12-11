// Own file: start() and the initial-sync signal are module-level state, so
// this needs a fresh copy of the engine (see syncRepair.test.ts).
import { enableSync } from '../test/browserEnv';
import { expect, it, vi } from 'vitest';
import type { PullResponse, PushChange, PushResponse } from './syncApi';

const api = vi.hoisted(() => ({
  pullDelta: vi.fn<(cursor: number) => Promise<PullResponse>>(async (cursor) => ({
    entities: [],
    serverTime: 0,
    hasMore: false,
    nextCursor: cursor,
  })),
  pushChanges: vi.fn<(changes: PushChange[]) => Promise<PushResponse>>(async (changes) => ({
    applied: changes.length,
    rejected: [],
  })),
}));
vi.mock('./syncApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./syncApi')>()),
  pullDelta: api.pullDelta,
  pushChanges: api.pushChanges,
}));

import { db } from '../db/database';
import { setPullCursor } from './deviceIdentity';
import { start, stop, whenInitialSyncSettled } from './syncEngine';

vi.stubGlobal('document', {
  visibilityState: 'visible',
  addEventListener: () => {},
  removeEventListener: () => {},
});

it('after the activity log ships, re-pulls from zero once without re-sending local rows', async () => {
  enableSync();
  localStorage.setItem('finverse.syncRepairVersion', '2'); // v1 and v2 already ran
  setPullCursor(500);
  // Stored but not queued: the v3 repair must not re-upload it.
  await db.goals.put({
    id: 'g1',
    name: 'Emergency fund',
    targetAmount: 1000,
    savedAmount: 100,
    currency: 'PHP',
    color: '#000',
    createdAt: '2026-10-07T00:00:00.000Z',
    updatedAt: 10,
  });

  start();
  await whenInitialSyncSettled(5_000);
  stop();

  expect(api.pullDelta.mock.calls[0]?.[0]).toBe(0);
  expect(api.pushChanges).not.toHaveBeenCalled();
  expect(localStorage.getItem('finverse.syncRepairVersion')).toBe('3');
});
