import { db } from './database';
import { getReceiptPhoto, notifySyncEngine, recomputeDebtPaid } from './storage';
import { hasIdentity } from '../sync/deviceIdentity';
import { REMOTE_APPLIED_EVENT } from '../hooks/useRefreshOnRemote';
import type { SyncEntityType } from '../types';

// A backup is one JSON file with every entry on this device: "Export data" and
// "Import data" in Settings. It never holds the device's sync key.

// The tables that hold a person's own entries, and what the sync queue calls
// each one. A test fails when the database gets a table that isn't listed.
export const BACKED_UP = {
  transactions: 'transaction',
  accounts: 'account',
  budgets: 'budget',
  goals: 'goal',
  debts: 'debt',
  debtPayments: 'debtPayment',
  installments: 'installment',
  trips: 'trip',
  employees: 'employee',
  advances: 'advance',
  rules: 'rule',
  activityLog: 'activity',
  userPreferences: 'userPreferences',
  receiptPhotos: 'receipt',
} as const satisfies Record<string, SyncEntityType>;

type TableName = keyof typeof BACKED_UP;
type Row = Record<string, unknown> & { updatedAt?: number; deletedAt?: number };
export type Backup = Record<TableName, Row[]> & { exportedAt?: string };

const TABLES = Object.keys(BACKED_UP) as TableName[];
const BACKUP_VERSION = 1;
const PHOTO_DOWNLOADS = 6;

const keyOf = (name: TableName, row: Row) => (name === 'receiptPhotos' ? row.expenseId : row.id) as string;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export async function createBackup(): Promise<{ text: string; missingPhotos: number }> {
  // One transaction, so an edit or a sync halfway can't split the backup.
  const tables = await db.transaction('r', TABLES, async () => {
    const all = await Promise.all(TABLES.map((name) => db.table<Row>(name).toArray()));
    return Object.fromEntries(TABLES.map((name, i) => [name, all[i]!.filter((row) => !row.deletedAt)])) as Record<TableName, Row[]>;
  });
  const photos = await collectPhotos(tables.receiptPhotos);
  const file = {
    app: 'finverse',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    ...tables,
    receiptPhotos: photos.rows,
  };
  return { text: JSON.stringify(file, null, 2), missingPhotos: photos.missing };
}

// A photo taken on another device may exist here only as an address in the
// online copy, so its picture is downloaded for the file. The address itself
// stays out: it works for one vault only.
async function collectPhotos(records: Row[]): Promise<{ rows: Row[]; missing: number }> {
  const rows: Row[] = [];
  for (let i = 0; i < records.length; i += PHOTO_DOWNLOADS) {
    const batch = await Promise.all(
      records.slice(i, i + PHOTO_DOWNLOADS).map(async ({ expenseId, localBase64, updatedAt }) => ({
        expenseId,
        localBase64: localBase64 ?? (await downloadPhoto(expenseId as string)),
        updatedAt,
      })),
    );
    rows.push(...batch.filter((row) => row.localBase64));
  }
  return { rows, missing: records.length - rows.length };
}

async function downloadPhoto(expenseId: string): Promise<string | undefined> {
  const url = await getReceiptPhoto(expenseId);
  if (!url) return undefined;
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// Reads a chosen file without changing anything. The message of the error it
// throws is shown to the person.
export function readBackup(text: string): Backup {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    file = null;
  }
  // Before v1.1.1 the file held only the trips and didn't name the app.
  if (!isRecord(file) || (file.app !== 'finverse' && !Array.isArray(file.trips))) {
    throw new Error('That file is not a Finverse backup. Nothing was changed.');
  }
  if (typeof file.version === 'number' && file.version > BACKUP_VERSION) {
    throw new Error('That backup was made by a newer version of Finverse. Update the app and try again.');
  }
  const backup = { exportedAt: typeof file.exportedAt === 'string' ? file.exportedAt : undefined } as Backup;
  for (const name of TABLES) {
    const rows = file[name] ?? [];
    if (!Array.isArray(rows) || !rows.every((row) => isEntry(name, row))) {
      throw new Error('That backup is damaged. Nothing was changed.');
    }
    backup[name] = rows;
  }
  if (TABLES.every((name) => backup[name].length === 0)) {
    throw new Error('That backup is empty. Nothing was changed.');
  }
  return backup;
}

