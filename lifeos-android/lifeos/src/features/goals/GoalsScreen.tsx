import React, { useMemo, useState } from 'react';
import { CheckCircle2, Circle, Plus, Sparkles, Target, Trash2 } from 'lucide-react';
import { useLifeOS } from '../../core/state/LifeOSContext';
import { useTranslation } from '../../core/i18n/translations';
import { TaskPriority } from '../../core/types/lifeos';

export const GoalsScreen: React.FC = () => {
  const {
    data,
    isOnline,
    getAuthHeaders,
    addGoal,
    updateGoal,
    deleteGoal,
    addMilestone,
    toggleMilestone,
    deleteMilestone,
    addTask,
  } = useLifeOS();

  const lang = data.settings.language;
  const t = useTranslation(lang);

  const [horizonFilter, setHorizonFilter] = useState<'all' | 'short_term' | 'long_term'>('all');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [horizon, setHorizon] = useState<'short_term' | 'long_term'>('short_term');
  const [categoryLabel, setCategoryLabel] = useState('Career');
  const [targetDate, setTargetDate] = useState('');
  const [weeklyObjective, setWeeklyObjective] = useState('');
  const [newMilestoneMap, setNewMilestoneMap] = useState<Record<string, string>>({});
  const [aiLoadingId, setAiLoadingId] = useState<string | null>(null);
  const [aiMessage, setAiMessage] = useState<string | null>(null);

  const activeGoals = useMemo(
    () =>
      data.goals.filter(
        (g) => !g.deletedAt && (horizonFilter === 'all' || g.horizon === horizonFilter)
      ),
    [data.goals, horizonFilter]
  );

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addGoal({
      title: title.trim(),
      description,
      horizon,
      categoryLabel,
      targetDate: targetDate || null,
      weeklyObjective,
    });
    setTitle('');
    setDescription('');
    setWeeklyObjective('');
  };

  const handleAiBreakDown = async (goalId: string, goalTitle: string, goalDescription: string) => {
    if (!isOnline) {
      setAiMessage('Offline: Connect to the internet to generate AI goal tasks.');
      return;
    }
    setAiLoadingId(goalId);
    setAiMessage(null);
    try {
      const headers = { 'Content-Type': 'application/json', ...(await getAuthHeaders()) };
      const res = await fetch('/api/ai/goal-plan', {
        method: 'POST',
        headers,
        body: JSON.stringify({ goalTitle, goalDescription, language: lang }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to plan goal');
      const suggested = Array.isArray(json.tasks) ? json.tasks : [];
      suggested.forEach((tk: { title: string; estimatedMinutes: number; priority: string }) => {
        addTask({
          title: tk.title,
          goalId,
          categoryLabel: 'Goal Action',
          estimatedMinutes: tk.estimatedMinutes || 30,
          priority: (['high', 'medium', 'low'].includes(tk.priority) ? tk.priority : 'medium') as TaskPriority,
        });
      });
      setAiMessage(`Added ${suggested.length} actionable tasks linked to "${goalTitle}".`);
    } catch (err: any) {
      setAiMessage(err?.message || 'Unable to generate goal breakdown.');
    } finally {
      setAiLoadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t('goals')}</h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Short-term sprints, long-term milestones, and weekly objectives
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-1">
          {(['all', 'short_term', 'long_term'] as const).map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setHorizonFilter(h)}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-medium whitespace-nowrap shrink-0 ${
                horizonFilter === h ? 'bg-[#7C5CFC] text-white' : 'text-[#64748B]'
              }`}
            >
              {h === 'all' ? 'All Goals' : h === 'short_term' ? 'Short-Term' : 'Long-Term'}
            </button>
          ))}
        </div>
      </div>

      {aiMessage && (
        <div className="rounded-xl border border-[#7C5CFC]/40 bg-[#7C5CFC]/10 px-4 py-3 text-xs font-medium">
          {aiMessage}
        </div>
      )}

      {/* Create Goal Form */}
      <form
        onSubmit={handleCreateGoal}
        className="space-y-3 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Goal title"
            className="sm:col-span-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2.5 text-sm"
          />
          <select
            value={horizon}
            onChange={(e) => setHorizon(e.target.value as 'short_term' | 'long_term')}
            className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2.5 text-sm"
          >
            <option value="short_term">Short-Term</option>
            <option value="long_term">Long-Term</option>
          </select>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="text"
            value={categoryLabel}
            onChange={(e) => setCategoryLabel(e.target.value)}
            placeholder="Category (Career, Health, Finance)"
            className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
          />
          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={weeklyObjective}
            onChange={(e) => setWeeklyObjective(e.target.value)}
            placeholder="This week's objective"
            className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Why this goal matters..."
            className="flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#7C5CFC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6D4AFF]"
          >
            <Plus className="h-4 w-4" />
            <span>Add Goal</span>
          </button>
        </div>
      </form>

      {/* Goals Grid */}
      {activeGoals.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-8 text-center">
          <p className="text-sm font-medium">{t('noDataYet')}</p>
          <p className="mt-1 text-xs text-[#64748B]">{t('addFirst')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {activeGoals.map((g) => {
            const ms = data.milestones.filter((m) => !m.deletedAt && m.goalId === g.id);
            const linkedTasks = data.tasks.filter((tk) => !tk.deletedAt && tk.goalId === g.id);
            return (
              <div key={g.id} className="space-y-4 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="flex items-center gap-2 text-base font-semibold">
                      <Target className="h-4 w-4 text-[#7C5CFC]" />
                      {g.title}
                    </h3>
                    <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      {g.horizon === 'short_term' ? 'Short-Term' : 'Long-Term'} · {g.categoryLabel}
                      {g.targetDate ? ` · Target ${g.targetDate}` : ''} · {linkedTasks.length} linked tasks
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteGoal(g.id)}
                    className="text-[#64748B] hover:text-rose-500"
                    aria-label={`Delete ${g.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {g.weeklyObjective && (
                  <p className="text-xs text-[#475569] dark:text-[#CBD5E1]">
                    Weekly Objective: {g.weeklyObjective}
                  </p>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span>Progress</span>
                    <span className="font-mono-tabular font-semibold">{g.progressPct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#172033]">
                    <div className="h-full rounded-full bg-[#7C5CFC]" style={{ width: `${g.progressPct}%` }} />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={g.progressPct}
                    onChange={(e) => updateGoal(g.id, { progressPct: Number(e.target.value) })}
                    aria-label="Adjust goal progress"
                    className="w-full accent-[#7C5CFC]"
                  />
                </div>

                {/* Milestones */}
                <div className="space-y-2 border-t border-[#E2E8F0] dark:border-[#243047] pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#64748B]">Milestones ({ms.length})</span>
                    <button
                      type="button"
                      disabled={aiLoadingId === g.id || !data.settings.aiEnabled}
                      onClick={() => handleAiBreakDown(g.id, g.title, g.description)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#7C5CFC]/15 px-2.5 py-1 text-[11px] font-semibold text-[#7C5CFC] dark:text-[#9F85FF] disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{aiLoadingId === g.id ? 'Planning...' : 'AI Break Into Tasks'}</span>
                    </button>
                  </div>

                  {ms.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-2 text-sm">
                      <button type="button" onClick={() => toggleMilestone(m.id)} className="flex items-center gap-2 text-left">
                        {m.isCompleted ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <Circle className="h-4 w-4" />}
                        <span className={m.isCompleted ? 'line-through text-[#64748B]' : ''}>{m.title}</span>
                      </button>
                      <button type="button" onClick={() => deleteMilestone(m.id)} className="text-[#64748B] hover:text-rose-500">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const val = (newMilestoneMap[g.id] || '').trim();
                      if (!val) return;
                      addMilestone(g.id, val);
                      setNewMilestoneMap((prev) => ({ ...prev, [g.id]: '' }));
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={newMilestoneMap[g.id] || ''}
                      onChange={(e) => setNewMilestoneMap((prev) => ({ ...prev, [g.id]: e.target.value }))}
                      placeholder="Add milestone..."
                      className="flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-1.5 text-xs"
                    />
                    <button type="submit" className="rounded-xl bg-[#7C5CFC] px-3 py-1.5 text-xs font-semibold text-white">
                      Add
                    </button>
                  </form>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
