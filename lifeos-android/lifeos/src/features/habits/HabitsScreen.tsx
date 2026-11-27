import React, { useMemo, useState } from 'react';
import { CheckCircle2, Circle, Flame, Plus, Trash2 } from 'lucide-react';
import { useLifeOS } from '../../core/state/LifeOSContext';
import { useTranslation } from '../../core/i18n/translations';
import { addDays, computeHabitStats, getLocalDateStr } from '../../core/utils/dateAndMoney';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const HabitsScreen: React.FC = () => {
  const { data, addHabit, deleteHabit, toggleHabitLog } = useLifeOS();
  const lang = data.settings.language;
  const tz = data.settings.timezone || 'Asia/Dhaka';
  const t = useTranslation(lang);
  const todayDate = getLocalDateStr(tz);

  const [title, setTitle] = useState('');
  const [frequencyType, setFrequencyType] = useState<'daily' | 'weekly' | 'custom'>('daily');
  const [customDays, setCustomDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [reminderTime, setReminderTime] = useState('08:00');
  const [notes, setNotes] = useState('');

  const activeHabits = useMemo(() => data.habits.filter((h) => !h.deletedAt), [data.habits]);
  const last7Days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(todayDate, i - 6)), [todayDate]);
  const last84Days = useMemo(() => Array.from({ length: 84 }, (_, i) => addDays(todayDate, i - 83)), [todayDate]);

  const enriched = useMemo(
    () => activeHabits.map((h) => ({ habit: h, stats: computeHabitStats(h, data.habit_logs, todayDate) })),
    [activeHabits, data.habit_logs, todayDate]
  );

  const todayCompleted = enriched.filter((x) => x.stats.completedToday).length;
  const avgAdherence = enriched.length
    ? Math.round(enriched.reduce((s, x) => s + x.stats.adherencePct, 0) / enriched.length)
    : 0;
  const topStreak = enriched.reduce((mx, x) => Math.max(mx, x.stats.currentStreak), 0);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addHabit({
      title: title.trim(),
      frequencyType,
      customDays: frequencyType === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : customDays,
      reminderTime: reminderTime || null,
      notes,
    });
    setTitle('');
    setNotes('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('habits')}</h1>
        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
          {todayCompleted}/{activeHabits.length} completed today · {avgAdherence}% 30-day adherence
        </p>
      </div>

      {/* Top KPI Row */}
      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-4">
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">Today Done</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold">
            {todayCompleted}/{activeHabits.length}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-4">
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">Active Best Streak</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold">{topStreak}d</p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-4">
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">30-Day Rate</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold">{avgAdherence}%</p>
        </div>
      </div>

      {/* Create Habit Form */}
      <form
        onSubmit={handleCreate}
        className="space-y-3 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="New habit (e.g., Read 20 pages)"
            className="sm:col-span-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2.5 text-sm"
          />
          <select
            value={frequencyType}
            onChange={(e) => setFrequencyType(e.target.value as 'daily' | 'weekly' | 'custom')}
            className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2.5 text-sm"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="custom">Custom Days</option>
          </select>
          <input
            type="time"
            value={reminderTime}
            onChange={(e) => setReminderTime(e.target.value)}
            className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2.5 text-sm"
          />
        </div>

        {frequencyType === 'custom' && (
          <div className="flex flex-wrap gap-1.5">
            {DAY_LABELS.map((lbl, idx) => {
              const active = customDays.includes(idx);
              return (
                <button
                  key={lbl}
                  type="button"
                  onClick={() =>
                    setCustomDays((prev) => (prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]))
                  }
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-medium ${
                    active ? 'bg-[#7C5CFC] text-white' : 'border border-[#E2E8F0] dark:border-[#243047]'
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Habit note or cue (optional)"
            className="flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#7C5CFC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6D4AFF]"
          >
            <Plus className="h-4 w-4" />
            <span>Add Habit</span>
          </button>
        </div>
      </form>

      {/* Habit List + 7-Day Strip + 12-Week Calendar */}
      {enriched.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-8 text-center">
          <p className="text-sm font-medium">{t('noDataYet')}</p>
          <p className="mt-1 text-xs text-[#64748B]">{t('addFirst')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {enriched.map(({ habit, stats }) => (
            <div
              key={habit.id}
              className="space-y-4 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => toggleHabitLog(habit.id, todayDate)}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#F8FAFC] dark:bg-[#172033]"
                    aria-label={`Toggle ${habit.title} today`}
                  >
                    {stats.completedToday ? (
                      <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                    ) : (
                      <Circle className="h-6 w-6 text-[#64748B]" />
                    )}
                  </button>
                  <div>
                    <h3 className="text-base font-semibold">{habit.title}</h3>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                      {habit.frequencyType} · Streak {stats.currentStreak}d · Best {stats.bestStreak}d · {stats.adherencePct}% (30d)
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono-tabular inline-flex items-center gap-1 text-sm font-semibold">
                    <Flame className="h-4 w-4 text-amber-400" />
                    {stats.currentStreak}d
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteHabit(habit.id)}
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:text-rose-500"
                    aria-label={`Delete ${habit.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {habit.notes && <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{habit.notes}</p>}

              {/* 7-Day Interactive Strip */}
              <div className="grid grid-cols-7 gap-2">
                {last7Days.map((d) => {
                  const done = stats.completedDates.has(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleHabitLog(habit.id, d)}
                      className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl border text-xs transition-colors ${
                        done
                          ? 'border-[#7C5CFC] bg-[#7C5CFC] text-white'
                          : 'border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] text-[#64748B]'
                      }`}
                    >
                      <span className="font-mono-tabular text-[11px]">{d.slice(5)}</span>
                    </button>
                  );
                })}
              </div>

              {/* 12-Week Consistency Heatmap */}
              <div>
                <p className="mb-2 text-[11px] text-[#64748B] dark:text-[#94A3B8]">12-Week Consistency</p>
                <div className="grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto pb-1">
                  {last84Days.map((d) => {
                    const done = stats.completedDates.has(d);
                    return (
                      <div
                        key={d}
                        title={`${d}: ${done ? 'Completed' : 'Missed'}`}
                        className={`h-3 w-3 rounded-[3px] ${
                          done ? 'bg-[#7C5CFC]' : 'bg-[#E2E8F0] dark:bg-[#172033]'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
