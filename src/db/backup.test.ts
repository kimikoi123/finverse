import { enableSync, resetBrowserState } from '../test/browserEnv';
import { beforeEach, describe, expect, it } from 'vitest';
import { BACKED_UP, createBackup, describeBackup, readBackup, restoreBackup } from './backup';
import { db } from './database';
import { addDebtPayment, addTransaction, deleteTransaction, getTransactions, loadUserPreferences, saveReceiptPhoto, updateTransaction } from './storage';
import type { Transaction, Trip } from '../types';

const PHOTO = 'data:image/jpeg;base64,AAAA';
const made = { currency: 'PHP', createdAt: '2026-10-07T00:00:00.000Z', updatedAt: 5 };

function txn(id: string, amount = 100): Transaction {
  return { id, type: 'expense', amount, currency: 'PHP', category: 'food', description: id, date: '2026-10-07', createdAt: made.createdAt };
}

function trip(id: string): Trip {
  return { id, name: id, baseCurrency: 'PHP', members: [], expenses: [], createdAt: made.createdAt, updatedAt: 5 };
}

// One entry of every kind, written the way a device holds them.
async function fillEveryTable(): Promise<void> {
  await db.transactions.put({ ...txn('t1'), updatedAt: 5 });
  await db.accounts.put({ ...made, id: 'a1', name: 'Everyday', type: 'debit', balance: 10, color: '#fff', sortOrder: 0 });
  await db.budgets.put({ ...made, id: 'b1', name: 'Food', type: 'category', monthlyLimit: 9000, icon: '🍔', color: '#fff' });
  await db.goals.put({ ...made, id: 'g1', name: 'Japan', targetAmount: 100, savedAmount: 5, color: '#fff' });
  await db.debts.put({ ...made, id: 'd1', personName: 'Jamie', direction: 'i_owe', amount: 600, paidAmount: 200 });
  await db.debtPayments.put({ ...made, id: 'p1', debtId: 'd1', amount: 200, date: '2026-10-07' });
  await db.installments.put({ ...made, id: 'n1', itemName: 'Laptop', totalAmount: 12, monthlyPayment: 1, totalMonths: 12, paidMonths: 4, startDate: '2026-10-07' });
  await db.trips.put(trip('s1'));
  await db.employees.put({ ...made, id: 'w1', name: 'Robin', salary: 100, payDay: 15 });
  await db.advances.put({ ...made, id: 'v1', employeeId: 'w1', amount: 20, date: '2026-10-07', settled: false });
  await db.rules.put({ ...made, id: 'r1', pattern: 'groceries', category: 'food', priority: 100, enabled: true });
  await db.activityLog.put({ ...made, id: 'l1', feature: 'budget', action: 'created', entityId: 'b1', entityName: 'Food' });
  await db.userPreferences.put({ id: 'default', displayName: 'Alex', defaultCurrency: 'PHP', theme: 'dark', onboardingComplete: true, updatedAt: 5 });
  await db.receiptPhotos.put({ expenseId: 'e1', localBase64: PHOTO, blobKey: 'vault-old/receipt-e1.jpeg', blobUrl: 'https://example.test/e1', updatedAt: 5 });
}

async function everything(): Promise<Record<string, unknown[]>> {
  const out: Record<string, unknown[]> = {};
  for (const name of Object.keys(BACKED_UP)) out[name] = await db.table(name).toArray();
  return out;
}

const backupText = async () => (await createBackup()).text;
const queuedIds = async () => (await db.pendingPushes.toArray()).map((q) => q.id).sort();

beforeEach(resetBrowserState);

describe('createBackup', () => {
  // A new kind of entry has to be added to the backup, or named here on purpose.
  it('covers every table that holds a person\'s own entries', () => {
    const left = db.tables.map((t) => t.name).filter((name) => !(name in BACKED_UP));
    expect(left.sort()).toEqual(['deletedTrips', 'meta', 'pendingPushes', 'rateCache']);
  });

  it('brings every entry back in an empty browser', async () => {
    await fillEveryTable();
    const before = await everything();
    for (const [name, rows] of Object.entries(before)) expect(rows, name).toHaveLength(1);
    const text = await backupText();
    await resetBrowserState();

    await restoreBackup(readBackup(text));

    // The photo loses only its address in the old online copy.
    const { blobKey: _key, blobUrl: _url, ...photo } = before.receiptPhotos![0] as Record<string, unknown>;
    void _key;
    void _url;
    expect(await everything()).toEqual({ ...before, receiptPhotos: [photo] });
  });

  it('leaves out deleted entries and the sync key', async () => {
    enableSync();
    await addTransaction(txn('kept'));
    await addTransaction(txn('gone'));
    await deleteTransaction('gone');

    const text = await backupText();

    expect(readBackup(text).transactions.map((t) => t.id)).toEqual(['kept']);
    expect(text).not.toContain('key-1');
    expect(text).not.toContain('vault-1');
  });

  it('says how many photos it could not include', async () => {
    await saveReceiptPhoto('here', PHOTO);
    await db.receiptPhotos.put({ expenseId: 'elsewhere', blobKey: 'vault-1/receipt.jpeg', updatedAt: 5 });

    const { text, missingPhotos } = await createBackup();

    expect(missingPhotos).toBe(1);
    expect(readBackup(text).receiptPhotos).toHaveLength(1);
  });
});

