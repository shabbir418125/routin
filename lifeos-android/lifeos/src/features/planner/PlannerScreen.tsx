import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar as CalendarIcon,
  CheckCircle2,
  Circle,
  Clock,
  Coffee,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useLifeOS } from '../../core/state/LifeOSContext';
import { useTranslation } from '../../core/i18n/translations';
import { addDays, detectScheduleConflicts, getLocalDateStr, shiftTimeHHmm } from '../../core/utils/dateAndMoney';
import { RecurrenceRule } from '../../core/types/lifeos';
import { RoutineTimelineCard } from './RoutineTimelineCard';

const DAY_CHIPS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const PlannerScreen: React.FC<{ initialMode?: 'daily' | 'weekly' | 'monthly' | 'routines' }> = ({
  initialMode = 'daily',
}) => {
  const {
    data,
    isOnline,
    getAuthHeaders,
    addCalendarEvent,
    deleteCalendarEvent,
    addRoutine,
    updateRoutine,
    deleteRoutine,
    addRoutineItem,
    toggleRoutineItemToday,
    deleteRoutineItem,
    updateTask,
    addReminder,
    deleteReminder,
    buildAiContext,
  } = useLifeOS();

  const lang = data.settings.language;
  const tz = data.settings.timezone || 'Asia/Dhaka';
  const t = useTranslation(lang);
  const todayDate = getLocalDateStr(tz);

  const [mode, setMode] = useState<'daily' | 'weekly' | 'monthly' | 'routines'>(initialMode);
  const [selectedDate, setSelectedDate] = useState(todayDate);

  // Add Time Block / Event form
  const [evTitle, setEvTitle] = useState('');
  const [evStart, setEvStart] = useState('09:00');
  const [evEnd, setEvEnd] = useState('10:00');
  const [evIsBreak, setEvIsBreak] = useState(false);
  const [evRecurrence, setEvRecurrence] = useState<RecurrenceRule>('none');

  // Add Routine form
  const [routineTitle, setRoutineTitle] = useState('');
  const [routineStart, setRoutineStart] = useState('06:30');
  const [routineCadence, setRoutineCadence] = useState('daily');
  const [routineDays, setRoutineDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [newItemMap, setNewItemMap] = useState<Record<string, string>>({});

  // Reminder form
  const [remTitle, setRemTitle] = useState('');
  const [remTrigger, setRemTrigger] = useState(`${todayDate}T18:00`);

  // AI schedule suggestions
  const [aiBlocks, setAiBlocks] = useState<Array<{ title: string; startTime: string; endTime: string; isBreak: boolean }>>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const activeEvents = useMemo(() => data.calendar_events.filter((e) => !e.deletedAt), [data.calendar_events]);
  const conflicts = useMemo(() => detectScheduleConflicts(activeEvents), [activeEvents]);

  const dayEvents = useMemo(
    () =>
      activeEvents
        .filter((e) => e.eventDate === selectedDate)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [activeEvents, selectedDate]
  );

  const missedTasks = useMemo(
    () =>
      data.tasks.filter(
        (tk) => !tk.deletedAt && tk.status !== 'done' && tk.dueDate && tk.dueDate < todayDate
      ),
    [data.tasks, todayDate]
  );

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(selectedDate, i - 3)), [selectedDate]);
  const monthDays = useMemo(() => {
    const [y, m] = selectedDate.split('-').map(Number);
    const total = new Date(y, m, 0).getDate();
    return Array.from({ length: total }, (_, i) => `${y}-${String(m).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`);
  }, [selectedDate]);

  const activeRoutines = useMemo(() => data.routines.filter((r) => !r.deletedAt), [data.routines]);

  const requestAiSchedule = async () => {
    if (!isOnline) {
      setAiError('Offline: AI schedule suggestions require an internet connection.');
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const headers = { 'Content-Type': 'application/json', ...(await getAuthHeaders()) };
      const res = await fetch('/api/ai/schedule-suggest', {
        method: 'POST',
        headers,
        body: JSON.stringify({ targetDate: selectedDate, context: buildAiContext() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to suggest schedule');
      setAiBlocks(Array.isArray(json.blocks) ? json.blocks : []);
    } catch (err: any) {
      setAiError(err?.message || 'Unable to generate schedule.');
    } finally {
      setAiLoading(false);
    }
  };

  const applyRoutineTemplate = (tpl: 'morning' | 'evening' | 'weekdays' | 'weekends') => {
    if (tpl === 'morning') {
      addRoutine({
        title: 'Morning Launch Routine',
        cadence: 'daily',
        startTime: '06:30',
        activeDays: [0, 1, 2, 3, 4, 5, 6],
        isTemplate: true,
        items: [
          { title: 'Hydration & Stretching', startTime: '06:30', endTime: '06:45', categoryLabel: 'Health', durationMinutes: 15, isBreak: false, reminderEnabled: true },
          { title: 'Review Top 3 Priorities', startTime: '06:45', endTime: '07:00', categoryLabel: 'Personal', durationMinutes: 15, isBreak: false },
          { title: 'Mindful Break / Tea', startTime: '07:00', endTime: '07:15', categoryLabel: 'Break', durationMinutes: 15, isBreak: true },
        ],
      });
    } else if (tpl === 'evening') {
      addRoutine({
        title: 'Evening Shutdown Routine',
        cadence: 'daily',
        startTime: '21:30',
        activeDays: [0, 1, 2, 3, 4, 5, 6],
        isTemplate: true,
        items: [
          { title: 'Log Expenses & Daily Progress', startTime: '21:30', endTime: '21:45', categoryLabel: 'Finance', durationMinutes: 15, isBreak: false, reminderEnabled: true },
          { title: 'Plan Tomorrow Time Blocks', startTime: '21:45', endTime: '22:00', categoryLabel: 'Personal', durationMinutes: 15, isBreak: false },
          { title: 'Screen-Free Wind Down', startTime: '22:00', endTime: '22:30', categoryLabel: 'Break', durationMinutes: 30, isBreak: true },
        ],
      });
    } else if (tpl === 'weekdays') {
      addRoutine({
        title: 'Weekday Focus Routine',
        cadence: 'weekdays',
        startTime: '07:00',
        activeDays: [0, 1, 2, 3, 4],
        isTemplate: true,
        items: [
          { title: 'Morning Exercise & Fresh Start', startTime: '07:00', endTime: '07:45', categoryLabel: 'Health', isBreak: false, repeatRule: 'weekdays', repeatDays: [0, 1, 2, 3, 4], reminderEnabled: true },
          { title: 'Deep Work Block', startTime: '08:30', endTime: '11:00', categoryLabel: 'Work', isBreak: false, repeatRule: 'weekdays', repeatDays: [0, 1, 2, 3, 4], reminderEnabled: true },
          { title: 'Learning & Skill Practice', startTime: '11:15', endTime: '12:30', categoryLabel: 'Learning', isBreak: false, repeatRule: 'weekdays', repeatDays: [0, 1, 2, 3, 4], reminderEnabled: true },
          { title: 'Lunch & Rest', startTime: '13:00', endTime: '14:15', categoryLabel: 'Break', isBreak: true, repeatRule: 'weekdays', repeatDays: [0, 1, 2, 3, 4] },
          { title: 'Afternoon Tasks & Wrap-up', startTime: '14:30', endTime: '17:00', categoryLabel: 'Work', isBreak: false, repeatRule: 'weekdays', repeatDays: [0, 1, 2, 3, 4] },
        ],
      });
    } else {
      addRoutine({
        title: 'Weekend Recharge Routine',
        cadence: 'weekends',
        startTime: '08:00',
        activeDays: [5, 6],
        isTemplate: true,
        items: [
          { title: 'Slow Morning & Prayer / Reflection', startTime: '08:00', endTime: '09:00', categoryLabel: 'Mindfulness', isBreak: false, repeatRule: 'weekends', repeatDays: [5, 6] },
          { title: 'Reading & Personal Projects', startTime: '10:00', endTime: '11:30', categoryLabel: 'Learning', isBreak: false, repeatRule: 'weekends', repeatDays: [5, 6], reminderEnabled: true },
          { title: 'Family & Leisure Rest', startTime: '13:00', endTime: '17:30', categoryLabel: 'Break', isBreak: true, repeatRule: 'weekends', repeatDays: [5, 6] },
          { title: 'Weekly Review & Next Week Plan', startTime: '20:30', endTime: '21:30', categoryLabel: 'Personal', isBreak: false, repeatRule: 'weekends', repeatDays: [5, 6], reminderEnabled: true },
        ],
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t('planner')}</h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            {selectedDate} · {tz}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-1">
          {(['daily', 'weekly', 'monthly', 'routines'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                mode === m
                  ? 'bg-[#7C5CFC] text-white'
                  : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {m === 'routines' ? 'Routines' : t(m)}
            </button>
          ))}
        </div>
      </div>

      {/* Conflict Alert */}
      {dayEvents.some((e) => conflicts.has(e.id)) && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-600 dark:text-amber-300">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>Schedule conflict detected on {selectedDate}. Adjust overlapping time blocks below.</span>
        </div>
      )}

      {mode !== 'routines' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Main Timeline / Weekly / Monthly View */}
          <div className="space-y-5 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-4">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-[#7C5CFC]" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="font-mono-tabular rounded-lg border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-2.5 py-1.5 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={requestAiSchedule}
                disabled={aiLoading || !data.settings.aiEnabled}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#7C5CFC]/15 px-3.5 py-2 text-xs font-semibold text-[#7C5CFC] dark:text-[#9F85FF] hover:bg-[#7C5CFC]/25 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-4 w-4" />
                <span>{aiLoading ? 'Generating...' : 'AI Schedule Suggestion'}</span>
              </button>
            </div>

            {aiError && <p className="text-xs text-rose-500">{aiError}</p>}

            {aiBlocks.length > 0 && (
              <div className="rounded-2xl border border-[#7C5CFC]/40 bg-[#7C5CFC]/5 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Suggested Time Blocks ({selectedDate})</span>
                  <button
                    type="button"
                    onClick={() => {
                      aiBlocks.forEach((b) =>
                        addCalendarEvent({
                          title: b.title,
                          eventDate: selectedDate,
                          startTime: b.startTime,
                          endTime: b.endTime,
                          isBreak: b.isBreak,
                        })
                      );
                      setAiBlocks([]);
                    }}
                    className="rounded-lg bg-[#7C5CFC] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Apply All
                  </button>
                </div>
                {aiBlocks.map((b, i) => (
                  <div key={i} className="flex items-center justify-between text-xs">
                    <span>{b.title}</span>
                    <span className="font-mono-tabular text-[#94A3B8]">
                      {b.startTime} – {b.endTime}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {mode === 'daily' && (
              <div className="space-y-5">
                <RoutineTimelineCard targetDate={selectedDate} />

                <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
                  <h2 className="text-base font-semibold">Scheduled Time Blocks ({selectedDate})</h2>
                  {dayEvents.length === 0 ? (
                    <p className="mt-3 text-sm text-[#64748B] dark:text-[#94A3B8]">
                      No one-off time blocks scheduled yet. Add a work block or break on the right.
                    </p>
                  ) : (
                    <div className="mt-4 divide-y divide-[#E2E8F0] dark:divide-[#243047]">
                      {dayEvents.map((ev) => {
                        const hasConflict = conflicts.has(ev.id);
                        return (
                          <div key={ev.id} className="flex items-center justify-between gap-3 py-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="font-mono-tabular text-xs font-medium text-[#7C5CFC] dark:text-[#9F85FF] whitespace-nowrap">
                                {ev.startTime} – {ev.endTime}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium flex items-center gap-2">
                                  {ev.isBreak && <Coffee className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
                                  {ev.title}
                                </p>
                                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                                  {ev.isBreak ? 'Break / Rest' : 'Focus Block'}
                                  {ev.recurrenceRule !== 'none' ? ` · ${ev.recurrenceRule}` : ''}
                                  {hasConflict ? ' · Conflict' : ''}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => deleteCalendarEvent(ev.id)}
                              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:text-rose-500"
                              aria-label={`Delete ${ev.title}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {mode === 'weekly' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {weekDays.map((d) => {
                  const evs = activeEvents.filter((e) => e.eventDate === d);
                  const dTasks = data.tasks.filter((tk) => !tk.deletedAt && tk.dueDate === d);
                  return (
                    <div
                      key={d}
                      onClick={() => setSelectedDate(d)}
                      className={`cursor-pointer rounded-2xl border p-4 transition-colors ${
                        d === selectedDate
                          ? 'border-[#7C5CFC] bg-[#7C5CFC]/5'
                          : 'border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono-tabular text-xs font-semibold">{d}</span>
                        <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {evs.length} blocks · {dTasks.length} tasks
                        </span>
                      </div>
                      <ul className="mt-2 space-y-1 text-xs">
                        {evs.slice(0, 3).map((ev) => (
                          <li key={ev.id} className="truncate text-[#475569] dark:text-[#CBD5E1]">
                            {ev.startTime} {ev.title}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}

            {mode === 'monthly' && (
              <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
                <div className="grid grid-cols-7 gap-2">
                  {monthDays.map((d) => {
                    const count = activeEvents.filter((e) => e.eventDate === d).length + data.tasks.filter((tk) => !tk.deletedAt && tk.dueDate === d).length;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setSelectedDate(d);
                          setMode('daily');
                        }}
                        className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border text-xs transition-colors ${
                          d === selectedDate
                            ? 'border-[#7C5CFC] bg-[#7C5CFC]/15 font-semibold'
                            : 'border-[#E2E8F0] dark:border-[#243047] hover:border-[#7C5CFC]/50'
                        }`}
                      >
                        <span className="font-mono-tabular">{d.slice(-2)}</span>
                        {count > 0 && <span className="font-mono-tabular text-[10px] text-[#7C5CFC]">{count}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Add Block + Missed Tasks + Reminders */}
          <div className="space-y-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!evTitle.trim()) return;
                addCalendarEvent({
                  title: evTitle.trim(),
                  eventDate: selectedDate,
                  startTime: evStart,
                  endTime: evEnd,
                  isBreak: evIsBreak,
                  recurrenceRule: evRecurrence,
                });
                setEvTitle('');
              }}
              className="space-y-3 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5"
            >
              <h3 className="text-sm font-semibold">Add Time Block / Event</h3>
              <input
                type="text"
                required
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="Block title (e.g., Deep Study)"
                className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="time"
                  value={evStart}
                  onChange={(e) => setEvStart(e.target.value)}
                  className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
                />
                <input
                  type="time"
                  value={evEnd}
                  onChange={(e) => setEvEnd(e.target.value)}
                  className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={evIsBreak} onChange={(e) => setEvIsBreak(e.target.checked)} />
                  <span>Break / Rest Block</span>
                </label>
                <select
                  value={evRecurrence}
                  onChange={(e) => setEvRecurrence(e.target.value as RecurrenceRule)}
                  className="rounded-lg border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-2 py-1"
                >
                  <option value="none">One-time</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>
              <button
                type="submit"
                className="min-h-[44px] w-full rounded-xl bg-[#7C5CFC] text-sm font-semibold text-white hover:bg-[#6D4AFF]"
              >
                Add to Schedule
              </button>
            </form>

            {/* Missed Tasks Triage */}
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
              <h3 className="text-sm font-semibold">Missed Tasks ({missedTasks.length})</h3>
              {missedTasks.length === 0 ? (
                <p className="mt-2 text-xs text-[#64748B] dark:text-[#94A3B8]">No overdue tasks.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {missedTasks.slice(0, 6).map((tk) => (
                    <li key={tk.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate">{tk.title}</span>
                      <button
                        type="button"
                        onClick={() => updateTask(tk.id, { dueDate: todayDate })}
                        className="rounded-lg bg-[#7C5CFC]/15 px-2.5 py-1 font-medium text-[#7C5CFC] whitespace-nowrap shrink-0"
                      >
                        Move to Today
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Reminders */}
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 space-y-3">
              <h3 className="text-sm font-semibold">Reminders</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!remTitle.trim()) return;
                  addReminder({ title: remTitle.trim(), triggerAt: remTrigger });
                  setRemTitle('');
                }}
                className="space-y-2"
              >
                <input
                  type="text"
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  placeholder="Reminder message"
                  className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-xs"
                />
                <div className="flex gap-2">
                  <input
                    type="datetime-local"
                    value={remTrigger}
                    onChange={(e) => setRemTrigger(e.target.value)}
                    className="font-mono-tabular flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-2.5 py-2 text-xs"
                  />
                  <button type="submit" className="min-h-[38px] rounded-xl bg-[#7C5CFC] px-3 text-xs font-semibold text-white">
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </form>
              <ul className="divide-y divide-[#E2E8F0] dark:divide-[#243047]">
                {data.reminders
                  .filter((r) => !r.deletedAt)
                  .slice(0, 5)
                  .map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-medium flex items-center gap-1.5">
                          <Bell className="h-3.5 w-3.5 text-[#7C5CFC]" />
                          {r.title}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-[#64748B]">
                          {r.triggerAt.replace('T', ' ')} · {r.status}
                        </p>
                      </div>
                      <button type="button" onClick={() => deleteReminder(r.id)} className="text-[#64748B] hover:text-rose-500">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Routines & Templates View */}
      {mode === 'routines' && (
        <div className="space-y-6">
          {/* Interactive Chronological Daily Routine Timeline */}
          <RoutineTimelineCard targetDate={selectedDate} />

          {/* Create & Manage Weekday / Weekend Routine Groups */}
          <div className="space-y-4 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">Weekday & Weekend Routine Builder</h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Create separate routine groups for weekdays, weekends, or custom days of the week.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => applyRoutineTemplate('weekdays')}
                  className="min-h-[38px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-3 py-1.5 text-xs font-medium hover:border-[#7C5CFC]"
                >
                  + Weekday Template
                </button>
                <button
                  type="button"
                  onClick={() => applyRoutineTemplate('weekends')}
                  className="min-h-[38px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-3 py-1.5 text-xs font-medium hover:border-[#7C5CFC]"
                >
                  + Weekend Template
                </button>
                <button
                  type="button"
                  onClick={() => applyRoutineTemplate('morning')}
                  className="min-h-[38px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-3 py-1.5 text-xs font-medium hover:border-[#7C5CFC]"
                >
                  + Morning
                </button>
                <button
                  type="button"
                  onClick={() => applyRoutineTemplate('evening')}
                  className="min-h-[38px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-3 py-1.5 text-xs font-medium hover:border-[#7C5CFC]"
                >
                  + Evening
                </button>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!routineTitle.trim()) return;
                addRoutine({
                  title: routineTitle.trim(),
                  cadence: routineCadence,
                  startTime: routineStart,
                  activeDays: routineDays,
                });
                setRoutineTitle('');
              }}
              className="space-y-3 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] p-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  required
                  value={routineTitle}
                  onChange={(e) => setRoutineTitle(e.target.value)}
                  placeholder="New routine group (e.g., Workday Schedule, Friday Weekend)"
                  className="min-w-[220px] flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] px-3 py-2 text-sm"
                />
                <input
                  type="time"
                  value={routineStart}
                  onChange={(e) => setRoutineStart(e.target.value)}
                  className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] px-3 py-2 text-sm"
                />
                <select
                  value={routineCadence}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRoutineCadence(val);
                    if (val === 'daily') setRoutineDays([0, 1, 2, 3, 4, 5, 6]);
                    else if (val === 'weekdays') setRoutineDays([0, 1, 2, 3, 4]);
                    else if (val === 'weekends') setRoutineDays([5, 6]);
                  }}
                  className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] px-3 py-2 text-sm"
                >
                  <option value="daily">Daily</option>
                  <option value="weekdays">Weekdays</option>
                  <option value="weekends">Weekends</option>
                  <option value="custom">Custom Days</option>
                </select>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-[#7C5CFC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6D4AFF]"
                >
                  Create Routine
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-[#64748B] dark:text-[#94A3B8] mr-1">Active Days:</span>
                {DAY_CHIPS.map((d, idx) => {
                  const active = routineDays.includes(idx);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setRoutineCadence('custom');
                        setRoutineDays((prev) =>
                          prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx].sort()
                        );
                      }}
                      className={`min-h-[32px] rounded-lg border px-2.5 text-xs font-semibold ${
                        active
                          ? 'border-[#7C5CFC] bg-[#7C5CFC] text-white'
                          : 'border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] text-[#64748B]'
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </form>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {activeRoutines.map((r) => {
              const items = data.routine_items
                .filter((i) => !i.deletedAt && i.routineId === r.id)
                .sort((a, b) => a.startTime.localeCompare(b.startTime));
              const doneCount = items.filter((i) => i.lastCompletedDate === todayDate).length;
              const daysStr = (r.activeDays || []).map((idx) => DAY_CHIPS[idx]).join(', ');
              return (
                <div key={r.id} className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold">{r.title}</h3>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {r.startTime} · {r.cadence} ({daysStr || 'All'}) · {doneCount}/{items.length} done today
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateRoutine(r.id, {
                            cadence: r.cadence === 'weekdays' ? 'weekends' : 'weekdays',
                            activeDays: r.cadence === 'weekdays' ? [5, 6] : [0, 1, 2, 3, 4],
                          })
                        }
                        className="rounded-lg border border-[#E2E8F0] dark:border-[#243047] px-2 py-1 text-[11px] font-medium hover:border-[#7C5CFC]"
                        title="Toggle Weekday / Weekend"
                      >
                        Switch
                      </button>
                      <button type="button" onClick={() => deleteRoutine(r.id)} className="p-1.5 text-[#64748B] hover:text-rose-500">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <ul className="divide-y divide-[#E2E8F0] dark:divide-[#243047]">
                    {items.map((it) => {
                      const done = it.lastCompletedDate === todayDate;
                      return (
                        <li key={it.id} className="flex items-center justify-between gap-2 py-2">
                          <button
                            type="button"
                            onClick={() => toggleRoutineItemToday(it.id)}
                            className="flex min-h-[40px] flex-1 items-center gap-2.5 text-left"
                          >
                            {done ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                            ) : (
                              <Circle className="h-4 w-4 text-[#64748B] shrink-0" />
                            )}
                            <div className="min-w-0">
                              <span className={`block truncate text-sm ${done ? 'line-through text-[#64748B]' : ''}`}>{it.title}</span>
                              <span className="font-mono-tabular text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                {it.startTime} – {it.endTime} · {it.categoryLabel}
                              </span>
                            </div>
                          </button>
                          <div className="flex items-center gap-2">
                            <button type="button" onClick={() => deleteRoutineItem(it.id)} className="text-[#64748B] hover:text-rose-500">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const val = (newItemMap[r.id] || '').trim();
                      if (!val) return;
                      const lastEnd = items.length > 0 ? items[items.length - 1].endTime : r.startTime;
                      addRoutineItem(r.id, {
                        title: val,
                        startTime: lastEnd,
                        endTime: shiftTimeHHmm(lastEnd, 30),
                        categoryLabel: 'Personal',
                      });
                      setNewItemMap((prev) => ({ ...prev, [r.id]: '' }));
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={newItemMap[r.id] || ''}
                      onChange={(e) => setNewItemMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      placeholder="Quick add step (auto-scheduled next)..."
                      className="flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-xs"
                    />
                    <button type="submit" className="rounded-xl bg-[#7C5CFC] px-3 text-xs font-semibold text-white">
                      Add
                    </button>
                  </form>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
