import { useState, useRef } from 'react';
import {
  X,
  Download,
  Upload,
  Cloud,
  LogOut,
  RotateCcw,
  CheckCircle2,
  HardDrive,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { UserProgress } from '../types/ielts';
import {
  exportProgressJson,
  parseImportedProgressJson,
} from '../services/localStorageService';
import {
  backupCompactProgressToCloud,
  isCloudSyncConfigured,
  restoreCompactProgressFromCloud,
  signInWithGoogle,
  signOutUser,
  type CompactCloudBackup,
} from '../services/firebaseService';

interface BackupSyncModalProps {
  progress: UserProgress;
  user: User | null;
  onImportProgress: (next: UserProgress) => void;
  onApplyCloudBackup: (backup: CompactCloudBackup) => void;
  onResetDemoProgress: () => void;
  onClose: () => void;
}

export function BackupSyncModal({
  progress,
  user,
  onImportProgress,
  onApplyCloudBackup,
  onResetDemoProgress,
  onClose,
}: BackupSyncModalProps) {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleDownloadJson = () => {
    const json = exportProgressJson(progress);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bandquest-ielts-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setErrorMessage(null);
    setStatusMessage('Offline JSON backup downloaded to your device.');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const restored = parseImportedProgressJson(text);
      onImportProgress(restored);
      setErrorMessage(null);
      setStatusMessage('Progress imported successfully from backup file.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not parse backup file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSignIn = async () => {
    if (!navigator.onLine) {
      setErrorMessage('You are offline. Local JSON export/import works without internet.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      await signInWithGoogle();
      setStatusMessage('Signed in. You can now save or restore a compact snapshot manually.');
    } catch {
      setErrorMessage('Google sign-in was cancelled or blocked by popup settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleCloudSave = async () => {
    if (!navigator.onLine) {
      setErrorMessage('You are offline. Connect to save a cloud snapshot.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      await backupCompactProgressToCloud(progress);
      setStatusMessage('Compact snapshot (< 2 KB) saved to your cloud account.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Cloud backup failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCloudRestore = async () => {
    if (!navigator.onLine) {
      setErrorMessage('You are offline. Connect to restore your cloud snapshot.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      const backup = await restoreCompactProgressFromCloud();
      if (!backup) {
        setStatusMessage('No cloud snapshot found for this account yet.');
      } else {
        onApplyCloudBackup(backup);
        setStatusMessage('Restored streak, XP, target band, and completed lessons from cloud.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Cloud restore failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Offline storage and optional cloud backup"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-emerald-700" aria-hidden="true" />
            <h2 className="text-base font-extrabold text-slate-900">Offline Storage & Backup</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup modal"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <p className="text-sm text-slate-600 leading-relaxed">
            BandQuest is <strong>offline-first</strong>: all your lessons, daily streaks, mock history, and speaking practice save automatically on this device at zero hosting cost.
          </p>

          {statusMessage && (
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
          )}
          {errorMessage && (
            <p role="alert" className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {errorMessage}
            </p>
          )}

          {/* Local Device Export/Import */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-800">Local File Backup (100% Offline)</h3>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleDownloadJson}
                className="tactile-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold border-b-4 border-emerald-800"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Import JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          {/* Optional Compact Cloud Sync */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800">
                Optional Compact Cloud Snapshot (Manual Only)
              </h3>
              <Cloud className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Sign in with Google only if you want to save a single tiny (&lt; 2 KB) summary of your streak and Band score across devices. Nothing syncs automatically.
            </p>

            {!isCloudSyncConfigured ? (
              <p className="text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                Running in pure offline-only mode (no cloud keys configured on this host). Use Export / Import JSON above to move progress between devices.
              </p>
            ) : !user ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleSignIn}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-bold text-slate-800"
              >
                <span>Sign in with Google</span>
              </button>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-slate-700">
                  Signed in as <span className="font-semibold">{user.displayName || user.email}</span>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleCloudSave}
                    className="tactile-btn px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold"
                  >
                    Save Snapshot
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleCloudRestore}
                    className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-bold text-slate-800"
                  >
                    Restore Snapshot
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 ml-auto"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Inline Reset Confirmation */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-700"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset local progress to starter benchmark</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-rose-700">Reset local progress?</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetDemoProgress();
                    setConfirmReset(false);
                    setStatusMessage('Local progress reset to starter diagnostic state.');
                  }}
                  className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
