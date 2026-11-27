import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CalendarRange,
  CheckSquare,
  Flame,
  Home,
  LayoutGrid,
  Lock,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Sun,
  Target,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { LifeOSProvider, useLifeOS } from './core/state/LifeOSContext';
import { useTranslation } from './core/i18n/translations';
import { ErrorBoundary } from './core/ui/ErrorBoundary';
import { AppLockScreen } from './core/ui/AppLockScreen';
import { NavTab, TaskPriority } from './core/types/lifeos';
import { HomeDashboard } from './features/home/HomeDashboard';
import { PlannerScreen } from './features/planner/PlannerScreen';
import { TasksScreen } from './features/tasks/TasksScreen';
import { HabitsScreen } from './features/habits/HabitsScreen';
import { GoalsScreen } from './features/goals/GoalsScreen';
import { FinanceScreen } from './features/finance/FinanceScreen';
import { LearningScreen } from './features/learning/LearningScreen';
import { CalendarScreen } from './features/calendar/CalendarScreen';
import { InsightsScreen } from './features/insights/InsightsScreen';
import { AssistantScreen } from './features/assistant/AssistantScreen';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { getLocalDateStr } from './core/utils/dateAndMoney';

const PRIMARY_TABS: Array<{ id: NavTab; key: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', key: 'home', icon: Home },
  { id: 'planner', key: 'planner', icon: CalendarRange },
  { id: 'tasks', key: 'tasks', icon: CheckSquare },
  { id: 'insights', key: 'insights', icon: BarChart3 },
  { id: 'assistant', key: 'assistant', icon: Sparkles },
];

const SECONDARY_TABS: Array<{ id: NavTab; key: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'habits', key: 'habits', icon: Flame },
  { id: 'goals', key: 'goals', icon: Target },
  { id: 'finance', key: 'finance', icon: Wallet },
  { id: 'learning', key: 'learning', icon: BookOpen },
  { id: 'calendar', key: 'calendar', icon: CalendarDays },
  { id: 'settings', key: 'settings', icon: Settings },
];

