import { Router } from 'express';
import { GoogleGenAI, Type, FunctionDeclaration } from '@google/genai';
import { optionalAuth, AuthRequest } from '../middleware/auth.ts';
import { db } from '../db/index.ts';
import { aiActionLogs } from '../db/schema.ts';

const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Simple per-caller sliding-window rate limiter (30 requests / minute)
const rateBucket = new Map<string, number[]>();
function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (rateBucket.get(key) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 30) return false;
  recent.push(now);
  rateBucket.set(key, recent);
  return true;
}

export interface ClientLifeContext {
  todayDate: string;
  timezone: string;
  language: 'en' | 'bn';
  defaultCurrency: 'BDT' | 'USD';
  tasks: Array<{
    id: string;
    title: string;
    categoryLabel: string;
    priority: string;
    status: string;
    dueDate: string | null;
    dueTime: string | null;
    estimatedMinutes: number;
    actualMinutes: number;
    isTop3: boolean;
  }>;
  habits: Array<{
    id: string;
    title: string;
    frequencyType: string;
    completedToday: boolean;
    currentStreak: number;
    totalLogsLast30d: number;
  }>;
  goals: Array<{
    id: string;
    title: string;
    horizon: string;
    categoryLabel: string;
    progressPct: number;
    targetDate: string | null;
    status: string;
  }>;
  schedule: Array<{
    id: string;
    title: string;
    eventDate: string;
    startTime: string;
    endTime: string;
    isBreak: boolean;
  }>;
  routines?: Array<{
    id: string;
    title: string;
    cadence: string;
    startTime: string;
    activeDays: number[];
  }>;
  routineItems?: Array<{
    id: string;
    routineId: string;
    title: string;
    startTime: string;
    endTime: string;
    categoryLabel: string;
    isBreak: boolean;
    repeatRule: string;
    repeatDays: number[];
    completedToday: boolean;
    skippedToday: boolean;
  }>;
  notes?: Array<{
    id: string;
    title: string;
    categoryLabel: string;
    snippet: string;
    updatedAt: string;
  }>;
  learning?: {
    totalMinutesThisWeek: number;
    totalMinutesThisMonth: number;
    courses: Array<{ title: string; completedUnits: number; totalUnits: number; status: string }>;
  };
  finance?: {
    monthKey: string;
    incomeBDT: number;
    expenseBDT: number;
    incomeUSD: number;
    expenseUSD: number;
    topCategories: Array<{ category: string; amount: number; currency: string }>;
  };
  memories: Array<{ id: string; memoryKey: string; content: string }>;
}

