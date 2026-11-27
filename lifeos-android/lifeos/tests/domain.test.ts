import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeDurationMinutes,
  computeHabitStats,
  detectRoutineOverlaps,
  detectScheduleConflicts,
  formatMoney,
  getRoutineItemEffectiveStatus,
  hashPin,
  parseCsvRows,
  parseMoneyToMinor,
  shiftTimeHHmm,
} from '../src/core/utils/dateAndMoney.ts';
import type { CalendarEvent, Habit, HabitLog } from '../src/core/types/lifeos.ts';

test('money parsing and formatting in BDT and USD uses integer minor units', () => {
  assert.equal(parseMoneyToMinor(125.5), 12550);
  assert.equal(parseMoneyToMinor('৳1,200.75'), 120075);
  assert.equal(formatMoney(125000, 'BDT', 'en'), '৳1,250');
  assert.equal(formatMoney(4999, 'USD', 'en'), '$49.99');
});

test('habit streak engine computes current, best streak, and 30-day adherence', () => {
  const habit: Habit = {
    id: 'h1',
    userId: 'u1',
    goalId: null,
    title: 'Morning Walk',
    frequencyType: 'daily',
    customDays: [0, 1, 2, 3, 4, 5, 6],
    reminderTime: null,
    notes: '',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    deletedAt: null,
  };
  const dates = ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-25', '2026-11-26'];
  const logs: HabitLog[] = dates.map((d, idx) => ({
    id: `l-${idx}`,
    userId: 'u1',
    habitId: 'h1',
    localDate: d,
    completed: true,
    note: '',
    createdAt: '2026-11-26T00:00:00Z',
    updatedAt: '2026-11-26T00:00:00Z',
    deletedAt: null,
  }));

  const stats = computeHabitStats(habit, logs, '2026-11-26');
  assert.equal(stats.completedToday, true);
  assert.equal(stats.currentStreak, 2);
  assert.equal(stats.bestStreak, 3);
  assert.equal(stats.last30Count, 5);
});

test('schedule conflict detection identifies overlapping events on same day', () => {
  const mk = (id: string, eventDate: string, startTime: string, endTime: string): CalendarEvent => ({
    id,
    userId: 'u1',
    taskId: null,
    title: id,
    description: '',
    eventDate,
    startTime,
    endTime,
    timezone: 'Asia/Dhaka',
    isBreak: false,
    recurrenceRule: 'none',
    externalGcalId: null,
    createdAt: '',
    updatedAt: '',
    deletedAt: null,
  });

  const conflicts = detectScheduleConflicts([
    mk('e1', '2026-11-26', '09:00', '10:30'),
    mk('e2', '2026-11-26', '10:00', '11:00'),
    mk('e3', '2026-11-26', '11:00', '12:00'),
  ]);
  assert.equal(conflicts.has('e1'), true);
  assert.equal(conflicts.has('e2'), true);
  assert.equal(conflicts.has('e3'), false);
});

test('routine time-blocking helpers compute durations, shifts, overlaps, and active status', () => {
  assert.equal(computeDurationMinutes('08:30', '10:00'), 90);
  assert.equal(shiftTimeHHmm('23:45', 30), '00:15');

  const overlaps = detectRoutineOverlaps([
    { id: 'r1', startTime: '07:00', endTime: '08:00' },
    { id: 'r2', startTime: '07:45', endTime: '08:30' },
    { id: 'r3', startTime: '08:30', endTime: '09:30' },
  ]);
  assert.equal(overlaps.has('r1'), true);
  assert.equal(overlaps.has('r2'), true);
  assert.equal(overlaps.has('r3'), false);

  assert.equal(
    getRoutineItemEffectiveStatus(
      { startTime: '09:00', endTime: '11:00', lastCompletedDate: null, skippedDate: null },
      '2026-11-26',
      '2026-11-26',
      '09:30'
    ),
    'current'
  );
  assert.equal(
    getRoutineItemEffectiveStatus(
      { startTime: '09:00', endTime: '11:00', lastCompletedDate: '2026-11-26', skippedDate: null },
      '2026-11-26',
      '2026-11-26',
      '09:30'
    ),
    'completed'
  );
  assert.equal(
    getRoutineItemEffectiveStatus(
      { startTime: '14:00', endTime: '15:00', lastCompletedDate: null, skippedDate: null },
      '2026-11-26',
      '2026-11-26',
      '09:30'
    ),
    'upcoming'
  );
});

test('CSV parser handles quoted cells with commas cleanly', () => {
  const rows = parseCsvRows('date,kind,category,amount,currency,note\n2026-11-26,expense,"Food, Dining",450,BDT,"Lunch with ""team"""');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].category, 'Food, Dining');
  assert.equal(rows[0].note, 'Lunch with "team"');
});

test('PIN hashing is salted and deterministic for verification', async () => {
  const first = await hashPin('1234');
  const verified = await hashPin('1234', first.salt);
  const wrong = await hashPin('9999', first.salt);
  assert.equal(verified.hash, first.hash);
  assert.notEqual(wrong.hash, first.hash);
});
