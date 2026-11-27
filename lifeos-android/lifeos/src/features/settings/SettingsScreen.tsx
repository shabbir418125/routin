import React, { useState } from 'react';
import {
  Bell,
  Cloud,
  Download,
  Fingerprint,
  Globe,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import { useLifeOS } from '../../core/state/LifeOSContext';
import { useTranslation } from '../../core/i18n/translations';
import { hashPin } from '../../core/utils/dateAndMoney';
import { PWAInstallButton } from '../../core/pwa/PWAInstallButton';
import { CurrencyCode, Language, ThemeMode } from '../../core/types/lifeos';

const TIMEZONES = [
  'Asia/Dhaka',
  'UTC',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Dubai',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles',
];

export const SettingsScreen: React.FC = () => {
  const {
    data,
    user,
    isOnline,
    syncStatus,
    lastSyncedAt,
    syncError,
    signInWithGoogle,
    signOutUser,
    syncWithCloud,
    updateSettings,
    setLocked,
    clearAiHistory,
    exportFullBackupJson,
    importBackupJson,
    clearAllLocalData,
  } = useLifeOS();

  const lang = data.settings.language;
  const t = useTranslation(lang);

  const [displayName, setDisplayName] = useState(data.settings.displayName);
  const [pinInput, setPinInput] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const pendingSyncCount = data.sync_queue.filter((q) => q.status === 'pending').length;

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    updateSettings({ displayName: displayName.trim() });
    setStatusMessage(lang === 'bn' ? 'নাম সংরক্ষণ করা হয়েছে।' : 'Display name updated.');
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    if (pinInput.length < 4 || pinInput.length > 6) {
      setErrorMessage(lang === 'bn' ? '৪ থেকে ৬ সংখ্যার পিন দিন।' : 'Enter a 4 to 6 digit PIN.');
      return;
    }
    const { hash, salt } = await hashPin(pinInput);
    updateSettings({ pinHash: hash, pinSalt: salt });
    setPinInput('');
    setStatusMessage(lang === 'bn' ? 'অ্যাপ লক পিন সেট করা হয়েছে।' : 'App Lock PIN enabled.');
  };

  const handleEnrollBiometric = async () => {
    setErrorMessage('');
    if (!window.PublicKeyCredential) {
      setErrorMessage('WebAuthn biometrics is unavailable in this browser.');
      return;
    }
    try {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const userId = new TextEncoder().encode(data.settings.userId || 'lifeos-local');
      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: 'LifeOS Personal Workspace' },
          user: {
            id: userId,
            name: user?.email || data.settings.displayName,
            displayName: data.settings.displayName,
          },
          pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
          },
          timeout: 30000,
        },
      })) as PublicKeyCredential | null;

      if (cred) {
        const b64 = btoa(String.fromCharCode(...new Uint8Array(cred.rawId)));
        updateSettings({ biometricEnabled: true, webauthnCredentialId: b64 });
        setStatusMessage('Biometric passkey linked for App Lock.');
      }
    } catch {
      setErrorMessage('Biometric enrollment canceled or unsupported on this device.');
    }
  };

  const handleToggleNotifications = async () => {
    if (!data.settings.notificationsEnabled && typeof Notification !== 'undefined') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setErrorMessage('Browser notification permission was denied.');
        return;
      }
    }
    updateSettings({ notificationsEnabled: !data.settings.notificationsEnabled });
  };

  const handleExportJson = async () => {
    const json = await exportFullBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifeos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Backup JSON downloaded.');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage('');
    try {
      const text = await file.text();
      await importBackupJson(text);
      setStatusMessage('Backup restored successfully.');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Invalid backup file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('settings')}</h1>
        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
          {lang === 'bn'
            ? 'ব্যক্তিগত পছন্দ, ক্লাউড সিঙ্ক, নিরাপত্তা ও ব্যাকআপ'
            : 'Personal preferences, Cloud SQL sync, App Lock security & backup'}
        </p>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-600 dark:text-emerald-300">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-500">
          {errorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Account & Cloud Sync */}
        <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Cloud className="h-4 w-4 text-[#7C5CFC]" />
              {lang === 'bn' ? 'ক্লাউড সিঙ্ক ও অ্যাকাউন্ট' : 'Account & Cloud Sync'}
            </h2>
            <span className="font-mono-tabular text-xs text-[#64748B] dark:text-[#94A3B8]">
              {user ? (pendingSyncCount > 0 ? `${pendingSyncCount} ${t('pendingSync')}` : t('synced')) : t('localOnly')}
            </span>
          </div>

          {user ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] p-3">
              <div>
                <p className="text-sm font-semibold">{user.displayName || 'LifeOS User'}</p>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{user.email}</p>
                {lastSyncedAt && (
                  <p className="font-mono-tabular mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Last synced: {new Date(lastSyncedAt).toLocaleTimeString()}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void syncWithCloud()}
                  disabled={!isOnline || syncStatus === 'syncing'}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#7C5CFC] px-3 text-xs font-semibold text-white hover:bg-[#6D4AFF] disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  {t('syncNow')}
                </button>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-3 text-xs font-semibold"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {t('signOut')}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] p-3">
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {lang === 'bn'
                  ? 'সিঙ্গেল-ডিভাইস মোড চালু আছে। ব্যাকআপ সিঙ্ক করতে Google দিয়ে সাইন ইন করুন।'
                  : 'Running in offline-first single-device mode. Sign in to sync with Cloud SQL.'}
              </p>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#7C5CFC] px-4 text-xs font-semibold text-white hover:bg-[#6D4AFF]"
              >
                <LogIn className="h-4 w-4" />
                {t('signInGoogle')}
              </button>
            </div>
          )}

          {syncError && <p className="text-xs text-rose-500">{syncError}</p>}

          <form onSubmit={handleSaveName} className="flex gap-2">
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display name"
              className="flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-4 text-xs font-semibold hover:border-[#7C5CFC]"
            >
              {t('save')}
            </button>
          </form>
        </section>

        {/* Localization & Appearance */}
        <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 space-y-4">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Globe className="h-4 w-4 text-[#7C5CFC]" />
            {lang === 'bn' ? 'ভাষা, থিম ও মুদ্রা' : 'Language, Theme & Regional'}
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-[#64748B] dark:text-[#94A3B8]">Language</label>
              <select
                value={data.settings.language}
                onChange={(e) => updateSettings({ language: e.target.value as Language })}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 text-sm"
              >
                <option value="en">English</option>
                <option value="bn">বাংলা (Bengali)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#64748B] dark:text-[#94A3B8]">Theme</label>
              <select
                value={data.settings.theme}
                onChange={(e) => updateSettings({ theme: e.target.value as ThemeMode })}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 text-sm"
              >
                <option value="dark">Dark Mode</option>
                <option value="light">Light Mode</option>
                <option value="system">System Default</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#64748B] dark:text-[#94A3B8]">Timezone</label>
              <select
                value={data.settings.timezone}
                onChange={(e) => updateSettings({ timezone: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 text-sm"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#64748B] dark:text-[#94A3B8]">Default Currency</label>
              <select
                value={data.settings.defaultCurrency}
                onChange={(e) => updateSettings({ defaultCurrency: e.target.value as CurrencyCode })}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 text-sm"
              >
                <option value="BDT">BDT (৳)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => void handleToggleNotifications()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-3.5 text-xs font-semibold"
            >
              <Bell className="h-4 w-4 text-[#7C5CFC]" />
              Notifications: {data.settings.notificationsEnabled ? 'On' : 'Off'}
            </button>
            <PWAInstallButton label={t('installApp')} />
          </div>
        </section>

        {/* Security & App Lock */}
        <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 space-y-4">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Shield className="h-4 w-4 text-[#7C5CFC]" />
            {lang === 'bn' ? 'অ্যাপ লক ও এআই গোপনীয়তা' : 'App Lock & AI Privacy'}
          </h2>

          <form onSubmit={handleSetPin} className="flex gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder={data.settings.pinHash ? 'Change 4–6 digit PIN' : 'Set 4–6 digit PIN'}
              className="font-mono-tabular flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-[#7C5CFC] px-4 text-xs font-semibold text-white hover:bg-[#6D4AFF]"
            >
              {data.settings.pinHash ? 'Update PIN' : 'Enable Lock'}
            </button>
          </form>

          {data.settings.pinHash && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setLocked(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-3 text-xs font-semibold"
              >
                <Lock className="h-3.5 w-3.5 text-[#7C5CFC]" />
                {t('lockApp')}
              </button>
              <button
                type="button"
                onClick={() => void handleEnrollBiometric()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-3 text-xs font-semibold"
              >
                <Fingerprint className="h-3.5 w-3.5 text-[#7C5CFC]" />
                {data.settings.biometricEnabled ? 'Biometrics Linked' : 'Link Biometrics'}
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ pinHash: null, pinSalt: null, biometricEnabled: false, webauthnCredentialId: null })}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-500/30 px-3 text-xs font-semibold text-rose-500"
              >
                Remove PIN
              </button>
            </div>
          )}

          <div className="space-y-2 border-t border-[#E2E8F0] dark:border-[#243047] pt-3 text-xs">
            <label className="flex items-center justify-between py-1">
              <span>Enable AI Personal Assistant</span>
              <input
                type="checkbox"
                checked={data.settings.aiEnabled}
                onChange={(e) => updateSettings({ aiEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#7C5CFC]"
              />
            </label>
            <label className="flex items-center justify-between py-1">
              <span>Allow AI to inspect Finance summaries</span>
              <input
                type="checkbox"
                checked={data.settings.aiAllowFinance}
                onChange={(e) => updateSettings({ aiAllowFinance: e.target.checked })}
                className="h-4 w-4 accent-[#7C5CFC]"
              />
            </label>
            <label className="flex items-center justify-between py-1">
              <span>Allow AI to inspect Notes</span>
              <input
                type="checkbox"
                checked={data.settings.aiAllowNotes}
                onChange={(e) => updateSettings({ aiAllowNotes: e.target.checked })}
                className="h-4 w-4 accent-[#7C5CFC]"
              />
            </label>
            <button
              type="button"
              onClick={clearAiHistory}
              className="mt-1 text-xs font-semibold text-rose-500 hover:underline"
            >
              Clear AI Conversation History
            </button>
          </div>
        </section>

        {/* Backup, Restore & Reset */}
        <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 space-y-4">
          <h2 className="text-base font-semibold">
            {lang === 'bn' ? 'ব্যাকআপ ও রিস্টোর' : 'Backup, Restore & Data Controls'}
          </h2>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleExportJson()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#7C5CFC] px-4 text-xs font-semibold text-white hover:bg-[#6D4AFF]"
            >
              <Download className="h-4 w-4" />
              Export Full JSON Backup
            </button>

            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-4 text-xs font-semibold hover:border-[#7C5CFC]">
              <Upload className="h-4 w-4 text-[#7C5CFC]" />
              Restore JSON
              <input type="file" accept=".json,application/json" onChange={handleImportJson} className="hidden" />
            </label>
          </div>

          {data.backup_records.length > 0 && (
            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Recent Backups</p>
              {data.backup_records.slice(0, 3).map((b) => (
                <div key={b.id} className="flex items-center justify-between rounded-lg border border-[#E2E8F0] dark:border-[#243047] px-3 py-1.5 font-mono-tabular">
                  <span>{b.createdAt.slice(0, 16).replace('T', ' ')}</span>
                  <span>{(b.sizeBytes / 1024).toFixed(1)} KB</span>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-[#E2E8F0] dark:border-[#243047] pt-3">
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-rose-500/40 px-3.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear All Local Data
              </button>
            ) : (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs">
                <p className="font-semibold text-rose-500">
                  Erase all local tasks, habits, goals, notes, and finance entries?
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await clearAllLocalData();
                      setConfirmClear(false);
                      setStatusMessage('All local workspace data cleared.');
                    }}
                    className="min-h-[36px] rounded-lg bg-rose-500 px-3 font-semibold text-white"
                  >
                    Yes, Clear All
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[36px] rounded-lg border border-[#E2E8F0] dark:border-[#243047] px-3 font-semibold"
                  >
                    {t('cancel')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
