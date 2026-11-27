import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../../lib/firebase';
import {
  AiConversation,
  AiMemory,
  AiMessage,
  Attachment,
  BackupRecord,
  Budget,
  CalendarEvent,
  CurrencyCode,
  Goal,
  Habit,
  HabitLog,
  LearningCourse,
  LearningSession,
  LifeOSDataSnapshot,
  Milestone,
  Note,
  PendingAiAction,
  Reminder,
  Routine,
  RoutineItem,
  SavingsGoal,
  Subscription,
  Subtask,
  Task,
  TaskPriority,
  TaskStatus,
  Transaction,
  UserSettings,
} from '../types/lifeos';
import {
  computeChecksum,
  createEmptySnapshot,
  loadLocalSnapshot,
  saveLocalSnapshot,
} from '../database/localDb';
import {
  addDays,
  computeDurationMinutes,
  computeHabitStats,
  getCurrentHHmmInZone,
  getLocalDateStr,
  getMonthKey,
  getWeekdayInZone,
  newUuid,
  parseCsvRows,
  parseMoneyToMinor,
  shiftTimeHHmm,
  timeToMinutes,
} from '../utils/dateAndMoney';
import type { ClientLifeContext } from '../../server/aiService';

interface LifeOSContextValue {
  ready: boolean;
  data: LifeOSDataSnapshot;
  isOnline: boolean;
  user: User | null;
  syncStatus: 'idle' | 'syncing' | 'error';
  lastSyncedAt: string | null;
  syncError: string | null;
  isLocked: boolean;
  setLocked: (locked: boolean) => void;
  getAuthHeaders: () => Promise<Record<string, string>>;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  syncWithCloud: () => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => void;

