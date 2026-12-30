import { db } from './database';
import { hasIdentity } from '../sync/deviceIdentity';
import { fetchPrivateBlobAsObjectUrl } from '../sync/syncApi';
import type { Trip, TripState, DeletedTrip, ExchangeRates, Transaction, UserPreferences, Account, Budget, Goal, DebtEntry, DebtPayment, Installment, Employee, Advance, Rule, ActivityEntry, SyncEntityType } from '../types';

// Sync helpers: every write goes through these so `updatedAt` is always stamped
// and deletes become tombstones instead of hard removals. The sync engine relies
// on `pendingPushes` (enqueued here) to know which rows still need uploading.
const stampWrite = <T extends { updatedAt?: number }>(obj: T): T => ({
  ...obj,
  updatedAt: Date.now(),
});

const stampUpdate = <T extends object>(updates: T): T & { updatedAt: number } => ({
  ...updates,
  updatedAt: Date.now(),
});

const tombstoneUpdate = (): { deletedAt: number; updatedAt: number } => {
  const now = Date.now();
  return { deletedAt: now, updatedAt: now };
};

// Undo of a delete: clears the tombstone (Dexie drops a field set to
// undefined). Stamped as a fresh write so that under last-write-wins the
// restore beats the delete it undoes, here and on every synced device.
const untombstoneUpdate = (): { deletedAt: undefined; updatedAt: number } => ({
  deletedAt: undefined,
  updatedAt: Date.now(),
});

// Enqueue a row into the push queue. Duplicate keys dedupe naturally
// (Dexie put() upserts by primary key), so rapid repeated edits of the
// same row only produce one queue entry until the sync engine drains it.
//
// IMPORTANT: Finverse is an offline-first app — cloud sync is strictly
// opt-in. Users who never create a vault should have ZERO cloud-related
// side effects, including queue growth. So every enqueue first checks
// whether an identity exists; if not, the write still happens locally
// (via Dexie put/update in the caller), but nothing is queued.
async function enqueuePush(entityType: SyncEntityType, entityId: string): Promise<void> {
  if (!hasIdentity()) return;
  await db.pendingPushes.put({
    id: `${entityType}:${entityId}`,
    entityType,
    entityId,
    enqueuedAt: Date.now(),
  });
  notifySyncEngine();
}

// Every write calls this after enqueueing; the sync engine subscribes and
// triggers a debounced push. Decoupled via a tiny listener array so storage.ts
// has no direct dependency on src/sync/*.
type MutationListener = () => void;
const mutationListeners: MutationListener[] = [];

export function subscribeMutations(listener: MutationListener): () => void {
  mutationListeners.push(listener);
  return () => {
    const idx = mutationListeners.indexOf(listener);
    if (idx >= 0) mutationListeners.splice(idx, 1);
  };
}

export function notifySyncEngine(): void {
  for (const listener of mutationListeners) {
    try {
      listener();
    } catch (err) {
      console.error('Mutation listener threw:', err);
    }
  }
}

export async function loadState(): Promise<TripState> {
  const all = await db.trips.toArray();
  const trips = all.filter((t) => !t.deletedAt);
  const meta = await db.meta.get('activeTripId');
  return { trips, activeTripId: meta?.value ?? null };
}

// A trip write names exactly the trips it changed. Trips are synced as whole
// rows under last-write-wins, so stamping a trip this device didn't touch
// would let its (possibly stale) copy overwrite another device's edits, and
// deleting "every stored trip missing from memory" would delete trips another
// device created that this device hasn't loaded yet.
export interface TripChanges {
  put?: readonly Trip[]; // created, edited or restored trips (clears deletedAt)
  remove?: readonly string[]; // trips to soft-delete
  activeTripId?: string | null; // omit to leave the stored active trip unchanged
}

export async function saveTripChanges(changes: TripChanges): Promise<void> {
  const now = Date.now();
  const changedIds: string[] = [];
  const syncEnabled = hasIdentity();
  await db.transaction('rw', db.trips, db.meta, db.pendingPushes, async () => {
    const toPut: Trip[] = (changes.put ?? []).map((t) => {
      const copy: Trip = { ...t, updatedAt: now };
      if ('deletedAt' in copy) delete copy.deletedAt;
      return copy;
    });
    if (toPut.length > 0) {
      await db.trips.bulkPut(toPut);
      for (const t of toPut) changedIds.push(t.id);
    }
    for (const id of changes.remove ?? []) {
      const existing = await db.trips.get(id);
      if (!existing || existing.deletedAt) continue;
      await db.trips.update(id, { deletedAt: now, updatedAt: now });
      changedIds.push(id);
    }
    if (changes.activeTripId !== undefined) {
      await db.meta.put({ key: 'activeTripId', value: changes.activeTripId });
    }
    if (syncEnabled && changedIds.length > 0) {
      await db.pendingPushes.bulkPut(
        changedIds.map((id) => ({
          id: `trip:${id}`,
          entityType: 'trip' as const,
          entityId: id,
          enqueuedAt: now,
        })),
      );
    }
  });
  if (syncEnabled && changedIds.length > 0) notifySyncEngine();
}

