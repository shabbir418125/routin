import { CalendarEvent, CurrencyCode, Habit, HabitLog, Language } from '../types/lifeos';

export function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getLocalDateStr(timezone = 'Asia/Dhaka', date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value || '2026';
    const m = parts.find((p) => p.type === 'month')?.value || '01';
    const d = parts.find((p) => p.type === 'day')?.value || '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function getTimeInZone(timezone = 'Asia/Dhaka', date = new Date()): { hour: number; formattedTime: string; formattedDate: string } {
  try {
    const hourStr = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour: 'numeric',
      hour12: false,
    }).format(date);
    const formattedTime = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(date);
    const formattedDate = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(date);
    return { hour: Number(hourStr) % 24, formattedTime, formattedDate };
  } catch {
    return {
      hour: date.getHours(),
      formattedTime: date.toLocaleTimeString(),
      formattedDate: date.toDateString(),
    };
  }
}

export function getGreetingKey(hour: number): 'goodMorning' | 'goodAfternoon' | 'goodEvening' {
  if (hour < 12) return 'goodMorning';
  if (hour < 17) return 'goodAfternoon';
  return 'goodEvening';
}

export function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function formatMoney(amountMinor: number, currency: CurrencyCode, lang: Language = 'en'): string {
  const major = amountMinor / 100;
  const symbol = currency === 'BDT' ? '৳' : '$';
  const locale = lang === 'bn' ? 'bn-BD' : 'en-US';
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: major % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(major);
  return `${symbol}${formatted}`;
}

export function parseMoneyToMinor(majorInput: string | number): number {
  const n = typeof majorInput === 'number' ? majorInput : parseFloat(String(majorInput).replace(/[^0-9.-]/g, ''));
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToHHmm(totalMins: number): string {
  const clamped = ((totalMins % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeDurationMinutes(startTime: string, endTime: string): number {
  const diff = timeToMinutes(endTime) - timeToMinutes(startTime);
  return diff > 0 ? diff : 30;
}

export function shiftTimeHHmm(hhmm: string, deltaMinutes: number): string {
  return minutesToHHmm(timeToMinutes(hhmm) + deltaMinutes);
}

export function getWeekdayInZone(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function getCurrentHHmmInZone(timezone = 'Asia/Dhaka', date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
}

export type RoutineEffectiveStatus = 'completed' | 'skipped' | 'current' | 'upcoming' | 'missed';

export function getRoutineItemEffectiveStatus(
  item: { startTime: string; endTime: string; lastCompletedDate: string | null; skippedDate: string | null },
  targetDate: string,
  todayDate: string,
  nowHHmm: string
): RoutineEffectiveStatus {
  if (item.lastCompletedDate === targetDate) return 'completed';
  if (item.skippedDate === targetDate) return 'skipped';
  if (targetDate > todayDate) return 'upcoming';
  if (targetDate < todayDate) return 'missed';

  const nowM = timeToMinutes(nowHHmm);
  const sM = timeToMinutes(item.startTime);
  const eM = timeToMinutes(item.endTime);
  if (nowM >= sM && nowM < eM) return 'current';
  if (nowM < sM) return 'upcoming';
  return 'missed';
}

export function detectRoutineOverlaps(
  items: Array<{ id: string; startTime: string; endTime: string }>
): Set<string> {
  const overlaps = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const aS = timeToMinutes(items[i].startTime);
      const aE = timeToMinutes(items[i].endTime);
      const bS = timeToMinutes(items[j].startTime);
      const bE = timeToMinutes(items[j].endTime);
      if (aS < bE && bS < aE) {
        overlaps.add(items[i].id);
        overlaps.add(items[j].id);
      }
    }
  }
  return overlaps;
}

export function detectScheduleConflicts(events: CalendarEvent[]): Set<string> {
  const conflicts = new Set<string>();
  const byDate = new Map<string, CalendarEvent[]>();
  for (const e of events) {
    if (e.deletedAt) continue;
    const arr = byDate.get(e.eventDate) || [];
    arr.push(e);
    byDate.set(e.eventDate, arr);
  }
  for (const list of byDate.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const aStart = timeToMinutes(list[i].startTime);
        const aEnd = timeToMinutes(list[i].endTime);
        const bStart = timeToMinutes(list[j].startTime);
        const bEnd = timeToMinutes(list[j].endTime);
        if (aStart < bEnd && bStart < aEnd) {
          conflicts.add(list[i].id);
          conflicts.add(list[j].id);
        }
      }
    }
  }
  return conflicts;
}

export function computeHabitStats(habit: Habit, logs: HabitLog[], todayDate: string) {
  const completedDates = new Set(
    logs.filter((l) => l.habitId === habit.id && l.completed && !l.deletedAt).map((l) => l.localDate)
  );
  const completedToday = completedDates.has(todayDate);

  // Current streak counting backwards from today (or yesterday if not yet completed today)
  let currentStreak = 0;
  let cursor = completedToday ? todayDate : addDays(todayDate, -1);
  while (completedDates.has(cursor)) {
    currentStreak++;
    cursor = addDays(cursor, -1);
  }

  // Best streak across sorted dates
  const sorted = Array.from(completedDates).sort();
  let bestStreak = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    if (prev && addDays(prev, 1) === d) {
      run++;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prev = d;
  }

  // Last 30 days count
  let last30Count = 0;
  for (let i = 0; i < 30; i++) {
    if (completedDates.has(addDays(todayDate, -i))) last30Count++;
  }

  return {
    completedToday,
    currentStreak,
    bestStreak,
    last30Count,
    adherencePct: Math.round((last30Count / 30) * 100),
    completedDates,
  };
}

export async function hashPin(pin: string, existingSalt?: string): Promise<{ hash: string; salt: string }> {
  const saltBytes = existingSalt
    ? Uint8Array.from(atob(existingSalt), (c) => c.charCodeAt(0))
    : crypto.getRandomValues(new Uint8Array(16));
  const salt = btoa(String.fromCharCode(...saltBytes));
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hash = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return { hash, salt };
}

export function sanitizeCsvCell(val: string | number): string {
  const str = String(val ?? '');
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function parseCsvRows(csvText: string): Array<Record<string, string>> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };
  const headers = parseLine(lines[0]).map((h) => h.toLowerCase());
  return lines.slice(1).map((line) => {
    const cols = parseLine(line);
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rec[h] = cols[idx] || '';
    });
    return rec;
  });
}
