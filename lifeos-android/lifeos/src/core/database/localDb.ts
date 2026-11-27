import { LifeOSDataSnapshot, UserSettings } from '../types/lifeos';
import { newUuid } from '../utils/dateAndMoney';

const DB_NAME = 'lifeos_offline_db';
const DB_VERSION = 1;
const STORE_SNAPSHOT = 'workspace_snapshot';
const SNAPSHOT_KEY = 'primary';

export function createDefaultSettings(userId = 'local-user'): UserSettings {
  return {
    id: newUuid(),
    userId,
    displayName: 'Personal Workspace',
    language: 'en',
    theme: 'dark',
    timezone: 'Asia/Dhaka',
    defaultCurrency: 'BDT',
    notificationsEnabled: true,
    aiEnabled: true,
    aiAllowFinance: true,
    aiAllowNotes: true,
    pinHash: null,
    pinSalt: null,
    biometricEnabled: false,
    webauthnCredentialId: null,
    dashboardConfig: {
      order: ['briefing', 'routine', 'priorities', 'tasks', 'schedule', 'habits', 'goals', 'finance', 'focus', 'reminders'],
      hidden: [],
    },
    updatedAt: new Date().toISOString(),
  };
}

export function createEmptySnapshot(userId = 'local-user'): LifeOSDataSnapshot {
  const now = new Date().toISOString();
  return {
    settings: createDefaultSettings(userId),
    categories: [
      { id: newUuid(), userId, name: 'Personal', moduleType: 'general', color: '#7C5CFC', icon: 'user', createdAt: now, updatedAt: now, deletedAt: null },
      { id: newUuid(), userId, name: 'Learning', moduleType: 'general', color: '#38BDF8', icon: 'book', createdAt: now, updatedAt: now, deletedAt: null },
      { id: newUuid(), userId, name: 'Health', moduleType: 'general', color: '#10B981', icon: 'heart', createdAt: now, updatedAt: now, deletedAt: null },
      { id: newUuid(), userId, name: 'Career', moduleType: 'general', color: '#F59E0B', icon: 'briefcase', createdAt: now, updatedAt: now, deletedAt: null },
    ],
    tags: [],
    tasks: [],
    subtasks: [],
    routines: [],
    routine_items: [],
    calendar_events: [],
    reminders: [],
    habits: [],
    habit_logs: [],
    goals: [],
    milestones: [],
    learning_courses: [],
    learning_sessions: [],
    notes: [],
    note_tags: [],
    expense_categories: [
      { id: newUuid(), userId, name: 'Salary / Freelance', kind: 'income', color: '#10B981', createdAt: now, updatedAt: now, deletedAt: null },
      { id: newUuid(), userId, name: 'Food & Dining', kind: 'expense', color: '#F59E0B', createdAt: now, updatedAt: now, deletedAt: null },
      { id: newUuid(), userId, name: 'Transport', kind: 'expense', color: '#38BDF8', createdAt: now, updatedAt: now, deletedAt: null },
      { id: newUuid(), userId, name: 'Utilities & Internet', kind: 'expense', color: '#7C5CFC', createdAt: now, updatedAt: now, deletedAt: null },
      { id: newUuid(), userId, name: 'Books & Learning', kind: 'expense', color: '#EC4899', createdAt: now, updatedAt: now, deletedAt: null },
    ],
    transactions: [],
    budgets: [],
    savings_goals: [],
    subscriptions: [],
    ai_conversations: [],
    ai_messages: [],
    ai_memories: [],
    ai_action_logs: [],
    notification_logs: [],
    sync_queue: [],
    attachments: [],
    backup_records: [],
  };
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SNAPSHOT)) {
        db.createObjectStore(STORE_SNAPSHOT);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadLocalSnapshot(): Promise<LifeOSDataSnapshot> {
  try {
    const db = await openIdb();
    const raw = await new Promise<LifeOSDataSnapshot | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOT, 'readonly');
      const store = tx.objectStore(STORE_SNAPSHOT);
      const req = store.get(SNAPSHOT_KEY);
      req.onsuccess = () => resolve(req.result as LifeOSDataSnapshot | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!raw) {
      const fresh = createEmptySnapshot();
      await saveLocalSnapshot(fresh);
      return fresh;
    }
    const base = createEmptySnapshot(raw.settings?.userId || 'local-user');
    const rawOrder = raw.settings?.dashboardConfig?.order || base.settings.dashboardConfig.order;
    const rawHidden = raw.settings?.dashboardConfig?.hidden || [];
    const upgradedOrder = rawOrder.includes('routine')
      ? rawOrder
      : rawOrder.includes('briefing')
      ? rawOrder.flatMap((id) => (id === 'briefing' ? ['briefing', 'routine'] : [id]))
      : ['routine', ...rawOrder];

    const upgradedRoutineItems = (raw.routine_items || []).map((item, idx) => ({
      ...item,
      startTime: item.startTime || `0${Math.min(9, 7 + idx)}:${idx % 2 === 0 ? '00' : '30'}`.slice(-5),
      endTime: item.endTime || `0${Math.min(9, 7 + idx)}:${idx % 2 === 0 ? '30' : '55'}`.slice(-5),
      categoryLabel: item.categoryLabel || (item.isBreak ? 'Break' : 'Personal'),
      repeatRule: item.repeatRule || 'daily',
      repeatDays: Array.isArray(item.repeatDays) ? item.repeatDays : [0, 1, 2, 3, 4, 5, 6],
      reminderEnabled: Boolean(item.reminderEnabled),
      reminderMinutesBefore: Number.isFinite(item.reminderMinutesBefore) ? item.reminderMinutesBefore : 5,
      skippedDate: item.skippedDate ?? null,
    }));

    return {
      ...base,
      ...raw,
      routine_items: upgradedRoutineItems,
      settings: {
        ...base.settings,
        ...(raw.settings || {}),
        dashboardConfig: {
          order: upgradedOrder,
          hidden: rawHidden,
        },
      },
    };
  } catch {
    return createEmptySnapshot();
  }
}

export async function saveLocalSnapshot(snapshot: LifeOSDataSnapshot): Promise<void> {
  try {
    const db = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOT, 'readwrite');
      const store = tx.objectStore(STORE_SNAPSHOT);
      const req = store.put(snapshot, SNAPSHOT_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('Failed to write snapshot to IndexedDB:', err);
  }
}

export async function computeChecksum(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