const DELETED_TRIP_RETENTION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export async function loadDeletedTrips(): Promise<DeletedTrip[]> {
  const records = await db.deletedTrips.toArray();
  const cutoff = Date.now() - DELETED_TRIP_RETENTION_MS;
  const expired = records.filter((r) => new Date(r.deletedAt).getTime() < cutoff);
  if (expired.length > 0) {
    await db.deletedTrips.bulkDelete(expired.map((r) => r.id));
  }
  return records
    .filter((r) => new Date(r.deletedAt).getTime() >= cutoff)
    .map(({ trip, deletedAt }) => ({ trip, deletedAt }));
}

export async function addDeletedTrip(trip: Trip): Promise<void> {
  await db.deletedTrips.put({
    id: trip.id,
    trip,
    deletedAt: new Date().toISOString(),
  });
}

export async function removeDeletedTrip(tripId: string): Promise<void> {
  await db.deletedTrips.delete(tripId);
}

export async function clearAllDeletedTrips(): Promise<void> {
  await db.deletedTrips.clear();
}

export async function loadRateCache(): Promise<{ rates: ExchangeRates; timestamp: number } | null> {
  const row = await db.rateCache.get('rates');
  return row ? { rates: row.rates, timestamp: row.timestamp } : null;
}

export async function saveRateCache(rates: ExchangeRates, timestamp: number): Promise<void> {
  await db.rateCache.put({ key: 'rates', rates, timestamp });
}

// Receipt photo storage — consumers still see `string | undefined` for
// backward compatibility. Under the hood we return `localBase64` when
// it exists (instant display on the device that captured it) and
// otherwise lazily fetch the private blob through the server proxy and
// cache a same-origin ObjectURL for future renders. The cache key is
// the Vercel Blob pathname (`blobKey`), which is stable per receipt.
const blobObjectUrlCache = new Map<string, string>();

async function resolveReceiptUrl(record: { localBase64?: string; blobKey?: string; deletedAt?: number } | undefined): Promise<string | undefined> {
  if (!record || record.deletedAt) return undefined;
  if (record.localBase64) return record.localBase64;
  if (!record.blobKey) return undefined;
  const cached = blobObjectUrlCache.get(record.blobKey);
  if (cached) return cached;
  try {
    const objectUrl = await fetchPrivateBlobAsObjectUrl(record.blobKey);
    blobObjectUrlCache.set(record.blobKey, objectUrl);
    return objectUrl;
  } catch (err) {
    console.warn(`Could not fetch receipt blob for ${record.blobKey}:`, err);
    return undefined;
  }
}

export async function saveReceiptPhoto(expenseId: string, dataUrl: string): Promise<void> {
  const existing = await db.receiptPhotos.get(expenseId);
  const now = Date.now();
  // Swapping a receipt resets the cloud reference so the uploader picks
  // up the fresh bytes on the next sync cycle.
  await db.receiptPhotos.put({
    expenseId,
    localBase64: dataUrl,
    updatedAt: now,
    deletedAt: undefined,
    blobKey: existing?.blobKey && existing.localBase64 === dataUrl ? existing.blobKey : undefined,
    blobUrl: existing?.blobUrl && existing.localBase64 === dataUrl ? existing.blobUrl : undefined,
  });
  await enqueuePush('receipt', expenseId);
}

export async function getReceiptPhoto(expenseId: string): Promise<string | undefined> {
  const record = await db.receiptPhotos.get(expenseId);
  return resolveReceiptUrl(record);
}

// Returns a function that undoes the delete: it puts the receipt back as it
// was, local copy included, since the delete frees that copy right away.
export async function deleteReceiptPhoto(expenseId: string): Promise<(() => Promise<void>) | undefined> {
  const existing = await db.receiptPhotos.get(expenseId);
  if (!existing) return undefined;
  const now = Date.now();
  await db.receiptPhotos.put({
    ...existing,
    localBase64: undefined, // free the local cache immediately on delete
    deletedAt: now,
    updatedAt: now,
  });
  await enqueuePush('receipt', expenseId);
  return async () => {
    await db.receiptPhotos.put({ ...existing, updatedAt: Date.now() });
    await enqueuePush('receipt', expenseId);
  };
}

