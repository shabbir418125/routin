import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Paperclip,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useLifeOS } from '../../core/state/LifeOSContext';
import { useTranslation } from '../../core/i18n/translations';
import { RecurrenceRule, Task, TaskPriority, TaskStatus } from '../../core/types/lifeos';
import { getLocalDateStr } from '../../core/utils/dateAndMoney';

interface TasksScreenProps {
  externalOpenCreate?: boolean;
  onConsumeExternalCreate?: () => void;
}

export const TasksScreen: React.FC<TasksScreenProps> = ({ externalOpenCreate, onConsumeExternalCreate }) => {
  const {
    data,
    addTask,
    updateTask,
    deleteTask,
    bulkUpdateTasks,
    addSubtask,
    toggleSubtask,
    deleteSubtask,
    addAttachment,
    deleteAttachment,
  } = useLifeOS();

  const lang = data.settings.language;
  const tz = data.settings.timezone || 'Asia/Dhaka';
  const t = useTranslation(lang);
  const todayDate = getLocalDateStr(tz);

  const [viewMode, setViewMode] = useState<'list' | 'kanban' | 'calendar'>('list');
  const [search, setSearch] = useState('');
  const [filterPriority, setFilterPriority] = useState<'all' | TaskPriority>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | TaskStatus>('all');
  const [sortBy, setSortBy] = useState<'dueDate' | 'priority' | 'createdAt'>('dueDate');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  React.useEffect(() => {
    if (externalOpenCreate) {
      setShowCreateModal(true);
      onConsumeExternalCreate?.();
    }
  }, [externalOpenCreate, onConsumeExternalCreate]);

  // Create form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryLabel, setCategoryLabel] = useState('Personal');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState(todayDate);
  const [dueTime, setDueTime] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState(30);
  const [recurrenceRule, setRecurrenceRule] = useState<RecurrenceRule>('none');
  const [isTop3, setIsTop3] = useState(false);
  const [newSubtaskText, setNewSubtaskText] = useState('');

  const activeTasks = useMemo(() => data.tasks.filter((tk) => !tk.deletedAt), [data.tasks]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const prioWeight: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };
    return activeTasks
      .filter((tk) => {
        if (filterPriority !== 'all' && tk.priority !== filterPriority) return false;
        if (filterStatus !== 'all' && tk.status !== filterStatus) return false;
        if (q && !tk.title.toLowerCase().includes(q) && !tk.categoryLabel.toLowerCase().includes(q) && !tk.description.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'priority') return prioWeight[a.priority] - prioWeight[b.priority];
        if (sortBy === 'dueDate') return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [activeTasks, search, filterPriority, filterStatus, sortBy]);

  const editingTask = useMemo(
    () => activeTasks.find((tk) => tk.id === editingTaskId) || null,
    [activeTasks, editingTaskId]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addTask({
      title: title.trim(),
      description,
      categoryLabel,
      priority,
      dueDate: dueDate || null,
      dueTime: dueTime || null,
      estimatedMinutes: Number(estimatedMinutes) || 30,
      recurrenceRule,
      isTop3,
    });
    setTitle('');
    setDescription('');
    setDueTime('');
    setIsTop3(false);
    setShowCreateModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t('tasks')}</h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            {filteredTasks.length} tasks shown · {activeTasks.filter((x) => x.status === 'done').length} completed
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-1">
            {(['list', 'kanban', 'calendar'] as const).map((vm) => (
              <button
                key={vm}
                type="button"
                onClick={() => setViewMode(vm)}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-medium whitespace-nowrap shrink-0 ${
                  viewMode === vm ? 'bg-[#7C5CFC] text-white' : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                {vm === 'list' ? t('listView') : vm === 'kanban' ? t('kanbanView') : t('calendarView')}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#7C5CFC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6D4AFF] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{t('newTask')}</span>
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-4">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('search')}
            className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as 'all' | TaskStatus)}
          className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="todo">To Do</option>
          <option value="in_progress">In Progress</option>
          <option value="done">Completed</option>
        </select>
        <select
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value as 'all' | TaskPriority)}
          className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-xs"
        >
          <option value="all">All Priorities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'dueDate' | 'priority' | 'createdAt')}
          className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-xs"
        >
          <option value="dueDate">Sort: Due Date</option>
          <option value="priority">Sort: Priority</option>
          <option value="createdAt">Sort: Newest</option>
        </select>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#7C5CFC]/40 bg-[#7C5CFC]/10 px-4 py-3 text-xs">
          <span className="font-semibold">{selectedIds.size} selected</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                bulkUpdateTasks(Array.from(selectedIds), { status: 'done' });
                setSelectedIds(new Set());
              }}
              className="rounded-lg bg-[#7C5CFC] px-3 py-1.5 font-medium text-white"
            >
              Mark Complete
            </button>
            <button
              type="button"
              onClick={() => {
                Array.from(selectedIds).forEach((id) => deleteTask(id));
                setSelectedIds(new Set());
              }}
              className="rounded-lg bg-rose-600 px-3 py-1.5 font-medium text-white"
            >
              Delete Selected
            </button>
            <button type="button" onClick={() => setSelectedIds(new Set())} className="px-2 py-1 text-[#64748B]">
              Clear
            </button>
          </div>
        </div>
      )}

      {/* View 1: List View */}
      {viewMode === 'list' && (
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827]">
          {filteredTasks.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium">{t('noDataYet')}</p>
              <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">{t('addFirst')}</p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E2E8F0] dark:divide-[#243047]">
              {filteredTasks.map((tk) => {
                const done = tk.status === 'done';
                const subs = data.subtasks.filter((s) => s.taskId === tk.id && !s.deletedAt);
                return (
                  <li key={tk.id} className="flex items-center gap-3 px-4 py-3 hover:bg-[#F8FAFC] dark:hover:bg-[#172033]/60">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(tk.id)}
                      onChange={() => toggleSelect(tk.id)}
                      aria-label={`Select ${tk.title}`}
                      className="h-4 w-4 rounded accent-[#7C5CFC]"
                    />
                    <button
                      type="button"
                      onClick={() => updateTask(tk.id, { status: done ? 'todo' : 'done' })}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#7C5CFC]"
                      aria-label={`Toggle completion of ${tk.title}`}
                    >
                      {done ? <CheckCircle2 className="h-5 w-5 text-emerald-500" /> : <Circle className="h-5 w-5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTaskId(tk.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className={`truncate text-sm font-medium ${done ? 'line-through text-[#64748B]' : ''}`}>{tk.title}</p>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {tk.categoryLabel} · {tk.priority}
                        {tk.dueDate ? ` · Due ${tk.dueDate}` : ''}
                        {tk.dueTime ? ` ${tk.dueTime}` : ''}
                        {` · ${tk.estimatedMinutes}m`}
                        {subs.length > 0 ? ` · ${subs.filter((s) => s.isCompleted).length}/${subs.length} subtasks` : ''}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateTask(tk.id, { isTop3: !tk.isTop3 })}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg"
                      aria-label="Toggle Top 3 priority"
                    >
                      <Star className={`h-4 w-4 ${tk.isTop3 ? 'fill-amber-400 text-amber-400' : 'text-[#64748B]'}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTask(tk.id)}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:text-rose-500"
                      aria-label={`Delete ${tk.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* View 2: Kanban View */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {(['todo', 'in_progress', 'done'] as TaskStatus[]).map((col) => {
            const colTasks = filteredTasks.filter((tk) => tk.status === col);
            const label = col === 'todo' ? 'To Do' : col === 'in_progress' ? 'In Progress' : 'Done';
            return (
              <div key={col} className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">{label}</h3>
                  <span className="font-mono-tabular text-xs text-[#64748B]">{colTasks.length}</span>
                </div>
                <div className="space-y-2.5">
                  {colTasks.map((tk) => (
                    <div key={tk.id} className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#172033] p-3 space-y-2">
                      <button type="button" onClick={() => setEditingTaskId(tk.id)} className="w-full text-left">
                        <p className="text-sm font-medium">{tk.title}</p>
                        <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {tk.categoryLabel} · {tk.priority} {tk.dueDate ? `· ${tk.dueDate}` : ''}
                        </p>
                      </button>
                      <div className="flex items-center gap-1.5 pt-1">
                        {(['todo', 'in_progress', 'done'] as TaskStatus[]).map((nextSt) => (
                          <button
                            key={nextSt}
                            type="button"
                            disabled={tk.status === nextSt}
                            onClick={() => updateTask(tk.id, { status: nextSt })}
                            className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                              tk.status === nextSt
                                ? 'bg-[#7C5CFC] text-white'
                                : 'bg-white dark:bg-[#0A0F1E] text-[#64748B] hover:text-[#0F172A] dark:hover:text-white'
                            }`}
                          >
                            {nextSt === 'todo' ? 'Todo' : nextSt === 'in_progress' ? 'Doing' : 'Done'}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* View 3: Calendar View */}
      {viewMode === 'calendar' && (
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 space-y-4">
          {Object.entries(
            filteredTasks.reduce<Record<string, Task[]>>((acc, tk) => {
              const key = tk.dueDate || 'Unscheduled';
              acc[key] = acc[key] || [];
              acc[key].push(tk);
              return acc;
            }, {})
          )
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([dateKey, list]) => (
              <div key={dateKey} className="space-y-2">
                <h3 className="font-mono-tabular text-xs font-semibold text-[#7C5CFC]">{dateKey}</h3>
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#243047] rounded-xl border border-[#E2E8F0] dark:border-[#243047]">
                  {list.map((tk) => (
                    <div key={tk.id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                      <button type="button" onClick={() => setEditingTaskId(tk.id)} className="truncate text-left font-medium">
                        {tk.title}
                      </button>
                      <span className="text-xs text-[#64748B]">{tk.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Create Task Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">{t('newTask')}</h2>
              <button type="button" onClick={() => setShowCreateModal(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title"
              className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2.5 text-sm"
            />
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description"
              className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={categoryLabel}
                onChange={(e) => setCategoryLabel(e.target.value)}
                placeholder="Category"
                className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
              />
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
              >
                <option value="high">High Priority</option>
                <option value="medium">Medium Priority</option>
                <option value="low">Low Priority</option>
              </select>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
              />
              <input
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={5}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                placeholder="Est. mins"
                className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
              />
              <select
                value={recurrenceRule}
                onChange={(e) => setRecurrenceRule(e.target.value as RecurrenceRule)}
                className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
              >
                <option value="none">No Repeat</option>
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={isTop3} onChange={(e) => setIsTop3(e.target.checked)} />
              <span>Pin to Top 3 Priorities</span>
            </label>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] text-sm font-medium"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                className="min-h-[44px] flex-1 rounded-xl bg-[#7C5CFC] text-sm font-semibold text-white hover:bg-[#6D4AFF]"
              >
                {t('save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Task Details / Subtasks / Attachments / History Drawer */}
      {editingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Task Details</h2>
              <button type="button" onClick={() => setEditingTaskId(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="text"
              value={editingTask.title}
              onChange={(e) => updateTask(editingTask.id, { title: e.target.value })}
              className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm font-medium"
            />
            <textarea
              rows={3}
              value={editingTask.notes}
              onChange={(e) => updateTask(editingTask.id, { notes: e.target.value })}
              placeholder="Notes..."
              className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span>Estimated (mins)</span>
                <input
                  type="number"
                  value={editingTask.estimatedMinutes}
                  onChange={(e) => updateTask(editingTask.id, { estimatedMinutes: Number(e.target.value) })}
                  className="font-mono-tabular w-full rounded-lg border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span>Actual (mins)</span>
                <input
                  type="number"
                  value={editingTask.actualMinutes}
                  onChange={(e) => updateTask(editingTask.id, { actualMinutes: Number(e.target.value) })}
                  className="font-mono-tabular w-full rounded-lg border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-2.5 py-1.5"
                />
              </label>
            </div>

            {/* Subtasks */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">Subtasks</h3>
              {data.subtasks
                .filter((s) => s.taskId === editingTask.id && !s.deletedAt)
                .map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 text-sm">
                    <button type="button" onClick={() => toggleSubtask(s.id)} className="flex items-center gap-2 text-left">
                      {s.isCompleted ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <Circle className="h-4 w-4" />}
                      <span className={s.isCompleted ? 'line-through text-[#64748B]' : ''}>{s.title}</span>
                    </button>
                    <button type="button" onClick={() => deleteSubtask(s.id)} className="text-[#64748B] hover:text-rose-500">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newSubtaskText.trim()) return;
                  addSubtask(editingTask.id, newSubtaskText);
                  setNewSubtaskText('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newSubtaskText}
                  onChange={(e) => setNewSubtaskText(e.target.value)}
                  placeholder="Add subtask..."
                  className="flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-1.5 text-xs"
                />
                <button type="submit" className="rounded-xl bg-[#7C5CFC] px-3 py-1.5 text-xs font-semibold text-white">
                  Add
                </button>
              </form>
            </div>

            {/* Attachments */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">Attachments</h3>
                <label className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#7C5CFC]">
                  <Paperclip className="h-3.5 w-3.5" />
                  <span>Attach File</span>
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void addAttachment('task', editingTask.id, f);
                    }}
                  />
                </label>
              </div>
              {data.attachments
                .filter((a) => a.entityType === 'task' && a.entityId === editingTask.id && !a.deletedAt)
                .map((a) => (
                  <div key={a.id} className="flex items-center justify-between text-xs">
                    <a href={a.dataUrl} download={a.fileName} className="truncate text-[#7C5CFC] underline">
                      {a.fileName}
                    </a>
                    <button type="button" onClick={() => deleteAttachment(a.id)} className="text-[#64748B] hover:text-rose-500">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
            </div>

            {/* Task History */}
            <div className="space-y-1">
              <h3 className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">Task History</h3>
              <ul className="max-h-24 space-y-1 overflow-y-auto text-[11px] text-[#64748B]">
                {editingTask.historyLog.map((h, i) => (
                  <li key={i}>
                    {h.at.slice(0, 16).replace('T', ' ')} — {h.action}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
