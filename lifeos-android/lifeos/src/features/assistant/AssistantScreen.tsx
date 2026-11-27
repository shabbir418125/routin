import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  Check,
  Mic,
  MicOff,
  Plus,
  Send,
  Sparkles,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { useLifeOS } from '../../core/state/LifeOSContext';
import { useTranslation } from '../../core/i18n/translations';
import { PendingAiAction } from '../../core/types/lifeos';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: any) => void) | null;
  onerror: ((ev: any) => void) | null;
  onend: (() => void) | null;
}

const QUICK_PROMPTS_EN = [
  'What are my most important tasks today?',
  'How many hours did I spend learning this week?',
  'Analyze my productivity this month.',
  'Create a task for tomorrow at 10 AM to study Google Ads for one hour.',
  'Create a plan for tomorrow.',
  'Summarize my unfinished tasks.',
];

const QUICK_PROMPTS_BN = [
  'আজকে আমার সবচেয়ে গুরুত্বপূর্ণ কাজ কী কী?',
  'এই সপ্তাহে আমি কত ঘণ্টা পড়াশোনা করেছি?',
  'আগামীকাল সকাল ১০টায় ১ ঘণ্টার জন্য Google Ads পড়ার কাজ তৈরি করো।',
  'আমার অসমাপ্ত কাজগুলোর সারসংক্ষেপ দাও।',
];