const LIFEOS_TOOLS: FunctionDeclaration[] = [
  {
    name: 'create_task',
    description: 'Propose creating a new task with optional date, time, duration, category, and priority. Requires user confirmation before saving.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Clear task title' },
        categoryLabel: { type: Type.STRING, description: 'Category such as Learning, Health, Career, Finance, Personal' },
        priority: { type: Type.STRING, description: 'high, medium, or low' },
        dueDate: { type: Type.STRING, description: 'YYYY-MM-DD date string' },
        dueTime: { type: Type.STRING, description: 'HH:mm 24h time string' },
        estimatedMinutes: { type: Type.INTEGER, description: 'Estimated duration in minutes' },
        isTop3: { type: Type.BOOLEAN, description: 'Whether this is a top 3 priority for the day' },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_task',
    description: 'Propose updating an existing task status, priority, title, or due date. Requires user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING, description: 'ID of the task to update' },
        title: { type: Type.STRING, description: 'Updated title' },
        status: { type: Type.STRING, description: 'todo, in_progress, or done' },
        priority: { type: Type.STRING, description: 'high, medium, or low' },
        dueDate: { type: Type.STRING, description: 'YYYY-MM-DD' },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'search_tasks',
    description: 'Search and inspect the user tasks from actual records.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Keyword to filter tasks' },
        status: { type: Type.STRING, description: 'Filter by todo, in_progress, done, or all' },
        priority: { type: Type.STRING, description: 'Filter by high, medium, low, or all' },
      },
    },
  },
  {
    name: 'get_daily_schedule',
    description: 'Retrieve actual calendar events and scheduled tasks for a specific date (YYYY-MM-DD).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        date: { type: Type.STRING, description: 'YYYY-MM-DD target date' },
      },
      required: ['date'],
    },
  },
  {
    name: 'create_reminder',
    description: 'Propose creating a reminder at a specific date/time. Requires user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Reminder message' },
        triggerAt: { type: Type.STRING, description: 'YYYY-MM-DDTHH:mm local date time' },
      },
      required: ['title', 'triggerAt'],
    },
  },
  {
    name: 'complete_habit',
    description: 'Propose marking a habit completed for a date. Requires user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        habitId: { type: Type.STRING, description: 'Habit ID from actual habit list' },
        localDate: { type: Type.STRING, description: 'YYYY-MM-DD' },
      },
      required: ['habitId'],
    },
  },
  {
    name: 'get_habit_statistics',
    description: 'Retrieve actual habit completion streaks and 30-day statistics.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'create_goal',
    description: 'Propose creating a new short-term or long-term goal. Requires user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        horizon: { type: Type.STRING, description: 'short_term or long_term' },
        categoryLabel: { type: Type.STRING },
        targetDate: { type: Type.STRING, description: 'YYYY-MM-DD' },
      },
      required: ['title'],
    },
  },
  {
    name: 'search_notes',
    description: 'Search the user notes by keyword.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING },
      },
    },
  },
  {
    name: 'get_financial_summary',
    description: 'Retrieve actual monthly income, expense, and category totals (BDT and USD).',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'generate_daily_report',
    description: 'Retrieve a grounded summary of tasks completed, unfinished tasks, learning minutes, habits, routines, and schedule for today.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'get_daily_routine',
    description: 'Retrieve the user routines and chronological daily routine items (startTime, endTime, category, completion status).',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'create_routine_item',
    description: 'Propose adding a new activity block to the daily routine. Requires user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        routineId: { type: Type.STRING, description: 'Optional existing routine ID; defaults to active routine for today' },
        title: { type: Type.STRING, description: 'Activity or task name' },
        startTime: { type: Type.STRING, description: 'HH:mm 24h start time' },
        endTime: { type: Type.STRING, description: 'HH:mm 24h end time' },
        categoryLabel: { type: Type.STRING, description: 'Category e.g. Work, Learning, Health, Personal, Break' },
        isBreak: { type: Type.BOOLEAN },
        repeatRule: { type: Type.STRING, description: 'daily, weekdays, weekends, custom, or none' },
        reminderEnabled: { type: Type.BOOLEAN },
      },
      required: ['title', 'startTime', 'endTime'],
    },
  },
  {
    name: 'reschedule_routine_item',
    description: 'Propose rescheduling an existing routine item to a new start and end time. Requires user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        itemId: { type: Type.STRING, description: 'ID of the routine item to reschedule' },
        startTime: { type: Type.STRING, description: 'New HH:mm start time' },
        endTime: { type: Type.STRING, description: 'New HH:mm end time' },
      },
      required: ['itemId', 'startTime', 'endTime'],
    },
  },
];

const MUTATING_TOOLS = new Set([
  'create_task',
  'update_task',
  'create_reminder',
  'complete_habit',
  'create_goal',
  'create_routine_item',
  'reschedule_routine_item',
]);

