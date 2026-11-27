import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  Circle,
  Clock,
  Coffee,
  Edit3,
  Plus,
  Repeat,
  SkipForward,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useLifeOS } from '../../core/state/LifeOSContext';
import { useTranslation } from '../../core/i18n/translations';
import {
  computeDurationMinutes,
  detectRoutineOverlaps,
  getCurrentHHmmInZone,
  getLocalDateStr,
  getRoutineItemEffectiveStatus,
  getWeekdayInZone,
  shiftTimeHHmm,
} from '../../core/utils/dateAndMoney';
import { Routine, RoutineItem } from '../../core/types/lifeos';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const CATEGORIES = ['Personal', 'Work', 'Learning', 'Health', 'Mindfulness', 'Finance', 'Break'];

interface RoutineTimelineCardProps {
  targetDate?: string;
  compactHome?: boolean;
  onOpenPlannerRoutines?: () => void;
}

export const RoutineTimelineCard: React.FC<RoutineTimelineCardProps> = ({
  targetDate,
  compactHome = false,
  onOpenPlannerRoutines,
}) => {
  const {
    data,
    isOnline,
    getAuthHeaders,
    addRoutine,
    addRoutineItem,
    updateRoutineItem,
    rescheduleRoutineItem,
    toggleRoutineItemToday,
    skipRoutineItemToday,
    deleteRoutineItem,
    buildAiContext,
  } = useLifeOS();

  const lang = data.settings.language;
  const tz = data.settings.timezone || 'Asia/Dhaka';
  const t = useTranslation(lang);
  const todayDate = getLocalDateStr(tz);
  const viewDate = targetDate || todayDate;
  const nowHHmm = getCurrentHHmmInZone(tz);
  const viewWeekday = getWeekdayInZone(viewDate);

  const [filterTab, setFilterTab] = useState<'all' | 'upcoming' | 'completed'>('all');
  const [selectedRoutineFilter, setSelectedRoutineFilter] = useState<string>('auto');

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RoutineItem | null>(null);
  const [formRoutineId, setFormRoutineId] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formStart, setFormStart] = useState('07:00');
  const [formEnd, setFormEnd] = useState('07:30');
  const [formCategory, setFormCategory] = useState('Personal');
  const [formIsBreak, setFormIsBreak] = useState(false);
  const [formRepeatRule, setFormRepeatRule] = useState<RoutineItem['repeatRule']>('daily');
  const [formRepeatDays, setFormRepeatDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [formReminderEnabled, setFormReminderEnabled] = useState(true);
  const [formReminderMinutes, setFormReminderMinutes] = useState(5);

  // Reschedule modal state
  const [rescheduleItem, setRescheduleItem] = useState<RoutineItem | null>(null);
  const [rescheduleStart, setRescheduleStart] = useState('09:00');
  const [rescheduleEnd, setRescheduleEnd] = useState('09:30');

  // AI Optimizer state
  const [aiOpen, setAiOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState('');
  const [aiSuggestions, setAiSuggestions] = useState<
    Array<{
      title: string;
      startTime: string;
      endTime: string;
      categoryLabel: string;
      isBreak: boolean;
      reason: string;
    }>
  >([]);

  const activeRoutines = useMemo(
    () => data.routines.filter((r) => !r.deletedAt),
    [data.routines]
  );

  // Routines active on viewWeekday
  const matchingRoutines = useMemo(() => {
    if (selectedRoutineFilter !== 'auto') {
      return activeRoutines.filter((r) => r.id === selectedRoutineFilter);
    }
    return activeRoutines.filter(
      (r) => !Array.isArray(r.activeDays) || r.activeDays.length === 0 || r.activeDays.includes(viewWeekday)
    );
  }, [activeRoutines, selectedRoutineFilter, viewWeekday]);

  const routineMap = useMemo(() => {
    const map = new Map<string, Routine>();
    for (const r of activeRoutines) map.set(r.id, r);
    return map;
  }, [activeRoutines]);

  // Chronological items from morning to night
  const dayItems = useMemo(() => {
    const allowedRoutineIds = new Set(matchingRoutines.map((r) => r.id));
    return data.routine_items
      .filter((it) => {
        if (it.deletedAt || !allowedRoutineIds.has(it.routineId)) return false;
        if (selectedRoutineFilter === 'auto' && Array.isArray(it.repeatDays) && it.repeatDays.length > 0) {
          return it.repeatDays.includes(viewWeekday);
        }
        return true;
      })
      .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.sortOrder - b.sortOrder);
  }, [data.routine_items, matchingRoutines, selectedRoutineFilter, viewWeekday]);

  const overlapIds = useMemo(() => detectRoutineOverlaps(dayItems), [dayItems]);

  const enrichedItems = useMemo(
    () =>
      dayItems.map((item) => ({
        item,
        routine: routineMap.get(item.routineId),
        status: getRoutineItemEffectiveStatus(item, viewDate, todayDate, nowHHmm),
      })),
    [dayItems, routineMap, viewDate, todayDate, nowHHmm]
  );

  const currentItem = enrichedItems.find((x) => x.status === 'current') || null;
  const completedCount = enrichedItems.filter((x) => x.status === 'completed').length;
  const upcomingCount = enrichedItems.filter((x) => x.status === 'upcoming' || x.status === 'current').length;

  const filteredItems = useMemo(() => {
    if (filterTab === 'completed') return enrichedItems.filter((x) => x.status === 'completed');
    if (filterTab === 'upcoming') {
      return enrichedItems.filter((x) => x.status === 'current' || x.status === 'upcoming');
    }
    return enrichedItems;
  }, [enrichedItems, filterTab]);

  const isWeekendView = viewWeekday === 5 || viewWeekday === 6;

  const openAddModal = () => {
    setEditingItem(null);
    const defaultRoutine = matchingRoutines[0] || activeRoutines[0];
    setFormRoutineId(defaultRoutine?.id || '');
    const lastEnd = dayItems.length > 0 ? dayItems[dayItems.length - 1].endTime : '07:00';
    setFormTitle('');
    setFormStart(lastEnd);
    setFormEnd(shiftTimeHHmm(lastEnd, 30));
    setFormCategory('Personal');
    setFormIsBreak(false);
    setFormRepeatRule(defaultRoutine?.cadence === 'weekdays' ? 'weekdays' : defaultRoutine?.cadence === 'weekends' ? 'weekends' : 'daily');
    setFormRepeatDays(defaultRoutine?.activeDays || [0, 1, 2, 3, 4, 5, 6]);
    setFormReminderEnabled(true);
    setFormReminderMinutes(5);
    setModalOpen(true);
  };

  const openEditModal = (item: RoutineItem) => {
    setEditingItem(item);
    setFormRoutineId(item.routineId);
    setFormTitle(item.title);
    setFormStart(item.startTime);
    setFormEnd(item.endTime);
    setFormCategory(item.categoryLabel || 'Personal');
    setFormIsBreak(item.isBreak);
    setFormRepeatRule(item.repeatRule || 'daily');
    setFormRepeatDays(Array.isArray(item.repeatDays) ? item.repeatDays : [0, 1, 2, 3, 4, 5, 6]);
    setFormReminderEnabled(Boolean(item.reminderEnabled));
    setFormReminderMinutes(item.reminderMinutesBefore ?? 5);
    setModalOpen(true);
  };

  const handleRepeatRuleChange = (rule: RoutineItem['repeatRule']) => {
    setFormRepeatRule(rule);
    if (rule === 'daily') setFormRepeatDays([0, 1, 2, 3, 4, 5, 6]);
    else if (rule === 'weekdays') setFormRepeatDays([0, 1, 2, 3, 4]); // Sun-Thu or user can toggle Fri/Mon
    else if (rule === 'weekends') setFormRepeatDays([5, 6]);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    const safeEnd = formEnd > formStart ? formEnd : shiftTimeHHmm(formStart, 30);

    if (editingItem) {
      updateRoutineItem(editingItem.id, {
        routineId: formRoutineId || editingItem.routineId,
        title: formTitle.trim(),
        startTime: formStart,
        endTime: safeEnd,
        categoryLabel: formIsBreak ? 'Break' : formCategory,
        isBreak: formIsBreak,
        repeatRule: formRepeatRule,
        repeatDays: formRepeatDays,
        reminderEnabled: formReminderEnabled,
        reminderMinutesBefore: formReminderMinutes,
      });
    } else {
      let targetRoutineId = formRoutineId;
      if (!targetRoutineId) {
        const created = addRoutine({
          title: formRepeatRule === 'weekends' ? 'Weekend Routine' : formRepeatRule === 'weekdays' ? 'Weekday Routine' : 'Daily Routine',
          cadence: formRepeatRule === 'weekends' ? 'weekends' : formRepeatRule === 'weekdays' ? 'weekdays' : 'daily',
          startTime: formStart,
          activeDays: formRepeatDays,
        });
        targetRoutineId = created.id;
      }
      addRoutineItem(targetRoutineId, {
        title: formTitle.trim(),
        startTime: formStart,
        endTime: safeEnd,
        categoryLabel: formIsBreak ? 'Break' : formCategory,
        isBreak: formIsBreak,
        repeatRule: formRepeatRule,
        repeatDays: formRepeatDays,
        reminderEnabled: formReminderEnabled,
        reminderMinutesBefore: formReminderMinutes,
      });
    }
    setModalOpen(false);
  };

  const loadStarterRoutine = (kind: 'weekday' | 'weekend') => {
    if (kind === 'weekday') {
      addRoutine({
        title: 'Weekday Routine',
        cadence: 'weekdays',
        startTime: '06:30',
        activeDays: [0, 1, 2, 3, 4],
        isTemplate: true,
        items: [
          { title: 'Wake Up, Hydration & Morning Walk', startTime: '06:30', endTime: '07:15', categoryLabel: 'Health', isBreak: false, repeatRule: 'weekdays', repeatDays: [0, 1, 2, 3, 4], reminderEnabled: true, reminderMinutesBefore: 5 },
          { title: 'Breakfast & Plan Top 3 Priorities', startTime: '07:15', endTime: '08:00', categoryLabel: 'Personal', isBreak: true, repeatRule: 'weekdays', repeatDays: [0, 1, 2, 3, 4], reminderEnabled: false },
          { title: 'Deep Focus Work Block', startTime: '08:30', endTime: '11:00', categoryLabel: 'Work', isBreak: false, repeatRule: 'weekdays', repeatDays: [0, 1, 2, 3, 4], reminderEnabled: true, reminderMinutesBefore: 5 },
          { title: 'Skill Learning & Notes', startTime: '11:15', endTime: '12:30', categoryLabel: 'Learning', isBreak: false, repeatRule: 'weekdays', repeatDays: [0, 1, 2, 3, 4], reminderEnabled: true, reminderMinutesBefore: 5 },
          { title: 'Lunch & Midday Rest', startTime: '13:00', endTime: '14:15', categoryLabel: 'Break', isBreak: true, repeatRule: 'weekdays', repeatDays: [0, 1, 2, 3, 4], reminderEnabled: false },
          { title: 'Afternoon Execution & Tasks', startTime: '14:30', endTime: '17:00', categoryLabel: 'Work', isBreak: false, repeatRule: 'weekdays', repeatDays: [0, 1, 2, 3, 4], reminderEnabled: true, reminderMinutesBefore: 5 },
          { title: 'Exercise & Family Time', startTime: '17:30', endTime: '19:00', categoryLabel: 'Health', isBreak: false, repeatRule: 'weekdays', repeatDays: [0, 1, 2, 3, 4], reminderEnabled: false },
          { title: 'Evening Review & Reading', startTime: '21:00', endTime: '22:00', categoryLabel: 'Mindfulness', isBreak: false, repeatRule: 'weekdays', repeatDays: [0, 1, 2, 3, 4], reminderEnabled: true, reminderMinutesBefore: 10 },
        ],
      });
    } else {
      addRoutine({
        title: 'Weekend Routine',
        cadence: 'weekends',
        startTime: '07:30',
        activeDays: [5, 6],
        isTemplate: true,
        items: [
          { title: 'Slow Morning & Mindfulness', startTime: '07:30', endTime: '08:30', categoryLabel: 'Mindfulness', isBreak: false, repeatRule: 'weekends', repeatDays: [5, 6], reminderEnabled: false },
          { title: 'Personal Reading & Reflection', startTime: '09:30', endTime: '11:00', categoryLabel: 'Learning', isBreak: false, repeatRule: 'weekends', repeatDays: [5, 6], reminderEnabled: true, reminderMinutesBefore: 5 },
          { title: 'Weekly Finance & Budget Check', startTime: '11:15', endTime: '12:00', categoryLabel: 'Finance', isBreak: false, repeatRule: 'weekends', repeatDays: [5, 6], reminderEnabled: true, reminderMinutesBefore: 5 },
          { title: 'Family, Rest & Recharge', startTime: '13:00', endTime: '17:00', categoryLabel: 'Break', isBreak: true, repeatRule: 'weekends', repeatDays: [5, 6], reminderEnabled: false },
          { title: 'Next Week Planning', startTime: '20:30', endTime: '21:30', categoryLabel: 'Personal', isBreak: false, repeatRule: 'weekends', repeatDays: [5, 6], reminderEnabled: true, reminderMinutesBefore: 10 },
        ],
      });
    }
  };

  const runAiOptimize = async () => {
    if (!isOnline) {
      setAiError(lang === 'bn' ? 'অফলাইনে এআই অপ্টিমাইজেশন পাওয়া যাবে না।' : 'AI optimization requires an internet connection.');
      setAiOpen(true);
      return;
    }
    setAiOpen(true);
    setAiLoading(true);
    setAiError(null);
    try {
      const headers = { 'Content-Type': 'application/json', ...(await getAuthHeaders()) };
      const res = await fetch('/api/ai/routine-optimize', {
        method: 'POST',
        headers,
        body: JSON.stringify({ context: buildAiContext() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Optimization failed');
      setAiSummary(json.summary || '');
      setAiSuggestions(Array.isArray(json.suggestions) ? json.suggestions : []);
    } catch (err: any) {
      setAiError(err?.message || 'Unable to generate routine suggestions.');
    } finally {
      setAiLoading(false);
    }
  };

  const applyAiSuggestion = (s: {
    title: string;
    startTime: string;
    endTime: string;
    categoryLabel: string;
    isBreak: boolean;
  }) => {
    let targetRoutineId = matchingRoutines[0]?.id || activeRoutines[0]?.id;
    if (!targetRoutineId) {
      const created = addRoutine({
        title: 'Daily Routine',
        cadence: 'daily',
        startTime: s.startTime,
        activeDays: [0, 1, 2, 3, 4, 5, 6],
      });
      targetRoutineId = created.id;
    }
    addRoutineItem(targetRoutineId, {
      title: s.title,
      startTime: s.startTime,
      endTime: s.endTime,
      categoryLabel: s.categoryLabel || 'Personal',
      isBreak: s.isBreak,
      repeatRule: 'none',
      repeatDays: [viewWeekday],
      reminderEnabled: true,
    });
    setAiSuggestions((prev) => prev.filter((x) => !(x.title === s.title && x.startTime === s.startTime)));
  };

  const statusMeta = (status: ReturnType<typeof getRoutineItemEffectiveStatus>) => {
    switch (status) {
      case 'current':
        return {
          label: t('statusCurrent'),
          cls: 'text-[#7C5CFC] dark:text-[#A78BFA] font-semibold',
        };
      case 'completed':
        return {
          label: t('statusCompleted'),
          cls: 'text-emerald-600 dark:text-emerald-400 font-medium',
        };
      case 'skipped':
        return {
          label: t('statusSkipped'),
          cls: 'text-[#64748B] dark:text-[#94A3B8]',
        };
      case 'missed':
        return {
          label: lang === 'bn' ? 'সময় পেরিয়েছে' : 'Past Window',
          cls: 'text-amber-600 dark:text-amber-400',
        };
      default:
        return {
          label: t('statusUpcoming'),
          cls: 'text-[#64748B] dark:text-[#94A3B8]',
        };
    }
  };

  return (
    <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#7C5CFC]" />
            <h2 className="text-base font-semibold">{t('dailyRoutine')}</h2>
            <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              · {DAY_NAMES[viewWeekday]} ({isWeekendView ? t('weekendRoutine') : t('weekdaysRoutine')})
            </span>
          </div>
          <p className="font-mono-tabular mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
            {completedCount}/{enrichedItems.length} {t('completedActivities')} · {upcomingCount} {t('upcomingActivities')}
            {currentItem ? ` · ${t('currentActivity')}: ${currentItem.item.title}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void runAiOptimize()}
            disabled={aiLoading || !data.settings.aiEnabled}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#172033] px-3 text-xs font-semibold text-[#7C5CFC] hover:border-[#7C5CFC] disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{aiLoading ? '...' : t('optimizeSchedule')}</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#7C5CFC] px-3.5 text-xs font-semibold text-white hover:bg-[#6D4AFF]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t('addActivity')}</span>
          </button>

          {compactHome && onOpenPlannerRoutines && (
            <button
              type="button"
              onClick={onOpenPlannerRoutines}
              className="text-xs font-semibold text-[#7C5CFC] hover:underline px-1"
            >
              {t('planner')}
            </button>
          )}
        </div>
      </div>

      {/* Filter & Routine Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-[#243047] pb-3">
        <div className="flex items-center gap-1">
          {(['all', 'upcoming', 'completed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterTab(tab)}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                filterTab === tab
                  ? 'bg-[#7C5CFC]/15 text-[#7C5CFC] dark:text-[#A78BFA]'
                  : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {tab === 'all'
                ? lang === 'bn'
                  ? `পূর্ণ দিন (${enrichedItems.length})`
                  : `All Day (${enrichedItems.length})`
                : tab === 'upcoming'
                ? `${t('upcomingActivities')} (${upcomingCount})`
                : `${t('completedActivities')} (${completedCount})`}
            </button>
          ))}
        </div>

        {activeRoutines.length > 0 && (
          <select
            value={selectedRoutineFilter}
            onChange={(e) => setSelectedRoutineFilter(e.target.value)}
            className="min-h-[34px] rounded-lg border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-2.5 text-xs"
            aria-label="Filter routine schedule"
          >
            <option value="auto">
              {lang === 'bn' ? `আজকের সক্রিয় রুটিন (${DAY_NAMES[viewWeekday]})` : `Active for ${DAY_NAMES[viewWeekday]}`}
            </option>
            {activeRoutines.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title} ({r.cadence})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Current Activity Spotlight Banner */}
      {currentItem && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#7C5CFC]/50 bg-[#7C5CFC]/10 p-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => toggleRoutineItemToday(currentItem.item.id, viewDate)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7C5CFC] text-white hover:bg-[#6D4AFF]"
              aria-label={`Complete ${currentItem.item.title}`}
            >
              <CheckCircle2 className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7C5CFC] dark:text-[#A78BFA]">
                {t('currentActivity')} · <span className="font-mono-tabular">{currentItem.item.startTime} – {currentItem.item.endTime}</span>
              </p>
              <p className="truncate text-sm font-bold">{currentItem.item.title}</p>
              <p className="text-xs text-[#475569] dark:text-[#CBD5E1]">
                {currentItem.item.categoryLabel} · {computeDurationMinutes(currentItem.item.startTime, currentItem.item.endTime)}m
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setRescheduleItem(currentItem.item);
              setRescheduleStart(currentItem.item.startTime);
              setRescheduleEnd(currentItem.item.endTime);
            }}
            className="min-h-[36px] rounded-lg border border-[#7C5CFC]/40 bg-white dark:bg-[#111827] px-3 text-xs font-semibold text-[#7C5CFC]"
          >
            {t('reschedule')}
          </button>
        </div>
      )}

      {/* AI Optimizer Panel */}
      {aiOpen && (
        <div className="rounded-xl border border-[#7C5CFC]/40 bg-[#7C5CFC]/5 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#7C5CFC]">
              <Sparkles className="h-3.5 w-3.5" />
              {t('optimizeSchedule')} · {t('aiEstimate')}
            </span>
            <button
              type="button"
              onClick={() => setAiOpen(false)}
              className="text-xs text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
            >
              {t('close')}
            </button>
          </div>
          {aiError && <p className="text-xs text-rose-500">{aiError}</p>}
          {aiSummary && <p className="text-xs leading-relaxed text-[#475569] dark:text-[#CBD5E1]">{aiSummary}</p>}
          {aiSuggestions.length > 0 && (
            <div className="space-y-2">
              {aiSuggestions.map((s, idx) => (
                <div
                  key={`${s.startTime}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      <span className="font-mono-tabular text-[#7C5CFC] mr-2">
                        {s.startTime}–{s.endTime}
                      </span>
                      {s.title}
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {s.categoryLabel} · {s.reason}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => applyAiSuggestion(s)}
                    className="min-h-[34px] rounded-lg bg-[#7C5CFC] px-3 text-xs font-semibold text-white hover:bg-[#6D4AFF]"
                  >
                    + Add to Routine
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Chronological Timeline List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E2E8F0] dark:border-[#243047] p-5 text-center space-y-3">
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
            {enrichedItems.length === 0
              ? lang === 'bn'
                ? 'এই দিনের জন্য কোনো রুটিন ব্লক নেই। নিচে থেকে শুরু করুন বা টেমপ্লেট লোড করুন।'
                : 'No routine activities scheduled for this day yet. Add blocks or load a morning-to-night template.'
              : lang === 'bn'
              ? 'এই ফিল্টারে কোনো কার্যক্রম নেই।'
              : 'No activities in this filter view.'}
          </p>
          {enrichedItems.length === 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => loadStarterRoutine('weekday')}
                className="min-h-[40px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3.5 text-xs font-semibold hover:border-[#7C5CFC]"
              >
                + Load Weekday Routine
              </button>
              <button
                type="button"
                onClick={() => loadStarterRoutine('weekend')}
                className="min-h-[40px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3.5 text-xs font-semibold hover:border-[#7C5CFC]"
              >
                + Load Weekend Routine
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="divide-y divide-[#E2E8F0] dark:divide-[#243047]">
          {filteredItems.map(({ item, status }) => {
            const meta = statusMeta(status);
            const hasOverlap = overlapIds.has(item.id);
            const isCurrent = status === 'current';
            const isDone = status === 'completed';
            const isSkipped = status === 'skipped';

            return (
              <div
                key={item.id}
                className={`flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between ${
                  isCurrent ? 'rounded-xl bg-[#7C5CFC]/6 px-3 -mx-3' : ''
                }`}
              >
                <div className="flex min-w-0 items-start gap-3 sm:items-center">
                  <button
                    type="button"
                    onClick={() => toggleRoutineItemToday(item.id, viewDate)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#7C5CFC] hover:bg-[#7C5CFC]/10"
                    aria-label={`Toggle ${item.title}`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                    ) : (
                      <Circle className={`h-5 w-5 ${isCurrent ? 'text-[#7C5CFC]' : 'text-[#64748B]'}`} />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-mono-tabular text-xs font-semibold text-[#7C5CFC] dark:text-[#A78BFA]">
                        {item.startTime} – {item.endTime}
                      </span>
                      <span className={`text-xs ${meta.cls}`}>· {meta.label}</span>
                      {hasOverlap && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-amber-500">
                          <AlertTriangle className="h-3 w-3" />
                          Overlap
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-0.5 flex items-center gap-1.5 text-sm font-medium ${
                        isDone || isSkipped ? 'line-through text-[#64748B]' : ''
                      }`}
                    >
                      {item.isBreak && <Coffee className="h-3.5 w-3.5 shrink-0 text-emerald-500" />}
                      <span className="truncate">{item.title}</span>
                    </p>

                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                      {item.categoryLabel} · {computeDurationMinutes(item.startTime, item.endTime)}m
                      {item.repeatRule !== 'none' ? ` · ${item.repeatRule}` : ''}
                    </p>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex items-center gap-1 pl-12 sm:pl-0 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      updateRoutineItem(item.id, { reminderEnabled: !item.reminderEnabled })
                    }
                    className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                      item.reminderEnabled
                        ? 'text-[#7C5CFC] bg-[#7C5CFC]/10'
                        : 'text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#172033]'
                    }`}
                    title={item.reminderEnabled ? `Reminder ${item.reminderMinutesBefore}m before` : 'Enable reminder'}
                    aria-label="Toggle reminder"
                  >
                    {item.reminderEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRescheduleItem(item);
                      setRescheduleStart(item.startTime);
                      setRescheduleEnd(item.endTime);
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#172033] hover:text-[#7C5CFC]"
                    title={t('reschedule')}
                    aria-label={t('reschedule')}
                  >
                    <Clock className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#172033] hover:text-[#7C5CFC]"
                    title={t('edit')}
                    aria-label={t('edit')}
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => skipRoutineItemToday(item.id, viewDate)}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                      isSkipped
                        ? 'text-amber-500 bg-amber-500/10'
                        : 'text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#172033]'
                    }`}
                    title={isSkipped ? 'Undo skip' : 'Skip today'}
                    aria-label="Skip today"
                  >
                    <SkipForward className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteRoutineItem(item.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-rose-500/10 hover:text-rose-500"
                    title={t('delete')}
                    aria-label={t('delete')}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Routine Item Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {editingItem ? t('edit') : t('addActivity')}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B]"
                aria-label={t('close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder={lang === 'bn' ? 'কাজের নাম (যেমন: গভীর অধ্যয়ন)...' : 'Activity name (e.g., Deep Work, Morning Walk)...'}
                autoFocus
                className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3.5 py-2.5 text-sm focus:border-[#7C5CFC] focus:outline-none"
              />

              {activeRoutines.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs text-[#64748B] dark:text-[#94A3B8]">Routine Group</label>
                  <select
                    value={formRoutineId}
                    onChange={(e) => setFormRoutineId(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 text-xs"
                  >
                    {activeRoutines.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} ({r.cadence})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs text-[#64748B] dark:text-[#94A3B8]">Start Time</label>
                  <input
                    type="time"
                    value={formStart}
                    onChange={(e) => setFormStart(e.target.value)}
                    className="font-mono-tabular min-h-[42px] w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#64748B] dark:text-[#94A3B8]">End Time</label>
                  <input
                    type="time"
                    value={formEnd}
                    onChange={(e) => setFormEnd(e.target.value)}
                    className="font-mono-tabular min-h-[42px] w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs text-[#64748B] dark:text-[#94A3B8]">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 text-xs"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#64748B] dark:text-[#94A3B8]">{t('repeat')}</label>
                  <select
                    value={formRepeatRule}
                    onChange={(e) => handleRepeatRuleChange(e.target.value as RoutineItem['repeatRule'])}
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 text-xs"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekdays">Weekdays</option>
                    <option value="weekends">Weekends</option>
                    <option value="custom">Custom Days</option>
                    <option value="none">One-time</option>
                  </select>
                </div>
              </div>

              <div>
                <span className="mb-1 flex items-center gap-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  <Repeat className="h-3 w-3" /> Active Days
                </span>
                <div className="grid grid-cols-7 gap-1">
                  {DAY_NAMES.map((dn, idx) => {
                    const active = formRepeatDays.includes(idx);
                    return (
                      <button
                        key={dn}
                        type="button"
                        onClick={() => {
                          setFormRepeatRule('custom');
                          setFormRepeatDays((prev) =>
                            prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx].sort()
                          );
                        }}
                        className={`min-h-[34px] rounded-lg border text-[11px] font-semibold ${
                          active
                            ? 'border-[#7C5CFC] bg-[#7C5CFC] text-white'
                            : 'border-[#E2E8F0] dark:border-[#243047] text-[#64748B]'
                        }`}
                      >
                        {dn}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formIsBreak}
                    onChange={(e) => setFormIsBreak(e.target.checked)}
                    className="h-4 w-4 accent-[#7C5CFC]"
                  />
                  <span>Break / Rest Block</span>
                </label>

                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={formReminderEnabled}
                      onChange={(e) => setFormReminderEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#7C5CFC]"
                    />
                    <span>Notify</span>
                  </label>
                  {formReminderEnabled && (
                    <select
                      value={formReminderMinutes}
                      onChange={(e) => setFormReminderMinutes(Number(e.target.value))}
                      className="rounded-lg border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-2 py-1"
                    >
                      <option value={0}>At start</option>
                      <option value={5}>5m before</option>
                      <option value={10}>10m before</option>
                      <option value={15}>15m before</option>
                    </select>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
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

      {/* Reschedule Modal */}
      {rescheduleItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">{t('reschedule')}</h3>
              <button
                type="button"
                onClick={() => setRescheduleItem(null)}
                className="text-[#64748B]"
                aria-label={t('close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm font-medium">{rescheduleItem.title}</p>

            <div className="flex gap-2">
              {[15, 30, 60].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => {
                    setRescheduleStart(shiftTimeHHmm(rescheduleStart, delta));
                    setRescheduleEnd(shiftTimeHHmm(rescheduleEnd, delta));
                  }}
                  className="min-h-[36px] flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] text-xs font-semibold hover:border-[#7C5CFC]"
                >
                  +{delta}m
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                value={rescheduleStart}
                onChange={(e) => setRescheduleStart(e.target.value)}
                className="font-mono-tabular min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 text-xs"
              />
              <input
                type="time"
                value={rescheduleEnd}
                onChange={(e) => setRescheduleEnd(e.target.value)}
                className="font-mono-tabular min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRescheduleItem(null)}
                className="min-h-[40px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-4 text-xs font-semibold"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const safeEnd = rescheduleEnd > rescheduleStart ? rescheduleEnd : shiftTimeHHmm(rescheduleStart, 30);
                  rescheduleRoutineItem(rescheduleItem.id, rescheduleStart, safeEnd);
                  setRescheduleItem(null);
                }}
                className="min-h-[40px] rounded-xl bg-[#7C5CFC] px-4 text-xs font-semibold text-white hover:bg-[#6D4AFF]"
              >
                {t('save')}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
