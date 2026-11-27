import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Flame,
  RefreshCw,
  Settings,
  Sparkles,
  Target,
  Wallet,
} from 'lucide-react';
import { useLifeOS } from '../../core/state/LifeOSContext';
import { useTranslation } from '../../core/i18n/translations';
import { addDays, computeHabitStats, formatMoney, getLocalDateStr } from '../../core/utils/dateAndMoney';
import { NavTab } from '../../core/types/lifeos';

interface InsightsScreenProps {
  onNavigate: (tab: NavTab) => void;
}

export const InsightsScreen: React.FC<InsightsScreenProps> = ({ onNavigate }) => {
  const { data, isOnline, getAuthHeaders, buildAiContext } = useLifeOS();
  const lang = data.settings.language;
  const tz = data.settings.timezone || 'Asia/Dhaka';
  const t = useTranslation(lang);
  const todayDate = getLocalDateStr(tz);

  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [aiReport, setAiReport] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const windowStart = useMemo(() => {
    if (period === 'daily') return todayDate;
    if (period === 'weekly') return addDays(todayDate, -6);
    return addDays(todayDate, -29);
  }, [period, todayDate]);

  const activeTasks = useMemo(() => data.tasks.filter((tk) => !tk.deletedAt), [data.tasks]);
  const completedInPeriod = useMemo(
    () =>
      activeTasks.filter((tk) => {
        if (tk.status !== 'done') return false;
        const stamp = (tk.completedAt || tk.updatedAt).slice(0, 10);
        return stamp >= windowStart && stamp <= todayDate;
      }),
    [activeTasks, windowStart, todayDate]
  );
  const overdueTasks = useMemo(
    () => activeTasks.filter((tk) => tk.status !== 'done' && tk.dueDate && tk.dueDate < todayDate),
    [activeTasks, todayDate]
  );

  // Learning & Focus minutes in period
  const sessionsInPeriod = useMemo(
    () =>
      data.learning_sessions.filter((s) => {
        if (s.deletedAt) return false;
        const d = s.startedAt.slice(0, 10);
        return d >= windowStart && d <= todayDate;
      }),
    [data.learning_sessions, windowStart, todayDate]
  );
  const focusMinutes = useMemo(
    () => sessionsInPeriod.filter((s) => s.sessionType === 'focus').reduce((acc, s) => acc + s.durationMinutes, 0),
    [sessionsInPeriod]
  );
  const learningMinutes = useMemo(
    () => sessionsInPeriod.filter((s) => s.sessionType !== 'focus').reduce((acc, s) => acc + s.durationMinutes, 0),
    [sessionsInPeriod]
  );

  // Habit adherence
  const activeHabits = useMemo(() => data.habits.filter((h) => !h.deletedAt), [data.habits]);
  const habitStats = useMemo(
    () => activeHabits.map((h) => ({ habit: h, stats: computeHabitStats(h, data.habit_logs, todayDate) })),
    [activeHabits, data.habit_logs, todayDate]
  );
  const avgHabitPct = habitStats.length
    ? Math.round(habitStats.reduce((s, x) => s + x.stats.adherencePct, 0) / habitStats.length)
    : 0;

  // Routine completion today
  const activeRoutineItems = useMemo(() => data.routine_items.filter((i) => !i.deletedAt), [data.routine_items]);
  const routineDoneToday = activeRoutineItems.filter((i) => i.lastCompletedDate === todayDate).length;

  // Goals average
  const activeGoals = useMemo(() => data.goals.filter((g) => !g.deletedAt && g.status !== 'paused'), [data.goals]);
  const avgGoalPct = activeGoals.length
    ? Math.round(activeGoals.reduce((s, g) => s + g.progressPct, 0) / activeGoals.length)
    : 0;

  // Task Category Distribution
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { label: string; count: number; minutes: number }>();
    for (const tk of activeTasks) {
      const key = tk.categoryLabel || 'Personal';
      const prev = map.get(key) || { label: key, count: 0, minutes: 0 };
      prev.count += 1;
      prev.minutes += tk.actualMinutes || tk.estimatedMinutes || 0;
      map.set(key, prev);
    }
    const arr = Array.from(map.values()).sort((a, b) => b.count - a.count);
    const max = arr[0]?.count || 1;
    return { arr, max };
  }, [activeTasks]);

  // Financial Summary in period
  const financePeriod = useMemo(() => {
    const txs = data.transactions.filter(
      (tx) => !tx.deletedAt && tx.occurredDate >= windowStart && tx.occurredDate <= todayDate
    );
    const sum = (kind: 'income' | 'expense', cur: 'BDT' | 'USD') =>
      txs.filter((x) => x.kind === kind && x.currency === cur).reduce((a, b) => a + b.amountMinor, 0);
    return {
      incBDT: sum('income', 'BDT'),
      expBDT: sum('expense', 'BDT'),
      incUSD: sum('income', 'USD'),
      expUSD: sum('expense', 'USD'),
    };
  }, [data.transactions, windowStart, todayDate]);

  // 7-day completed tasks + study minutes series
  const dailyTrend = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => addDays(todayDate, i - 6));
    return days.map((d) => {
      const doneCount = activeTasks.filter(
        (tk) => tk.status === 'done' && (tk.completedAt || tk.updatedAt).slice(0, 10) === d
      ).length;
      const mins = data.learning_sessions
        .filter((s) => !s.deletedAt && s.startedAt.slice(0, 10) === d)
        .reduce((a, b) => a + b.durationMinutes, 0);
      return { date: d, doneCount, mins };
    });
  }, [activeTasks, data.learning_sessions, todayDate]);

  const maxTrendTasks = Math.max(1, ...dailyTrend.map((d) => d.doneCount));

  const runAiAnalysis = async () => {
    if (!isOnline) {
      setAiError(lang === 'bn' ? 'অফলাইনে এআই বিশ্লেষণ সম্ভব নয়।' : 'AI analysis requires an internet connection.');
      return;
    }
    setAiLoading(true);
    setAiError('');
    try {
      const headers = { 'Content-Type': 'application/json', ...(await getAuthHeaders()) };
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message:
            lang === 'bn'
              ? `${period} সময়ের জন্য আমার প্রকৃত কাজ, অভ্যাস, লক্ষ্য ও শেখার সময় বিশ্লেষণ করে ৩টি নির্দিষ্ট পরামর্শ দাও।`
              : `Analyze my ${period} productivity based strictly on my tracked data (tasks, habits, goals, learning/focus hours) and give 3 concrete recommendations.`,
          history: [],
          context: buildAiContext(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Analysis failed');
      setAiReport(json.reply || '');
    } catch (err: any) {
      setAiError(err?.message || 'Unable to generate AI analysis.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Quick Module Switcher (ensures 1-tap access to secondary LifeOS modules on mobile & desktop) */}
      <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-4">
        <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
          {t('moreModules')}
        </p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {(
            [
              { id: 'habits', label: t('habits'), icon: Flame },
              { id: 'goals', label: t('goals'), icon: Target },
              { id: 'finance', label: t('finance'), icon: Wallet },
              { id: 'learning', label: t('learning'), icon: BookOpen },
              { id: 'calendar', label: t('calendar'), icon: CalendarDays },
              { id: 'settings', label: t('settings'), icon: Settings },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-xs font-semibold hover:border-[#7C5CFC]"
              >
                <Icon className="h-4 w-4 text-[#7C5CFC]" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Header + Period Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('insights')}</h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            {t('trackedData')} · {windowStart} → {todayDate}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-1">
          {(['daily', 'weekly', 'monthly'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                period === p
                  ? 'bg-[#7C5CFC] text-white'
                  : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
              }`}
            >
              {t(p)}
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-4">
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">Tasks Completed</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold">{completedInPeriod.length}</p>
          <p className="mt-1 text-xs text-rose-500 font-mono-tabular">{overdueTasks.length} overdue</p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-4">
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">Focus + Learning</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold">
            {((focusMinutes + learningMinutes) / 60).toFixed(1)}h
          </p>
          <p className="font-mono-tabular mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
            {focusMinutes}m focus · {learningMinutes}m study
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-4">
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">Habit Consistency</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold">{avgHabitPct}%</p>
          <p className="font-mono-tabular mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
            Routine today: {routineDoneToday}/{activeRoutineItems.length}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-4">
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">Goal Progress</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold">{avgGoalPct}%</p>
          <p className="font-mono-tabular mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
            {activeGoals.length} active goals
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 7-Day Trend Bar Chart */}
        <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <BarChart3 className="h-4 w-4 text-[#7C5CFC]" />
              {lang === 'bn' ? 'গত ৭ দিনের কাজের ধারা' : '7-Day Execution Trend'}
            </h2>
            <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('trackedData')}</span>
          </div>
          <div className="grid grid-cols-7 items-end gap-3 h-40 pt-4">
            {dailyTrend.map((d) => {
              const heightPct = Math.max(8, Math.round((d.doneCount / maxTrendTasks) * 100));
              return (
                <div key={d.date} className="flex h-full flex-col items-center justify-end gap-1.5">
                  <span className="font-mono-tabular text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {d.doneCount}
                  </span>
                  <div
                    className="w-full max-w-[34px] rounded-t-lg bg-[#7C5CFC]"
                    style={{ height: `${heightPct}%` }}
                    title={`${d.date}: ${d.doneCount} tasks, ${d.mins}m study`}
                  />
                  <span className="font-mono-tabular text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                    {d.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Category Time Distribution */}
        <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 lg:col-span-5">
          <h2 className="mb-4 text-base font-semibold">
            {lang === 'bn' ? 'বিভাগ অনুযায়ী কাজের বণ্টন' : 'Category Distribution'}
          </h2>
          <div className="space-y-3">
            {categoryBreakdown.arr.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('noDataYet')}</p>
            ) : (
              categoryBreakdown.arr.slice(0, 6).map((cat) => (
                <div key={cat.label}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium">{cat.label}</span>
                    <span className="font-mono-tabular text-[#64748B] dark:text-[#94A3B8]">
                      {cat.count} tasks · {Math.round(cat.minutes / 60)}h
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#243047]">
                    <div
                      className="h-full rounded-full bg-[#7C5CFC]"
                      style={{ width: `${Math.round((cat.count / categoryBreakdown.max) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Financial Snapshot & AI Analysis */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Wallet className="h-4 w-4 text-[#7C5CFC]" />
            {t('financialSummary')} ({t(period)})
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] p-3">
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">BDT {t('income')} / {t('expense')}</p>
              <p className="font-mono-tabular mt-1 text-sm font-semibold text-emerald-500">
                +{formatMoney(financePeriod.incBDT, 'BDT', lang)}
              </p>
              <p className="font-mono-tabular text-sm font-semibold text-rose-500">
                -{formatMoney(financePeriod.expBDT, 'BDT', lang)}
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] p-3">
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">USD {t('income')} / {t('expense')}</p>
              <p className="font-mono-tabular mt-1 text-sm font-semibold text-emerald-500">
                +{formatMoney(financePeriod.incUSD, 'USD', lang)}
              </p>
              <p className="font-mono-tabular text-sm font-semibold text-rose-500">
                -{formatMoney(financePeriod.expUSD, 'USD', lang)}
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <Sparkles className="h-4 w-4 text-[#7C5CFC]" />
                {t('aiEstimate')}
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Grounded strictly in your tracked metrics above
              </p>
            </div>
            <button
              type="button"
              onClick={runAiAnalysis}
              disabled={aiLoading}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#7C5CFC] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#6D4AFF] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${aiLoading ? 'animate-spin' : ''}`} />
              {lang === 'bn' ? 'বিশ্লেষণ করুন' : 'Analyze'}
            </button>
          </div>
          {aiError && <p className="mt-3 text-xs text-rose-500">{aiError}</p>}
          {aiReport ? (
            <div className="mt-3 whitespace-pre-wrap rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] p-3 text-sm leading-relaxed">
              {aiReport}
            </div>
          ) : (
            <p className="mt-4 flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
              <CheckCircle2 className="h-4 w-4 text-[#7C5CFC]" />
              {lang === 'bn'
                ? 'আপনার প্রকৃত তথ্যের ওপর ভিত্তি করে এআই বিশ্লেষণ দেখতে "বিশ্লেষণ করুন" চাপুন।'
                : 'Tap Analyze to generate grounded recommendations from your real tracked data.'}
            </p>
          )}
        </section>
      </div>
    </div>
  );
};