describe('restoreBackup', () => {
  it('puts back edited and deleted entries and keeps the ones added later', async () => {
    await addTransaction(txn('edited', 100));
    await addTransaction(txn('deleted', 200));
    const backup = readBackup(await backupText());
    await updateTransaction('edited', { amount: 999 });
    await deleteTransaction('deleted');
    await addTransaction(txn('later', 300));

    await restoreBackup(backup);

    const amounts = Object.fromEntries((await getTransactions()).map((t) => [t.id, t.amount]));
    expect(amounts).toEqual({ edited: 100, deleted: 200, later: 300 });
  });

  it('makes a restored entry win on other devices, and leaves equal ones alone', async () => {
    enableSync();
    await addTransaction(txn('same'));
    await addTransaction(txn('edited', 100));
    const backup = readBackup(await backupText());
    // Another device, with its clock ahead, made the edit.
    const ahead = Date.now() + 60_000;
    await db.transactions.update('edited', { amount: 999, updatedAt: ahead });
    const same = await db.transactions.get('same');
    await db.pendingPushes.clear();

    await restoreBackup(backup);

    expect((await db.transactions.get('edited'))!.updatedAt).toBeGreaterThan(ahead);
    expect(await db.transactions.get('same')).toEqual(same);
    expect(await queuedIds()).toEqual(['transaction:edited']);
  });

  it('keeps the original time of an entry this device does not have', async () => {
    await db.transactions.put({ ...txn('old'), updatedAt: 5 });
    const backup = readBackup(await backupText());
    await resetBrowserState();

    await restoreBackup(backup);

    // So that a newer copy online still wins when sync is turned on later.
    expect((await db.transactions.get('old'))!.updatedAt).toBe(5);
  });

  it('queues nothing when sync is off', async () => {
    await fillEveryTable();
    const text = await backupText();
    await resetBrowserState();
    await restoreBackup(readBackup(text));
    expect(await queuedIds()).toEqual([]);
  });

  it('counts a payment made after the backup in the debt it restores', async () => {
    await fillEveryTable();
    const backup = readBackup(await backupText());
    await addDebtPayment({ ...made, id: 'p2', debtId: 'd1', amount: 50, date: '2026-10-08' });

    await restoreBackup(backup);

    expect((await db.debts.get('d1'))!.paidAmount).toBe(250);
  });

  it('takes a restored trip out of Recently deleted', async () => {
    await db.trips.put(trip('s1'));
    const backup = readBackup(await backupText());
    await db.trips.update('s1', { deletedAt: 6 });
    await db.deletedTrips.put({ id: 's1', trip: trip('s1'), deletedAt: made.createdAt });

    await restoreBackup(backup);

    expect((await db.trips.get('s1'))!.deletedAt).toBeUndefined();
    expect(await db.deletedTrips.count()).toBe(0);
  });
});

describe('readBackup', () => {
  it('still reads the older files that hold only trips, and removes no trip', async () => {
    await db.trips.put(trip('mine'));
    const backup = readBackup(JSON.stringify({ trips: [trip('from-file')], activeTripId: 'from-file' }));

    await restoreBackup(backup);

    expect((await db.trips.toArray()).map((t) => t.id).sort()).toEqual(['from-file', 'mine']);
    expect(await loadUserPreferences()).toBeNull();
  });

  it.each([
    ['text', 'hello'],
    ['another app\'s file', '{"name":"finverse","version":"1.1.0"}'],
    ['a list', '[]'],
    ['nothing', 'null'],
  ])('refuses %s', (_name, text) => {
    expect(() => readBackup(text)).toThrow('not a Finverse backup');
  });

  it.each([
    ['a list that is not a list', { app: 'finverse', version: 1, accounts: 'x' }],
    ['an entry without an ID', { app: 'finverse', version: 1, accounts: [{ name: 'x' }] }],
    ['a trip without its lists', { trips: [{ id: 'x' }] }],
  ])('refuses %s', (_name, file) => {
    expect(() => readBackup(JSON.stringify(file))).toThrow('damaged');
  });

  it('refuses a file from a newer version', () => {
    expect(() => readBackup('{"app":"finverse","version":2}')).toThrow('newer version');
  });

  it('refuses a backup with nothing in it', () => {
    expect(() => readBackup('{"trips":[],"activeTripId":null}')).toThrow('empty');
  });
});

it('describes what a backup holds', async () => {
  await fillEveryTable();
  await db.transactions.put({ ...txn('t2'), updatedAt: 5 });
  expect(describeBackup(readBackup(await backupText()))).toBe(
    '2 transactions, 1 account, 1 budget, 1 goal, 1 debt, 1 installment, 1 trip, 1 payroll person and 1 receipt photo',
  );
  expect(describeBackup(readBackup(JSON.stringify({ trips: [trip('a')] })))).toBe('1 trip');
});
