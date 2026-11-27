import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  CheckCircle2,
  Circle,
  Clock,
  Eye,
  EyeOff,
  Flame,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Target,
  Wallet,
} from 'lucide-react';
import { useLifeOS } from '../../core/state/LifeOSContext';
import { useTranslation } from '../../core/i18n/translations';
import {
  computeHabitStats,
  formatMoney,
  getGreetingKey,
  getLocalDateStr,
  getMonthKey,
  getTimeInZone,
} from '../../core/utils/dateAndMoney';
import { CurrencyCode, NavTab } from '../../core/types/lifeos';
import { RoutineTimelineCard } from '../planner/RoutineTimelineCard';

interface HomeDashboardProps {
  onNavigate: (tab: NavTab) => void;
  onOpenQuickTask: () => void;
  onOpenPlannerRoutines?: () => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  onNavigate,
  onOpenQuickTask,
  onOpenPlannerRoutines,
}) => {
  const {
    data,
    isOnline,
    getAuthHeaders,
    updateSettings,
    updateTask,
    toggleHabitLog,
    addLearningSession,
    addTransaction,
    addNote,
    buildAiContext,
  } = useLifeOS();

  const lang = data.settings.language;
  const tz = data.settings.timezone || 'Asia/Dhaka';
  const t = useTranslation(lang);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const { hour, formattedTime, formattedDate } = getTimeInZone(tz, now);
  const todayDate = getLocalDateStr(tz, now);
  const monthKey = getMonthKey(todayDate);
  const greeting = t(getGreetingKey(hour));

  // Focus timer widget state
  const [focusMins, setFocusMins] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [focusTopic, setFocusTopic] = useState('Deep Work');

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          addLearningSession({
            topic: focusTopic || 'Focus Session',
            durationMinutes: focusMins,
            sessionType: 'focus',
          });
          return focusMins * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, focusMins, focusTopic, addLearningSession]);

  // AI Daily Briefing state
  const [briefing, setBriefing] = useState<string>('');
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);

  const fetchBriefing = async () => {
    if (!isOnline) {
      setBriefingError(lang === 'bn' ? 'অফলাইনে এআই ব্রিফিং পাওয়া যাবে না।' : 'AI briefing requires an internet connection.');
      return;
    }
    setBriefingLoading(true);
    setBriefingError(null);
    try {
      const headers = { 'Content-Type': 'application/json', ...(await getAuthHeaders()) };
      const res = await fetch('/api/ai/briefing', {
        method: 'POST',
        headers,
        body: JSON.stringify({ context: buildAiContext() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Briefing failed');
      setBriefing(json.briefing || '');
    } catch (err: any) {
      setBriefingError(err?.message || 'Unable to load AI briefing.');
    } finally {
      setBriefingLoading(false);
    }
  };

  // Widget Customizer modal
  const [customizing, setCustomizing] = useState(false);

  // Quick Modals (Expense & Note)
  const [quickModal, setQuickModal] = useState<'expense' | 'note' | null>(null);
  const [expAmount, setExpAmount] = useState('');
  const [expCat, setExpCat] = useState('Food & Dining');
  const [expCurr, setExpCurr] = useState<CurrencyCode>(data.settings.defaultCurrency);
  const [expNote, setExpNote] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');

  // Aggregated real metrics
  const activeTasks = useMemo(() => data.tasks.filter((tk) => !tk.deletedAt), [data.tasks]);
  const todaysTasks = useMemo(
    () => activeTasks.filter((tk) => tk.dueDate === todayDate || (tk.status !== 'done' && tk.isTop3)),
    [activeTasks, todayDate]
  );
  const top3Tasks = useMemo(
    () => activeTasks.filter((tk) => tk.isTop3 && tk.status !== 'done').slice(0, 3),
    [activeTasks]
  );
  const completedTodayCount = activeTasks.filter((tk) => tk.dueDate === todayDate && tk.status === 'done').length;

  const activeHabits = useMemo(() => data.habits.filter((h) => !h.deletedAt), [data.habits]);
  const habitStats = useMemo(
    () => activeHabits.map((h) => ({ habit: h, stats: computeHabitStats(h, data.habit_logs, todayDate) })),
    [activeHabits, data.habit_logs, todayDate]
  );
  const habitsDoneToday = habitStats.filter((x) => x.stats.completedToday).length;

  const totalUnits = todaysTasks.length + activeHabits.length;
  const doneUnits = completedTodayCount + habitsDoneToday;
  const dailyPct = totalUnits > 0 ? Math.round((doneUnits / totalUnits) * 100) : 0;

  const todaysEvents = useMemo(
    () =>
      data.calendar_events
        .filter((e) => !e.deletedAt && e.eventDate === todayDate)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [data.calendar_events, todayDate]
  );

  const activeGoals = useMemo(() => data.goals.filter((g) => !g.deletedAt && g.status === 'active'), [data.goals]);

  const dailyFocusMins = useMemo(
    () =>
      data.learning_sessions
        .filter((s) => !s.deletedAt && s.startedAt.slice(0, 10) === todayDate)
        .reduce((sum, s) => sum + s.durationMinutes, 0),
    [data.learning_sessions, todayDate]
  );

  const monthFinance = useMemo(() => {
    const curr = data.settings.defaultCurrency;
    const tx = data.transactions.filter((x) => !x.deletedAt && x.occurredDate.startsWith(monthKey) && x.currency === curr);
    const inc = tx.filter((x) => x.kind === 'income').reduce((s, x) => s + x.amountMinor, 0);
    const exp = tx.filter((x) => x.kind === 'expense').reduce((s, x) => s + x.amountMinor, 0);
    return { curr, inc, exp, net: inc - exp };
  }, [data.transactions, monthKey, data.settings.defaultCurrency]);

  const upcomingReminders = useMemo(
    () => data.reminders.filter((r) => !r.deletedAt && r.status === 'scheduled').slice(0, 4),
    [data.reminders]
  );

  const widgetOrder = data.settings.dashboardConfig?.order || [
    'briefing',
    'routine',
    'priorities',
    'tasks',
    'schedule',
    'habits',
    'goals',
    'finance',
    'focus',
    'reminders',
  ];
  const hiddenSet = new Set(data.settings.dashboardConfig?.hidden || []);

  const moveWidget = (id: string, dir: -1 | 1) => {
    const idx = widgetOrder.indexOf(id);
    if (idx < 0) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= widgetOrder.length) return;
    const nextOrder = [...widgetOrder];
    const [item] = nextOrder.splice(idx, 1);
    nextOrder.splice(nextIdx, 0, item);
    updateSettings({ dashboardConfig: { order: nextOrder, hidden: Array.from(hiddenSet) } });
  };

  const toggleWidgetVisibility = (id: string) => {
    const next = new Set(hiddenSet);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    updateSettings({ dashboardConfig: { order: widgetOrder, hidden: Array.from(next) } });
  };

  const widgetLabels: Record<string, string> = {
    briefing: t('aiDailyBriefing'),
    routine: t('dailyRoutine'),
    priorities: t('topPriorities'),
    tasks: t('todaysTasks'),
    schedule: t('upcomingSchedule'),
    habits: t('habitOverview'),
    goals: t('goalProgress'),
    finance: t('financialSummary'),
    focus: t('dailyFocusTime'),
    reminders: t('upcomingReminders'),
  };

  const formatClock = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const renderWidget = (id: string) => {
    if (hiddenSet.has(id)) return null;
    switch (id) {
      case 'briefing':
        return (
          <section key="briefing" className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-[#7C5CFC]" />
                <h2 className="text-base font-semibold">{t('aiDailyBriefing')}</h2>
                <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">· {t('aiEstimate')}</span>
              </div>
              <button
                type="button"
                onClick={fetchBriefing}
                disabled={briefingLoading || !data.settings.aiEnabled}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#172033] px-3 py-1.5 text-xs font-medium hover:border-[#7C5CFC] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${briefingLoading ? 'animate-spin' : ''}`} />
                <span>{t('generateBriefing')}</span>
              </button>
            </div>
            <div className="mt-3 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
              {briefingError && <p className="text-rose-500 dark:text-rose-400">{briefingError}</p>}
              {!briefingError && briefing && <div className="whitespace-pre-line">{briefing}</div>}
              {!briefingError && !briefing && (
                <p className="text-[#64748B] dark:text-[#94A3B8]">
                  {lang === 'bn'
                    ? 'আপনার আজকের কাজ, অভ্যাস ও সময়সূচি বিশ্লেষণ করে ব্রিফিং পেতে "ব্রিফিং রিফ্রেশ" চাপুন।'
                    : 'Click Refresh Briefing to synthesize your active tasks, habits, and schedule into a concise daily plan.'}
                </p>
              )}
            </div>
          </section>
        );

      case 'routine':
        return (
          <div key="routine" className="lg:col-span-2">
            <RoutineTimelineCard
              targetDate={todayDate}
              compactHome
              onOpenPlannerRoutines={() => (onOpenPlannerRoutines ? onOpenPlannerRoutines() : onNavigate('planner'))}
            />
          </div>
        );

      case 'priorities':
        return (
          <section key="priorities" className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">{t('topPriorities')}</h2>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs font-medium text-[#7C5CFC] hover:underline whitespace-nowrap shrink-0"
              >
                {t('tasks')}
              </button>
            </div>
            {top3Tasks.length === 0 ? (
              <p className="mt-3 text-sm text-[#64748B] dark:text-[#94A3B8]">
                {lang === 'bn' ? 'শীর্ষ ৩টি কাজ পিন করা হয়নি।' : 'Pin up to 3 high-impact tasks from Tasks to lock your daily focus.'}
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#E2E8F0] dark:divide-[#243047]">
                {top3Tasks.map((tk) => (
                  <li key={tk.id} className="flex items-center gap-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => updateTask(tk.id, { status: 'done' })}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#7C5CFC] hover:bg-[#7C5CFC]/10"
                      aria-label={`Complete ${tk.title}`}
                    >
                      <Circle className="h-5 w-5" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{tk.title}</p>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {tk.categoryLabel} · {tk.estimatedMinutes}m
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );

      case 'tasks':
        return (
          <section key="tasks" className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">{t('todaysTasks')}</h2>
              <span className="font-mono-tabular text-xs text-[#64748B] dark:text-[#94A3B8]">
                {completedTodayCount}/{todaysTasks.length}
              </span>
            </div>
            {todaysTasks.length === 0 ? (
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">{t('noDataYet')}</p>
                <button
                  type="button"
                  onClick={onOpenQuickTask}
                  className="min-h-[40px] rounded-lg bg-[#7C5CFC] px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0"
                >
                  {t('newTask')}
                </button>
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-[#E2E8F0] dark:divide-[#243047]">
                {todaysTasks.slice(0, 5).map((tk) => {
                  const done = tk.status === 'done';
                  return (
                    <li key={tk.id} className="flex items-center gap-3 py-2">
                      <button
                        type="button"
                        onClick={() => updateTask(tk.id, { status: done ? 'todo' : 'done' })}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#7C5CFC]"
                        aria-label={`Toggle ${tk.title}`}
                      >
                        {done ? <CheckCircle2 className="h-5 w-5 text-emerald-500" /> : <Circle className="h-5 w-5" />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className={`truncate text-sm ${done ? 'line-through text-[#64748B]' : 'font-medium'}`}>{tk.title}</p>
                        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {tk.priority} · {tk.categoryLabel}
                          {tk.dueTime ? ` · ${tk.dueTime}` : ''}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );

      case 'schedule':
        return (
          <section key="schedule" className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">{t('upcomingSchedule')}</h2>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="text-xs font-medium text-[#7C5CFC] hover:underline whitespace-nowrap shrink-0"
              >
                {t('planner')}
              </button>
            </div>
            {todaysEvents.length === 0 ? (
              <p className="mt-3 text-sm text-[#64748B] dark:text-[#94A3B8]">
                {lang === 'bn' ? 'আজ কোনো সময়ব্লক নির্ধারিত নেই।' : 'No time blocks scheduled for today yet.'}
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#E2E8F0] dark:divide-[#243047]">
                {todaysEvents.slice(0, 5).map((ev) => (
                  <li key={ev.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{ev.title}</p>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{ev.isBreak ? 'Break / Rest' : 'Time Block'}</p>
                    </div>
                    <span className="font-mono-tabular text-xs text-[#94A3B8] whitespace-nowrap shrink-0">
                      {ev.startTime} – {ev.endTime}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );

      case 'habits':
        return (
          <section key="habits" className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">{t('habitOverview')}</h2>
              <button
                type="button"
                onClick={() => onNavigate('habits')}
                className="text-xs font-medium text-[#7C5CFC] hover:underline whitespace-nowrap shrink-0"
              >
                {habitsDoneToday}/{activeHabits.length}
              </button>
            </div>
            {habitStats.length === 0 ? (
              <p className="mt-3 text-sm text-[#64748B] dark:text-[#94A3B8]">
                {lang === 'bn' ? 'কোনো অভ্যাস যোগ করা হয়নি।' : 'Add daily habits in Habits to track streaks.'}
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#E2E8F0] dark:divide-[#243047]">
                {habitStats.slice(0, 4).map(({ habit, stats }) => (
                  <li key={habit.id} className="flex items-center justify-between gap-3 py-2">
                    <button
                      type="button"
                      onClick={() => toggleHabitLog(habit.id, todayDate)}
                      className="flex min-h-[44px] flex-1 items-center gap-3 text-left"
                    >
                      {stats.completedToday ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                      ) : (
                        <Circle className="h-5 w-5 shrink-0 text-[#64748B]" />
                      )}
                      <span className="truncate text-sm font-medium">{habit.title}</span>
                    </button>
                    <span className="font-mono-tabular inline-flex items-center gap-1 text-xs text-[#94A3B8] shrink-0">
                      <Flame className="h-3.5 w-3.5 text-amber-400" />
                      {stats.currentStreak}d
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );

      case 'goals':
        return (
          <section key="goals" className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">{t('goalProgress')}</h2>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="text-xs font-medium text-[#7C5CFC] hover:underline whitespace-nowrap shrink-0"
              >
                {t('goals')}
              </button>
            </div>
            {activeGoals.length === 0 ? (
              <p className="mt-3 text-sm text-[#64748B] dark:text-[#94A3B8]">
                {lang === 'bn' ? 'সক্রিয় কোনো লক্ষ্য নেই।' : 'Set a short-term or long-term goal to track milestones.'}
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {activeGoals.slice(0, 3).map((g) => (
                  <div key={g.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="truncate font-medium">{g.title}</span>
                      <span className="font-mono-tabular text-xs text-[#94A3B8]">{g.progressPct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#172033]">
                      <div className="h-full rounded-full bg-[#7C5CFC]" style={{ width: `${g.progressPct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        );

      case 'focus':
        return (
          <section key="focus" className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">{t('dailyFocusTime')}</h2>
              <span className="font-mono-tabular text-xs text-[#64748B] dark:text-[#94A3B8]">
                {dailyFocusMins}m logged today
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between gap-4">
              <div>
                <div className="font-mono-tabular text-3xl font-semibold tracking-tight">{formatClock(secondsLeft)}</div>
                <input
                  type="text"
                  value={focusTopic}
                  onChange={(e) => setFocusTopic(e.target.value)}
                  placeholder="Session topic"
                  className="mt-2 w-full rounded-lg border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-2.5 py-1.5 text-xs focus:border-[#7C5CFC] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#7C5CFC] text-white hover:bg-[#6D4AFF]"
                  aria-label={timerRunning ? 'Pause timer' : 'Start timer'}
                >
                  {timerRunning ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setSecondsLeft(focusMins * 60);
                  }}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#172033]"
                  aria-label="Reset timer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              {[15, 25, 50].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setFocusMins(m);
                    setSecondsLeft(m * 60);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                    focusMins === m
                      ? 'bg-[#7C5CFC]/15 text-[#7C5CFC] dark:text-[#9F85FF]'
                      : 'text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#172033]'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </section>
        );

      case 'finance':
        return (
          <section key="finance" className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">{t('financialSummary')}</h2>
              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="text-xs font-medium text-[#7C5CFC] hover:underline whitespace-nowrap shrink-0"
              >
                {t('finance')}
              </button>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3">
              <div>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('income')}</p>
                <p className="font-mono-tabular mt-1 text-base font-semibold text-emerald-500">
                  {formatMoney(monthFinance.inc, monthFinance.curr, lang)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('expense')}</p>
                <p className="font-mono-tabular mt-1 text-base font-semibold text-rose-500">
                  {formatMoney(monthFinance.exp, monthFinance.curr, lang)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('balance')}</p>
                <p className="font-mono-tabular mt-1 text-base font-semibold">
                  {formatMoney(monthFinance.net, monthFinance.curr, lang)}
                </p>
              </div>
            </div>
          </section>
        );

      case 'reminders':
        return (
          <section key="reminders" className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">{t('upcomingReminders')}</h2>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-medium text-[#7C5CFC] hover:underline whitespace-nowrap shrink-0"
              >
                {t('calendar')}
              </button>
            </div>
            {upcomingReminders.length === 0 ? (
              <p className="mt-3 text-sm text-[#64748B] dark:text-[#94A3B8]">
                {lang === 'bn' ? 'আসন্ন কোনো রিমাইন্ডার নেই।' : 'No scheduled reminders.'}
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#E2E8F0] dark:divide-[#243047]">
                {upcomingReminders.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Bell className="h-4 w-4 shrink-0 text-[#7C5CFC]" />
                      <span className="truncate text-sm">{r.title}</span>
                    </div>
                    <span className="font-mono-tabular text-xs text-[#94A3B8] shrink-0">
                      {r.triggerAt.replace('T', ' ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Summary Row */}
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
              {formattedDate} · {tz}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              {greeting}, {data.settings.displayName}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-[#475569] dark:text-[#CBD5E1]">
              <span className="font-mono-tabular inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-[#7C5CFC]" />
                {formattedTime}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {completedTodayCount}/{todaysTasks.length} {t('tasks')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {habitsDoneToday}/{activeHabits.length} {t('habits')}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {/* Daily Progress Ring */}
            <div className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#172033] px-4 py-2.5">
              <svg className="h-11 w-11 -rotate-90" viewBox="0 0 36 36">
                <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="3.2" />
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke="#7C5CFC"
                  strokeWidth="3.2"
                  strokeDasharray={`${dailyPct} 100`}
                  strokeLinecap="round"
                />
              </svg>
              <div>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('dailyProgress')}</p>
                <p className="font-mono-tabular text-lg font-bold">{dailyPct}%</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCustomizing(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#172033] px-4 py-2 text-sm font-medium hover:border-[#7C5CFC] whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#7C5CFC]" />
              <span>{t('customizeWidgets')}</span>
            </button>
          </div>
        </div>

        {/* Quick Actions & Module Shortcuts */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-[#E2E8F0] dark:border-[#243047] pt-4">
          <button
            type="button"
            onClick={onOpenQuickTask}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#7C5CFC] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#6D4AFF] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{t('newTask')}</span>
          </button>
          <button
            type="button"
            onClick={() => setQuickModal('expense')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#172033] px-3.5 py-2 text-xs font-medium hover:border-[#7C5CFC] whitespace-nowrap shrink-0"
          >
            <Wallet className="h-4 w-4 text-[#7C5CFC]" />
            <span>{t('newExpense')}</span>
          </button>
          <button
            type="button"
            onClick={() => setQuickModal('note')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#172033] px-3.5 py-2 text-xs font-medium hover:border-[#7C5CFC] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 text-[#7C5CFC]" />
            <span>{t('newNote')}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('goals')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#172033] px-3.5 py-2 text-xs font-medium hover:border-[#7C5CFC] whitespace-nowrap shrink-0"
          >
            <Target className="h-4 w-4 text-[#7C5CFC]" />
            <span>{t('goals')}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('learning')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#172033] px-3.5 py-2 text-xs font-medium hover:border-[#7C5CFC] whitespace-nowrap shrink-0"
          >
            <span>{t('learning')}</span>
          </button>
        </div>
      </div>

      {/* Customizable Bento Widget Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {widgetOrder.map((id) => renderWidget(id))}
      </div>

      {/* Widget Customizer Modal */}
      {customizing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-6">
            <h3 className="text-lg font-semibold">{t('customizeWidgets')}</h3>
            <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
              Reorder sections or hide widgets you do not need.
            </p>
            <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
              {widgetOrder.map((id, idx) => {
                const isHidden = hiddenSet.has(id);
                return (
                  <div
                    key={id}
                    className="flex items-center justify-between rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#172033] px-3 py-2"
                  >
                    <span className={`text-sm font-medium ${isHidden ? 'line-through text-[#64748B]' : ''}`}>
                      {widgetLabels[id] || id}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveWidget(id, -1)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30"
                        aria-label="Move up"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === widgetOrder.length - 1}
                        onClick={() => moveWidget(id, 1)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30"
                        aria-label="Move down"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleWidgetVisibility(id)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                        aria-label={isHidden ? 'Show widget' : 'Hide widget'}
                      >
                        {isHidden ? <EyeOff className="h-4 w-4 text-[#64748B]" /> : <Eye className="h-4 w-4 text-[#7C5CFC]" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setCustomizing(false)}
              className="mt-5 min-h-[44px] w-full rounded-xl bg-[#7C5CFC] py-2 text-sm font-semibold text-white hover:bg-[#6D4AFF]"
            >
              {t('close')}
            </button>
          </div>
        </div>
      )}

      {/* Quick Expense Modal */}
      {quickModal === 'expense' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = parseFloat(expAmount);
              if (!Number.isFinite(amt) || amt <= 0) return;
              addTransaction({
                kind: 'expense',
                categoryName: expCat,
                amountMajor: amt,
                currency: expCurr,
                occurredDate: todayDate,
                note: expNote,
              });
              setExpAmount('');
              setExpNote('');
              setQuickModal(null);
            }}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-6"
          >
            <h3 className="text-lg font-semibold">{t('newExpense')}</h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                step="0.01"
                required
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Amount"
                className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2.5 text-sm"
              />
              <select
                value={expCurr}
                onChange={(e) => setExpCurr(e.target.value as CurrencyCode)}
                className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2.5 text-sm"
              >
                <option value="BDT">BDT (৳)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
            <input
              type="text"
              value={expCat}
              onChange={(e) => setExpCat(e.target.value)}
              placeholder="Category"
              className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              value={expNote}
              onChange={(e) => setExpNote(e.target.value)}
              placeholder="Note (optional)"
              className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2.5 text-sm"
            />
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setQuickModal(null)}
                className="min-h-[44px] flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] text-sm font-medium"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                className="min-h-[44px] flex-1 rounded-xl bg-[#7C5CFC] text-sm font-semibold text-white hover:bg-[#6D4AFF]"
              >
                {t('save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Note Modal */}
      {quickModal === 'note' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!noteTitle.trim()) return;
              addNote({
                title: noteTitle.trim(),
                contentMd: noteBody,
                categoryLabel: 'General',
              });
              setNoteTitle('');
              setNoteBody('');
              setQuickModal(null);
            }}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-6"
          >
            <h3 className="text-lg font-semibold">{t('newNote')}</h3>
            <input
              type="text"
              required
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Note title"
              className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2.5 text-sm"
            />
            <textarea
              rows={4}
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder="Write your note..."
              className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2.5 text-sm"
            />
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setQuickModal(null)}
                className="min-h-[44px] flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] text-sm font-medium"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                className="min-h-[44px] flex-1 rounded-xl bg-[#7C5CFC] text-sm font-semibold text-white hover:bg-[#6D4AFF]"
              >
                {t('save')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