const LifeOSShell: React.FC = () => {
  const {
    ready,
    data,
    isOnline,
    user,
    syncStatus,
    isLocked,
    setLocked,
    syncWithCloud,
    updateSettings,
    addTask,
  } = useLifeOS();

  const lang = data.settings.language;
  const tz = data.settings.timezone || 'Asia/Dhaka';
  const t = useTranslation(lang);

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [plannerInitialMode, setPlannerInitialMode] = useState<'daily' | 'weekly' | 'monthly' | 'routines'>('daily');
  const [modulesSheetOpen, setModulesSheetOpen] = useState(false);
  const [quickTaskOpen, setQuickTaskOpen] = useState(false);

  // Quick task modal state
  const [qtTitle, setQtTitle] = useState('');
  const [qtCategory, setQtCategory] = useState('Personal');
  const [qtPriority, setQtPriority] = useState<TaskPriority>('medium');
  const [qtDueDate, setQtDueDate] = useState(() => getLocalDateStr(tz));
  const [qtDueTime, setQtDueTime] = useState('');
  const [qtTop3, setQtTop3] = useState(false);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0A0F1E] text-[#F1F5F9]">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#7C5CFC] border-t-transparent" />
          <p className="mt-3 text-sm text-[#94A3B8]">Loading LifeOS...</p>
        </div>
      </div>
    );
  }

  if (isLocked && data.settings.pinHash && data.settings.pinSalt) {
    return (
      <AppLockScreen
        language={lang}
        pinHash={data.settings.pinHash}
        pinSalt={data.settings.pinSalt}
        biometricEnabled={data.settings.biometricEnabled}
        webauthnCredentialId={data.settings.webauthnCredentialId}
        onUnlock={() => setLocked(false)}
      />
    );
  }

  const handleQuickTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qtTitle.trim()) return;
    addTask({
      title: qtTitle.trim(),
      categoryLabel: qtCategory,
      priority: qtPriority,
      dueDate: qtDueDate || getLocalDateStr(tz),
      dueTime: qtDueTime || null,
      isTop3: qtTop3,
    });
    setQtTitle('');
    setQtDueTime('');
    setQtTop3(false);
    setQuickTaskOpen(false);
  };

  const navigate = (tab: NavTab) => {
    if (tab === 'planner') {
      setPlannerInitialMode('daily');
    }
    setActiveTab(tab);
    setModulesSheetOpen(false);
  };

  const toggleTheme = () => {
    updateSettings({ theme: data.settings.theme === 'dark' ? 'light' : 'dark' });
  };

  const toggleLanguage = () => {
    updateSettings({ language: lang === 'en' ? 'bn' : 'en' });
  };

  const activeTitle = t(activeTab);
  const pendingSync = data.sync_queue.filter((q) => q.status === 'pending').length;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] dark:bg-[#0A0F1E] dark:text-[#F1F5F9]">
      {/* Desktop Left Navigation Rail */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] lg:flex">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0] dark:border-[#243047]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7C5CFC] text-sm font-bold text-white">
              L
            </div>
            <div>
              <span className="font-display text-base font-bold tracking-tight">LifeOS</span>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate max-w-[130px]">
                {data.settings.displayName}
              </p>
            </div>
          </div>
          {data.settings.pinHash && (
            <button
              type="button"
              onClick={() => setLocked(true)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#172033]"
              title={t('lockApp')}
              aria-label={t('lockApp')}
            >
              <Lock className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
          <div className="space-y-1">
            {PRIMARY_TABS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#7C5CFC] text-white'
                      : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#172033]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{t(item.key)}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-1 border-t border-[#E2E8F0] dark:border-[#243047] pt-3">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              {t('moreModules')}
            </p>
            {SECONDARY_TABS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#7C5CFC] text-white'
                      : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#172033]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{t(item.key)}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="border-t border-[#E2E8F0] dark:border-[#243047] p-3 space-y-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-[#243047] text-xs font-semibold hover:bg-[#F1F5F9] dark:hover:bg-[#172033]"
            >
              {data.settings.theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {data.settings.theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              className="flex min-h-[38px] flex-1 items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-[#243047] text-xs font-semibold hover:bg-[#F1F5F9] dark:hover:bg-[#172033]"
            >
              {lang === 'en' ? 'বাংলা' : 'EN'}
            </button>
          </div>

          {user && (
            <button
              type="button"
              onClick={() => void syncWithCloud()}
              disabled={!isOnline || syncStatus === 'syncing'}
              className="flex min-h-[36px] w-full items-center justify-between rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-3 text-[11px] text-[#64748B] dark:text-[#94A3B8] hover:border-[#7C5CFC]"
            >
              <span>{pendingSync > 0 ? `${pendingSync} ${t('pendingSync')}` : t('synced')}</span>
              <RefreshCw className={`h-3 w-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Compact Sticky Top App Bar (<= 52px) */}
      <header className="sticky top-0 z-20 flex h-[52px] items-center justify-between border-b border-[#E2E8F0] dark:border-[#243047] bg-white/95 dark:bg-[#111827]/95 px-4 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#7C5CFC] text-xs font-bold text-white">
            L
          </div>
          <span className="font-display text-sm font-bold">{activeTitle}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setQuickTaskOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#7C5CFC] hover:bg-[#7C5CFC]/10"
            aria-label={t('newTask')}
          >
            <Plus className="h-5 w-5" />
          </button>
          {data.settings.pinHash && (
            <button
              type="button"
              onClick={() => setLocked(true)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] dark:text-[#94A3B8]"
              aria-label={t('lockApp')}
            >
              <Lock className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setModulesSheetOpen(true)}
            className="flex h-9 items-center gap-1 rounded-lg border border-[#E2E8F0] dark:border-[#243047] px-2.5 text-xs font-semibold"
            aria-label={t('moreModules')}
          >
            <LayoutGrid className="h-4 w-4 text-[#7C5CFC]" />
            <span>{t('moreModules')}</span>
          </button>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="lg:pl-60">
        <div className="mx-auto max-w-6xl px-4 py-5 pb-24 lg:px-8 lg:py-7 lg:pb-10">
          {!isOnline && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-600 dark:text-amber-300">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>{t('offlineBanner')}</span>
            </div>
          )}

          {activeTab === 'home' && (
            <HomeDashboard
              onNavigate={navigate}
              onOpenQuickTask={() => setQuickTaskOpen(true)}
              onOpenPlannerRoutines={() => {
                setPlannerInitialMode('routines');
                setActiveTab('planner');
              }}
            />
          )}
          {activeTab === 'planner' && <PlannerScreen key={plannerInitialMode} initialMode={plannerInitialMode} />}
          {activeTab === 'tasks' && <TasksScreen />}
          {activeTab === 'insights' && <InsightsScreen onNavigate={navigate} />}
          {activeTab === 'assistant' && <AssistantScreen />}
          {activeTab === 'habits' && <HabitsScreen />}
          {activeTab === 'goals' && <GoalsScreen />}
          {activeTab === 'finance' && <FinanceScreen />}
          {activeTab === 'learning' && <LearningScreen />}
          {activeTab === 'calendar' && <CalendarScreen />}
          {activeTab === 'settings' && <SettingsScreen />}
        </div>
      </main>

      {/* Mobile Fixed 5-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Primary Navigation"
        className="pb-safe fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-[#E2E8F0] dark:border-[#243047] bg-white/95 dark:bg-[#111827]/95 backdrop-blur lg:hidden"
      >
        {PRIMARY_TABS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                isActive
                  ? 'text-[#7C5CFC]'
                  : 'text-[#64748B] dark:text-[#94A3B8]'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate max-w-[64px]">{t(item.key)}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile All Modules Sheet */}
      {modulesSheetOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 backdrop-blur-xs lg:hidden">
          <div className="w-full max-w-lg rounded-t-3xl border-t border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 pb-8">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold">{t('moreModules')}</h2>
              <button
                type="button"
                onClick={() => setModulesSheetOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-[#243047]"
                aria-label={t('close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {SECONDARY_TABS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`flex min-h-[50px] items-center gap-3 rounded-xl border px-4 text-sm font-semibold ${
                      isActive
                        ? 'border-[#7C5CFC] bg-[#7C5CFC]/15 text-[#7C5CFC]'
                        : 'border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E]'
                    }`}
                  >
                    <Icon className="h-4 w-4 text-[#7C5CFC]" />
                    <span>{t(item.key)}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] text-xs font-semibold"
              >
                {data.settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                {data.settings.theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              </button>
              <button
                type="button"
                onClick={toggleLanguage}
                className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-[#243047] text-xs font-semibold"
              >
                {lang === 'en' ? 'Switch to বাংলা' : 'Switch to English'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Capture Task Modal */}
      {quickTaskOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{t('newTask')}</h2>
              <button
                type="button"
                onClick={() => setQuickTaskOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B]"
                aria-label={t('close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleQuickTaskSubmit} className="mt-4 space-y-3">
              <input
                type="text"
                value={qtTitle}
                onChange={(e) => setQtTitle(e.target.value)}
                placeholder={lang === 'bn' ? 'কাজের শিরোনাম লিখুন...' : 'Task title...'}
                autoFocus
                className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3.5 py-2.5 text-sm focus:border-[#7C5CFC] focus:outline-none"
              />

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={qtCategory}
                  onChange={(e) => setQtCategory(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 text-xs"
                >
                  <option value="Personal">Personal</option>
                  <option value="Career">Career</option>
                  <option value="Learning">Learning</option>
                  <option value="Health">Health</option>
                  <option value="Finance">Finance</option>
                </select>
                <select
                  value={qtPriority}
                  onChange={(e) => setQtPriority(e.target.value as TaskPriority)}
                  className="min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 text-xs"
                >
                  <option value="high">High Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="low">Low Priority</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={qtDueDate}
                  onChange={(e) => setQtDueDate(e.target.value)}
                  className="font-mono-tabular min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 text-xs"
                />
                <input
                  type="time"
                  value={qtDueTime}
                  onChange={(e) => setQtDueTime(e.target.value)}
                  className="font-mono-tabular min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                <input
                  type="checkbox"
                  checked={qtTop3}
                  onChange={(e) => setQtTop3(e.target.checked)}
                  className="h-4 w-4 accent-[#7C5CFC]"
                />
                {t('topPriorities')}
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickTaskOpen(false)}
                  className="min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-4 text-xs font-semibold"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-[#7C5CFC] px-5 text-xs font-semibold text-white hover:bg-[#6D4AFF]"
                >
                  {t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <LifeOSProvider>
        <LifeOSShell />
      </LifeOSProvider>
    </ErrorBoundary>
  );
}
