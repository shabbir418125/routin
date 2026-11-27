export type Language = 'en' | 'bn';
export type ThemeMode = 'dark' | 'light' | 'system';
export type CurrencyCode = 'BDT' | 'USD';
export type TaskPriority = 'high' | 'medium' | 'low';
export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type RecurrenceRule = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

export type NavTab =
  | 'home'
  | 'planner'
  | 'tasks'
  | 'insights'
  | 'assistant'
  | 'habits'
  | 'goals'
  | 'finance'
  | 'learning'
  | 'calendar'
  | 'settings';

export interface UserSettings {
  id: string;
  userId: string;
  displayName: string;
  language: Language;
  theme: ThemeMode;
  timezone: string;
  defaultCurrency: CurrencyCode;
  notificationsEnabled: boolean;
  aiEnabled: boolean;
  aiAllowFinance: boolean;
  aiAllowNotes: boolean;
  pinHash: string | null;
  pinSalt: string | null;
  biometricEnabled: boolean;
  webauthnCredentialId: string | null;
  dashboardConfig: {
    order: string[];
    hidden: string[];
  };
  updatedAt: string;
}

export interface Category {
  id: string;
  userId: string;
  name: string;
  moduleType: string;
  color: string;
  icon: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Tag {
  id: string;
  userId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Task {
  id: string;
  userId: string;
  categoryId: string | null;
  goalId: string | null;
  title: string;
  description: string;
  categoryLabel: string;
  priority: TaskPriority;
  status: TaskStatus;
  startAt: string | null;
  dueDate: string | null;
  dueTime: string | null;
  estimatedMinutes: number;
  actualMinutes: number;
  recurrenceRule: RecurrenceRule;
  notes: string;
  isTop3: boolean;
  historyLog: Array<{ at: string; action: string }>;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Subtask {
  id: string;
  userId: string;
  taskId: string;
  title: string;
  isCompleted: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Routine {
  id: string;
  userId: string;
  title: string;
  cadence: string;
  isTemplate: boolean;
  startTime: string;
  activeDays: number[];
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface RoutineItem {
  id: string;
  userId: string;
  routineId: string;
  title: string;
  startTime: string;
  endTime: string;
  categoryLabel: string;
  durationMinutes: number;
  isBreak: boolean;
  repeatRule: 'daily' | 'weekdays' | 'weekends' | 'custom' | 'none';
  repeatDays: number[];
  reminderEnabled: boolean;
  reminderMinutesBefore: number;
  sortOrder: number;
  lastCompletedDate: string | null;
  skippedDate: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CalendarEvent {
  id: string;
  userId: string;
  taskId: string | null;
  title: string;
  description: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  timezone: string;
  isBreak: boolean;
  recurrenceRule: RecurrenceRule;
  externalGcalId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Reminder {
  id: string;
  userId: string;
  entityType: string;
  entityId: string | null;
  title: string;
  triggerAt: string;
  timezone: string;
  status: 'scheduled' | 'fired' | 'dismissed';
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Habit {
  id: string;
  userId: string;
  goalId: string | null;
  title: string;
  frequencyType: 'daily' | 'weekly' | 'custom';
  customDays: number[];
  reminderTime: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface HabitLog {
  id: string;
  userId: string;
  habitId: string;
  localDate: string;
  completed: boolean;
  note: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Goal {
  id: string;
  userId: string;
  categoryId: string | null;
  title: string;
  description: string;
  horizon: 'short_term' | 'long_term';
  categoryLabel: string;
  targetDate: string | null;
  progressPct: number;
  weeklyObjective: string;
  status: 'active' | 'completed' | 'paused';
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Milestone {
  id: string;
  userId: string;
  goalId: string;
  title: string;
  dueDate: string | null;
  isCompleted: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface LearningCourse {
  id: string;
  userId: string;
  title: string;
  kind: 'course' | 'book';
  platform: string;
  totalUnits: number;
  completedUnits: number;
  status: 'in_progress' | 'completed' | 'planned';
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface LearningSession {
  id: string;
  userId: string;
  courseId: string | null;
  topic: string;
  durationMinutes: number;
  sessionType: 'learning' | 'focus' | 'revision';
  revisionDueDate: string | null;
  notes: string;
  startedAt: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Note {
  id: string;
  userId: string;
  categoryId: string | null;
  courseId: string | null;
  title: string;
  contentMd: string;
  categoryLabel: string;
  isBookmarked: boolean;
  aiSummary: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface NoteTag {
  id: string;
  userId: string;
  noteId: string;
  tagId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseCategory {
  id: string;
  userId: string;
  name: string;
  kind: 'income' | 'expense';
  color: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Transaction {
  id: string;
  userId: string;
  categoryId: string | null;
  categoryName: string;
  kind: 'income' | 'expense';
  amountMinor: number;
  currency: CurrencyCode;
  occurredDate: string;
  note: string;
  isRecurring: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Budget {
  id: string;
  userId: string;
  categoryId: string | null;
  categoryName: string;
  monthKey: string;
  limitMinor: number;
  currency: CurrencyCode;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface SavingsGoal {
  id: string;
  userId: string;
  title: string;
  targetMinor: number;
  savedMinor: number;
  currency: CurrencyCode;
  targetDate: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Subscription {
  id: string;
  userId: string;
  name: string;
  amountMinor: number;
  currency: CurrencyCode;
  billingCycle: 'monthly' | 'yearly';
  nextBillingDate: string;
  reminderDaysBefore: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface AiConversation {
  id: string;
  userId: string;
  title: string;
  language: Language;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface PendingAiAction {
  id: string;
  toolName: string;
  summary: string;
  args: Record<string, unknown>;
  status: 'pending' | 'approved' | 'rejected';
}

export interface AiMessage {
  id: string;
  userId: string;
  conversationId: string;
  role: 'user' | 'model';
  content: string;
  isVoiceInput: boolean;
  pendingActions: PendingAiAction[];
  createdAt: string;
  updatedAt: string;
}

export interface AiMemory {
  id: string;
  userId: string;
  memoryKey: string;
  content: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface AiActionLog {
  id: string;
  userId: string;
  toolName: string;
  argsJson: Record<string, unknown>;
  confirmationStatus: string;
  resultStatus: string;
  executedAt: string;
}

export interface NotificationLog {
  id: string;
  userId: string;
  reminderId: string | null;
  title: string;
  status: string;
  deliveredAt: string;
}

export interface SyncQueueItem {
  id: string;
  userId: string;
  tableName: string;
  recordId: string;
  operation: 'upsert' | 'delete';
  payload: Record<string, unknown> | null;
  status: 'pending' | 'synced' | 'failed';
  retryCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Attachment {
  id: string;
  userId: string;
  entityType: 'task' | 'note';
  entityId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface BackupRecord {
  id: string;
  userId: string;
  format: 'json' | 'csv';
  sizeBytes: number;
  checksum: string;
  createdAt: string;
}

export interface LifeOSDataSnapshot {
  settings: UserSettings;
  categories: Category[];
  tags: Tag[];
  tasks: Task[];
  subtasks: Subtask[];
  routines: Routine[];
  routine_items: RoutineItem[];
  calendar_events: CalendarEvent[];
  reminders: Reminder[];
  habits: Habit[];
  habit_logs: HabitLog[];
  goals: Goal[];
  milestones: Milestone[];
  learning_courses: LearningCourse[];
  learning_sessions: LearningSession[];
  notes: Note[];
  note_tags: NoteTag[];
  expense_categories: ExpenseCategory[];
  transactions: Transaction[];
  budgets: Budget[];
  savings_goals: SavingsGoal[];
  subscriptions: Subscription[];
  ai_conversations: AiConversation[];
  ai_messages: AiMessage[];
  ai_memories: AiMemory[];
  ai_action_logs: AiActionLog[];
  notification_logs: NotificationLog[];
  sync_queue: SyncQueueItem[];
  attachments: Attachment[];
  backup_records: BackupRecord[];
}