export const AssistantScreen: React.FC = () => {
  const {
    data,
    isOnline,
    getAuthHeaders,
    ensureConversation,
    appendAiMessage,
    resolvePendingAiAction,
    addAiMemory,
    toggleAiMemory,
    deleteAiMemory,
    clearAiHistory,
    buildAiContext,
  } = useLifeOS();

  const lang = data.settings.language;
  const t = useTranslation(lang);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voiceLang, setVoiceLang] = useState<'en-US' | 'bn-BD'>(lang === 'bn' ? 'bn-BD' : 'en-US');
  const [listening, setListening] = useState(false);
  const [showMemories, setShowMemories] = useState(false);
  const [memKey, setMemKey] = useState('');
  const [memContent, setMemContent] = useState('');

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const conversation = useMemo(() => {
    const active = data.ai_conversations.filter((c) => !c.deletedAt);
    return active[0] || null;
  }, [data.ai_conversations]);

  const messages = useMemo(
    () =>
      conversation
        ? data.ai_messages
            .filter((m) => m.conversationId === conversation.id)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        : [],
    [conversation, data.ai_messages]
  );

  const activeMemories = useMemo(
    () => data.ai_memories.filter((m) => !m.deletedAt),
    [data.ai_memories]
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendMessage = async (textOverride?: string, isVoice = false) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    setError(null);

    if (!data.settings.aiEnabled) {
      setError(lang === 'bn' ? 'সেটিংসে এআই সহকারী বন্ধ করা আছে।' : 'AI Assistant is disabled in Settings.');
      return;
    }

    if (!isOnline) {
      setError(
        lang === 'bn'
          ? 'অফলাইন মোডে এআই সহকারী ব্যবহার করা যাবে না। অনলাইনে এসে চেষ্টা করুন।'
          : 'AI Assistant requires an internet connection. Your local data remains fully accessible.'
      );
      return;
    }

    const conv = ensureConversation();
    const historySnapshot = messages.slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    appendAiMessage(conv.id, 'user', text, isVoice, []);
    if (!textOverride) setInput('');
    setSending(true);

    try {
      const headers = { 'Content-Type': 'application/json', ...(await getAuthHeaders()) };
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: text,
          history: historySnapshot,
          context: buildAiContext(),
        }),
      });
      const json = (await res.json()) as {
        reply?: string;
        pendingActions?: PendingAiAction[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || 'AI request failed');
      }
      appendAiMessage(
        conv.id,
        'model',
        json.reply || 'Done.',
        false,
        json.pendingActions || []
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to reach AI Assistant.');
    } finally {
      setSending(false);
    }
  };

  const toggleVoiceInput = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setError(
        lang === 'bn'
          ? 'এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয়। অনুগ্রহ করে টাইপ করুন।'
          : 'Speech recognition is not supported in this browser. Please type your request.'
      );
      return;
    }

    const rec: SpeechRecognitionInstance = new SpeechRec();
    rec.lang = voiceLang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setListening(false);
      setError(lang === 'bn' ? 'ভয়েস শুনতে সমস্যা হয়েছে।' : 'Voice recognition error. Please try again or type.');
    };
    rec.onend = () => setListening(false);

    recognitionRef.current = rec;
    setError(null);
    setListening(true);
    rec.start();
  };

  const handleAddMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memKey.trim() || !memContent.trim()) return;
    addAiMemory(memKey.trim(), memContent.trim());
    setMemKey('');
    setMemContent('');
  };

  const prompts = lang === 'bn' ? QUICK_PROMPTS_BN : QUICK_PROMPTS_EN;

  return (
    <div className="flex h-[calc(100vh-170px)] min-h-[520px] flex-col gap-4 lg:h-[calc(100vh-70px)]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Sparkles className="h-5 w-5 text-[#7C5CFC]" />
            {t('assistant')}
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            {lang === 'bn'
              ? 'বাংলা ও ইংরেজিতে কথা বলুন · পরিবর্তনের আগে অনুমোদন নেওয়া হবে'
              : 'Bilingual EN / বাংলা · Tool actions always require your approval'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={voiceLang}
            onChange={(e) => setVoiceLang(e.target.value as 'en-US' | 'bn-BD')}
            className="min-h-[40px] rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] px-2.5 text-xs font-medium"
            aria-label="Voice recognition language"
          >
            <option value="en-US">Voice: EN</option>
            <option value="bn-BD">Voice: বাংলা</option>
          </select>

          <button
            type="button"
            onClick={() => setShowMemories((v) => !v)}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
              showMemories
                ? 'border-[#7C5CFC] bg-[#7C5CFC]/15 text-[#7C5CFC]'
                : 'border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827]'
            }`}
          >
            <Brain className="h-4 w-4" />
            Memories ({activeMemories.length})
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={clearAiHistory}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] px-3 text-xs text-[#64748B] hover:text-rose-500"
              title="Clear chat history"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {!isOnline && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-300">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>{t('offlineBanner')}</span>
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Chat Thread */}
        <section
          className={`flex min-h-0 flex-col rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] ${
            showMemories ? 'lg:col-span-8' : 'lg:col-span-12'
          }`}
        >
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {messages.length === 0 ? (
              <div className="mx-auto max-w-xl py-8 text-center">
                <p className="text-sm font-semibold">
                  {lang === 'bn'
                    ? 'আপনার ব্যক্তিগত LifeOS সহকারীর সাথে কথা শুরু করুন'
                    : 'Ask LifeOS about your tasks, schedule, habits, goals, or learning'}
                </p>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {lang === 'bn'
                    ? 'যেকোনো পরিবর্তনের আগে আপনাকে কনফার্মেশন কার্ড দেখানো হবে।'
                    : 'Every data change proposed by AI shows a confirmation card before saving.'}
                </p>
                <div className="mt-5 grid grid-cols-1 gap-2 text-left sm:grid-cols-2">
                  {prompts.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => void sendMessage(p)}
                      className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] p-3 text-xs font-medium hover:border-[#7C5CFC]"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#7C5CFC] text-white'
                        : 'border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E]'
                    }`}
                  >
                    {msg.content}
                    {msg.isVoiceInput && (
                      <span className="mt-1 block text-[10px] opacity-75">Voice input</span>
                    )}
                  </div>

                  {/* Pending AI Tool Confirmation Cards */}
                  {msg.pendingActions && msg.pendingActions.length > 0 && (
                    <div className="mt-2 w-full max-w-[85%] space-y-2">
                      {msg.pendingActions.map((act) => (
                        <div
                          key={act.id}
                          className="rounded-xl border border-[#7C5CFC]/40 bg-[#7C5CFC]/8 p-3 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-semibold text-[#7C5CFC]">{act.toolName}</p>
                              <p className="mt-0.5 text-sm font-medium">{act.summary}</p>
                            </div>
                            <span className="font-mono-tabular uppercase text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                              {act.status}
                            </span>
                          </div>

                          {act.status === 'pending' && (
                            <div className="mt-3 flex gap-2">
                              <button
                                type="button"
                                onClick={() => resolvePendingAiAction(msg.id, act.id, true)}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#7C5CFC] px-3 py-1.5 font-semibold text-white hover:bg-[#6D4AFF]"
                              >
                                <Check className="h-3.5 w-3.5" />
                                {t('approve')}
                              </button>
                              <button
                                type="button"
                                onClick={() => resolvePendingAiAction(msg.id, act.id, false)}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] px-3 py-1.5 font-semibold hover:bg-rose-500/10 hover:text-rose-500"
                              >
                                <X className="h-3.5 w-3.5" />
                                {t('reject')}
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>

          {error && (
            <div className="mx-4 mb-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              {error}
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex items-center gap-2 border-t border-[#E2E8F0] dark:border-[#243047] p-3"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                listening
                  ? 'border-rose-500 bg-rose-500 text-white'
                  : 'border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] text-[#64748B] dark:text-[#94A3B8] hover:border-[#7C5CFC]'
              }`}
              title={listening ? t('voiceListening') : t('voiceStart')}
              aria-label={t('voiceStart')}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? t('voiceListening') : t('askPlaceholder')}
              className="h-11 flex-1 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3.5 text-sm focus:border-[#7C5CFC] focus:outline-none"
            />

            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="flex h-11 items-center gap-1.5 rounded-xl bg-[#7C5CFC] px-4 text-xs font-semibold text-white hover:bg-[#6D4AFF] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">{sending ? '...' : 'Send'}</span>
            </button>
          </form>
        </section>

        {/* AI Memory Controls Drawer */}
        {showMemories && (
          <aside className="flex min-h-0 flex-col rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-4 lg:col-span-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">AI Memory Controls</h2>
              <button
                type="button"
                onClick={() => setShowMemories(false)}
                className="text-xs text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
              >
                {t('close')}
              </button>
            </div>
            <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
              Preferences you save here guide AI suggestions. Toggle or delete anytime.
            </p>

            <form onSubmit={handleAddMemory} className="mt-3 space-y-2">
              <input
                type="text"
                value={memKey}
                onChange={(e) => setMemKey(e.target.value)}
                placeholder="Key (e.g., Study Preference)"
                className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={memContent}
                onChange={(e) => setMemContent(e.target.value)}
                placeholder="Preference (e.g., Deep work 8-11 AM)"
                className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-[#F8FAFC] dark:bg-[#0A0F1E] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#7C5CFC] text-xs font-semibold text-white hover:bg-[#6D4AFF]"
              >
                <Plus className="h-3.5 w-3.5" />
                Save Memory
              </button>
            </form>

            <div className="mt-4 flex-1 space-y-2 overflow-y-auto">
              {activeMemories.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">No saved AI memories yet.</p>
              ) : (
                activeMemories.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-[#E2E8F0] dark:border-[#243047] p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{m.memoryKey}</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={m.enabled}
                          onChange={() => toggleAiMemory(m.id)}
                          className="h-4 w-4 accent-[#7C5CFC]"
                          aria-label="Enable memory"
                        />
                        <button
                          type="button"
                          onClick={() => deleteAiMemory(m.id)}
                          className="text-[#64748B] hover:text-rose-500"
                          aria-label="Delete memory"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-1 text-[#475569] dark:text-[#CBD5E1]">{m.content}</p>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