export async function getReceiptPhotosForTrip(expenseIds: string[]): Promise<Map<string, string>> {
  const records = await db.receiptPhotos.where('expenseId').anyOf(expenseIds).toArray();
  const out = new Map<string, string>();
  // Resolve in parallel so list views don't serialise a dozen proxy
  // fetches. The ObjectURL cache inside resolveReceiptUrl dedupes so a
  // second render is instant.
  const resolved = await Promise.all(
    records.map(async (r) => ({ id: r.expenseId, url: await resolveReceiptUrl(r) })),
  );
  for (const { id, url } of resolved) {
    if (url !== undefined) out.set(id, url);
  }
  return out;
}

// User Preferences (singleton — no tombstone path)
export async function loadUserPreferences(): Promise<UserPreferences | null> {
  return (await db.userPreferences.get('default')) ?? null;
}

export async function saveUserPreferences(prefs: UserPreferences): Promise<void> {
  await db.userPreferences.put(stampWrite({ ...prefs, id: 'default' }));
  await enqueuePush('userPreferences', 'default');
}

// Transactions
export async function addTransaction(txn: Transaction): Promise<void> {
  await db.transactions.put(stampWrite(txn));
  await enqueuePush('transaction', txn.id);
}

// For rows the app generates on its own (auto-posted bills) under an id that
// every device derives the same way. Skips the write if the row already
// exists here — even as a tombstone, so a bill the user deleted isn't
// recreated. The row is stamped updatedAt = 0 so that under last-write-wins
// any copy another device already uploaded wins: our push is rejected as
// stale and theirs is pulled down, instead of ours overwriting their edits.
export async function addTransactionIfAbsent(txn: Transaction): Promise<boolean> {
  const added = await db.transaction('rw', db.transactions, async () => {
    if (await db.transactions.get(txn.id)) return false;
    await db.transactions.add({ ...txn, updatedAt: 0 });
    return true;
  });
  if (added) await enqueuePush('transaction', txn.id);
  return added;
}

// Bulk insert: stamps each row, writes them in a single Dexie transaction,
// and enqueues all pushes at once. Used by CSV / bank-statement import where
// dozens to hundreds of rows arrive together — calling addTransaction in a
// loop would mean one round-trip and one sync notification per row.
export async function addTransactionsBulk(txns: Transaction[]): Promise<void> {
  if (txns.length === 0) return;
  const now = Date.now();
  const stamped: Transaction[] = txns.map((t) => ({ ...t, updatedAt: now }));
  const syncEnabled = hasIdentity();
  await db.transaction('rw', db.transactions, db.pendingPushes, async () => {
    await db.transactions.bulkPut(stamped);
    if (syncEnabled) {
      await db.pendingPushes.bulkPut(
        stamped.map((t) => ({
          id: `transaction:${t.id}`,
          entityType: 'transaction' as const,
          entityId: t.id,
          enqueuedAt: now,
        })),
      );
    }
  });
  if (syncEnabled) notifySyncEngine();
}

export async function getTransactions(): Promise<Transaction[]> {
  const all = await db.transactions.orderBy('date').reverse().toArray();
  return all.filter((t) => !t.deletedAt);
}

export async function updateTransaction(id: string, updates: Partial<Transaction>): Promise<void> {
  await db.transactions.update(id, stampUpdate(updates));
  await enqueuePush('transaction', id);
}

export async function deleteTransaction(id: string): Promise<void> {
  await db.transactions.update(id, tombstoneUpdate());
  await enqueuePush('transaction', id);
}
export async function restoreTransaction(id: string): Promise<void> {
  await db.transactions.update(id, untombstoneUpdate());
  await enqueuePush('transaction', id);
}

// Accounts
export async function loadAccounts(): Promise<Account[]> {
  const all = await db.accounts.orderBy('sortOrder').toArray();
  return all.filter((a) => !a.deletedAt);
}

export async function addAccount(account: Account): Promise<void> {
  await db.accounts.put(stampWrite(account));
  await enqueuePush('account', account.id);
}

export async function updateAccount(id: string, updates: Partial<Account>): Promise<void> {
  await db.accounts.update(id, stampUpdate(updates));
  await enqueuePush('account', id);
}