  // Tasks & Subtasks
  addTask: (input: Partial<Task> & { title: string }) => Task;
  updateTask: (id: string, patch: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  bulkUpdateTasks: (ids: string[], patch: Partial<Task>) => void;
  addSubtask: (taskId: string, title: string) => void;
  toggleSubtask: (subtaskId: string) => void;
  deleteSubtask: (subtaskId: string) => void;

  // Routines & Planner
  addRoutine: (input: {
    title: string;
    cadence: string;
    startTime: string;
    activeDays: number[];
    isTemplate?: boolean;
    items?: Array<{
      title: string;
      startTime?: string;
      endTime?: string;
      categoryLabel?: string;
      durationMinutes?: number;
      isBreak?: boolean;
      repeatRule?: RoutineItem['repeatRule'];
      repeatDays?: number[];
      reminderEnabled?: boolean;
      reminderMinutesBefore?: number;
    }>;
  }) => Routine;
  updateRoutine: (id: string, patch: Partial<Routine>) => void;
  deleteRoutine: (id: string) => void;
  addRoutineItem: (
    routineId: string,
    input:
      | string
      | {
          title: string;
          startTime?: string;
          endTime?: string;
          categoryLabel?: string;
          durationMinutes?: number;
          isBreak?: boolean;
          repeatRule?: RoutineItem['repeatRule'];
          repeatDays?: number[];
          reminderEnabled?: boolean;
          reminderMinutesBefore?: number;
        },
    durationMinutesFallback?: number,
    isBreakFallback?: boolean
  ) => void;
  updateRoutineItem: (itemId: string, patch: Partial<RoutineItem>) => void;
  rescheduleRoutineItem: (itemId: string, newStartTime: string, newEndTime: string) => void;
  toggleRoutineItemToday: (itemId: string, targetDate?: string) => void;
  skipRoutineItemToday: (itemId: string, targetDate?: string) => void;
  deleteRoutineItem: (itemId: string) => void;

  // Calendar & Reminders
  addCalendarEvent: (input: Partial<CalendarEvent> & { title: string; eventDate: string }) => CalendarEvent;
  deleteCalendarEvent: (id: string) => void;
  addReminder: (input: { title: string; triggerAt: string; entityType?: string; entityId?: string | null }) => void;
  dismissReminder: (id: string) => void;
  deleteReminder: (id: string) => void;

  // Habits
  addHabit: (input: { title: string; frequencyType: 'daily' | 'weekly' | 'custom'; customDays: number[]; reminderTime?: string | null; notes?: string; goalId?: string | null }) => void;
  deleteHabit: (id: string) => void;
  toggleHabitLog: (habitId: string, localDate: string, note?: string) => void;

  // Goals & Milestones
  addGoal: (input: Partial<Goal> & { title: string }) => Goal;
  updateGoal: (id: string, patch: Partial<Goal>) => void;
  deleteGoal: (id: string) => void;
  addMilestone: (goalId: string, title: string, dueDate?: string | null) => void;
  toggleMilestone: (milestoneId: string) => void;
  deleteMilestone: (milestoneId: string) => void;

  // Learning & Notes
  addCourse: (input: { title: string; kind: 'course' | 'book'; platform: string; totalUnits: number }) => void;
  updateCourse: (id: string, patch: Partial<LearningCourse>) => void;
  deleteCourse: (id: string) => void;
  addLearningSession: (input: { topic: string; durationMinutes: number; courseId?: string | null; sessionType: 'learning' | 'focus' | 'revision'; revisionDueDate?: string | null; notes?: string }) => void;
  addNote: (input: { title: string; contentMd: string; categoryLabel: string; courseId?: string | null; tags?: string[] }) => Note;
  updateNote: (id: string, patch: Partial<Note>, tags?: string[]) => void;
  deleteNote: (id: string) => void;
  addAttachment: (entityType: 'task' | 'note', entityId: string, file: File) => Promise<void>;
  deleteAttachment: (id: string) => void;

  // Finance
  addTransaction: (input: { kind: 'income' | 'expense'; categoryName: string; amountMajor: number; currency: CurrencyCode; occurredDate: string; note?: string; isRecurring?: boolean }) => void;
  deleteTransaction: (id: string) => void;
  importTransactionsCsv: (csvText: string) => number;
  upsertBudget: (categoryName: string, monthKey: string, limitMajor: number, currency: CurrencyCode) => void;
  addSavingsGoal: (input: { title: string; targetMajor: number; savedMajor: number; currency: CurrencyCode; targetDate?: string | null }) => void;
  contributeSavings: (id: string, deltaMajor: number) => void;
  deleteSavingsGoal: (id: string) => void;
  addSubscription: (input: { name: string; amountMajor: number; currency: CurrencyCode; billingCycle: 'monthly' | 'yearly'; nextBillingDate: string }) => void;
  toggleSubscription: (id: string) => void;
  deleteSubscription: (id: string) => void;

  // AI Assistant & Memories
  ensureConversation: () => AiConversation;
  appendAiMessage: (conversationId: string, role: 'user' | 'model', content: string, isVoiceInput?: boolean, pendingActions?: PendingAiAction[]) => AiMessage;
  resolvePendingAiAction: (messageId: string, actionId: string, approved: boolean) => void;
  addAiMemory: (memoryKey: string, content: string) => void;
  toggleAiMemory: (id: string) => void;
  deleteAiMemory: (id: string) => void;
  clearAiHistory: () => void;
  buildAiContext: () => ClientLifeContext;

  // Backup & Restore
  exportFullBackupJson: () => Promise<string>;
  importBackupJson: (jsonText: string) => Promise<void>;
  clearAllLocalData: () => Promise<void>;
}

const LifeOSContext = createContext<LifeOSContextValue | null>(null);

export const LifeOSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<LifeOSDataSnapshot>(() => createEmptySnapshot());
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [user, setUser] = useState<User | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'error'>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isLocked, setLocked] = useState(false);

  const dataRef = useRef(data);
  dataRef.current = data;

  // Load local IndexedDB snapshot first (offline-first source of truth)
  useEffect(() => {
    let active = true;
    loadLocalSnapshot().then((loaded) => {
      if (!active) return;
      setData(loaded);
      if (loaded.settings.pinHash) {
        setLocked(true);
      }
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist every snapshot change to IndexedDB
  useEffect(() => {
    if (!ready) return;
    void saveLocalSnapshot(data);
  }, [data, ready]);

  // Apply Dark / Light / System theme cleanly
  useEffect(() => {
    const applyTheme = () => {
      const mode = data.settings.theme;
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const useDark = mode === 'dark' || (mode === 'system' && prefersDark);
      document.documentElement.classList.toggle('dark', useDark);
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', useDark ? '#0A0F1E' : '#F8FAFC');
      }
    };
    applyTheme();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', applyTheme);
    return () => mq.removeEventListener('change', applyTheme);
  }, [data.settings.theme]);

  // Connectivity listener
  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u) {
        setData((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            userId: u.uid,
            displayName: prev.settings.displayName === 'Personal Workspace' && u.displayName ? u.displayName : prev.settings.displayName,
          },
        }));
      }
    });
    return () => unsub();
  }, []);

  // In-app scheduled reminder & routine activity watcher
  useEffect(() => {
    if (!ready) return;
    const checkReminders = () => {
      const now = new Date();
      const tz = dataRef.current.settings.timezone || 'Asia/Dhaka';
      const today = getLocalDateStr(tz, now);
      const timeNow = getCurrentHHmmInZone(tz, now);
      const currentStamp = `${today}T${timeNow}`;
      const nowMinutes = timeToMinutes(timeNow);
      const todayWeekday = getWeekdayInZone(today);

      const due = dataRef.current.reminders.filter(
        (r) => !r.deletedAt && r.status === 'scheduled' && r.triggerAt <= currentStamp
      );

      // Check routine items with reminders enabled for today's weekday
      const activeRoutineIds = new Set(
        dataRef.current.routines
          .filter((r) => !r.deletedAt && (!Array.isArray(r.activeDays) || r.activeDays.includes(todayWeekday)))
          .map((r) => r.id)
      );

      const dueRoutineItems = dataRef.current.routine_items.filter((item) => {
        if (item.deletedAt || !item.reminderEnabled) return false;
        if (!activeRoutineIds.has(item.routineId)) return false;
        if (Array.isArray(item.repeatDays) && item.repeatDays.length > 0 && !item.repeatDays.includes(todayWeekday)) {
          return false;
        }
        if (item.lastCompletedDate === today || item.skippedDate === today) return false;
        const startMins = timeToMinutes(item.startTime);
        const lead = item.reminderMinutesBefore ?? 5;
        const triggerMins = startMins - lead;
        if (nowMinutes < triggerMins || nowMinutes > startMins + 1) return false;

        const alreadyLogged = dataRef.current.notification_logs.some(
          (l) => l.reminderId === item.id && l.deliveredAt.slice(0, 10) === today
        );
        return !alreadyLogged;
      });

      if (due.length === 0 && dueRoutineItems.length === 0) return;

      const newLogs = [
        ...due.map((d) => ({
          id: newUuid(),
          userId: dataRef.current.settings.userId,
          reminderId: d.id,
          title: d.title,
          status: 'delivered',
          deliveredAt: new Date().toISOString(),
        })),
        ...dueRoutineItems.map((it) => ({
          id: newUuid(),
          userId: dataRef.current.settings.userId,
          reminderId: it.id,
          title: `Routine: ${it.title} (${it.startTime})`,
          status: 'delivered',
          deliveredAt: new Date().toISOString(),
        })),
      ];

      setData((prev) => ({
        ...prev,
        reminders: prev.reminders.map((r) =>
          due.some((d) => d.id === r.id) ? { ...r, status: 'fired', updatedAt: new Date().toISOString() } : r
        ),
        notification_logs: [...newLogs, ...prev.notification_logs].slice(0, 120),
      }));

      if (
        dataRef.current.settings.notificationsEnabled &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        due.forEach((d) => {
          new Notification('LifeOS Reminder', { body: d.title });
        });
        dueRoutineItems.forEach((it) => {
          new Notification('LifeOS Daily Routine', {
            body: `${it.title} starts at ${it.startTime} (${it.categoryLabel})`,
          });
        });
      }
    };

    checkReminders();
    const timer = setInterval(checkReminders, 30000);
    return () => clearInterval(timer);
  }, [ready]);

  const enqueueMutation = useCallback(
    (
      prev: LifeOSDataSnapshot,
      tableName: string,
      recordId: string,
      operation: 'upsert' | 'delete',
      payload: Record<string, unknown> | null
    ): LifeOSDataSnapshot['sync_queue'] => {
      const now = new Date().toISOString();
      const filtered = prev.sync_queue.filter((q) => !(q.tableName === tableName && q.recordId === recordId && q.status === 'pending'));
      return [
        ...filtered,
        {
          id: newUuid(),
          userId: prev.settings.userId,
          tableName,
          recordId,
          operation,
          payload,
          status: 'pending',
          retryCount: 0,
          createdAt: now,
          updatedAt: now,
        },
      ];
    },
    []
  );

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const current = auth.currentUser;
    if (!current) return {};
    const token = await current.getIdToken();
    return { Authorization: `Bearer ${token}` };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleAuthProvider);
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const syncWithCloud = useCallback(async () => {
    if (!auth.currentUser || !isOnline) return;
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(await getAuthHeaders()),
      };

      // 1. Push settings
      await fetch('/api/sync/settings', {
        method: 'POST',
        headers,
        body: JSON.stringify(dataRef.current.settings),
      });

      // 2. Push pending queue items
      const pending = dataRef.current.sync_queue.filter((q) => q.status === 'pending');
      if (pending.length > 0) {
        const pushRes = await fetch('/api/sync/push', {
          method: 'POST',
          headers,
          body: JSON.stringify({ operations: pending.slice(0, 200) }),
        });
        if (!pushRes.ok) {
          throw new Error('Failed to push local changes to Cloud SQL.');
        }
        const { appliedIds } = (await pushRes.json()) as { appliedIds: string[] };
        setData((prev) => ({
          ...prev,
          sync_queue: prev.sync_queue.filter((q) => !appliedIds.includes(q.id)),
        }));
      }

      // 3. Pull remote changes and merge by updatedAt
      const pullRes = await fetch('/api/sync/pull', { headers });
      if (!pullRes.ok) {
        throw new Error('Failed to pull remote records from Cloud SQL.');
      }
      const pulled = (await pullRes.json()) as { tables: Record<string, any[]>; settings: Partial<UserSettings> | null; pulledAt: string };

      setData((prev) => {
        const mergeRows = <T extends { id: string; updatedAt?: string }>(localRows: T[], remoteRows: T[] = []): T[] => {
          const map = new Map<string, T>();
          for (const r of localRows) map.set(r.id, r);
          for (const rem of remoteRows) {
            const loc = map.get(rem.id);
            if (!loc || new Date(rem.updatedAt || 0).getTime() >= new Date(loc.updatedAt || 0).getTime()) {
              map.set(rem.id, rem);
            }
          }
          return Array.from(map.values());
        };

        return {
          ...prev,
          tasks: mergeRows(prev.tasks, pulled.tables.tasks),
          subtasks: mergeRows(prev.subtasks, pulled.tables.subtasks),
          routines: mergeRows(prev.routines, pulled.tables.routines),
          routine_items: mergeRows(prev.routine_items, pulled.tables.routine_items),
          calendar_events: mergeRows(prev.calendar_events, pulled.tables.calendar_events),
          reminders: mergeRows(prev.reminders, pulled.tables.reminders),
          habits: mergeRows(prev.habits, pulled.tables.habits),
          habit_logs: mergeRows(prev.habit_logs, pulled.tables.habit_logs),
          goals: mergeRows(prev.goals, pulled.tables.goals),
          milestones: mergeRows(prev.milestones, pulled.tables.milestones),
          learning_courses: mergeRows(prev.learning_courses, pulled.tables.learning_courses),
          learning_sessions: mergeRows(prev.learning_sessions, pulled.tables.learning_sessions),
          notes: mergeRows(prev.notes, pulled.tables.notes),
          transactions: mergeRows(prev.transactions, pulled.tables.transactions),
          budgets: mergeRows(prev.budgets, pulled.tables.budgets),
          savings_goals: mergeRows(prev.savings_goals, pulled.tables.savings_goals),
          subscriptions: mergeRows(prev.subscriptions, pulled.tables.subscriptions),
          ai_conversations: mergeRows(prev.ai_conversations, pulled.tables.ai_conversations),
          ai_messages: mergeRows(prev.ai_messages, pulled.tables.ai_messages),
          ai_memories: mergeRows(prev.ai_memories, pulled.tables.ai_memories),
        };
      });

      setLastSyncedAt(pulled.pulledAt);
      setSyncStatus('idle');
    } catch (err: any) {
      setSyncError(err?.message || 'Sync error');
      setSyncStatus('error');
    }
  }, [getAuthHeaders, isOnline]);

  // Auto-sync when coming online while signed in
  useEffect(() => {
    if (ready && isOnline && user) {
      void syncWithCloud();
    }
  }, [ready, isOnline, user, syncWithCloud]);

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  // --- Tasks ---
  const addTask = useCallback((input: Partial<Task> & { title: string }): Task => {
    const now = new Date().toISOString();
    const task: Task = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      categoryId: null,
      goalId: input.goalId ?? null,
      title: input.title.trim(),
      description: input.description || '',
      categoryLabel: input.categoryLabel || 'Personal',
      priority: input.priority || 'medium',
      status: input.status || 'todo',
      startAt: input.startAt ?? null,
      dueDate: input.dueDate ?? getLocalDateStr(dataRef.current.settings.timezone),
      dueTime: input.dueTime ?? null,
      estimatedMinutes: input.estimatedMinutes || 30,
      actualMinutes: input.actualMinutes || 0,
      recurrenceRule: input.recurrenceRule || 'none',
      notes: input.notes || '',
      isTop3: Boolean(input.isTop3),
      historyLog: [{ at: now, action: 'Created task' }],
      completedAt: input.status === 'done' ? now : null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    setData((prev) => ({
      ...prev,
      tasks: [task, ...prev.tasks],
      sync_queue: enqueueMutation(prev, 'tasks', task.id, 'upsert', task as unknown as Record<string, unknown>),
    }));
    return task;
  }, [enqueueMutation]);

  const updateTask = useCallback((id: string, patch: Partial<Task>) => {
    const now = new Date().toISOString();
    setData((prev) => {
      let updatedTask: Task | null = null;
      const tasks = prev.tasks.map((t) => {
        if (t.id !== id) return t;
        const nextStatus = patch.status ?? t.status;
        const historyEntry = patch.status && patch.status !== t.status
          ? { at: now, action: `Status -> ${patch.status}` }
          : { at: now, action: 'Updated details' };
        updatedTask = {
          ...t,
          ...patch,
          completedAt: nextStatus === 'done' ? (t.completedAt || now) : null,
          historyLog: [...t.historyLog.slice(-19), historyEntry],
          updatedAt: now,
        };
        return updatedTask;
      });
      return {
        ...prev,
        tasks,
        sync_queue: updatedTask ? enqueueMutation(prev, 'tasks', id, 'upsert', updatedTask as unknown as Record<string, unknown>) : prev.sync_queue,
      };
    });
  }, [enqueueMutation]);

  const deleteTask = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, deletedAt: now, updatedAt: now } : t)),
      sync_queue: enqueueMutation(prev, 'tasks', id, 'delete', null),
    }));
  }, [enqueueMutation]);

  const bulkUpdateTasks = useCallback((ids: string[], patch: Partial<Task>) => {
    ids.forEach((id) => updateTask(id, patch));
  }, [updateTask]);

  const addSubtask = useCallback((taskId: string, title: string) => {
    const now = new Date().toISOString();
    const sub: Subtask = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      taskId,
      title: title.trim(),
      isCompleted: false,
      sortOrder: dataRef.current.subtasks.filter((s) => s.taskId === taskId).length,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    setData((prev) => ({
      ...prev,
      subtasks: [...prev.subtasks, sub],
      sync_queue: enqueueMutation(prev, 'subtasks', sub.id, 'upsert', sub as unknown as Record<string, unknown>),
    }));
  }, [enqueueMutation]);

  const toggleSubtask = useCallback((subtaskId: string) => {
    const now = new Date().toISOString();
    setData((prev) => {
      let changed: Subtask | null = null;
      const subtasks = prev.subtasks.map((s) => {
        if (s.id !== subtaskId) return s;
        changed = { ...s, isCompleted: !s.isCompleted, updatedAt: now };
        return changed;
      });
      return {
        ...prev,
        subtasks,
        sync_queue: changed ? enqueueMutation(prev, 'subtasks', subtaskId, 'upsert', changed as unknown as Record<string, unknown>) : prev.sync_queue,
      };
    });
  }, [enqueueMutation]);

  const deleteSubtask = useCallback((subtaskId: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      subtasks: prev.subtasks.map((s) => (s.id === subtaskId ? { ...s, deletedAt: now, updatedAt: now } : s)),
      sync_queue: enqueueMutation(prev, 'subtasks', subtaskId, 'delete', null),
    }));
  }, [enqueueMutation]);

  // --- Routines ---
  const addRoutine = useCallback(
    (input: {
      title: string;
      cadence: string;
      startTime: string;
      activeDays: number[];
      isTemplate?: boolean;
      items?: Array<{
        title: string;
        startTime?: string;
        endTime?: string;
        categoryLabel?: string;
        durationMinutes?: number;
        isBreak?: boolean;
        repeatRule?: RoutineItem['repeatRule'];
        repeatDays?: number[];
        reminderEnabled?: boolean;
        reminderMinutesBefore?: number;
      }>;
    }): Routine => {
      const now = new Date().toISOString();
      const routine: Routine = {
        id: newUuid(),
        userId: dataRef.current.settings.userId,
        title: input.title,
        cadence: input.cadence,
        isTemplate: Boolean(input.isTemplate),
        startTime: input.startTime,
        activeDays: input.activeDays,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      let cursorTime = input.startTime || '07:00';
      const items: RoutineItem[] = (input.items || []).map((it, idx) => {
        const startT = it.startTime || cursorTime;
        const dur = it.durationMinutes ?? (it.endTime ? computeDurationMinutes(startT, it.endTime) : 30);
        const endT = it.endTime || shiftTimeHHmm(startT, dur);
        cursorTime = endT;
        return {
          id: newUuid(),
          userId: dataRef.current.settings.userId,
          routineId: routine.id,
          title: it.title,
          startTime: startT,
          endTime: endT,
          categoryLabel: it.categoryLabel || (it.isBreak ? 'Break' : 'Personal'),
          durationMinutes: dur,
          isBreak: Boolean(it.isBreak),
          repeatRule: it.repeatRule || (input.cadence === 'weekdays' ? 'weekdays' : input.cadence === 'weekends' ? 'weekends' : 'daily'),
          repeatDays: it.repeatDays || input.activeDays,
          reminderEnabled: Boolean(it.reminderEnabled),
          reminderMinutesBefore: it.reminderMinutesBefore ?? 5,
          sortOrder: idx,
          lastCompletedDate: null,
          skippedDate: null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };
      });
      setData((prev) => {
        let q = enqueueMutation(prev, 'routines', routine.id, 'upsert', routine as unknown as Record<string, unknown>);
        for (const item of items) {
          q = enqueueMutation({ ...prev, sync_queue: q }, 'routine_items', item.id, 'upsert', item as unknown as Record<string, unknown>);
        }
        return {
          ...prev,
          routines: [routine, ...prev.routines],
          routine_items: [...prev.routine_items, ...items],
          sync_queue: q,
        };
      });
      return routine;
    },
    [enqueueMutation]
  );

  const updateRoutine = useCallback((id: string, patch: Partial<Routine>) => {
    const now = new Date().toISOString();
    setData((prev) => {
      let changed: Routine | null = null;
      const routines = prev.routines.map((r) => {
        if (r.id !== id) return r;
        changed = { ...r, ...patch, updatedAt: now };
        return changed;
      });
      return {
        ...prev,
        routines,
        sync_queue: changed ? enqueueMutation(prev, 'routines', id, 'upsert', changed as unknown as Record<string, unknown>) : prev.sync_queue,
      };
    });
  }, [enqueueMutation]);

  const deleteRoutine = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      routines: prev.routines.map((r) => (r.id === id ? { ...r, deletedAt: now, updatedAt: now } : r)),
      sync_queue: enqueueMutation(prev, 'routines', id, 'delete', null),
    }));
  }, [enqueueMutation]);

  const addRoutineItem = useCallback(
    (
      routineId: string,
      input:
        | string
        | {
            title: string;
            startTime?: string;
            endTime?: string;
            categoryLabel?: string;
            durationMinutes?: number;
            isBreak?: boolean;
            repeatRule?: RoutineItem['repeatRule'];
            repeatDays?: number[];
            reminderEnabled?: boolean;
            reminderMinutesBefore?: number;
          },
      durationMinutesFallback = 30,
      isBreakFallback = false
    ) => {
      const now = new Date().toISOString();
      const parentRoutine = dataRef.current.routines.find((r) => r.id === routineId);
      const existing = dataRef.current.routine_items
        .filter((i) => !i.deletedAt && i.routineId === routineId)
        .sort((a, b) => a.startTime.localeCompare(b.startTime));
      const defaultStart = existing.length > 0 ? existing[existing.length - 1].endTime : (parentRoutine?.startTime || '08:00');

      const opts = typeof input === 'string'
        ? { title: input, durationMinutes: durationMinutesFallback, isBreak: isBreakFallback }
        : input;

      const startTime = opts.startTime || defaultStart;
      const durationMinutes = opts.durationMinutes ?? (opts.endTime ? computeDurationMinutes(startTime, opts.endTime) : 30);
      const endTime = opts.endTime || shiftTimeHHmm(startTime, durationMinutes);

      const item: RoutineItem = {
        id: newUuid(),
        userId: dataRef.current.settings.userId,
        routineId,
        title: opts.title.trim(),
        startTime,
        endTime,
        categoryLabel: opts.categoryLabel || (opts.isBreak ? 'Break' : 'Personal'),
        durationMinutes: computeDurationMinutes(startTime, endTime),
        isBreak: Boolean(opts.isBreak),
        repeatRule: opts.repeatRule || (parentRoutine?.cadence === 'weekdays' ? 'weekdays' : parentRoutine?.cadence === 'weekends' ? 'weekends' : 'daily'),
        repeatDays: opts.repeatDays || parentRoutine?.activeDays || [0, 1, 2, 3, 4, 5, 6],
        reminderEnabled: Boolean(opts.reminderEnabled),
        reminderMinutesBefore: opts.reminderMinutesBefore ?? 5,
        sortOrder: existing.length,
        lastCompletedDate: null,
        skippedDate: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      setData((prev) => ({
        ...prev,
        routine_items: [...prev.routine_items, item],
        sync_queue: enqueueMutation(prev, 'routine_items', item.id, 'upsert', item as unknown as Record<string, unknown>),
      }));
    },
    [enqueueMutation]
  );

  const updateRoutineItem = useCallback((itemId: string, patch: Partial<RoutineItem>) => {
    const now = new Date().toISOString();
    setData((prev) => {
      let changed: RoutineItem | null = null;
      const routine_items = prev.routine_items.map((it) => {
        if (it.id !== itemId) return it;
        const nextStart = patch.startTime ?? it.startTime;
        const nextEnd = patch.endTime ?? it.endTime;
        changed = {
          ...it,
          ...patch,
          startTime: nextStart,
          endTime: nextEnd,
          durationMinutes: computeDurationMinutes(nextStart, nextEnd),
          updatedAt: now,
        };
        return changed;
      });
      return {
        ...prev,
        routine_items,
        sync_queue: changed ? enqueueMutation(prev, 'routine_items', itemId, 'upsert', changed as unknown as Record<string, unknown>) : prev.sync_queue,
      };
    });
  }, [enqueueMutation]);

  const rescheduleRoutineItem = useCallback((itemId: string, newStartTime: string, newEndTime: string) => {
    updateRoutineItem(itemId, { startTime: newStartTime, endTime: newEndTime });
  }, [updateRoutineItem]);

  const toggleRoutineItemToday = useCallback((itemId: string, targetDate?: string) => {
    const today = targetDate || getLocalDateStr(dataRef.current.settings.timezone);
    const now = new Date().toISOString();
    setData((prev) => {
      let changed: RoutineItem | null = null;
      const routine_items = prev.routine_items.map((it) => {
        if (it.id !== itemId) return it;
        const done = it.lastCompletedDate === today;
        changed = {
          ...it,
          lastCompletedDate: done ? null : today,
          skippedDate: done ? it.skippedDate : null,
          updatedAt: now,
        };
        return changed;
      });
      return {
        ...prev,
        routine_items,
        sync_queue: changed ? enqueueMutation(prev, 'routine_items', itemId, 'upsert', changed as unknown as Record<string, unknown>) : prev.sync_queue,
      };
    });
  }, [enqueueMutation]);

  const skipRoutineItemToday = useCallback((itemId: string, targetDate?: string) => {
    const today = targetDate || getLocalDateStr(dataRef.current.settings.timezone);
    const now = new Date().toISOString();
    setData((prev) => {
      let changed: RoutineItem | null = null;
      const routine_items = prev.routine_items.map((it) => {
        if (it.id !== itemId) return it;
        const skipped = it.skippedDate === today;
        changed = {
          ...it,
          skippedDate: skipped ? null : today,
          lastCompletedDate: skipped ? it.lastCompletedDate : null,
          updatedAt: now,
        };
        return changed;
      });
      return {
        ...prev,
        routine_items,
        sync_queue: changed ? enqueueMutation(prev, 'routine_items', itemId, 'upsert', changed as unknown as Record<string, unknown>) : prev.sync_queue,
      };
    });
  }, [enqueueMutation]);

  const deleteRoutineItem = useCallback((itemId: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      routine_items: prev.routine_items.map((it) => (it.id === itemId ? { ...it, deletedAt: now, updatedAt: now } : it)),
      sync_queue: enqueueMutation(prev, 'routine_items', itemId, 'delete', null),
    }));
  }, [enqueueMutation]);

  // --- Calendar & Reminders ---
  const addCalendarEvent = useCallback((input: Partial<CalendarEvent> & { title: string; eventDate: string }): CalendarEvent => {
    const now = new Date().toISOString();
    const ev: CalendarEvent = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      taskId: input.taskId ?? null,
      title: input.title,
      description: input.description || '',
      eventDate: input.eventDate,
      startTime: input.startTime || '09:00',
      endTime: input.endTime || '10:00',
      timezone: input.timezone || dataRef.current.settings.timezone || 'Asia/Dhaka',
      isBreak: Boolean(input.isBreak),
      recurrenceRule: input.recurrenceRule || 'none',
      externalGcalId: input.externalGcalId ?? null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    setData((prev) => ({
      ...prev,
      calendar_events: [...prev.calendar_events, ev],
      sync_queue: enqueueMutation(prev, 'calendar_events', ev.id, 'upsert', ev as unknown as Record<string, unknown>),
    }));
    return ev;
  }, [enqueueMutation]);

  const deleteCalendarEvent = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      calendar_events: prev.calendar_events.map((e) => (e.id === id ? { ...e, deletedAt: now, updatedAt: now } : e)),
      sync_queue: enqueueMutation(prev, 'calendar_events', id, 'delete', null),
    }));
  }, [enqueueMutation]);

  const addReminder = useCallback((input: { title: string; triggerAt: string; entityType?: string; entityId?: string | null }) => {
    const now = new Date().toISOString();
    const rem: Reminder = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      entityType: input.entityType || 'custom',
      entityId: input.entityId ?? null,
      title: input.title,
      triggerAt: input.triggerAt,
      timezone: dataRef.current.settings.timezone || 'Asia/Dhaka',
      status: 'scheduled',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    setData((prev) => ({
      ...prev,
      reminders: [rem, ...prev.reminders],
      sync_queue: enqueueMutation(prev, 'reminders', rem.id, 'upsert', rem as unknown as Record<string, unknown>),
    }));
  }, [enqueueMutation]);

  const dismissReminder = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) => (r.id === id ? { ...r, status: 'dismissed', updatedAt: now } : r)),
    }));
  }, []);

  const deleteReminder = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) => (r.id === id ? { ...r, deletedAt: now, updatedAt: now } : r)),
      sync_queue: enqueueMutation(prev, 'reminders', id, 'delete', null),
    }));
  }, [enqueueMutation]);

  // --- Habits ---
  const addHabit = useCallback((input: { title: string; frequencyType: 'daily' | 'weekly' | 'custom'; customDays: number[]; reminderTime?: string | null; notes?: string; goalId?: string | null }) => {
    const now = new Date().toISOString();
    const habit: Habit = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      goalId: input.goalId ?? null,
      title: input.title.trim(),
      frequencyType: input.frequencyType,
      customDays: input.customDays,
      reminderTime: input.reminderTime ?? null,
      notes: input.notes || '',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    setData((prev) => ({
      ...prev,
      habits: [habit, ...prev.habits],
      sync_queue: enqueueMutation(prev, 'habits', habit.id, 'upsert', habit as unknown as Record<string, unknown>),
    }));
  }, [enqueueMutation]);

  const deleteHabit = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => (h.id === id ? { ...h, deletedAt: now, updatedAt: now } : h)),
      sync_queue: enqueueMutation(prev, 'habits', id, 'delete', null),
    }));
  }, [enqueueMutation]);

  const toggleHabitLog = useCallback((habitId: string, localDate: string, note = '') => {
    const now = new Date().toISOString();
    setData((prev) => {
      const existing = prev.habit_logs.find((l) => l.habitId === habitId && l.localDate === localDate && !l.deletedAt);
      if (existing) {
        const updated: HabitLog = { ...existing, completed: !existing.completed, note: note || existing.note, updatedAt: now };
        return {
          ...prev,
          habit_logs: prev.habit_logs.map((l) => (l.id === existing.id ? updated : l)),
          sync_queue: enqueueMutation(prev, 'habit_logs', updated.id, 'upsert', updated as unknown as Record<string, unknown>),
        };
      }
      const created: HabitLog = {
        id: newUuid(),
        userId: prev.settings.userId,
        habitId,
        localDate,
        completed: true,
        note,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      return {
        ...prev,
        habit_logs: [...prev.habit_logs, created],
        sync_queue: enqueueMutation(prev, 'habit_logs', created.id, 'upsert', created as unknown as Record<string, unknown>),
      };
    });
  }, [enqueueMutation]);

  // --- Goals & Milestones ---
  const recomputeGoalProgress = (goalId: string, milestones: Milestone[], tasks: Task[]): number => {
    const ms = milestones.filter((m) => m.goalId === goalId && !m.deletedAt);
    const ts = tasks.filter((t) => t.goalId === goalId && !t.deletedAt);
    const total = ms.length + ts.length;
    if (total === 0) return 0;
    const done = ms.filter((m) => m.isCompleted).length + ts.filter((t) => t.status === 'done').length;
    return Math.round((done / total) * 100);
  };

  const addGoal = useCallback((input: Partial<Goal> & { title: string }): Goal => {
    const now = new Date().toISOString();
    const goal: Goal = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      categoryId: null,
      title: input.title.trim(),
      description: input.description || '',
      horizon: input.horizon || 'short_term',
      categoryLabel: input.categoryLabel || 'Personal',
      targetDate: input.targetDate ?? null,
      progressPct: input.progressPct ?? 0,
      weeklyObjective: input.weeklyObjective || '',
      status: input.status || 'active',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    setData((prev) => ({
      ...prev,
      goals: [goal, ...prev.goals],
      sync_queue: enqueueMutation(prev, 'goals', goal.id, 'upsert', goal as unknown as Record<string, unknown>),
    }));
    return goal;
  }, [enqueueMutation]);

  const updateGoal = useCallback((id: string, patch: Partial<Goal>) => {
    const now = new Date().toISOString();
    setData((prev) => {
      let updated: Goal | null = null;
      const goals = prev.goals.map((g) => {
        if (g.id !== id) return g;
        updated = { ...g, ...patch, updatedAt: now };
        return updated;
      });
      return {
        ...prev,
        goals,
        sync_queue: updated ? enqueueMutation(prev, 'goals', id, 'upsert', updated as unknown as Record<string, unknown>) : prev.sync_queue,
      };
    });
  }, [enqueueMutation]);

  const deleteGoal = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => (g.id === id ? { ...g, deletedAt: now, updatedAt: now } : g)),
      sync_queue: enqueueMutation(prev, 'goals', id, 'delete', null),
    }));
  }, [enqueueMutation]);

  const addMilestone = useCallback((goalId: string, title: string, dueDate: string | null = null) => {
    const now = new Date().toISOString();
    const ms: Milestone = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      goalId,
      title: title.trim(),
      dueDate,
      isCompleted: false,
      sortOrder: dataRef.current.milestones.filter((m) => m.goalId === goalId).length,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    setData((prev) => {
      const nextMilestones = [...prev.milestones, ms];
      const pct = recomputeGoalProgress(goalId, nextMilestones, prev.tasks);
      const nextGoals = prev.goals.map((g) => (g.id === goalId ? { ...g, progressPct: pct, updatedAt: now } : g));
      return {
        ...prev,
        milestones: nextMilestones,
        goals: nextGoals,
        sync_queue: enqueueMutation(prev, 'milestones', ms.id, 'upsert', ms as unknown as Record<string, unknown>),
      };
    });
  }, [enqueueMutation]);

  const toggleMilestone = useCallback((milestoneId: string) => {
    const now = new Date().toISOString();
    setData((prev) => {
      let targetGoalId = '';
      let changed: Milestone | null = null;
      const nextMilestones = prev.milestones.map((m) => {
        if (m.id !== milestoneId) return m;
        targetGoalId = m.goalId;
        changed = { ...m, isCompleted: !m.isCompleted, updatedAt: now };
        return changed;
      });
      const pct = targetGoalId ? recomputeGoalProgress(targetGoalId, nextMilestones, prev.tasks) : 0;
      const nextGoals = prev.goals.map((g) => (g.id === targetGoalId ? { ...g, progressPct: pct, updatedAt: now } : g));
      return {
        ...prev,
        milestones: nextMilestones,
        goals: nextGoals,
        sync_queue: changed ? enqueueMutation(prev, 'milestones', milestoneId, 'upsert', changed as unknown as Record<string, unknown>) : prev.sync_queue,
      };
    });
  }, [enqueueMutation]);

  const deleteMilestone = useCallback((milestoneId: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      milestones: prev.milestones.map((m) => (m.id === milestoneId ? { ...m, deletedAt: now, updatedAt: now } : m)),
      sync_queue: enqueueMutation(prev, 'milestones', milestoneId, 'delete', null),
    }));
  }, [enqueueMutation]);

  // --- Learning & Notes ---
  const addCourse = useCallback((input: { title: string; kind: 'course' | 'book'; platform: string; totalUnits: number }) => {
    const now = new Date().toISOString();
    const course: LearningCourse = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      title: input.title,
      kind: input.kind,
      platform: input.platform,
      totalUnits: Math.max(1, input.totalUnits),
      completedUnits: 0,
      status: 'in_progress',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    setData((prev) => ({
      ...prev,
      learning_courses: [course, ...prev.learning_courses],
      sync_queue: enqueueMutation(prev, 'learning_courses', course.id, 'upsert', course as unknown as Record<string, unknown>),
    }));
  }, [enqueueMutation]);

  const updateCourse = useCallback((id: string, patch: Partial<LearningCourse>) => {
    const now = new Date().toISOString();
    setData((prev) => {
      let updated: LearningCourse | null = null;
      const learning_courses = prev.learning_courses.map((c) => {
        if (c.id !== id) return c;
        updated = { ...c, ...patch, updatedAt: now };
        return updated;
      });
      return {
        ...prev,
        learning_courses,
        sync_queue: updated ? enqueueMutation(prev, 'learning_courses', id, 'upsert', updated as unknown as Record<string, unknown>) : prev.sync_queue,
      };
    });
  }, [enqueueMutation]);

  const deleteCourse = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      learning_courses: prev.learning_courses.map((c) => (c.id === id ? { ...c, deletedAt: now, updatedAt: now } : c)),
      sync_queue: enqueueMutation(prev, 'learning_courses', id, 'delete', null),
    }));
  }, [enqueueMutation]);

  const addLearningSession = useCallback((input: { topic: string; durationMinutes: number; courseId?: string | null; sessionType: 'learning' | 'focus' | 'revision'; revisionDueDate?: string | null; notes?: string }) => {
    const now = new Date().toISOString();
    const session: LearningSession = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      courseId: input.courseId ?? null,
      topic: input.topic,
      durationMinutes: input.durationMinutes,
      sessionType: input.sessionType,
      revisionDueDate: input.revisionDueDate ?? null,
      notes: input.notes || '',
      startedAt: now,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    setData((prev) => ({
      ...prev,
      learning_sessions: [session, ...prev.learning_sessions],
      sync_queue: enqueueMutation(prev, 'learning_sessions', session.id, 'upsert', session as unknown as Record<string, unknown>),
    }));
  }, [enqueueMutation]);

  const addNote = useCallback((input: { title: string; contentMd: string; categoryLabel: string; courseId?: string | null; tags?: string[] }): Note => {
    const now = new Date().toISOString();
    const note: Note = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      categoryId: null,
      courseId: input.courseId ?? null,
      title: input.title,
      contentMd: input.contentMd,
      categoryLabel: input.categoryLabel || 'General',
      isBookmarked: false,
      aiSummary: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    setData((prev) => {
      let nextTags = [...prev.tags];
      const nextNoteTags = [...prev.note_tags];
      for (const rawTag of input.tags || []) {
        const clean = rawTag.trim();
        if (!clean) continue;
        let tagObj = nextTags.find((t) => t.name.toLowerCase() === clean.toLowerCase() && !t.deletedAt);
        if (!tagObj) {
          tagObj = { id: newUuid(), userId: prev.settings.userId, name: clean, createdAt: now, updatedAt: now, deletedAt: null };
          nextTags.push(tagObj);
        }
        nextNoteTags.push({
          id: newUuid(),
          userId: prev.settings.userId,
          noteId: note.id,
          tagId: tagObj.id,
          createdAt: now,
          updatedAt: now,
        });
      }
      return {
        ...prev,
        notes: [note, ...prev.notes],
        tags: nextTags,
        note_tags: nextNoteTags,
        sync_queue: enqueueMutation(prev, 'notes', note.id, 'upsert', note as unknown as Record<string, unknown>),
      };
    });
    return note;
  }, [enqueueMutation]);

  const updateNote = useCallback((id: string, patch: Partial<Note>, tagNames?: string[]) => {
    const now = new Date().toISOString();
    setData((prev) => {
      let updated: Note | null = null;
      const notes = prev.notes.map((n) => {
        if (n.id !== id) return n;
        updated = { ...n, ...patch, updatedAt: now };
        return updated;
      });
      let nextTags = [...prev.tags];
      let nextNoteTags = [...prev.note_tags];
      if (tagNames) {
        nextNoteTags = nextNoteTags.filter((nt) => nt.noteId !== id);
        for (const rawTag of tagNames) {
          const clean = rawTag.trim();
          if (!clean) continue;
          let tagObj = nextTags.find((t) => t.name.toLowerCase() === clean.toLowerCase() && !t.deletedAt);
          if (!tagObj) {
            tagObj = { id: newUuid(), userId: prev.settings.userId, name: clean, createdAt: now, updatedAt: now, deletedAt: null };
            nextTags.push(tagObj);
          }
          nextNoteTags.push({ id: newUuid(), userId: prev.settings.userId, noteId: id, tagId: tagObj.id, createdAt: now, updatedAt: now });
        }
      }
      return {
        ...prev,
        notes,
        tags: nextTags,
        note_tags: nextNoteTags,
        sync_queue: updated ? enqueueMutation(prev, 'notes', id, 'upsert', updated as unknown as Record<string, unknown>) : prev.sync_queue,
      };
    });
  }, [enqueueMutation]);

  const deleteNote = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      notes: prev.notes.map((n) => (n.id === id ? { ...n, deletedAt: now, updatedAt: now } : n)),
      sync_queue: enqueueMutation(prev, 'notes', id, 'delete', null),
    }));
  }, [enqueueMutation]);

  const addAttachment = useCallback(async (entityType: 'task' | 'note', entityId: string, file: File) => {
    if (file.size > 1_000_000) {
      throw new Error('Attachment must be 1 MB or smaller.');
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    const now = new Date().toISOString();
    const att: Attachment = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      entityType,
      entityId,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      dataUrl,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    setData((prev) => ({
      ...prev,
      attachments: [att, ...prev.attachments],
      sync_queue: enqueueMutation(prev, 'attachments', att.id, 'upsert', att as unknown as Record<string, unknown>),
    }));
  }, [enqueueMutation]);

  const deleteAttachment = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      attachments: prev.attachments.map((a) => (a.id === id ? { ...a, deletedAt: now, updatedAt: now } : a)),
      sync_queue: enqueueMutation(prev, 'attachments', id, 'delete', null),
    }));
  }, [enqueueMutation]);

  // --- Finance ---
  const addTransaction = useCallback((input: { kind: 'income' | 'expense'; categoryName: string; amountMajor: number; currency: CurrencyCode; occurredDate: string; note?: string; isRecurring?: boolean }) => {
    const now = new Date().toISOString();
    const tx: Transaction = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      categoryId: null,
      categoryName: input.categoryName || 'General',
      kind: input.kind,
      amountMinor: parseMoneyToMinor(input.amountMajor),
      currency: input.currency,
      occurredDate: input.occurredDate,
      note: input.note || '',
      isRecurring: Boolean(input.isRecurring),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    setData((prev) => ({
      ...prev,
      transactions: [tx, ...prev.transactions],
      sync_queue: enqueueMutation(prev, 'transactions', tx.id, 'upsert', tx as unknown as Record<string, unknown>),
    }));
  }, [enqueueMutation]);

  const deleteTransaction = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => (t.id === id ? { ...t, deletedAt: now, updatedAt: now } : t)),
      sync_queue: enqueueMutation(prev, 'transactions', id, 'delete', null),
    }));
  }, [enqueueMutation]);

  const importTransactionsCsv = useCallback((csvText: string): number => {
    const rows = parseCsvRows(csvText);
    let count = 0;
    const now = new Date().toISOString();
    const imported: Transaction[] = [];
    for (const r of rows) {
      const amount = parseFloat(r.amount || r.value || '0');
      if (!Number.isFinite(amount) || amount <= 0) continue;
      const kind = (r.kind || r.type || 'expense').toLowerCase() === 'income' ? 'income' : 'expense';
      const currency: CurrencyCode = (r.currency || 'BDT').toUpperCase() === 'USD' ? 'USD' : 'BDT';
      const occurredDate = (r.date || r.occurred_date || getLocalDateStr(dataRef.current.settings.timezone)).slice(0, 10);
      imported.push({
        id: newUuid(),
        userId: dataRef.current.settings.userId,
        categoryId: null,
        categoryName: r.category || 'Imported',
        kind,
        amountMinor: parseMoneyToMinor(amount),
        currency,
        occurredDate,
        note: r.note || r.description || '',
        isRecurring: false,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      });
      count++;
    }
    if (imported.length > 0) {
      setData((prev) => ({
        ...prev,
        transactions: [...imported, ...prev.transactions],
      }));
    }
    return count;
  }, []);

  const upsertBudget = useCallback((categoryName: string, monthKey: string, limitMajor: number, currency: CurrencyCode) => {
    const now = new Date().toISOString();
    setData((prev) => {
      const existing = prev.budgets.find(
        (b) => b.categoryName === categoryName && b.monthKey === monthKey && b.currency === currency && !b.deletedAt
      );
      if (existing) {
        const updated: Budget = { ...existing, limitMinor: parseMoneyToMinor(limitMajor), updatedAt: now };
        return {
          ...prev,
          budgets: prev.budgets.map((b) => (b.id === existing.id ? updated : b)),
          sync_queue: enqueueMutation(prev, 'budgets', updated.id, 'upsert', updated as unknown as Record<string, unknown>),
        };
      }
      const created: Budget = {
        id: newUuid(),
        userId: prev.settings.userId,
        categoryId: null,
        categoryName,
        monthKey,
        limitMinor: parseMoneyToMinor(limitMajor),
        currency,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      return {
        ...prev,
        budgets: [created, ...prev.budgets],
        sync_queue: enqueueMutation(prev, 'budgets', created.id, 'upsert', created as unknown as Record<string, unknown>),
      };
    });
  }, [enqueueMutation]);

  const addSavingsGoal = useCallback((input: { title: string; targetMajor: number; savedMajor: number; currency: CurrencyCode; targetDate?: string | null }) => {
    const now = new Date().toISOString();
    const sg: SavingsGoal = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      title: input.title,
      targetMinor: parseMoneyToMinor(input.targetMajor),
      savedMinor: parseMoneyToMinor(input.savedMajor),
      currency: input.currency,
      targetDate: input.targetDate ?? null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    setData((prev) => ({
      ...prev,
      savings_goals: [sg, ...prev.savings_goals],
      sync_queue: enqueueMutation(prev, 'savings_goals', sg.id, 'upsert', sg as unknown as Record<string, unknown>),
    }));
  }, [enqueueMutation]);

  const contributeSavings = useCallback((id: string, deltaMajor: number) => {
    const now = new Date().toISOString();
    const delta = parseMoneyToMinor(deltaMajor);
    setData((prev) => ({
      ...prev,
      savings_goals: prev.savings_goals.map((s) =>
        s.id === id ? { ...s, savedMinor: Math.max(0, s.savedMinor + delta), updatedAt: now } : s
      ),
    }));
  }, []);

  const deleteSavingsGoal = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      savings_goals: prev.savings_goals.map((s) => (s.id === id ? { ...s, deletedAt: now, updatedAt: now } : s)),
      sync_queue: enqueueMutation(prev, 'savings_goals', id, 'delete', null),
    }));
  }, [enqueueMutation]);

  const addSubscription = useCallback((input: { name: string; amountMajor: number; currency: CurrencyCode; billingCycle: 'monthly' | 'yearly'; nextBillingDate: string }) => {
    const now = new Date().toISOString();
    const sub: Subscription = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      name: input.name,
      amountMinor: parseMoneyToMinor(input.amountMajor),
      currency: input.currency,
      billingCycle: input.billingCycle,
      nextBillingDate: input.nextBillingDate,
      reminderDaysBefore: 3,
      active: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    setData((prev) => ({
      ...prev,
      subscriptions: [sub, ...prev.subscriptions],
      sync_queue: enqueueMutation(prev, 'subscriptions', sub.id, 'upsert', sub as unknown as Record<string, unknown>),
    }));
  }, [enqueueMutation]);

  const toggleSubscription = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.map((s) => (s.id === id ? { ...s, active: !s.active, updatedAt: now } : s)),
    }));
  }, []);

  const deleteSubscription = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.map((s) => (s.id === id ? { ...s, deletedAt: now, updatedAt: now } : s)),
      sync_queue: enqueueMutation(prev, 'subscriptions', id, 'delete', null),
    }));
  }, [enqueueMutation]);

  // --- AI Conversations, Memories & Confirmation Tool Runner ---
  const ensureConversation = useCallback((): AiConversation => {
    const existing = dataRef.current.ai_conversations.find((c) => !c.deletedAt);
    if (existing) return existing;
    const now = new Date().toISOString();
    const conv: AiConversation = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      title: 'LifeOS Assistant',
      language: dataRef.current.settings.language,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    setData((prev) => ({
      ...prev,
      ai_conversations: [conv, ...prev.ai_conversations],
    }));
    return conv;
  }, []);

  const appendAiMessage = useCallback((conversationId: string, role: 'user' | 'model', content: string, isVoiceInput = false, pendingActions: PendingAiAction[] = []): AiMessage => {
    const now = new Date().toISOString();
    const msg: AiMessage = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      conversationId,
      role,
      content,
      isVoiceInput,
      pendingActions,
      createdAt: now,
      updatedAt: now,
    };
    setData((prev) => ({
      ...prev,
      ai_messages: [...prev.ai_messages, msg],
    }));
    return msg;
  }, []);

  const resolvePendingAiAction = useCallback((messageId: string, actionId: string, approved: boolean) => {
    const targetMsg = dataRef.current.ai_messages.find((m) => m.id === messageId);
    const targetAction = targetMsg?.pendingActions.find((a) => a.id === actionId);
    if (!targetAction || targetAction.status !== 'pending') return;

    if (approved) {
      const args = targetAction.args;
      if (targetAction.toolName === 'create_task') {
        addTask({
          title: String(args.title || 'New Task'),
          categoryLabel: String(args.categoryLabel || 'Personal'),
          priority: (['high', 'medium', 'low'].includes(String(args.priority)) ? String(args.priority) : 'medium') as TaskPriority,
          dueDate: args.dueDate ? String(args.dueDate) : getLocalDateStr(dataRef.current.settings.timezone),
          dueTime: args.dueTime ? String(args.dueTime) : null,
          estimatedMinutes: Number(args.estimatedMinutes) || 30,
          isTop3: Boolean(args.isTop3),
        });
      } else if (targetAction.toolName === 'update_task' && args.taskId) {
        updateTask(String(args.taskId), {
          title: args.title ? String(args.title) : undefined,
          status: args.status ? (String(args.status) as TaskStatus) : undefined,
          priority: args.priority ? (String(args.priority) as TaskPriority) : undefined,
          dueDate: args.dueDate ? String(args.dueDate) : undefined,
        });
      } else if (targetAction.toolName === 'create_reminder') {
        addReminder({
          title: String(args.title || 'Reminder'),
          triggerAt: String(args.triggerAt || `${getLocalDateStr(dataRef.current.settings.timezone)}T09:00`),
        });
      } else if (targetAction.toolName === 'complete_habit' && args.habitId) {
        toggleHabitLog(
          String(args.habitId),
          String(args.localDate || getLocalDateStr(dataRef.current.settings.timezone))
        );
      } else if (targetAction.toolName === 'create_goal') {
        addGoal({
          title: String(args.title || 'New Goal'),
          horizon: args.horizon === 'long_term' ? 'long_term' : 'short_term',
          categoryLabel: String(args.categoryLabel || 'Personal'),
          targetDate: args.targetDate ? String(args.targetDate) : null,
        });
      } else if (targetAction.toolName === 'create_routine_item') {
        const activeRoutines = dataRef.current.routines.filter((r) => !r.deletedAt);
        let targetRoutineId = args.routineId ? String(args.routineId) : activeRoutines[0]?.id;
        if (!targetRoutineId) {
          const created = addRoutine({
            title: 'Daily Routine',
            cadence: 'daily',
            startTime: String(args.startTime || '07:00'),
            activeDays: [0, 1, 2, 3, 4, 5, 6],
          });
          targetRoutineId = created.id;
        }
        addRoutineItem(targetRoutineId, {
          title: String(args.title || 'Routine Block'),
          startTime: String(args.startTime || '09:00'),
          endTime: String(args.endTime || '10:00'),
          categoryLabel: String(args.categoryLabel || 'Personal'),
          isBreak: Boolean(args.isBreak),
          repeatRule: (['daily', 'weekdays', 'weekends', 'custom', 'none'].includes(String(args.repeatRule))
            ? String(args.repeatRule)
            : 'daily') as RoutineItem['repeatRule'],
          reminderEnabled: Boolean(args.reminderEnabled),
        });
      } else if (targetAction.toolName === 'reschedule_routine_item' && args.itemId) {
        rescheduleRoutineItem(
          String(args.itemId),
          String(args.startTime || '09:00'),
          String(args.endTime || '10:00')
        );
      }
    }

    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      ai_messages: prev.ai_messages.map((m) =>
        m.id === messageId
          ? {
              ...m,
              pendingActions: m.pendingActions.map((a) =>
                a.id === actionId ? { ...a, status: approved ? 'approved' : 'rejected' } : a
              ),
              updatedAt: now,
            }
          : m
      ),
      ai_action_logs: [
        {
          id: newUuid(),
          userId: prev.settings.userId,
          toolName: targetAction.toolName,
          argsJson: targetAction.args,
          confirmationStatus: approved ? 'approved' : 'rejected',
          resultStatus: approved ? 'executed' : 'canceled',
          executedAt: now,
        },
        ...prev.ai_action_logs,
      ].slice(0, 100),
    }));
  }, [addTask, updateTask, addReminder, toggleHabitLog, addGoal, addRoutine, addRoutineItem, rescheduleRoutineItem]);

  const addAiMemory = useCallback((memoryKey: string, content: string) => {
    const now = new Date().toISOString();
    const mem: AiMemory = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      memoryKey: memoryKey.trim(),
      content: content.trim(),
      enabled: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    setData((prev) => ({
      ...prev,
      ai_memories: [mem, ...prev.ai_memories],
      sync_queue: enqueueMutation(prev, 'ai_memories', mem.id, 'upsert', mem as unknown as Record<string, unknown>),
    }));
  }, [enqueueMutation]);

  const toggleAiMemory = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      ai_memories: prev.ai_memories.map((m) => (m.id === id ? { ...m, enabled: !m.enabled, updatedAt: now } : m)),
    }));
  }, []);

  const deleteAiMemory = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      ai_memories: prev.ai_memories.map((m) => (m.id === id ? { ...m, deletedAt: now, updatedAt: now } : m)),
      sync_queue: enqueueMutation(prev, 'ai_memories', id, 'delete', null),
    }));
  }, [enqueueMutation]);

  const clearAiHistory = useCallback(() => {
    setData((prev) => ({
      ...prev,
      ai_messages: [],
      ai_conversations: [],
    }));
  }, []);

  const buildAiContext = useCallback((): ClientLifeContext => {
    const snap = dataRef.current;
    const tz = snap.settings.timezone || 'Asia/Dhaka';
    const todayDate = getLocalDateStr(tz);
    const weekStart = addDays(todayDate, -6);
    const monthKey = getMonthKey(todayDate);

    const activeTasks = snap.tasks.filter((t) => !t.deletedAt);
    const activeHabits = snap.habits.filter((h) => !h.deletedAt);
    const activeGoals = snap.goals.filter((g) => !g.deletedAt);
    const activeEvents = snap.calendar_events.filter((e) => !e.deletedAt);
    const activeSessions = snap.learning_sessions.filter((s) => !s.deletedAt);
    const activeCourses = snap.learning_courses.filter((c) => !c.deletedAt);

    const weekMins = activeSessions
      .filter((s) => s.startedAt.slice(0, 10) >= weekStart)
      .reduce((acc, s) => acc + s.durationMinutes, 0);
    const monthMins = activeSessions
      .filter((s) => s.startedAt.slice(0, 7) === monthKey)
      .reduce((acc, s) => acc + s.durationMinutes, 0);

    const ctx: ClientLifeContext = {
      todayDate,
      timezone: tz,
      language: snap.settings.language,
      defaultCurrency: snap.settings.defaultCurrency,
      tasks: activeTasks.slice(0, 40).map((t) => ({
        id: t.id,
        title: t.title,
        categoryLabel: t.categoryLabel,
        priority: t.priority,
        status: t.status,
        dueDate: t.dueDate,
        dueTime: t.dueTime,
        estimatedMinutes: t.estimatedMinutes,
        actualMinutes: t.actualMinutes,
        isTop3: t.isTop3,
      })),
      habits: activeHabits.map((h) => {
        const st = computeHabitStats(h, snap.habit_logs, todayDate);
        return {
          id: h.id,
          title: h.title,
          frequencyType: h.frequencyType,
          completedToday: st.completedToday,
          currentStreak: st.currentStreak,
          totalLogsLast30d: st.last30Count,
        };
      }),
      goals: activeGoals.map((g) => ({
        id: g.id,
        title: g.title,
        horizon: g.horizon,
        categoryLabel: g.categoryLabel,
        progressPct: g.progressPct,
        targetDate: g.targetDate,
        status: g.status,
      })),
      schedule: activeEvents.slice(0, 40).map((e) => ({
        id: e.id,
        title: e.title,
        eventDate: e.eventDate,
        startTime: e.startTime,
        endTime: e.endTime,
        isBreak: e.isBreak,
      })),
      routines: snap.routines
        .filter((r) => !r.deletedAt)
        .map((r) => ({
          id: r.id,
          title: r.title,
          cadence: r.cadence,
          startTime: r.startTime,
          activeDays: r.activeDays,
        })),
      routineItems: snap.routine_items
        .filter((it) => !it.deletedAt)
        .map((it) => ({
          id: it.id,
          routineId: it.routineId,
          title: it.title,
          startTime: it.startTime,
          endTime: it.endTime,
          categoryLabel: it.categoryLabel,
          isBreak: it.isBreak,
          repeatRule: it.repeatRule,
          repeatDays: it.repeatDays,
          completedToday: it.lastCompletedDate === todayDate,
          skippedToday: it.skippedDate === todayDate,
        })),
      learning: {
        totalMinutesThisWeek: weekMins,
        totalMinutesThisMonth: monthMins,
        courses: activeCourses.map((c) => ({
          title: c.title,
          completedUnits: c.completedUnits,
          totalUnits: c.totalUnits,
          status: c.status,
        })),
      },
      memories: snap.ai_memories
        .filter((m) => !m.deletedAt && m.enabled)
        .map((m) => ({ id: m.id, memoryKey: m.memoryKey, content: m.content })),
    };

    if (snap.settings.aiAllowNotes) {
      ctx.notes = snap.notes
        .filter((n) => !n.deletedAt)
        .slice(0, 25)
        .map((n) => ({
          id: n.id,
          title: n.title,
          categoryLabel: n.categoryLabel,
          snippet: n.contentMd.slice(0, 280),
          updatedAt: n.updatedAt,
        }));
    }

    if (snap.settings.aiAllowFinance) {
      const monthTx = snap.transactions.filter((t) => !t.deletedAt && t.occurredDate.startsWith(monthKey));
      const sum = (kind: 'income' | 'expense', curr: CurrencyCode) =>
        monthTx
          .filter((t) => t.kind === kind && t.currency === curr)
          .reduce((acc, t) => acc + t.amountMinor, 0) / 100;

      const byCat = new Map<string, { category: string; amount: number; currency: string }>();
      for (const t of monthTx.filter((x) => x.kind === 'expense')) {
        const k = `${t.categoryName}:${t.currency}`;
        const cur = byCat.get(k) || { category: t.categoryName, amount: 0, currency: t.currency };
        cur.amount += t.amountMinor / 100;
        byCat.set(k, cur);
      }

      ctx.finance = {
        monthKey,
        incomeBDT: sum('income', 'BDT'),
        expenseBDT: sum('expense', 'BDT'),
        incomeUSD: sum('income', 'USD'),
        expenseUSD: sum('expense', 'USD'),
        topCategories: Array.from(byCat.values()).sort((a, b) => b.amount - a.amount).slice(0, 6),
      };
    }

    return ctx;
  }, []);

  // --- Backup & Restore ---
  const exportFullBackupJson = useCallback(async (): Promise<string> => {
    const payload = JSON.stringify(dataRef.current, null, 2);
    const checksum = await computeChecksum(payload);
    const rec: BackupRecord = {
      id: newUuid(),
      userId: dataRef.current.settings.userId,
      format: 'json',
      sizeBytes: payload.length,
      checksum,
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({
      ...prev,
      backup_records: [rec, ...prev.backup_records].slice(0, 20),
    }));
    return payload;
  }, []);

  const importBackupJson = useCallback(async (jsonText: string) => {
    const parsed = JSON.parse(jsonText) as Partial<LifeOSDataSnapshot>;
    if (!parsed || typeof parsed !== 'object' || !parsed.settings) {
      throw new Error('Invalid LifeOS backup JSON file.');
    }
    const base = createEmptySnapshot(dataRef.current.settings.userId);
    const merged: LifeOSDataSnapshot = {
      ...base,
      ...parsed,
      settings: { ...base.settings, ...parsed.settings },
    };
    setData(merged);
    await saveLocalSnapshot(merged);
  }, []);

  const clearAllLocalData = useCallback(async () => {
    const fresh = createEmptySnapshot(dataRef.current.settings.userId);
    setData(fresh);
    await saveLocalSnapshot(fresh);
  }, []);

  const value = useMemo<LifeOSContextValue>(
    () => ({
      ready,
      data,
      isOnline,
      user,
      syncStatus,
      lastSyncedAt,
      syncError,
      isLocked,
      setLocked,
      getAuthHeaders,
      signInWithGoogle,
      signOutUser,
      syncWithCloud,
      updateSettings,
      addTask,
      updateTask,
      deleteTask,
      bulkUpdateTasks,
      addSubtask,
      toggleSubtask,
      deleteSubtask,
      addRoutine,
      updateRoutine,
      deleteRoutine,
      addRoutineItem,
      updateRoutineItem,
      rescheduleRoutineItem,
      toggleRoutineItemToday,
      skipRoutineItemToday,
      deleteRoutineItem,
      addCalendarEvent,
      deleteCalendarEvent,
      addReminder,
      dismissReminder,
      deleteReminder,
      addHabit,
      deleteHabit,
      toggleHabitLog,
      addGoal,
      updateGoal,
      deleteGoal,
      addMilestone,
      toggleMilestone,
      deleteMilestone,
      addCourse,
      updateCourse,
      deleteCourse,
      addLearningSession,
      addNote,
      updateNote,
      deleteNote,
      addAttachment,
      deleteAttachment,
      addTransaction,
      deleteTransaction,
      importTransactionsCsv,
      upsertBudget,
      addSavingsGoal,
      contributeSavings,
      deleteSavingsGoal,
      addSubscription,
      toggleSubscription,
      deleteSubscription,
      ensureConversation,
      appendAiMessage,
      resolvePendingAiAction,
      addAiMemory,
      toggleAiMemory,
      deleteAiMemory,
      clearAiHistory,
      buildAiContext,
      exportFullBackupJson,
      importBackupJson,
      clearAllLocalData,
    }),
    [
      ready,
      data,
      isOnline,
      user,
      syncStatus,
      lastSyncedAt,
      syncError,
      isLocked,
      getAuthHeaders,
      signInWithGoogle,
      signOutUser,
      syncWithCloud,
      updateSettings,
      addTask,
      updateTask,
      deleteTask,
      bulkUpdateTasks,
      addSubtask,
      toggleSubtask,
      deleteSubtask,
      addRoutine,
      updateRoutine,
      deleteRoutine,
      addRoutineItem,
      updateRoutineItem,
      rescheduleRoutineItem,
      toggleRoutineItemToday,
      skipRoutineItemToday,
      deleteRoutineItem,
      addCalendarEvent,
      deleteCalendarEvent,
      addReminder,
      dismissReminder,
      deleteReminder,
      addHabit,
      deleteHabit,
      toggleHabitLog,
      addGoal,
      updateGoal,
      deleteGoal,
      addMilestone,
      toggleMilestone,
      deleteMilestone,
      addCourse,
      updateCourse,
      deleteCourse,
      addLearningSession,
      addNote,
      updateNote,
      deleteNote,
      addAttachment,
      deleteAttachment,
      addTransaction,
      deleteTransaction,
      importTransactionsCsv,
      upsertBudget,
      addSavingsGoal,
      contributeSavings,
      deleteSavingsGoal,
      addSubscription,
      toggleSubscription,
      deleteSubscription,
      ensureConversation,
      appendAiMessage,
      resolvePendingAiAction,
      addAiMemory,
      toggleAiMemory,
      deleteAiMemory,
      clearAiHistory,
      buildAiContext,
      exportFullBackupJson,
      importBackupJson,
      clearAllLocalData,
    ]
  );

  return <LifeOSContext.Provider value={value}>{children}</LifeOSContext.Provider>;
};

export function useLifeOS(): LifeOSContextValue {
  const ctx = useContext(LifeOSContext);
  if (!ctx) {
    throw new Error('useLifeOS must be used inside LifeOSProvider');
  }
  return ctx;
}