function isEntry(name: TableName, row: unknown): row is Row {
  if (!isRecord(row) || typeof keyOf(name, row) !== 'string') return false;
  return name !== 'trips' || (Array.isArray(row.members) && Array.isArray(row.expenses));
}

// Puts every entry in the backup back the way it was. Entries that aren't in
// the file stay, so nothing is ever removed.
export async function restoreBackup(backup: Backup): Promise<void> {
  const now = Date.now();
  const syncEnabled = hasIdentity();
  await db.transaction('rw', [...TABLES, 'deletedTrips', 'pendingPushes'], async () => {
    for (const name of TABLES) {
      const saved = backup[name];
      const current = await db.table<Row>(name).bulkGet(saved.map((row) => keyOf(name, row)));
      const changed = saved.flatMap((row, i) => {
        const mine = current[i];
        // Rewriting an equal entry would mark it as the newest and undo an
        // edit from another device that hasn't arrived here yet.
        if (mine && sameEntry(mine, row)) return [];
        return [{ ...row, updatedAt: restoredTime(row, mine, now) }];
      });
      await db.table<Row>(name).bulkPut(changed);
      if (syncEnabled) {
        await db.pendingPushes.bulkPut(
          changed.map((row) => {
            const entityId = keyOf(name, row);
            return { id: `${BACKED_UP[name]}:${entityId}`, entityType: BACKED_UP[name], entityId, enqueuedAt: now };
          }),
        );
      }
    }
    await db.deletedTrips.bulkDelete(backup.trips.map((row) => keyOf('trips', row)));
  });
  await countLaterPayments(backup);
  if (syncEnabled) notifySyncEngine();
  // Every data hook re-reads its table on this event.
  window.dispatchEvent(new CustomEvent(REMOTE_APPLIED_EVENT));
}

// The newest copy of an entry wins on every device. One that replaces a copy
// here must therefore be newer than it, even if that copy came from a device
// with its clock ahead. One this device doesn't have keeps its own time, so an
// old backup can't beat a newer copy online.
function restoredTime(row: Row, mine: Row | undefined, now: number): number {
  if (mine) return Math.max(now, (mine.updatedAt ?? 0) + 1);
  return typeof row.updatedAt === 'number' ? row.updatedAt : now;
}

function sameEntry(a: Row, b: Row): boolean {
  return contents(a) === contents(b);
}

// An entry as text, whatever order its fields are in, without what only
// describes the copy. Fields set to undefined drop out.
function contents({ updatedAt: _time, blobKey: _key, blobUrl: _url, ...rest }: Row): string {
  void _time;
  void _key;
  void _url;
  return JSON.stringify(rest, (_field, value: unknown) =>
    isRecord(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value,
  );
}

// A debt keeps the sum of its payments. One made after the backup stays, so
// the sum in the file is too low for that debt.
async function countLaterPayments(backup: Backup): Promise<void> {
  const saved = new Set(backup.debtPayments.map((row) => row.id));
  for (const debt of backup.debts) {
    const debtId = debt.id as string;
    const payments = await db.debtPayments.where('debtId').equals(debtId).toArray();
    if (payments.some((p) => !p.deletedAt && !saved.has(p.id))) await recomputeDebtPaid(debtId);
  }
}

const KINDS: [TableName, string, string][] = [
  ['transactions', 'transaction', 'transactions'],
  ['accounts', 'account', 'accounts'],
  ['budgets', 'budget', 'budgets'],
  ['goals', 'goal', 'goals'],
  ['debts', 'debt', 'debts'],
  ['installments', 'installment', 'installments'],
  ['trips', 'trip', 'trips'],
  ['employees', 'payroll person', 'payroll people'],
  ['receiptPhotos', 'receipt photo', 'receipt photos'],
];

// "24 transactions, 5 accounts and 1 trip"
export function describeBackup(backup: Backup): string {
  const parts = KINDS.filter(([name]) => backup[name].length > 0).map(
    ([name, one, many]) => `${backup[name].length} ${backup[name].length === 1 ? one : many}`,
  );
  if (parts.length === 0) return 'your settings';
  return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}