export async function deleteAccount(id: string): Promise<void> {
  await db.accounts.update(id, tombstoneUpdate());
  await enqueuePush('account', id);
}
export async function restoreAccount(id: string): Promise<void> {
  await db.accounts.update(id, untombstoneUpdate());
  await enqueuePush('account', id);
}

export async function batchUpdateSortOrder(updates: { id: string; sortOrder: number }[]): Promise<void> {
  const now = Date.now();
  const syncEnabled = hasIdentity();
  await db.transaction('rw', db.accounts, db.pendingPushes, async () => {
    for (const { id, sortOrder } of updates) {
      await db.accounts.update(id, { sortOrder, updatedAt: now });
      if (syncEnabled) {
        await db.pendingPushes.put({
          id: `account:${id}`,
          entityType: 'account',
          entityId: id,
          enqueuedAt: now,
        });
      }
    }
  });
  if (syncEnabled && updates.length > 0) notifySyncEngine();
}

// Budgets
export async function loadBudgets(): Promise<Budget[]> {
  const all = await db.budgets.toArray();
  return all.filter((b) => !b.deletedAt);
}

export async function addBudget(budget: Budget): Promise<void> {
  await db.budgets.put(stampWrite(budget));
  await enqueuePush('budget', budget.id);
}

export async function updateBudget(id: string, updates: Partial<Budget>): Promise<void> {
  await db.budgets.update(id, stampUpdate(updates));
  await enqueuePush('budget', id);
}

export async function deleteBudget(id: string): Promise<void> {
  await db.budgets.update(id, tombstoneUpdate());
  await enqueuePush('budget', id);
}
export async function restoreBudget(id: string): Promise<void> {
  await db.budgets.update(id, untombstoneUpdate());
  await enqueuePush('budget', id);
}

// Goals
export async function loadGoals(): Promise<Goal[]> {
  const all = await db.goals.toArray();
  return all.filter((g) => !g.deletedAt);
}
export async function addGoal(goal: Goal): Promise<void> {
  await db.goals.put(stampWrite(goal));
  await enqueuePush('goal', goal.id);
}
export async function updateGoal(id: string, updates: Partial<Goal>): Promise<void> {
  await db.goals.update(id, stampUpdate(updates));
  await enqueuePush('goal', id);
}
export async function deleteGoal(id: string): Promise<void> {
  await db.goals.update(id, tombstoneUpdate());
  await enqueuePush('goal', id);
}
export async function restoreGoal(id: string): Promise<void> {
  await db.goals.update(id, untombstoneUpdate());
  await enqueuePush('goal', id);
}

// Debts
export async function loadDebts(): Promise<DebtEntry[]> {
  const all = await db.debts.toArray();
  return all.filter((d) => !d.deletedAt);
}
export async function addDebt(debt: DebtEntry): Promise<void> {
  await db.debts.put(stampWrite(debt));
  await enqueuePush('debt', debt.id);
}
export async function updateDebt(id: string, updates: Partial<DebtEntry>): Promise<void> {
  await db.debts.update(id, stampUpdate(updates));
  await enqueuePush('debt', id);
}
export async function deleteDebt(id: string): Promise<void> {
  await db.debts.update(id, tombstoneUpdate());
  await enqueuePush('debt', id);
}
export async function restoreDebt(id: string): Promise<void> {
  await db.debts.update(id, untombstoneUpdate());
  await enqueuePush('debt', id);
}

// Debt payments. Each payment is its own logged row; the parent debt's
// `paidAmount` is a cached aggregate kept in sync via `recomputeDebtPaid` so
// existing readers (DebtList, PlannedPayments) need no changes.
export async function loadDebtPayments(): Promise<DebtPayment[]> {
  const all = await db.debtPayments.toArray();
  return all.filter((p) => !p.deletedAt);
}
export async function recomputeDebtPaid(debtId: string): Promise<void> {
  const debt = await db.debts.get(debtId);
  if (!debt || debt.deletedAt) return;
  const payments = await db.debtPayments.where('debtId').equals(debtId).toArray();
  const paidAmount = payments
    .filter((p) => !p.deletedAt)
    .reduce((sum, p) => sum + p.amount, 0);
  if (paidAmount !== debt.paidAmount) {
    await db.debts.update(debtId, stampUpdate({ paidAmount }));
    await enqueuePush('debt', debtId);
  }
}
export async function addDebtPayment(payment: DebtPayment): Promise<void> {
  await db.debtPayments.put(stampWrite(payment));
  await enqueuePush('debtPayment', payment.id);
  await recomputeDebtPaid(payment.debtId);
}
export async function updateDebtPayment(id: string, updates: Partial<DebtPayment>): Promise<void> {
  await db.debtPayments.update(id, stampUpdate(updates));
  await enqueuePush('debtPayment', id);
  const payment = await db.debtPayments.get(id);
  if (payment) await recomputeDebtPaid(payment.debtId);
}
export async function deleteDebtPayment(id: string): Promise<void> {
  const payment = await db.debtPayments.get(id);
  await db.debtPayments.update(id, tombstoneUpdate());
  await enqueuePush('debtPayment', id);
  if (payment) await recomputeDebtPaid(payment.debtId);
}