function executeReadTool(name: string, args: Record<string, unknown>, ctx: ClientLifeContext): Record<string, unknown> {
  switch (name) {
    case 'search_tasks': {
      const q = String(args.query || '').toLowerCase();
      const status = String(args.status || 'all');
      const priority = String(args.priority || 'all');
      const matches = ctx.tasks.filter((t) => {
        if (status !== 'all' && t.status !== status) return false;
        if (priority !== 'all' && t.priority !== priority) return false;
        if (q && !t.title.toLowerCase().includes(q) && !t.categoryLabel.toLowerCase().includes(q)) return false;
        return true;
      });
      return { count: matches.length, tasks: matches.slice(0, 25) };
    }
    case 'get_daily_schedule': {
      const targetDate = String(args.date || ctx.todayDate);
      const events = ctx.schedule.filter((e) => e.eventDate === targetDate);
      const dueTasks = ctx.tasks.filter((t) => t.dueDate === targetDate && t.status !== 'done');
      return { date: targetDate, timezone: ctx.timezone, events, dueTasks };
    }
    case 'get_habit_statistics': {
      return { todayDate: ctx.todayDate, habits: ctx.habits };
    }
    case 'search_notes': {
      if (!ctx.notes) {
        return { error: 'Note access is disabled in user AI privacy settings.' };
      }
      const q = String(args.query || '').toLowerCase();
      const matches = ctx.notes.filter(
        (n) => !q || n.title.toLowerCase().includes(q) || n.snippet.toLowerCase().includes(q) || n.categoryLabel.toLowerCase().includes(q)
      );
      return { count: matches.length, notes: matches.slice(0, 15) };
    }
    case 'get_financial_summary': {
      if (!ctx.finance) {
        return { error: 'Financial data access is disabled in user AI privacy settings.' };
      }
      return ctx.finance;
    }
    case 'get_daily_routine': {
      const items = [...(ctx.routineItems || [])].sort((a, b) => a.startTime.localeCompare(b.startTime));
      return {
        todayDate: ctx.todayDate,
        timezone: ctx.timezone,
        routines: ctx.routines || [],
        routineItems: items,
        unfinishedTasks: ctx.tasks.filter((t) => t.status !== 'done').slice(0, 15),
      };
    }
    case 'generate_daily_report': {
      const done = ctx.tasks.filter((t) => t.status === 'done');
      const open = ctx.tasks.filter((t) => t.status !== 'done');
      const habitsDone = ctx.habits.filter((h) => h.completedToday).length;
      const routineDone = (ctx.routineItems || []).filter((r) => r.completedToday).length;
      return {
        todayDate: ctx.todayDate,
        timezone: ctx.timezone,
        completedTasksCount: done.length,
        unfinishedTasksCount: open.length,
        unfinishedTasks: open.slice(0, 15),
        habitsCompletedToday: habitsDone,
        habitsTotal: ctx.habits.length,
        routineCompletedToday: routineDone,
        routineTotal: (ctx.routineItems || []).length,
        learning: ctx.learning || null,
        goals: ctx.goals,
      };
    }
    default:
      return { error: `Unknown read tool: ${name}` };
  }
}

async function logAiAction(uid: string | undefined, toolName: string, args: Record<string, unknown>, confirmationStatus: string, resultStatus: string) {
  if (!uid) return;
  try {
    await db.insert(aiActionLogs).values({
      userId: uid,
      toolName,
      argsJson: args,
      confirmationStatus,
      resultStatus,
    });
  } catch (err) {
    console.warn('Could not persist ai_action_logs:', err);
  }
}

export const aiRouter = Router();

