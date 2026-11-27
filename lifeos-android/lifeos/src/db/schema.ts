import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

// 1. users
export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('LifeOS User'),
  avatarUrl: text('avatar_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 2. user_settings
export const userSettings = pgTable('user_settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull().unique(),
  language: text('language').notNull().default('en'),
  theme: text('theme').notNull().default('dark'),
  timezone: text('timezone').notNull().default('Asia/Dhaka'),
  defaultCurrency: text('default_currency').notNull().default('BDT'),
  notificationsEnabled: boolean('notifications_enabled').notNull().default(true),
  aiEnabled: boolean('ai_enabled').notNull().default(true),
  aiAllowFinance: boolean('ai_allow_finance').notNull().default(true),
  aiAllowNotes: boolean('ai_allow_notes').notNull().default(true),
  pinHash: text('pin_hash'),
  pinSalt: text('pin_salt'),
  biometricEnabled: boolean('biometric_enabled').notNull().default(false),
  dashboardConfig: jsonb('dashboard_config').$type<{
    order: string[];
    hidden: string[];
  }>().notNull().default({
    order: ['briefing', 'routine', 'priorities', 'tasks', 'schedule', 'habits', 'goals', 'finance', 'focus', 'reminders'],
    hidden: [],
  }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 3. categories
export const categories = pgTable('categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  moduleType: text('module_type').notNull().default('general'),
  color: text('color').notNull().default('#7C5CFC'),
  icon: text('icon').notNull().default('folder'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_categories_user').on(t.userId)]);

// 4. tags
export const tags = pgTable('tags', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_tags_user').on(t.userId)]);

// 5. goals
export const goals = pgTable('goals', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  horizon: text('horizon').notNull().default('short_term'),
  categoryLabel: text('category_label').notNull().default('Personal'),
  targetDate: text('target_date'),
  progressPct: integer('progress_pct').notNull().default(0),
  weeklyObjective: text('weekly_objective').notNull().default(''),
  status: text('status').notNull().default('active'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_goals_user').on(t.userId)]);

// 6. milestones
export const milestones = pgTable('milestones', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  goalId: uuid('goal_id').references(() => goals.id, { onDelete: 'cascade' }).notNull(),
  title: text('title').notNull(),
  dueDate: text('due_date'),
  isCompleted: boolean('is_completed').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_milestones_goal').on(t.goalId)]);

// 7. tasks
export const tasks = pgTable('tasks', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
  goalId: uuid('goal_id').references(() => goals.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  categoryLabel: text('category_label').notNull().default('Personal'),
  priority: text('priority').notNull().default('medium'),
  status: text('status').notNull().default('todo'),
  startAt: timestamp('start_at', { withTimezone: true }),
  dueDate: text('due_date'),
  dueTime: text('due_time'),
  estimatedMinutes: integer('estimated_minutes').notNull().default(30),
  actualMinutes: integer('actual_minutes').notNull().default(0),
  recurrenceRule: text('recurrence_rule').notNull().default('none'),
  notes: text('notes').notNull().default(''),
  isTop3: boolean('is_top3').notNull().default(false),
  historyLog: jsonb('history_log').$type<Array<{ at: string; action: string }>>().notNull().default([]),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [
  index('idx_tasks_user').on(t.userId),
  index('idx_tasks_due').on(t.userId, t.dueDate),
]);

// 8. subtasks
export const subtasks = pgTable('subtasks', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'cascade' }).notNull(),
  title: text('title').notNull(),
  isCompleted: boolean('is_completed').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_subtasks_task').on(t.taskId)]);

// 9. routines
export const routines = pgTable('routines', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  title: text('title').notNull(),
  cadence: text('cadence').notNull().default('daily'),
  isTemplate: boolean('is_template').notNull().default(false),
  startTime: text('start_time').notNull().default('07:00'),
  activeDays: jsonb('active_days').$type<number[]>().notNull().default([0, 1, 2, 3, 4, 5, 6]),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_routines_user').on(t.userId)]);

// 10. routine_items
export const routineItems = pgTable('routine_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  routineId: uuid('routine_id').references(() => routines.id, { onDelete: 'cascade' }).notNull(),
  title: text('title').notNull(),
  startTime: text('start_time').notNull().default('07:00'),
  endTime: text('end_time').notNull().default('07:30'),
  categoryLabel: text('category_label').notNull().default('Personal'),
  durationMinutes: integer('duration_minutes').notNull().default(30),
  isBreak: boolean('is_break').notNull().default(false),
  repeatRule: text('repeat_rule').notNull().default('daily'),
  repeatDays: jsonb('repeat_days').$type<number[]>().notNull().default([0, 1, 2, 3, 4, 5, 6]),
  reminderEnabled: boolean('reminder_enabled').notNull().default(false),
  reminderMinutesBefore: integer('reminder_minutes_before').notNull().default(5),
  sortOrder: integer('sort_order').notNull().default(0),
  lastCompletedDate: text('last_completed_date'),
  skippedDate: text('skipped_date'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_routine_items_routine').on(t.routineId)]);

// 11. calendar_events
export const calendarEvents = pgTable('calendar_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  eventDate: text('event_date').notNull(),
  startTime: text('start_time').notNull().default('09:00'),
  endTime: text('end_time').notNull().default('10:00'),
  timezone: text('timezone').notNull().default('Asia/Dhaka'),
  isBreak: boolean('is_break').notNull().default(false),
  recurrenceRule: text('recurrence_rule').notNull().default('none'),
  externalGcalId: text('external_gcal_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_events_user_date').on(t.userId, t.eventDate)]);

// 12. reminders
export const reminders = pgTable('reminders', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  entityType: text('entity_type').notNull().default('custom'),
  entityId: text('entity_id'),
  title: text('title').notNull(),
  triggerAt: text('trigger_at').notNull(),
  timezone: text('timezone').notNull().default('Asia/Dhaka'),
  status: text('status').notNull().default('scheduled'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_reminders_user').on(t.userId)]);

// 13. habits
export const habits = pgTable('habits', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  goalId: uuid('goal_id').references(() => goals.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  frequencyType: text('frequency_type').notNull().default('daily'),
  customDays: jsonb('custom_days').$type<number[]>().notNull().default([0, 1, 2, 3, 4, 5, 6]),
  reminderTime: text('reminder_time'),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_habits_user').on(t.userId)]);

// 14. habit_logs
export const habitLogs = pgTable('habit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  habitId: uuid('habit_id').references(() => habits.id, { onDelete: 'cascade' }).notNull(),
  localDate: text('local_date').notNull(),
  completed: boolean('completed').notNull().default(true),
  note: text('note').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_habit_logs_habit_date').on(t.habitId, t.localDate)]);

// 15. learning_courses
export const learningCourses = pgTable('learning_courses', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  title: text('title').notNull(),
  kind: text('kind').notNull().default('course'),
  platform: text('platform').notNull().default('Self-Paced'),
  totalUnits: integer('total_units').notNull().default(10),
  completedUnits: integer('completed_units').notNull().default(0),
  status: text('status').notNull().default('in_progress'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_courses_user').on(t.userId)]);

// 16. learning_sessions
export const learningSessions = pgTable('learning_sessions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  courseId: uuid('course_id').references(() => learningCourses.id, { onDelete: 'set null' }),
  topic: text('topic').notNull(),
  durationMinutes: integer('duration_minutes').notNull().default(25),
  sessionType: text('session_type').notNull().default('learning'),
  revisionDueDate: text('revision_due_date'),
  notes: text('notes').notNull().default(''),
  startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_learning_sessions_user').on(t.userId)]);

// 17. notes
export const notes = pgTable('notes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
  courseId: uuid('course_id').references(() => learningCourses.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  contentMd: text('content_md').notNull().default(''),
  categoryLabel: text('category_label').notNull().default('General'),
  isBookmarked: boolean('is_bookmarked').notNull().default(false),
  aiSummary: text('ai_summary'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_notes_user').on(t.userId)]);

// 18. note_tags
export const noteTags = pgTable('note_tags', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  noteId: uuid('note_id').references(() => notes.id, { onDelete: 'cascade' }).notNull(),
  tagId: uuid('tag_id').references(() => tags.id, { onDelete: 'cascade' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index('idx_note_tags_note').on(t.noteId)]);

// 19. expense_categories
export const expenseCategories = pgTable('expense_categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  kind: text('kind').notNull().default('expense'),
  color: text('color').notNull().default('#7C5CFC'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_exp_cat_user').on(t.userId)]);

// 20. transactions (stored in minor units: paisa / cents for zero float error)
export const transactions = pgTable('transactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  categoryId: uuid('category_id').references(() => expenseCategories.id, { onDelete: 'set null' }),
  categoryName: text('category_name').notNull().default('General'),
  kind: text('kind').notNull().default('expense'),
  amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
  currency: text('currency').notNull().default('BDT'),
  occurredDate: text('occurred_date').notNull(),
  note: text('note').notNull().default(''),
  isRecurring: boolean('is_recurring').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_tx_user_date').on(t.userId, t.occurredDate)]);

// 21. budgets
export const budgets = pgTable('budgets', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  categoryId: uuid('category_id').references(() => expenseCategories.id, { onDelete: 'set null' }),
  categoryName: text('category_name').notNull(),
  monthKey: text('month_key').notNull(),
  limitMinor: bigint('limit_minor', { mode: 'number' }).notNull(),
  currency: text('currency').notNull().default('BDT'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_budgets_user_month').on(t.userId, t.monthKey)]);

// 22. savings_goals
export const savingsGoals = pgTable('savings_goals', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  title: text('title').notNull(),
  targetMinor: bigint('target_minor', { mode: 'number' }).notNull(),
  savedMinor: bigint('saved_minor', { mode: 'number' }).notNull().default(0),
  currency: text('currency').notNull().default('BDT'),
  targetDate: text('target_date'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_savings_user').on(t.userId)]);

// 23. subscriptions
export const subscriptions = pgTable('subscriptions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
  currency: text('currency').notNull().default('USD'),
  billingCycle: text('billing_cycle').notNull().default('monthly'),
  nextBillingDate: text('next_billing_date').notNull(),
  reminderDaysBefore: integer('reminder_days_before').notNull().default(3),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_subscriptions_user').on(t.userId)]);

// 24. ai_conversations
export const aiConversations = pgTable('ai_conversations', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  title: text('title').notNull().default('LifeOS Assistant'),
  language: text('language').notNull().default('en'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_ai_conv_user').on(t.userId)]);

// 25. ai_messages
export const aiMessages = pgTable('ai_messages', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  conversationId: uuid('conversation_id').references(() => aiConversations.id, { onDelete: 'cascade' }).notNull(),
  role: text('role').notNull(),
  content: text('content').notNull(),
  isVoiceInput: boolean('is_voice_input').notNull().default(false),
  pendingActions: jsonb('pending_actions').$type<Array<{
    id: string;
    toolName: string;
    summary: string;
    args: Record<string, unknown>;
    status: 'pending' | 'approved' | 'rejected';
  }>>().notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index('idx_ai_msg_conv').on(t.conversationId)]);

// 26. ai_memories
export const aiMemories = pgTable('ai_memories', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  memoryKey: text('memory_key').notNull(),
  content: text('content').notNull(),
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_ai_memories_user').on(t.userId)]);

// 27. ai_action_logs
export const aiActionLogs = pgTable('ai_action_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  toolName: text('tool_name').notNull(),
  argsJson: jsonb('args_json').$type<Record<string, unknown>>().notNull().default({}),
  confirmationStatus: text('confirmation_status').notNull().default('auto_read'),
  resultStatus: text('result_status').notNull().default('success'),
  executedAt: timestamp('executed_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index('idx_ai_action_user').on(t.userId)]);

// 28. notification_logs
export const notificationLogs = pgTable('notification_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  reminderId: uuid('reminder_id').references(() => reminders.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  status: text('status').notNull().default('delivered'),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index('idx_notif_user').on(t.userId)]);

// 29. sync_queue
export const syncQueue = pgTable('sync_queue', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  tableName: text('table_name').notNull(),
  recordId: text('record_id').notNull(),
  operation: text('operation').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
  status: text('status').notNull().default('synced'),
  retryCount: integer('retry_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index('idx_sync_user').on(t.userId)]);

// 30. attachments
export const attachments = pgTable('attachments', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull().default('text/plain'),
  sizeBytes: integer('size_bytes').notNull().default(0),
  dataUrl: text('data_url').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [index('idx_attachments_entity').on(t.userId, t.entityId)]);

// 31. backup_records
export const backupRecords = pgTable('backup_records', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  format: text('format').notNull().default('json'),
  sizeBytes: integer('size_bytes').notNull().default(0),
  checksum: text('checksum').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index('idx_backups_user').on(t.userId)]);

// Drizzle Relations
export const goalsRelations = relations(goals, ({ many }) => ({
  milestones: many(milestones),
  tasks: many(tasks),
  habits: many(habits),
}));

export const tasksRelations = relations(tasks, ({ one, many }) => ({
  goal: one(goals, { fields: [tasks.goalId], references: [goals.id] }),
  subtasks: many(subtasks),
}));

export const routinesRelations = relations(routines, ({ many }) => ({
  items: many(routineItems),
}));

export const habitsRelations = relations(habits, ({ many }) => ({
  logs: many(habitLogs),
}));

export const notesRelations = relations(notes, ({ many }) => ({
  noteTags: many(noteTags),
}));

export const conversationsRelations = relations(aiConversations, ({ many }) => ({
  messages: many(aiMessages),
}));
