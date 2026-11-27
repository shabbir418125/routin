import { Router } from 'express';
import { eq, and } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  users,
  userSettings,
  categories,
  tags,
  goals,
  milestones,
  tasks,
  subtasks,
  routines,
  routineItems,
  calendarEvents,
  reminders,
  habits,
  habitLogs,
  learningCourses,
  learningSessions,
  notes,
  noteTags,
  expenseCategories,
  transactions,
  budgets,
  savingsGoals,
  subscriptions,
  aiConversations,
  aiMessages,
  aiMemories,
  aiActionLogs,
  notificationLogs,
  attachments,
  backupRecords,
} from '../db/schema.ts';
import { getOrCreateUser } from '../db/users.ts';
import { requireAuth, AuthRequest } from '../middleware/auth.ts';

const SYNC_TABLE_MAP = {
  categories,
  tags,
  goals,
  milestones,
  tasks,
  subtasks,
  routines,
  routine_items: routineItems,
  calendar_events: calendarEvents,
  reminders,
  habits,
  habit_logs: habitLogs,
  learning_courses: learningCourses,
  learning_sessions: learningSessions,
  notes,
  note_tags: noteTags,
  expense_categories: expenseCategories,
  transactions,
  budgets,
  savings_goals: savingsGoals,
  subscriptions,
  ai_conversations: aiConversations,
  ai_messages: aiMessages,
  ai_memories: aiMemories,
  ai_action_logs: aiActionLogs,
  notification_logs: notificationLogs,
  attachments,
  backup_records: backupRecords,
} as const;

type SyncTableName = keyof typeof SYNC_TABLE_MAP;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizeDates(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...row };
  const dateFields = ['createdAt', 'updatedAt', 'deletedAt', 'completedAt', 'startAt', 'startedAt', 'executedAt', 'deliveredAt'];
  for (const key of dateFields) {
    if (key in out) {
      if (out[key] === null || out[key] === undefined) {
        out[key] = key === 'deletedAt' || key === 'completedAt' || key === 'startAt' ? null : undefined;
      } else if (typeof out[key] === 'string' || typeof out[key] === 'number') {
        const d = new Date(out[key] as string | number);
        out[key] = Number.isNaN(d.getTime()) ? new Date() : d;
      }
    }
  }
  return out;
}

export const syncRouter = Router();

syncRouter.get('/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email || `${uid}@lifeos.local`;
    const user = await getOrCreateUser(uid, email, req.user!.name, req.user!.picture);
    const settingsRows = await db.select().from(userSettings).where(eq(userSettings.userId, uid));
    res.json({ user, settings: settingsRows[0] || null });
  } catch (error) {
    console.error('Profile sync error:', error);
    res.status(500).json({ error: 'Unable to load cloud profile.' });
  }
});

syncRouter.post('/settings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const body = req.body as Record<string, unknown>;
    await getOrCreateUser(uid, req.user!.email || `${uid}@lifeos.local`);

    const allowedUpdate = {
      language: body.language === 'bn' ? 'bn' : 'en',
      theme: ['dark', 'light', 'system'].includes(String(body.theme)) ? String(body.theme) : 'dark',
      timezone: typeof body.timezone === 'string' && body.timezone.length <= 64 ? body.timezone : 'Asia/Dhaka',
      defaultCurrency: body.defaultCurrency === 'USD' ? 'USD' : 'BDT',
      notificationsEnabled: Boolean(body.notificationsEnabled ?? true),
      aiEnabled: Boolean(body.aiEnabled ?? true),
      aiAllowFinance: Boolean(body.aiAllowFinance ?? true),
      aiAllowNotes: Boolean(body.aiAllowNotes ?? true),
      pinHash: typeof body.pinHash === 'string' ? body.pinHash : null,
      pinSalt: typeof body.pinSalt === 'string' ? body.pinSalt : null,
      biometricEnabled: Boolean(body.biometricEnabled ?? false),
      dashboardConfig: (body.dashboardConfig && typeof body.dashboardConfig === 'object')
        ? (body.dashboardConfig as { order: string[]; hidden: string[] })
        : undefined,
      updatedAt: new Date(),
    };

    await db.update(userSettings).set(allowedUpdate).where(eq(userSettings.userId, uid));
    res.json({ ok: true });
  } catch (error) {
    console.error('Settings sync error:', error);
    res.status(500).json({ error: 'Unable to save settings to cloud.' });
  }
});

syncRouter.post('/push', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await getOrCreateUser(uid, req.user!.email || `${uid}@lifeos.local`, req.user!.name, req.user!.picture);

    const operations = Array.isArray(req.body?.operations) ? req.body.operations : [];
    if (operations.length > 250) {
      return res.status(400).json({ error: 'Batch size exceeds limit (250 operations).' });
    }

    const appliedIds: string[] = [];
    const failedIds: Array<{ id: string; reason: string }> = [];

    for (const op of operations) {
      const tableName = op?.tableName as SyncTableName;
      const recordId = String(op?.recordId || '');
      const operation = String(op?.operation || 'upsert');
      const rawPayload = (op?.payload && typeof op.payload === 'object') ? (op.payload as Record<string, unknown>) : null;

      if (!(tableName in SYNC_TABLE_MAP) || !UUID_REGEX.test(recordId)) {
        failedIds.push({ id: String(op?.id || recordId), reason: 'Invalid table or record UUID' });
        continue;
      }

      const table = SYNC_TABLE_MAP[tableName] as any;
      try {
        if (operation === 'delete' && !rawPayload) {
          if ('deletedAt' in table) {
            await db
              .update(table)
              .set({ deletedAt: new Date(), updatedAt: new Date() })
              .where(and(eq(table.id, recordId), eq(table.userId, uid)));
          } else {
            await db.delete(table).where(and(eq(table.id, recordId), eq(table.userId, uid)));
          }
          appliedIds.push(String(op.id || recordId));
          continue;
        }

        if (!rawPayload) {
          failedIds.push({ id: String(op?.id || recordId), reason: 'Missing payload' });
          continue;
        }

        const sanitized = sanitizeDates({
          ...rawPayload,
          id: recordId,
          userId: uid,
          updatedAt: new Date(),
        });

        await db
          .insert(table)
          .values(sanitized)
          .onConflictDoUpdate({
            target: table.id,
            set: sanitized,
          });

        appliedIds.push(String(op.id || recordId));
      } catch (innerErr) {
        console.error(`Sync push error for ${tableName}:${recordId}:`, innerErr);
        failedIds.push({ id: String(op?.id || recordId), reason: 'Record conflict or constraint error' });
      }
    }

    res.json({ appliedIds, failedIds, syncedAt: new Date().toISOString() });
  } catch (error) {
    console.error('Push sync error:', error);
    res.status(500).json({ error: 'Cloud push synchronization failed.' });
  }
});

syncRouter.get('/pull', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await getOrCreateUser(uid, req.user!.email || `${uid}@lifeos.local`, req.user!.name, req.user!.picture);

    const payload: Record<string, unknown[]> = {};
    const entries = Object.entries(SYNC_TABLE_MAP) as Array<[SyncTableName, any]>;

    for (const [tableName, table] of entries) {
      payload[tableName] = await db.select().from(table).where(eq(table.userId, uid));
    }

    const settingsRows = await db.select().from(userSettings).where(eq(userSettings.userId, uid));

    res.json({
      tables: payload,
      settings: settingsRows[0] || null,
      pulledAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Pull sync error:', error);
    res.status(500).json({ error: 'Cloud pull synchronization failed.' });
  }
});