aiRouter.post('/chat', optionalAuth, async (req: AuthRequest, res) => {
  const callerKey = req.user?.uid || req.ip || 'anon';
  if (!checkRateLimit(callerKey)) {
    return res.status(429).json({ error: 'Rate limit reached. Please wait a moment before sending another message.' });
  }

  try {
    const { message, history, context } = req.body as {
      message: string;
      history?: Array<{ role: 'user' | 'model'; content: string }>;
      context: ClientLifeContext;
    };

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({ error: 'Message is required.' });
    }
    if (!context || typeof context !== 'object') {
      return res.status(400).json({ error: 'LifeOS context is required.' });
    }

    const ai = getAiClient();
    const langInstruction =
      context.language === 'bn'
        ? 'Respond naturally in Bengali (বাংলা) unless the user writes exclusively in English, in which case reply in clear English.'
        : 'Respond in English, or in Bengali (বাংলা) if the user writes in Bengali.';

    const memoryLines = context.memories.length
      ? `User Preferences / Memories:\n${context.memories.map((m) => `- ${m.memoryKey}: ${m.content}`).join('\n')}`
      : 'No saved memories yet.';

    const systemInstruction = `You are LifeOS AI Personal Assistant, a warm, concise, high-precision personal productivity, planning, learning, and finance assistant.
Current local date: ${context.todayDate} (Timezone: ${context.timezone}, Default currency: ${context.defaultCurrency}).
${langInstruction}

CRITICAL RULES:
1. NEVER fabricate personal statistics, tasks, focus hours, routines, or financial figures. Always call the read tools (search_tasks, get_daily_schedule, get_daily_routine, get_habit_statistics, search_notes, get_financial_summary, generate_daily_report) to inspect real user records before answering data questions.
2. When the user asks to create or modify tasks, reminders, habits, goals, or routine items, call the mutating tool (create_task, update_task, create_reminder, complete_habit, create_goal, create_routine_item, reschedule_routine_item). Those tools create a Confirmation Proposal that the user must explicitly approve—never claim the database was already mutated before they confirm.
3. Keep answers structured, concise, and clearly distinguish actual tracked records from recommendations.
4. Learning summary snapshot: ${JSON.stringify(context.learning || {})}
5. ${memoryLines}`;

    const contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [];
    for (const h of (history || []).slice(-10)) {
      contents.push({
        role: h.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(h.content || '').slice(0, 4000) }],
      });
    }
    contents.push({ role: 'user', parts: [{ text: message.slice(0, 4000) }] });

    const pendingActions: Array<{
      id: string;
      toolName: string;
      summary: string;
      args: Record<string, unknown>;
      status: 'pending';
    }> = [];

    // Multi-turn tool resolution loop (max 4 hops)
    let finalText = '';
    for (let step = 0; step < 4; step++) {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: LIFEOS_TOOLS }],
        },
      });

      const functionCalls = response.functionCalls;
      if (!functionCalls || functionCalls.length === 0) {
        finalText = response.text || '';
        break;
      }

      const modelParts: Array<Record<string, unknown>> = [];
      const responseParts: Array<Record<string, unknown>> = [];

      for (const fc of functionCalls) {
        const fcName = fc.name || '';
        const fcArgs = (fc.args || {}) as Record<string, unknown>;
        modelParts.push({ functionCall: { name: fcName, args: fcArgs } });

        if (MUTATING_TOOLS.has(fcName)) {
          const actionId = crypto.randomUUID();
          const summary =
            fcName === 'create_task'
              ? `Create task: "${fcArgs.title}"${fcArgs.dueDate ? ` (${fcArgs.dueDate}${fcArgs.dueTime ? ` ${fcArgs.dueTime}` : ''})` : ''}`
              : fcName === 'update_task'
              ? `Update task (${fcArgs.taskId}): ${JSON.stringify(fcArgs)}`
              : fcName === 'create_reminder'
              ? `Create reminder: "${fcArgs.title}" at ${fcArgs.triggerAt}`
              : fcName === 'complete_habit'
              ? `Mark habit completed (${fcArgs.localDate || context.todayDate})`
              : fcName === 'create_routine_item'
              ? `Add routine block: "${fcArgs.title}" (${fcArgs.startTime}–${fcArgs.endTime})`
              : fcName === 'reschedule_routine_item'
              ? `Reschedule routine block to ${fcArgs.startTime}–${fcArgs.endTime}`
              : `Create goal: "${fcArgs.title}"`;

          pendingActions.push({
            id: actionId,
            toolName: fcName,
            summary,
            args: fcArgs,
            status: 'pending',
          });

          await logAiAction(req.user?.uid, fcName, fcArgs, 'pending', 'queued_for_confirmation');

          responseParts.push({
            functionResponse: {
              name: fcName,
              response: {
                status: 'PENDING_USER_CONFIRMATION',
                message: 'Proposal queued. Tell the user to review and tap Approve to save this change.',
              },
            },
          });
        } else {
          const toolResult = executeReadTool(fcName, fcArgs, context);
          await logAiAction(req.user?.uid, fcName, fcArgs, 'auto_read', 'success');
          responseParts.push({
            functionResponse: {
              name: fcName,
              response: toolResult,
            },
          });
        }
      }

      contents.push({ role: 'model', parts: modelParts });
      contents.push({ role: 'user', parts: responseParts });
    }

    res.json({
      reply: finalText || (pendingActions.length > 0 ? 'I prepared the proposed action below. Please confirm to apply it.' : 'Done.'),
      pendingActions,
    });
  } catch (error: any) {
    console.error('AI chat error:', error);
    const msg = error?.message || 'AI Assistant request failed.';
    res.status(error?.status || 500).json({ error: msg });
  }
});

