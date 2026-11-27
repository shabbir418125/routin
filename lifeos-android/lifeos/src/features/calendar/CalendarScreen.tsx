import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Plus,
  Timer,
  Trash2,
} from 'lucide-react';
import { useLifeOS } from '../../core/state/LifeOSContext';
import { useTranslation } from '../../core/i18n/translations';
import { addDays, detectScheduleConflicts, getLocalDateStr } from '../../core/utils/dateAndMoney';

interface CountdownItem {
  id: string;
  label: string;
  targetIso: string;
}

const COUNTDOWN_STORAGE_KEY = 'lifeos_countdowns_v1';

export const CalendarScreen: React.FC = () => {
  const {
    data,
    addCalendarEvent,
    deleteCalendarEvent,
    addReminder,
    dismissReminder,
    deleteReminder,
  } = useLifeOS();

  const lang = data.settings.language;
  const tz = data.settings.timezone || 'Asia/Dhaka';
  const t = useTranslation(lang);
  const todayDate = getLocalDateStr(tz);

  const [cursorMonth, setCursorMonth] = useState(() => todayDate.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState(todayDate);

  // Add event state
  const [evTitle, setEvTitle] = useState('');
  const [evStart, setEvStart] = useState('09:00');
  const [evEnd, setEvEnd] = useState('10:00');
  const [evIsBreak, setEvIsBreak] = useState(false);

  // Add reminder state
  const [remTitle, setRemTitle] = useState('');
  const [remDate, setRemDate] = useState(todayDate);
  const [remTime, setRemTime] = useState('09:00');

  // Countdown timers
  const [countdowns, setCountdowns] = useState<CountdownItem[]>(() => {
    try {
      const raw = localStorage.getItem(COUNTDOWN_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CountdownItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cdLabel, setCdLabel] = useState('');
  const [cdTarget, setCdTarget] = useState(`${addDays(todayDate, 7)}T09:00`);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(COUNTDOWN_STORAGE_KEY, JSON.stringify(countdowns));
    } catch {
      // ignore storage quota errors
    }
  }, [countdowns]);

  const activeEvents = useMemo(
    () => data.calendar_events.filter((e) => !e.deletedAt),
    [data.calendar_events]
  );
  const conflictIds = useMemo(() => detectScheduleConflicts(activeEvents), [activeEvents]);
  const activeTasks = useMemo(() => data.tasks.filter((x) => !x.deletedAt), [data.tasks]);
  const activeReminders = useMemo(
    () => data.reminders.filter((r) => !r.deletedAt).sort((a, b) => a.triggerAt.localeCompare(b.triggerAt)),
    [data.reminders]
  );

  // Build month grid
  const monthDays = useMemo(() => {
    const [y, m] = cursorMonth.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const startOffset = first.getUTCDay();
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const cells: Array<string | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${cursorMonth}-${String(d).padStart(2, '0')}`);
    }
    return cells;
  }, [cursorMonth]);

  const shiftMonth = (delta: number) => {
    const [y, m] = cursorMonth.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
    setCursorMonth(dt.toISOString().slice(0, 7));
  };

  const dayEvents = useMemo(
    () =>
      activeEvents
        .filter((e) => e.eventDate === selectedDate)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [activeEvents, selectedDate]
  );

  const dayTasks = useMemo(
    () => activeTasks.filter((tk) => tk.dueDate === selectedDate),
    [activeTasks, selectedDate]
  );

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    addCalendarEvent({
      title: evTitle.trim(),
      eventDate: selectedDate,
      startTime: evStart,
      endTime: evEnd > evStart ? evEnd : evStart,
      isBreak: evIsBreak,
    });
    setEvTitle('');
  };

  const handleCreateReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    addReminder({
      title: remTitle.trim(),
      triggerAt: `${remDate}T${remTime}`,
    });
    setRemTitle('');
  };

  const handleAddCountdown = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cdLabel.trim() || !cdTarget) return;
    setCountdowns((prev) => [
      { id: crypto.randomUUID(), label: cdLabel.trim(), targetIso: cdTarget },
      ...prev,
    ]);
    setCdLabel('');
  };

  const handleExportIcs = () => {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//LifeOS//Personal Calendar//EN',
    ];
    const fmtStamp = (dateStr: string, timeStr: string) =>
      `${dateStr.replace(/-/g, '')}T${timeStr.replace(/:/g, '')}00`;

    for (const ev of activeEvents) {
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${ev.id}@lifeos.local`);
      lines.push(`DTSTART:${fmtStamp(ev.eventDate, ev.startTime)}`);
      lines.push(`DTEND:${fmtStamp(ev.eventDate, ev.endTime)}`);
      lines.push(`SUMMARY:${ev.title.replace(/[\r\n]/g, ' ')}`);
      lines.push('END:VEVENT');
    }
    for (const tk of activeTasks) {
      if (!tk.dueDate) continue;
      const start = tk.dueTime || '09:00';
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:task-${tk.id}@lifeos.local`);
      lines.push(`DTSTART:${fmtStamp(tk.dueDate, start)}`);
      lines.push(`SUMMARY:[Task] ${tk.title.replace(/[\r\n]/g, ' ')}`);
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');

    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifeos-calendar-${todayDate}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatCountdownRemaining = (targetIso: string) => {
    const diff = new Date(targetIso).getTime() - nowMs;
    if (!Number.isFinite(diff)) return 'Invalid date';
    if (diff <= 0) return lang === 'bn' ? 'সময় পূর্ণ হয়েছে' : 'Reached';
    const totalSec = Math.floor(diff / 1000);
    const days = Math.floor(totalSec / 86400);
    const hrs = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return `${days}d ${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('calendar')}</h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Timezone: <span className="font-mono-tabular font-semibold">{tz}</span> · {activeEvents.length} events · {activeReminders.filter((r) => r.status === 'scheduled').length} active reminders
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportIcs}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] px-4 py-2 text-xs font-semibold hover:bg-[#F1F5F9] dark:hover:bg-[#172033]"
        >
          <Download className="h-4 w-4 text-[#7C5CFC]" />
          {lang === 'bn' ? '.ics এক্সপোর্ট' : 'Export .ics Calendar'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Monthly Calendar Grid */}
        <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-mono-tabular text-base font-semibold">{cursorMonth}</h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-[#243047] hover:bg-[#F1F5F9] dark:hover:bg-[#172033]"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCursorMonth(todayDate.slice(0, 7));
                  setSelectedDate(todayDate);
                }}
                className="min-h-[40px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-3 text-xs font-semibold hover:bg-[#F1F5F9] dark:hover:bg-[#172033]"
              >
                {lang === 'bn' ? 'আজ' : 'Today'}
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-[#243047] hover:bg-[#F1F5F9] dark:hover:bg-[#172033]"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1.5">
            {monthDays.map((dateStr, idx) => {
              if (!dateStr) return <div key={`empty-${idx}`} className="h-14" />;
              const evCount = activeEvents.filter((e) => e.eventDate === dateStr).length;
              const tkCount = activeTasks.filter((tk) => tk.dueDate === dateStr && tk.status !== 'done').length;
              const isSelected = dateStr === selectedDate;
              const isToday = dateStr === todayDate;
              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDate(dateStr)}
                  className={`flex h-14 flex-col items-start justify-between rounded-xl border p-1.5 text-left transition-colors ${
                    isSelected
                      ? 'border-[#7C5CFC] bg-[#7C5CFC]/12 text-[#0F172A] dark:text-[#F1F5F9]'
                      : isToday
                      ? 'border-emerald-500/60 bg-emerald-500/5'
                      : 'border-[#E2E8F0] dark:border-[#243047] hover:bg-[#F8FAFC] dark:hover:bg-[#172033]'
                  }`}
                >
                  <span className={`font-mono-tabular text-xs font-semibold ${isToday ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                    {Number(dateStr.slice(8))}
                  </span>
                  {(evCount > 0 || tkCount > 0) && (
                    <span className="font-mono-tabular text-[10px] text-[#7C5CFC]">
                      {evCount > 0 ? `${evCount}e` : ''} {tkCount > 0 ? `${tkCount}t` : ''}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Selected Day Events & Quick Add */}
        <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <CalendarIcon className="h-4 w-4 text-[#7C5CFC]" />
              <span className="font-mono-tabular">{selectedDate}</span>
            </h2>
            <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {dayEvents.length} events · {dayTasks.length} tasks
            </span>
          </div>

          <form onSubmit={handleCreateEvent} className="mt-4 space-y-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] p-3">
            <input
              type="text"
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder={lang === 'bn' ? 'ইভেন্ট বা সময়-ব্লক যোগ করুন...' : 'Add event or time block...'}
              className="w-full rounded-lg border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] px-3 py-2 text-sm focus:border-[#7C5CFC] focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                value={evStart}
                onChange={(e) => setEvStart(e.target.value)}
                className="font-mono-tabular rounded-lg border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] px-2.5 py-2 text-xs"
              />
              <input
                type="time"
                value={evEnd}
                onChange={(e) => setEvEnd(e.target.value)}
                className="font-mono-tabular rounded-lg border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] px-2.5 py-2 text-xs"
              />
            </div>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                <input
                  type="checkbox"
                  checked={evIsBreak}
                  onChange={(e) => setEvIsBreak(e.target.checked)}
                  className="h-4 w-4 accent-[#7C5CFC]"
                />
                {lang === 'bn' ? 'বিরতি/বিশ্রাম ব্লক' : 'Break / Rest block'}
              </label>
              <button
                type="submit"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#7C5CFC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D4AFF]"
              >
                <Plus className="h-3.5 w-3.5" />
                {lang === 'bn' ? 'যোগ করুন' : 'Add Event'}
              </button>
            </div>
          </form>

          <div className="mt-4 space-y-2 max-h-72 overflow-y-auto">
            {dayEvents.length === 0 && dayTasks.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                {lang === 'bn' ? 'এই তারিখে কোনো ইভেন্ট বা কাজ নেই।' : 'No events or due tasks on this date.'}
              </p>
            ) : (
              <>
                {dayEvents.map((ev) => {
                  const hasConflict = conflictIds.has(ev.id);
                  return (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{ev.title}</p>
                        <p className="font-mono-tabular text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {ev.startTime} – {ev.endTime}
                          {ev.isBreak ? ' · Break' : ''}
                        </p>
                        {hasConflict && (
                          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-amber-500">
                            <AlertTriangle className="h-3 w-3" />
                            Schedule overlap
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteCalendarEvent(ev.id)}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-rose-500/10 hover:text-rose-500"
                        aria-label="Delete event"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
                {dayTasks.map((tk) => (
                  <div
                    key={tk.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className={`truncate text-sm font-medium ${tk.status === 'done' ? 'line-through opacity-60' : ''}`}>
                        {tk.title}
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        Task · {tk.priority} · {tk.dueTime || 'Any time'}
                      </p>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </section>
      </div>

      {/* Bottom Row: Countdown Timers + Reminders */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Countdown Timers */}
        <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Timer className="h-4 w-4 text-[#7C5CFC]" />
            {lang === 'bn' ? 'কাউন্টডাউন টাইমার' : 'Countdown Timers'}
          </h2>
          <form onSubmit={handleAddCountdown} className="mt-3 flex flex-wrap gap-2">
            <input
              type="text"
              value={cdLabel}
              onChange={(e) => setCdLabel(e.target.value)}
              placeholder={lang === 'bn' ? 'টার্গেট নাম (যেমন: পরীক্ষা)...' : 'Target name (e.g., Launch, Exam)...'}
              className="min-w-[160px] flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm focus:border-[#7C5CFC] focus:outline-none"
            />
            <input
              type="datetime-local"
              value={cdTarget}
              onChange={(e) => setCdTarget(e.target.value)}
              className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-[#7C5CFC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D4AFF]"
            >
              {lang === 'bn' ? 'যোগ করুন' : 'Start Countdown'}
            </button>
          </form>

          <div className="mt-4 space-y-2">
            {countdowns.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {lang === 'bn' ? 'কোনো কাউন্টডাউন সেট করা নেই।' : 'No countdown timers yet.'}
              </p>
            ) : (
              countdowns.map((cd) => (
                <div
                  key={cd.id}
                  className="flex items-center justify-between rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-3 py-2.5"
                >
                  <div>
                    <p className="text-sm font-medium">{cd.label}</p>
                    <p className="font-mono-tabular text-xs font-semibold text-[#7C5CFC]">
                      {formatCountdownRemaining(cd.targetIso)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCountdowns((prev) => prev.filter((x) => x.id !== cd.id))}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-rose-500/10 hover:text-rose-500"
                    aria-label="Delete countdown"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Reminders */}
        <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Bell className="h-4 w-4 text-[#7C5CFC]" />
            {t('upcomingReminders')}
          </h2>
          <form onSubmit={handleCreateReminder} className="mt-3 flex flex-wrap gap-2">
            <input
              type="text"
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              placeholder={lang === 'bn' ? 'রিমাইন্ডার লিখুন...' : 'Reminder title...'}
              className="min-w-[150px] flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm focus:border-[#7C5CFC] focus:outline-none"
            />
            <input
              type="date"
              value={remDate}
              onChange={(e) => setRemDate(e.target.value)}
              className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-2.5 py-2 text-xs"
            />
            <input
              type="time"
              value={remTime}
              onChange={(e) => setRemTime(e.target.value)}
              className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-2.5 py-2 text-xs"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-[#7C5CFC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D4AFF]"
            >
              {lang === 'bn' ? 'সেট করুন' : 'Schedule'}
            </button>
          </form>

          <div className="mt-4 space-y-2 max-h-64 overflow-y-auto">
            {activeReminders.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {lang === 'bn' ? 'কোনো রিমাইন্ডার নেই।' : 'No reminders scheduled.'}
              </p>
            ) : (
              activeReminders.map((rem) => (
                <div
                  key={rem.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{rem.title}</p>
                    <p className="font-mono-tabular flex items-center gap-1.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      <Clock className="h-3 w-3" />
                      {rem.triggerAt.replace('T', ' ')} · {rem.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {rem.status !== 'dismissed' && (
                      <button
                        type="button"
                        onClick={() => dismissReminder(rem.id)}
                        className="min-h-[36px] rounded-lg border border-[#E2E8F0] dark:border-[#243047] px-2.5 text-xs font-medium hover:bg-[#F1F5F9] dark:hover:bg-[#172033]"
                      >
                        Dismiss
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteReminder(rem.id)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-rose-500/10 hover:text-rose-500"
                      aria-label="Delete reminder"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
