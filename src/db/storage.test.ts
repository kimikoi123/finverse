import { enableSync, resetBrowserState } from '../test/browserEnv';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './database';
import {
  addActivityEntry, addBudget, addTransaction, addTransactionIfAbsent, deleteBudget, deleteReceiptPhoto, deleteTransaction,
  getReceiptPhoto, getTransactions, loadActivityLog, loadBudgets, restoreBudget, restoreTransaction, retractActivityEntry,
  saveReceiptPhoto, saveTripChanges,
} from './storage';
import type { Budget, Transaction, Trip } from '../types';

function trip(id: string): Trip {
  return { id, name: id, baseCurrency: 'PHP', members: [], expenses: [], createdAt: '2026-10-01T00:00:00.000Z' };
}

async function queuedIds(): Promise<string[]> {
  return (await db.pendingPushes.toArray()).map((q) => q.id).sort();
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 2));

beforeEach(async () => {
  await resetBrowserState();
  enableSync();
});

describe('saveTripChanges', () => {
  it('writes no trip rows when only the active trip changes', async () => {
    await saveTripChanges({ put: [trip('A'), trip('B')], activeTripId: 'A' });
    await db.pendingPushes.clear();
    const before = await db.trips.toArray();
    await tick();

    // What leaving the Plan tab does: setActiveTrip(null).
    await saveTripChanges({ activeTripId: null });

    expect(await db.trips.toArray()).toEqual(before);
    expect(await queuedIds()).toEqual([]);
    expect((await db.meta.get('activeTripId'))?.value).toBeNull();
  });

  it('stamps and queues only the trips it is given', async () => {
    await saveTripChanges({ put: [trip('A'), trip('B')] });
    await db.pendingPushes.clear();
    const bBefore = (await db.trips.get('B'))!.updatedAt;
    await tick();

    await saveTripChanges({ put: [{ ...trip('A'), name: 'Renamed' }] });

    expect((await db.trips.get('A'))!.name).toBe('Renamed');
    expect((await db.trips.get('B'))!.updatedAt).toBe(bBefore);
    expect(await queuedIds()).toEqual(['trip:A']);
  });

  it('soft-deletes only the trips it is told to remove', async () => {
    await saveTripChanges({ put: [trip('A'), trip('B')] });
    // A trip another device created that this device's in-memory list
    // doesn't have yet must survive this device's next trip save.
    await db.trips.put({ ...trip('from-other-device'), updatedAt: 1 });
    await db.pendingPushes.clear();

    await saveTripChanges({ remove: ['A'], activeTripId: null });

    expect((await db.trips.get('A'))!.deletedAt).toBeTypeOf('number');
    expect((await db.trips.get('B'))!.deletedAt).toBeUndefined();
    expect((await db.trips.get('from-other-device'))!.deletedAt).toBeUndefined();
    expect(await queuedIds()).toEqual(['trip:A']);
  });

  it('clears deletedAt when a removed trip is put back (restore from trash)', async () => {
    await saveTripChanges({ put: [trip('A')] });
    await saveTripChanges({ remove: ['A'] });

    await saveTripChanges({ put: [trip('A')] });

    expect((await db.trips.get('A'))!.deletedAt).toBeUndefined();
  });

  it('queues nothing when sync is off', async () => {
    localStorage.clear();

    await saveTripChanges({ put: [trip('A')] });

    expect(await db.trips.get('A')).toBeDefined();
    expect(await queuedIds()).toEqual([]);
  });
});

describe('addTransactionIfAbsent', () => {
  const bill: Transaction = {
    id: 'bill-b1-2026-10',
    type: 'expense',
    amount: 549,
    currency: 'PHP',
    category: 'bills',
    description: 'Netflix',
    date: '2026-10-05',
    createdAt: '2026-10-07T00:00:00.000Z',
    budgetId: 'b1',
  };

  it('inserts the row with updatedAt 0, so any copy already uploaded wins', async () => {
    expect(await addTransactionIfAbsent(bill)).toBe(true);

    expect((await db.transactions.get(bill.id))!.updatedAt).toBe(0);
    expect(await queuedIds()).toEqual([`transaction:${bill.id}`]);
  });

  it('leaves an existing row alone, edited or deleted', async () => {
    await db.transactions.put({ ...bill, amount: 600, updatedAt: 5 });
    expect(await addTransactionIfAbsent(bill)).toBe(false);
    expect((await db.transactions.get(bill.id))!.amount).toBe(600);

    await deleteTransaction(bill.id);
    await db.pendingPushes.clear();
    expect(await addTransactionIfAbsent(bill)).toBe(false);
    expect((await db.transactions.get(bill.id))!.deletedAt).toBeTypeOf('number');
    expect(await queuedIds()).toEqual([]);
  });
});