aiRouter.post('/briefing', optionalAuth, async (req: AuthRequest, res) => {
  const callerKey = req.user?.uid || req.ip || 'anon';
  if (!checkRateLimit(callerKey)) {
    return res.status(429).json({ error: 'Rate limit reached.' });
  }
  try {
    const { context } = req.body as { context: ClientLifeContext };
    const ai = getAiClient();
    const lang = context.language === 'bn' ? 'Bengali (বাংলা)' : 'English';
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Generate a concise 3-bullet daily briefing in ${lang} based strictly on this real user snapshot (never invent numbers):
Date: ${context.todayDate} (${context.timezone})
Open tasks: ${JSON.stringify(context.tasks.filter((t) => t.status !== 'done').slice(0, 10))}
Habits today: ${JSON.stringify(context.habits)}
Goals: ${JSON.stringify(context.goals)}
Schedule today: ${JSON.stringify(context.schedule.filter((e) => e.eventDate === context.todayDate))}`,
      config: {
        systemInstruction: 'You are LifeOS Daily Briefing. Output 3 concise, actionable bullets grounded strictly in provided data. Label any recommendation clearly as a suggestion.',
      },
    });
    res.json({ briefing: response.text || '' });
  } catch (error: any) {
    console.error('AI briefing error:', error);
    res.status(500).json({ error: error?.message || 'Unable to generate daily briefing.' });
  }
});

aiRouter.post('/goal-plan', optionalAuth, async (req: AuthRequest, res) => {
  const callerKey = req.user?.uid || req.ip || 'anon';
  if (!checkRateLimit(callerKey)) {
    return res.status(429).json({ error: 'Rate limit reached.' });
  }
  try {
    const { goalTitle, goalDescription, language } = req.body as {
      goalTitle: string;
      goalDescription?: string;
      language?: 'en' | 'bn';
    };
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Break this personal goal into 4 to 6 concrete, actionable tasks in ${language === 'bn' ? 'Bengali' : 'English'}:
Goal: ${goalTitle}
Details: ${goalDescription || 'None'}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  estimatedMinutes: { type: Type.INTEGER },
                  priority: { type: Type.STRING },
                },
                required: ['title', 'estimatedMinutes', 'priority'],
              },
            },
          },
          required: ['tasks'],
        },
      },
    });
    const parsed = JSON.parse(response.text || '{"tasks":[]}');
    res.json(parsed);
  } catch (error: any) {
    console.error('AI goal-plan error:', error);
    res.status(500).json({ error: error?.message || 'Unable to generate goal action plan.' });
  }
});

aiRouter.post('/notes-assist', optionalAuth, async (req: AuthRequest, res) => {
  const callerKey = req.user?.uid || req.ip || 'anon';
  if (!checkRateLimit(callerKey)) {
    return res.status(429).json({ error: 'Rate limit reached.' });
  }
  try {
    const { mode, title, content, language } = req.body as {
      mode: 'summarize' | 'quiz' | 'revision';
      title: string;
      content: string;
      language?: 'en' | 'bn';
    };
    const ai = getAiClient();
    const lang = language === 'bn' ? 'Bengali' : 'English';

    if (mode === 'summarize') {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Summarize these study notes clearly in ${lang} with key takeaways:\nTitle: ${title}\nContent:\n${content.slice(0, 12000)}`,
      });
      return res.json({ summary: response.text || '' });
    }

    const prompt =
      mode === 'quiz'
        ? `Create 4 multiple-choice quiz questions in ${lang} based strictly on these notes:\nTitle: ${title}\n${content.slice(0, 12000)}`
        : `Create 5 active-recall revision questions with concise model answers in ${lang} from these notes:\nTitle: ${title}\n${content.slice(0, 12000)}`;

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  answer: { type: Type.STRING },
                },
                required: ['question', 'answer'],
              },
            },
          },
          required: ['items'],
        },
      },
    });
    res.json(JSON.parse(response.text || '{"items":[]}'));
  } catch (error: any) {
    console.error('AI notes-assist error:', error);
    res.status(500).json({ error: error?.message || 'Unable to process note with AI.' });
  }
});

