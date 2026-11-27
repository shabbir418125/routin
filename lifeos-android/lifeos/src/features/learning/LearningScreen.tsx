import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Clock,
  Paperclip,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useLifeOS } from '../../core/state/LifeOSContext';
import { useTranslation } from '../../core/i18n/translations';
import { getLocalDateStr } from '../../core/utils/dateAndMoney';

export const LearningScreen: React.FC = () => {
  const {
    data,
    isOnline,
    getAuthHeaders,
    addNote,
    updateNote,
    deleteNote,
    addAttachment,
    deleteAttachment,
    addCourse,
    updateCourse,
    deleteCourse,
    addLearningSession,
  } = useLifeOS();

  const lang = data.settings.language;
  const tz = data.settings.timezone || 'Asia/Dhaka';
  const t = useTranslation(lang);
  const todayDate = getLocalDateStr(tz);

  const [tab, setTab] = useState<'notes' | 'courses' | 'timer'>('notes');

  // Notes state
  const [search, setSearch] = useState('');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Study');
  const [newTags, setNewTags] = useState('');
  const [newBody, setNewBody] = useState('');

  // AI Note Assist state
  const [aiResult, setAiResult] = useState<{ mode: string; summary?: string; items?: Array<{ question: string; options?: string[]; answer: string }> } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Courses state
  const [courseTitle, setCourseTitle] = useState('');
  const [courseKind, setCourseKind] = useState<'course' | 'book'>('course');
  const [coursePlatform, setCoursePlatform] = useState('Coursera');
  const [courseUnits, setCourseUnits] = useState(10);

  // Learning timer state
  const [studyTopic, setStudyTopic] = useState('Google Ads Mastery');
  const [studyCourseId, setStudyCourseId] = useState<string>('');
  const [studyDuration, setStudyDuration] = useState(30);
  const [studySecLeft, setStudySecLeft] = useState(30 * 60);
  const [studyRunning, setStudyRunning] = useState(false);
  const [revisionDue, setRevisionDue] = useState(todayDate);

  useEffect(() => {
    if (!studyRunning) return;
    const id = setInterval(() => {
      setStudySecLeft((s) => {
        if (s <= 1) {
          setStudyRunning(false);
          addLearningSession({
            topic: studyTopic || 'Study Session',
            durationMinutes: studyDuration,
            courseId: studyCourseId || null,
            sessionType: 'learning',
            revisionDueDate: revisionDue || null,
          });
          return studyDuration * 60;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [studyRunning, studyTopic, studyDuration, studyCourseId, revisionDue, addLearningSession]);

  const activeNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.notes.filter((n) => {
      if (n.deletedAt) return false;
      if (onlyBookmarked && !n.isBookmarked) return false;
      if (q && !n.title.toLowerCase().includes(q) && !n.contentMd.toLowerCase().includes(q) && !n.categoryLabel.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data.notes, search, onlyBookmarked]);

  const selectedNote = useMemo(
    () => activeNotes.find((n) => n.id === selectedNoteId) || activeNotes[0] || null,
    [activeNotes, selectedNoteId]
  );

  const runAiNoteAssist = async (mode: 'summarize' | 'quiz' | 'revision') => {
    if (!selectedNote) return;
    if (!isOnline) {
      setAiError('Offline: AI note assistance requires an internet connection.');
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const headers = { 'Content-Type': 'application/json', ...(await getAuthHeaders()) };
      const res = await fetch('/api/ai/notes-assist', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mode,
          title: selectedNote.title,
          content: selectedNote.contentMd,
          language: lang,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'AI assist failed');
      if (mode === 'summarize' && json.summary) {
        updateNote(selectedNote.id, { aiSummary: json.summary });
      }
      setAiResult({ mode, summary: json.summary, items: json.items });
    } catch (err: any) {
      setAiError(err?.message || 'Unable to process note.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t('learning')}</h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Notes, knowledge base, courses, reading list, session timer, and AI study tools
          </p>
        </div>
        <div className="flex gap-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-1 w-fit">
          {(['notes', 'courses', 'timer'] as const).map((tb) => (
            <button
              key={tb}
              type="button"
              onClick={() => setTab(tb)}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-medium capitalize ${
                tab === tb ? 'bg-[#7C5CFC] text-white' : 'text-[#64748B]'
              }`}
            >
              {tb === 'notes' ? 'Notes & AI' : tb === 'courses' ? 'Courses & Books' : 'Timer & Revision'}
            </button>
          ))}
        </div>
      </div>

      {tab === 'notes' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Note List & New Note */}
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTitle.trim()) return;
                const created = addNote({
                  title: newTitle.trim(),
                  contentMd: newBody,
                  categoryLabel: newCategory,
                  tags: newTags.split(',').map((s) => s.trim()).filter(Boolean),
                });
                setSelectedNoteId(created.id);
                setNewTitle('');
                setNewBody('');
                setNewTags('');
              }}
              className="space-y-2.5 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-4"
            >
              <h3 className="text-sm font-semibold">New Note</h3>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Note title"
                className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="Category"
                  className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  placeholder="Tags (comma separated)"
                  className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-xs"
                />
              </div>
              <textarea
                rows={3}
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
                placeholder="Write Markdown notes..."
                className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
              />
              <button type="submit" className="min-h-[40px] w-full rounded-xl bg-[#7C5CFC] text-xs font-semibold text-white">
                Save Note
              </button>
            </form>

            <div className="space-y-3 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-4">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('search')}
                    className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] py-1.5 pl-8 pr-2 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setOnlyBookmarked((b) => !b)}
                  className={`flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border ${
                    onlyBookmarked ? 'border-[#7C5CFC] bg-[#7C5CFC]/15 text-[#7C5CFC]' : 'border-[#E2E8F0] dark:border-[#243047]'
                  }`}
                  aria-label="Filter bookmarked notes"
                >
                  <Bookmark className="h-4 w-4" />
                </button>
              </div>

              <ul className="divide-y divide-[#E2E8F0] dark:divide-[#243047]">
                {activeNotes.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedNoteId(n.id);
                        setAiResult(null);
                      }}
                      className={`w-full py-2.5 text-left ${selectedNote?.id === n.id ? 'text-[#7C5CFC]' : ''}`}
                    >
                      <p className="truncate text-sm font-medium">{n.title}</p>
                      <p className="text-xs text-[#64748B]">
                        {n.categoryLabel} · {n.updatedAt.slice(0, 10)}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Note Editor & AI Study Assistant */}
          <div className="space-y-4 lg:col-span-2">
            {!selectedNote ? (
              <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-8 text-center">
                <p className="text-sm font-medium">{t('noDataYet')}</p>
              </div>
            ) : (
              <div className="space-y-4 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    value={selectedNote.title}
                    onChange={(e) => updateNote(selectedNote.id, { title: e.target.value })}
                    className="flex-1 bg-transparent text-lg font-bold focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateNote(selectedNote.id, { isBookmarked: !selectedNote.isBookmarked })}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] dark:border-[#243047]"
                      aria-label="Toggle bookmark"
                    >
                      <Bookmark className={`h-4 w-4 ${selectedNote.isBookmarked ? 'fill-[#7C5CFC] text-[#7C5CFC]' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteNote(selectedNote.id)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] dark:border-[#243047] text-[#64748B] hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <textarea
                  rows={10}
                  value={selectedNote.contentMd}
                  onChange={(e) => updateNote(selectedNote.id, { contentMd: e.target.value })}
                  className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] p-3 text-sm leading-relaxed"
                />

                {/* Attachments & AI Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#7C5CFC]">
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>Attach File</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void addAttachment('note', selectedNote.id, f);
                      }}
                    />
                  </label>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={() => runAiNoteAssist('summarize')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#7C5CFC]/15 px-3 text-xs font-semibold text-[#7C5CFC] dark:text-[#9F85FF]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Summarize</span>
                    </button>
                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={() => runAiNoteAssist('quiz')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#7C5CFC]/15 px-3 text-xs font-semibold text-[#7C5CFC] dark:text-[#9F85FF]"
                    >
                      <span>Generate Quiz</span>
                    </button>
                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={() => runAiNoteAssist('revision')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#7C5CFC]/15 px-3 text-xs font-semibold text-[#7C5CFC] dark:text-[#9F85FF]"
                    >
                      <span>Revision Questions</span>
                    </button>
                  </div>
                </div>

                {data.attachments
                  .filter((a) => a.entityType === 'note' && a.entityId === selectedNote.id && !a.deletedAt)
                  .map((a) => (
                    <div key={a.id} className="flex items-center justify-between text-xs">
                      <a href={a.dataUrl} download={a.fileName} className="text-[#7C5CFC] underline">
                        {a.fileName}
                      </a>
                      <button type="button" onClick={() => deleteAttachment(a.id)} className="text-[#64748B] hover:text-rose-500">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}

                {aiError && <p className="text-xs text-rose-500">{aiError}</p>}

                {(selectedNote.aiSummary || aiResult) && (
                  <div className="space-y-3 rounded-xl border border-[#7C5CFC]/30 bg-[#7C5CFC]/5 p-4 text-sm">
                    <h4 className="text-xs font-semibold text-[#7C5CFC]">AI Study Output</h4>
                    {(aiResult?.summary || selectedNote.aiSummary) && (
                      <div className="whitespace-pre-line text-xs leading-relaxed">
                        {aiResult?.summary || selectedNote.aiSummary}
                      </div>
                    )}
                    {aiResult?.items && (
                      <ol className="space-y-2.5 text-xs">
                        {aiResult.items.map((item, idx) => (
                          <li key={idx} className="space-y-1">
                            <p className="font-semibold">
                              {idx + 1}. {item.question}
                            </p>
                            {item.options && item.options.length > 0 && (
                              <ul className="pl-4 text-[#64748B] dark:text-[#94A3B8]">
                                {item.options.map((opt, oi) => (
                                  <li key={oi}>• {opt}</li>
                                ))}
                              </ul>
                            )}
                            <p className="text-emerald-600 dark:text-emerald-400">Answer: {item.answer}</p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'courses' && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!courseTitle.trim()) return;
              addCourse({
                title: courseTitle.trim(),
                kind: courseKind,
                platform: coursePlatform,
                totalUnits: courseUnits,
              });
              setCourseTitle('');
            }}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 sm:grid-cols-5"
          >
            <input
              type="text"
              required
              value={courseTitle}
              onChange={(e) => setCourseTitle(e.target.value)}
              placeholder="Course or book title"
              className="sm:col-span-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
            />
            <select
              value={courseKind}
              onChange={(e) => setCourseKind(e.target.value as 'course' | 'book')}
              className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
            >
              <option value="course">Course</option>
              <option value="book">Reading List / Book</option>
            </select>
            <input
              type="number"
              min={1}
              value={courseUnits}
              onChange={(e) => setCourseUnits(Number(e.target.value))}
              placeholder="Total modules/chapters"
              className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
            />
            <button type="submit" className="min-h-[42px] rounded-xl bg-[#7C5CFC] text-sm font-semibold text-white">
              <Plus className="mr-1 inline h-4 w-4" />
              Add
            </button>
          </form>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {data.learning_courses
              .filter((c) => !c.deletedAt)
              .map((c) => {
                const pct = Math.min(100, Math.round((c.completedUnits / Math.max(1, c.totalUnits)) * 100));
                return (
                  <div key={c.id} className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-5 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="flex items-center gap-2 text-sm font-semibold">
                          <BookOpen className="h-4 w-4 text-[#7C5CFC]" />
                          {c.title}
                        </h3>
                        <p className="text-xs text-[#64748B]">
                          {c.kind} · {c.platform} · {c.completedUnits}/{c.totalUnits} units ({pct}%)
                        </p>
                      </div>
                      <button type="button" onClick={() => deleteCourse(c.id)} className="text-[#64748B] hover:text-rose-500">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#172033]">
                      <div className="h-full rounded-full bg-[#7C5CFC]" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateCourse(c.id, {
                            completedUnits: Math.min(c.totalUnits, c.completedUnits + 1),
                            status: c.completedUnits + 1 >= c.totalUnits ? 'completed' : 'in_progress',
                          })
                        }
                        className="rounded-lg bg-[#7C5CFC]/15 px-3 py-1.5 text-xs font-semibold text-[#7C5CFC]"
                      >
                        +1 Unit Completed
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {tab === 'timer' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-6 space-y-4">
            <h2 className="text-base font-semibold">Learning Session Timer</h2>
            <div className="font-mono-tabular text-4xl font-bold">
              {Math.floor(studySecLeft / 60)
                .toString()
                .padStart(2, '0')}
              :{(studySecLeft % 60).toString().padStart(2, '0')}
            </div>
            <input
              type="text"
              value={studyTopic}
              onChange={(e) => setStudyTopic(e.target.value)}
              placeholder="What are you studying?"
              className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={studyCourseId}
                onChange={(e) => setStudyCourseId(e.target.value)}
                className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-xs"
              >
                <option value="">General Study</option>
                {data.learning_courses
                  .filter((c) => !c.deletedAt)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
              </select>
              <input
                type="date"
                value={revisionDue}
                onChange={(e) => setRevisionDue(e.target.value)}
                title="Revision due date"
                className="font-mono-tabular rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setStudyRunning((r) => !r)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#7C5CFC] px-4 text-sm font-semibold text-white"
              >
                {studyRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <span>{studyRunning ? 'Pause' : 'Start Session'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  addLearningSession({
                    topic: studyTopic || 'Study Session',
                    durationMinutes: studyDuration,
                    courseId: studyCourseId || null,
                    sessionType: 'learning',
                    revisionDueDate: revisionDue || null,
                  });
                }}
                className="min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] px-4 text-xs font-medium"
              >
                Log {studyDuration}m Now
              </button>
              {[25, 45, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setStudyRunning(false);
                    setStudyDuration(m);
                    setStudySecLeft(m * 60);
                  }}
                  className="rounded-lg border border-[#E2E8F0] dark:border-[#243047] px-2.5 py-1.5 text-xs"
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-6 space-y-3">
            <h2 className="text-base font-semibold">Recent Sessions & Revision Planner</h2>
            <ul className="divide-y divide-[#E2E8F0] dark:divide-[#243047]">
              {data.learning_sessions
                .filter((s) => !s.deletedAt)
                .slice(0, 8)
                .map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{s.topic}</p>
                      <p className="text-xs text-[#64748B]">
                        {s.startedAt.slice(0, 10)} {s.revisionDueDate ? `· Revise ${s.revisionDueDate}` : ''}
                      </p>
                    </div>
                    <span className="font-mono-tabular inline-flex items-center gap-1 text-xs text-[#7C5CFC]">
                      <Clock className="h-3.5 w-3.5" />
                      {s.durationMinutes}m
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