// Installments
export async function loadInstallments(): Promise<Installment[]> {
  const all = await db.installments.toArray();
  return all.filter((i) => !i.deletedAt);
}
export async function addInstallment(inst: Installment): Promise<void> {
  await db.installments.put(stampWrite(inst));
  await enqueuePush('installment', inst.id);
}
export async function updateInstallment(id: string, updates: Partial<Installment>): Promise<void> {
  await db.installments.update(id, stampUpdate(updates));
  await enqueuePush('installment', id);
}
export async function deleteInstallment(id: string): Promise<void> {
  await db.installments.update(id, tombstoneUpdate());
  await enqueuePush('installment', id);
}
export async function restoreInstallment(id: string): Promise<void> {
  await db.installments.update(id, untombstoneUpdate());
  await enqueuePush('installment', id);
}

// Employees
export async function loadEmployees(): Promise<Employee[]> {
  const all = await db.employees.toArray();
  return all.filter((e) => !e.deletedAt);
}
export async function addEmployee(employee: Employee): Promise<void> {
  await db.employees.put(stampWrite(employee));
  await enqueuePush('employee', employee.id);
}
export async function updateEmployee(id: string, updates: Partial<Employee>): Promise<void> {
  await db.employees.update(id, stampUpdate(updates));
  await enqueuePush('employee', id);
}
export async function deleteEmployee(id: string): Promise<void> {
  await db.employees.update(id, tombstoneUpdate());
  await enqueuePush('employee', id);
}
export async function restoreEmployee(id: string): Promise<void> {
  await db.employees.update(id, untombstoneUpdate());
  await enqueuePush('employee', id);
}

// Advances
export async function loadAdvances(): Promise<Advance[]> {
  const all = await db.advances.toArray();
  return all.filter((a) => !a.deletedAt);
}
export async function addAdvance(advance: Advance): Promise<void> {
  await db.advances.put(stampWrite(advance));
  await enqueuePush('advance', advance.id);
}
export async function deleteAdvance(id: string): Promise<void> {
  await db.advances.update(id, tombstoneUpdate());
  await enqueuePush('advance', id);
}
export async function settleAdvances(ids: string[]): Promise<void> {
  const now = new Date().toISOString();
  for (const id of ids) {
    await db.advances.update(id, stampUpdate({ settled: true, settledAt: now }));
    await enqueuePush('advance', id);
  }
}

// Rules
export async function loadRules(): Promise<Rule[]> {
  const all = await db.rules.toArray();
  return all.filter((r) => !r.deletedAt);
}
export async function addRule(rule: Rule): Promise<void> {
  await db.rules.put(stampWrite(rule));
  await enqueuePush('rule', rule.id);
}
export async function updateRule(id: string, updates: Partial<Rule>): Promise<void> {
  await db.rules.update(id, stampUpdate(updates));
  await enqueuePush('rule', id);
}
export async function deleteRule(id: string): Promise<void> {
  await db.rules.update(id, tombstoneUpdate());
  await enqueuePush('rule', id);
}

// Activity log (append-only). Entries are written once and never edited, so
// there is no update path. Newest first. The one removal is retraction: when
// a delete is undone, its entry is taken back so the undone delete leaves no
// trace in the history.
export async function loadActivityLog(): Promise<ActivityEntry[]> {
  const all = await db.activityLog.orderBy('createdAt').reverse().toArray();
  return all.filter((e) => !e.deletedAt);
}
export async function addActivityEntry(entry: ActivityEntry): Promise<void> {
  await db.activityLog.put(stampWrite(entry));
  await enqueuePush('activity', entry.id);
}
export async function retractActivityEntry(id: string): Promise<void> {
  await db.activityLog.update(id, tombstoneUpdate());
  await enqueuePush('activity', id);
}