aiRouter.post('/schedule-suggest', optionalAuth, async (req: AuthRequest, res) => {
  const callerKey = req.user?.uid || req.ip || 'anon';
  if (!checkRateLimit(callerKey)) {
    return res.status(429).json({ error: 'Rate limit reached.' });
  }
  try {
    const { targetDate, context } = req.body as { targetDate: string; context: ClientLifeContext };
    const ai = getAiClient();
    const lang = context.language === 'bn' ? 'Bengali' : 'English';
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Suggest non-overlapping time blocks (including short breaks) for ${targetDate} in ${lang} given these existing events and open tasks:
Existing events: ${JSON.stringify(context.schedule.filter((e) => e.eventDate === targetDate))}
Open tasks: ${JSON.stringify(context.tasks.filter((t) => t.status !== 'done').slice(0, 12))}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            blocks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  startTime: { type: Type.STRING },
                  endTime: { type: Type.STRING },
                  isBreak: { type: Type.BOOLEAN },
                },
                required: ['title', 'startTime', 'endTime', 'isBreak'],
              },
            },
          },
          required: ['blocks'],
        },
      },
    });
    res.json(JSON.parse(response.text || '{"blocks":[]}'));
  } catch (error: any) {
    console.error('AI schedule-suggest error:', error);
    res.status(500).json({ error: error?.message || 'Unable to generate schedule suggestions.' });
  }
});

aiRouter.post('/routine-optimize', optionalAuth, async (req: AuthRequest, res) => {
  const callerKey = req.user?.uid || req.ip || 'anon';
  if (!checkRateLimit(callerKey)) {
    return res.status(429).json({ error: 'Rate limit reached.' });
  }
  try {
    const { context } = req.body as { context: ClientLifeContext };
    const ai = getAiClient();
    const lang = context.language === 'bn' ? 'Bengali' : 'English';
    const unfinished = context.tasks.filter((t) => t.status !== 'done').slice(0, 12);
    const routineItems = [...(context.routineItems || [])].sort((a, b) => a.startTime.localeCompare(b.startTime));

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Analyze this user's daily routine and unfinished tasks in ${lang}. Suggest 2 to 4 concrete schedule improvements or slots where unfinished tasks can fit cleanly without overlapping existing routine items:
Date: ${context.todayDate} (${context.timezone})
Current Routine Items: ${JSON.stringify(routineItems)}
Unfinished Tasks: ${JSON.stringify(unfinished)}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            suggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  startTime: { type: Type.STRING },
                  endTime: { type: Type.STRING },
                  categoryLabel: { type: Type.STRING },
                  isBreak: { type: Type.BOOLEAN },
                  reason: { type: Type.STRING },
                },
                required: ['title', 'startTime', 'endTime', 'categoryLabel', 'isBreak', 'reason'],
              },
            },
          },
          required: ['summary', 'suggestions'],
        },
      },
    });
    res.json(JSON.parse(response.text || '{"summary":"","suggestions":[]}'));
  } catch (error: any) {
    console.error('AI routine-optimize error:', error);
    res.status(500).json({ error: error?.message || 'Unable to optimize routine schedule.' });
  }
});

