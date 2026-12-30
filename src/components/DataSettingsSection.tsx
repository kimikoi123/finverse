import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { createBackup, describeBackup, readBackup, restoreBackup, type Backup } from '../db/backup';
import { todayISO } from '../utils/dates';
import { downloadFile } from '../utils/exportStatement';
import ConfirmDialog from './ui/ConfirmDialog';

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

export default function DataSettingsSection({ showToast }: { showToast: (message: string) => void }) {
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [chosen, setChosen] = useState<Backup | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleExport() {
    setBusy('export');
    try {
      const { text, missingPhotos } = await createBackup();
      downloadFile(new Blob([text], { type: 'application/json' }), `finverse-backup-${todayISO()}.json`);
      showToast(
        missingPhotos === 0
          ? 'Backup ready'
          : `Backup ready, but ${missingPhotos} receipt photo${missingPhotos === 1 ? '' : 's'} could not be downloaded and ${missingPhotos === 1 ? 'is' : 'are'} not in it`,
      );
    } catch (err) {
      console.error('Backup failed:', err);
      showToast('Could not make the backup. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setChosen(readBackup(await file.text()));
    } catch (err) {
      showToast(messageOf(err));
    }
  }

  async function handleRestore(backup: Backup) {
    setChosen(null);
    setBusy('import');
    try {
      await restoreBackup(backup);
      showToast('Backup restored');
    } catch (err) {
      console.error('Restore failed:', err);
      showToast('Could not restore the backup. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section>
      <h2 className="text-[11px] text-text-secondary font-semibold uppercase tracking-wider mb-2 px-1">
        Data
      </h2>
      <div className="bg-surface rounded-2xl border border-border overflow-hidden">
        <button
          type="button"
          onClick={() => void handleExport()}
          disabled={busy !== null}
          className="flex justify-between items-center gap-3 py-3 px-4 border-b border-border w-full text-left hover:bg-surface-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <div>
            <span className="text-sm text-text-primary">{busy === 'export' ? 'Preparing your backup…' : 'Export data'}</span>
            <p className="text-[11px] text-text-secondary mt-0.5">
              Saves everything on this device in one file. Anyone with the file can read it.
            </p>
          </div>
          <Download size={16} className="text-text-secondary flex-shrink-0" />
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy !== null}
          className="flex justify-between items-center gap-3 py-3 px-4 w-full text-left hover:bg-surface-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <div>
            <span className="text-sm text-text-primary">{busy === 'import' ? 'Restoring…' : 'Import data'}</span>
            <p className="text-[11px] text-text-secondary mt-0.5">Brings back what is in a backup file.</p>
          </div>
          <Upload size={16} className="text-text-secondary flex-shrink-0" />
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json"
          onChange={(e) => void handleFile(e)}
          aria-label="Import backup file"
          className="hidden"
        />
      </div>

      {chosen && (
        <ConfirmDialog
          title="Restore this backup?"
          message={restoreMessage(chosen)}
          confirmLabel="Restore"
          onConfirm={() => void handleRestore(chosen)}
          onCancel={() => setChosen(null)}
        />
      )}
    </section>
  );
}

function restoreMessage(backup: Backup): string {
  const saved = backup.exportedAt ? new Date(backup.exportedAt) : null;
  const when =
    saved && !Number.isNaN(saved.getTime())
      ? `, saved on ${saved.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`
      : '';
  const settings = backup.userPreferences.length > 0 ? ', including your name, payday and quest rewards' : '';
  return `It has ${describeBackup(backup)}${when}. These replace the same entries on this device${settings}. Everything else stays.`;
}