describe('activity log', () => {
  const entry = (id: string, createdAt: string) => ({
    id,
    feature: 'budget' as const,
    action: 'increased' as const,
    entityId: 'b1',
    entityName: 'Groceries',
    amount: 500,
    currency: 'PHP',
    createdAt,
  });

  it('stores entries newest first and queues them for sync', async () => {
    await addActivityEntry(entry('old', '2026-12-01T08:00:00.000Z'));
    await addActivityEntry(entry('new', '2026-12-11T08:00:00.000Z'));

    expect((await loadActivityLog()).map((e) => e.id)).toEqual(['new', 'old']);
    expect((await db.activityLog.get('new'))!.updatedAt).toBeTypeOf('number');
    expect(await queuedIds()).toEqual(['activity:new', 'activity:old']);
  });

  it('hides tombstoned entries', async () => {
    await addActivityEntry(entry('gone', '2026-12-01T08:00:00.000Z'));
    await db.activityLog.update('gone', { deletedAt: Date.now() });

    expect(await loadActivityLog()).toEqual([]);
  });

  it('collapses an entry logged twice under the same id', async () => {
    await addActivityEntry(entry('activity-bill-b1-2026-12', '2026-12-11T08:00:00.000Z'));
    await addActivityEntry(entry('activity-bill-b1-2026-12', '2026-12-11T08:00:01.000Z'));

    expect(await loadActivityLog()).toHaveLength(1);
  });
});

describe('undo of a delete', () => {
  const txn: Transaction = {
    id: 't1',
    type: 'expense',
    amount: 120,
    currency: 'PHP',
    category: 'food',
    description: 'Lunch',
    date: '2026-12-10',
    createdAt: '2026-12-10T04:00:00.000Z',
  };

  it('brings a deleted transaction back, stamped newer than the delete and queued', async () => {
    await addTransaction(txn);
    await deleteTransaction(txn.id);
    const deletedStamp = (await db.transactions.get(txn.id))!.updatedAt!;
    expect(await getTransactions()).toEqual([]);
    await db.pendingPushes.clear();
    await tick();

    await restoreTransaction(txn.id);

    const row = (await db.transactions.get(txn.id))!;
    expect('deletedAt' in row).toBe(false);
    expect(row.updatedAt).toBeGreaterThan(deletedStamp);
    expect((await getTransactions()).map((t) => t.id)).toEqual([txn.id]);
    expect(await queuedIds()).toEqual([`transaction:${txn.id}`]);
  });

  it('brings a deleted budget back unchanged', async () => {
    const budget: Budget = {
      id: 'b1', name: 'Groceries', type: 'category', categoryKey: 'food', monthlyLimit: 5000, currency: 'PHP', icon: 'cart', color: '#10b981',
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    await addBudget(budget);
    await deleteBudget(budget.id);
    expect(await loadBudgets()).toEqual([]);

    await restoreBudget(budget.id);

    const [restored] = await loadBudgets();
    expect(restored).toMatchObject(budget);
  });

  it('puts a deleted receipt back, local copy included', async () => {
    await saveReceiptPhoto('e1', 'data:image/jpeg;base64,AAAA');
    const undo = await deleteReceiptPhoto('e1');
    expect(await getReceiptPhoto('e1')).toBeUndefined();
    expect((await db.receiptPhotos.get('e1'))!.localBase64).toBeUndefined();
    await db.pendingPushes.clear();

    await undo!();

    expect(await getReceiptPhoto('e1')).toBe('data:image/jpeg;base64,AAAA');
    expect(await queuedIds()).toEqual(['receipt:e1']);
  });

  it('has nothing to undo when the expense had no receipt', async () => {
    expect(await deleteReceiptPhoto('no-receipt')).toBeUndefined();
  });

  it('retracts the delete\'s history entry', async () => {
    await addActivityEntry({
      id: 'log-1', feature: 'budget', action: 'deleted', entityId: 'b1', entityName: 'Groceries',
      createdAt: '2026-12-12T08:00:00.000Z',
    });
    await db.pendingPushes.clear();

    await retractActivityEntry('log-1');

    expect(await loadActivityLog()).toEqual([]);
    expect(await queuedIds()).toEqual(['activity:log-1']);
  });
});
