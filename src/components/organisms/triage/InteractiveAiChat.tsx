'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import type { SymptomPayload, TriageResult, UrgencyLevel } from '@/types/triage';
import {
  Send,
  Sparkles,
  Bot,
  RotateCcw,
  AlertTriangle,
  HeartPulse,
  FileCheck2,
  ShieldAlert,
  CalendarCheck,
  Home,
  Clock,
  ArrowLeft,
  ChevronRight,
} from 'lucide-react';
import DoctorLetterModal from './DoctorLetterModal';
import { getDisplayName } from '@/lib/displayName';
import { canAddressFirstReply, chatLines } from '@/lib/chatPresentation';
import UserAvatar from '@/components/organisms/profile/UserAvatar';
import { Skeleton, SkeletonLines } from '@/components/atoms/Skeleton';
import BreathingExercise from '@/components/organisms/calm/BreathingExercise';
import RedFlagAlert from '@/components/molecules/triage/RedFlagAlert';
import Logo from '@/components/atoms/brand/Logo';
import { escalateChat } from '@/lib/rules/redFlags';
import { URGENCY_META } from '@/lib/urgency';
import { clearTriageSession, readTriageSession } from '@/lib/storage';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { useChatBack } from '@/hooks/useChatBack';
import { conversationWindow } from '@/lib/gemini/guard';
import { persistChat, type ChatSync } from '@/lib/supabase/records';
import type { ChatMessage as Message } from '@/types/session';
import { useAuth } from '@/hooks/useAuth';
import { authenticatedFetch } from '@/lib/supabase/authenticatedFetch';
import { createDoctorLetter, type LetterRequestBody } from '@/lib/doctorLetter';
import { BPJS_FACILITY_URL, BPJS_GUIDE_URL, BPJS_QUEUE_URL, getBpjsGuidance } from '@/lib/bpjs';
import type { DoctorLetterData } from '@/types/letter';

interface Props {
  initialSync?: ChatSync;
  history?: Message[];
  result: TriageResult;
  formData: SymptomPayload;
  onReset: () => void;
  sessionId: string;
  createdAt: string;
}

const SUGGESTED_QUESTIONS = [
  'Apa pertolongan pertama yang bisa saya lakukan?',
  'Makanan & minuman apa yang dianjurkan?',
  'Kapan tanda bahaya yang harus segera ke dokter?',
  'Bolehkah minum obat pereda nyeri/demam bebas?',
  'Bagaimana agar tidak cemas dan overthinking?',
];

function ResponseStatus() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 7000);
    return () => clearTimeout(timer);
  }, []);
  return slow
    ? <span className="block text-xs leading-5 text-slate-600">Balasan masih diproses. Kamu nggak perlu kirim ulang.</span>
    : <><span className="sr-only">Menyiapkan balasan…</span><SkeletonLines /></>;
}

function UrgencyIcon({ level }: { level: UrgencyLevel }) {
  switch (level) {
    case 'darurat': return <ShieldAlert className="h-5 w-5 text-danger" />;
    case 'segera': return <AlertTriangle className="h-5 w-5 text-warning" />;
    case 'terjadwal': return <CalendarCheck className="h-5 w-5 text-brand-600" />;
    default: return <Home className="h-5 w-5 text-success" />;
  }
}

export default function InteractiveAiChat({ result: initial, formData, sessionId, createdAt, onReset, initialSync, history = [] }: Props) {
  const { user, profile } = useAuth();
  const preferences = profile && profile.id === user?.id ? profile : null;
  const tone = preferences?.tone_pref ?? formData.tonePreference ?? 'santai';
  const detail = preferences?.detail_pref ?? formData.detailPreference ?? 'ringkas';
  const formal = tone === 'formal';
  const name = getDisplayName(user, '');
  const router = useRouter();
  const exitDialog = useRef<HTMLDialogElement>(null);
  const leaveChat = useChatBack(sessionId, exitDialog);
  const goToDashboard = () => leaveChat(() => router.replace('/dashboard'));
  const askToLeave = () => exitDialog.current?.showModal();
  const clearProgress = () => {
    if (!user) return;
    if (readTriageSession(user.id)?.id === sessionId) clearTriageSession(user.id);
  };
  const [sync, setSync] = useState<ChatSync | 'saving'>(initialSync ?? 'synced');
  const revision = useRef(0);
  const lastMessage = history.at(-1);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  useUnsavedChanges(sync !== 'synced' || !!inputText.trim(), 'Ada pesan yang belum terkirim atau belum tersinkron. Tetap tinggalkan chat?');
  function resetChat() {
    if (window.confirm('Mulai pemeriksaan baru? Draf pemeriksaan lain dan pesan yang belum dikirim akan hilang. Riwayat tetap tersedia.')) leaveChat(onReset);
  }
  const [hasResponseStarted, setHasResponseStarted] = useState(false);
  const [failedQuestion, setFailedQuestion] = useState<string | null>(lastMessage?.role === 'user' ? lastMessage.content : null);
  const chatRequest = useRef<AbortController | null>(null);
  const followReply = useRef(true);
  useEffect(() => () => chatRequest.current?.abort(), []);
  const [isGeneratingLetter, setIsGeneratingLetter] = useState(false);
  const [basicLetter, setBasicLetter] = useState(false);
  const [doctorLetter, setDoctorLetter] = useState<DoctorLetterData | null>(null);
  const [isLiveAI, setIsLiveAI] = useState<boolean | null>(null);
  const [sidebarTab, setSidebarTab] = useState<'triase' | 'napas'>('triase');

  const latestReply = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);



  // Beri tahu ShellLayout/FAB bahwa sesi tanya jawab AI sedang aktif,
  // supaya Navbar/Footer/BottomNav disembunyikan dan posisi FAB digeser.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('medivue:ai-chat', { detail: { active: true } }));
    return () => {
      window.dispatchEvent(new CustomEvent('medivue:ai-chat', { detail: { active: false } }));
    };
  }, []);

  // Kunci scroll halaman selama sesi chat agar tampilan rigid:
  // hanya daftar pesan yang scroll, halaman web di belakangnya diam.
  useEffect(() => {
    const body = document.body;
    const previousOverflow = body.style.overflow;
    const previousPaddingRight = body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;

    return () => {
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPaddingRight;
    };
  }, []);

  const [messages, setMessages] = useState<Message[]>(history);
  const firstReply = messages.find(message => message.role === 'assistant');
  const result = escalateChat(initial, messages);
  const welcome = result.urgencyLevel === 'darurat' ? result : initial;
  const opening = {
    id: 'msg-init', role: 'assistant' as const, content: '',
    timestamp: new Date(createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
  const meta = URGENCY_META[result.urgencyLevel];

  useEffect(() => {
    if (messages.length > 0 && followReply.current) {
      const reply = latestReply.current;
      if (reply && reply.offsetHeight > (reply.parentElement?.clientHeight ?? 0) - 32) {
        reply.scrollIntoView({ block: 'start', behavior: 'instant' });
      } else {
        messagesEndRef.current?.scrollIntoView({ block: 'end', behavior: 'instant' });
      }
    }
  }, [messages, isLoading, failedQuestion]);

  const saveConversation = (conversation: Message[]) => {
    if (!user) return;
    const current = ++revision.current;
    setSync('saving');
    void persistChat(user.id, sessionId, conversation).then(status => {
      if (current === revision.current) setSync(status);
    });
  };

  const handleSendMessage = async (textToSend?: string, retry = false) => {
    const text = (textToSend || inputText).trim();
    if (!text || chatRequest.current || isGeneratingLetter) return;
    const controller = new AbortController();
    chatRequest.current = controller;
    followReply.current = true;
    setFailedQuestion(null);

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const next = retry ? messages : [...messages, userMsg];
    saveConversation(next);
    setMessages(next);
    if (!retry) setInputText('');
    setIsLoading(true);
    setHasResponseStarted(false);

    const assistantId = crypto.randomUUID();
    try {
      const res = await authenticatedFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
        body: JSON.stringify({
          tonePreference: tone,
          detailPreference: detail,
          messages: conversationWindow(next).map((m) => ({ role: m.role, content: m.content })),
          triageContext: {
            mainSymptom: formData.mainSymptom,
            duration: formData.duration,
            severity: formData.severity,
            accompanyingSymptoms: formData.accompanyingSymptoms,
            urgencyLevel: result.urgencyLevel,
            bpjsPreference: formData.bpjsPreference,
            reasoning: result.reasoning,
            nextSteps: result.nextSteps,
            dangerSignsToWatch: result.dangerSignsToWatch,
          },
        }),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => null);
        throw new Error(error?.error || 'Gagal mendapat respons AI');
      }

      const isGemini = res.headers.get('x-ai-provider') === 'gemini';
      setIsLiveAI(isGemini);
      if (!res.body) throw new Error('Respons AI kosong');

      const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      let streamedText = '';
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        const piece = done ? decoder.decode() : decoder.decode(value, { stream: true });
        if (piece) {
          const firstPiece = !streamedText;
          streamedText += piece;
          const content = streamedText;
          if (firstPiece) {
            setHasResponseStarted(true);
            setMessages((prev) => [...prev, { id: assistantId, role: 'assistant', content, timestamp }]);
          } else {
            setMessages((prev) => prev.map((message) =>
              message.id === assistantId ? { ...message, content } : message
            ));
          }
        }
        if (done) break;
      }
      if (!streamedText.trim()) throw new Error('Balasan kosong');
      if (!controller.signal.aborted) {
        saveConversation([...next, { id: assistantId, role: 'assistant', content: streamedText, timestamp }]);
      }
    } catch {
      if (!controller.signal.aborted) {
        setMessages((prev) => prev.filter((message) => message.id !== assistantId));
        setFailedQuestion(text);
      }
    } finally {
      chatRequest.current = null;
      setIsLoading(false);
      setHasResponseStarted(false);
    }
  };

  const handleEndChat = async () => {
    if (isGeneratingLetter || isLoading || sync !== 'synced') return;

    setBasicLetter(false);
    const requestBody: LetterRequestBody = {
      messages: conversationWindow(messages.filter(m => m.role === 'user'), 100).map(({ role, content }) => ({ role, content })),
      triageContext: {
        mainSymptom: formData.mainSymptom,
        duration: formData.duration,
        severity: formData.severity,
        accompanyingSymptoms: formData.accompanyingSymptoms,
        urgencyLevel: result.urgencyLevel,
        reasoning: result.reasoning,
        dangerSignsToWatch: result.dangerSignsToWatch,
        doctorSummary: result.doctorSummary,
      },
    };

    // Jika belum ada diskusi tambahan, hasil triase sudah cukup untuk surat.
    if (!requestBody.messages.some((message) => message.role === 'user')) {
      setDoctorLetter(createDoctorLetter(requestBody));
      return;
    }

    setIsGeneratingLetter(true);
    try {
      const res = await authenticatedFetch('/api/chat/letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(26_000),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Gagal membuat surat');
      setBasicLetter(res.headers.get('X-AI-Provider') !== 'gemini');
      setDoctorLetter(json.letter);
    } catch (error) {
      setBasicLetter(true);
      console.warn('Ringkasan tambahan belum tersedia:', error);
      setDoctorLetter(createDoctorLetter(requestBody));
    } finally {
      setIsGeneratingLetter(false);
    }
  };

  // Render teks asisten dengan parser ringan. Tujuannya bukan markdown penuh,
  // tapi memastikan simbol seperti **, ***, dan ## tidak pernah tampil mentah.
  const renderInline = (text: string, keyPrefix: string) => {
    const tokens = text.split(
      /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*]+\*|_[^_]+_)/g
    );

    return tokens
      .filter((token) => token !== '')
      .map((token, index) => {
        const key = `${keyPrefix}-${index}`;

        if (token.startsWith('***') && token.endsWith('***')) {
          return (
            <strong key={key} className="font-semibold text-slate-900">
              {token.slice(3, -3)}
            </strong>
          );
        }
        if (token.startsWith('**') && token.endsWith('**')) {
          return (
            <strong key={key} className="font-semibold text-slate-900">
              {token.slice(2, -2)}
            </strong>
          );
        }
        if (token.startsWith('__') && token.endsWith('__')) {
          return (
            <strong key={key} className="font-semibold text-slate-900">
              {token.slice(2, -2)}
            </strong>
          );
        }
        if (token.startsWith('`') && token.endsWith('`')) {
          return (
            <code key={key} className="rounded bg-slate-100 px-1.5 py-0.5 text-[12px] text-slate-700">
              {token.slice(1, -1)}
            </code>
          );
        }
        if (token.startsWith('*') && token.endsWith('*')) {
          return (
            <em key={key} className="italic text-slate-700">
              {token.slice(1, -1)}
            </em>
          );
        }
        if (token.startsWith('_') && token.endsWith('_')) {
          return (
            <em key={key} className="italic text-slate-700">
              {token.slice(1, -1)}
            </em>
          );
        }

        // Bersihkan sisa penanda yang tidak berpasangan (mis. saat streaming).
        return (
          <React.Fragment key={key}>
            {token.replace(/\*{2,}/g, '').replace(/^#{1,6}\s*/, '')}
          </React.Fragment>
        );
      });
  };

  const renderContent = (content: string, personalize = false) => {
    const lines = chatLines(content);
    return (
      <div className="space-y-3 text-[15px] leading-6">
        {lines.map((trimmed, idx) => {

          // Garis pemisah: ---, ***, ___
          if (/^([-*_])\1{2,}$/.test(trimmed)) {
            return <hr key={idx} className="my-2 border-slate-200" />;
          }

          // Heading markdown: ## Judul, ### **Judul**
          const heading = trimmed.match(/^(#{1,6})\s+(.*)$/);
          if (heading) {
            return (
              <p key={idx} className="pt-2 text-[13px] font-bold uppercase tracking-wide text-brand-700 first:pt-0">
                {renderInline(heading[2].trim(), `h-${idx}`)}
              </p>
            );
          }

          const body = trimmed;

          // Bullet: - teks, * teks, • teks
          const bullet = body.match(/^([-*•])\s+(.*)$/);
          if (bullet) {
            return (
              <div key={idx} className="flex items-start gap-2 pl-1">
                <span className="mt-[0.15rem] shrink-0 text-xs font-bold text-brand-600">•</span>
                <span className="min-w-0">{renderInline(bullet[2], `b-${idx}`)}</span>
              </div>
            );
          }

          // Daftar bernomor: 1. teks, 1) teks
          const numbered = body.match(/^(\d+)[.)]\s+(.*)$/);
          if (numbered) {
            return (
              <div key={idx} className="flex items-start gap-2 pl-1">
                <span className="mt-[0.05rem] shrink-0 text-xs font-bold text-brand-500">
                  {numbered[1]}.
                </span>
                <span className="min-w-0">{renderInline(numbered[2], `n-${idx}`)}</span>
              </div>
            );
          }

          // Kutipan: > teks
          const quote = body.match(/^>\s?(.*)$/);
          if (quote) {
            return (
              <p key={idx} className="border-l-2 border-brand-300 pl-3 text-slate-600">
                {renderInline(quote[1], `q-${idx}`)}
              </p>
            );
          }

          const addressed = personalize && idx === 0 && canAddressFirstReply(body, name);
          const label = body.length <= 60 && body.endsWith(':');
          const warning = /^(segera (cari|ke|hubungi)|tanda bahaya|jika muncul|bila muncul)/i.test(body);
          return (
            <p key={idx} className={warning
              ? 'rounded-xl border-l-4 border-amber-500 bg-amber-50 px-3 py-2 text-amber-950'
              : label ? 'font-semibold text-brand-800' : undefined}>
              {addressed && <strong className="font-semibold">{name}, </strong>}
              {renderInline(addressed ? body[0].toLowerCase() + body.slice(1) : body, `p-${idx}`)}
            </p>
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-100">

      {/* ══════════════════════════════════════════
          SIDEBAR KIRI — Info Triase
      ══════════════════════════════════════════ */}
      <aside inert={isGeneratingLetter} className="hidden lg:flex flex-col w-80 xl:w-96 shrink-0 border-r border-slate-200 bg-white overflow-y-auto">

        {/* Sidebar Header */}
        <div className="px-5 pt-5 pb-4 border-b border-slate-100">
          <button type="button" aria-haspopup="dialog" onClick={askToLeave} className="flex items-center gap-2 text-slate-500 hover:text-brand-500 transition text-xs mb-4">
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Dashboard
          </button>
          <div className="flex justify-center py-1">
            <button type="button" aria-haspopup="dialog" onClick={askToLeave}
              aria-label="Medivue — kembali ke dashboard"
              title="Kembali ke dashboard"
              className="inline-flex rounded-lg transition hover:opacity-80"
            >
              <Logo size="lg" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => setSidebarTab('triase')}
            className={`flex-1 py-2.5 text-xs font-semibold transition ${
              sidebarTab === 'triase'
                ? 'text-brand-500 border-b-2 border-brand-500'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Rincian Triase
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab('napas')}
            className={`flex-1 py-2.5 text-xs font-semibold transition ${
              sidebarTab === 'napas'
                ? 'text-brand-700 border-b-2 border-brand-600'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Relaksasi Napas
          </button>
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto">
          {sidebarTab === 'triase' ? (
            <div className="p-4 space-y-4">

              {/* Urgency Badge */}
              <div className={`rounded-xl p-4 ${meta.bgColor} border ${meta.borderColor}`}>
                <div className="flex items-center gap-2.5 mb-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white shadow-xs">
                    <UrgencyIcon level={result.urgencyLevel} />
                  </div>
                  <div>
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${meta.badgeColor}`}>
                      {meta.label}
                    </span>
                    <p className="text-[11px] text-slate-600 mt-0.5 flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {meta.timeframe}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-slate-700 font-medium bg-white/80 rounded-lg px-3 py-2">
                  {meta.actionText}
                </p>
              </div>

              {/* Keluhan Pasien */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <p className="text-[11px] font-bold uppercase text-slate-400 tracking-wide">Keluhan Pasien</p>
                <div className="space-y-1.5 text-xs text-slate-700">
                  <p><span className="text-slate-400">Gejala:</span> <strong>{formData.mainSymptom}</strong></p>
                  {formData.duration && <p><span className="text-slate-400">Durasi:</span> {formData.duration}</p>}
                  {formData.severity && <p><span className="text-slate-400">Keparahan:</span> {formData.severity}</p>}
                  {formData.accompanyingSymptoms && formData.accompanyingSymptoms.length > 0 && (
                    <p><span className="text-slate-400">Gejala penyerta:</span> {formData.accompanyingSymptoms.join(', ')}</p>
                  )}
                </div>
              </div>

              {/* Alasan */}
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-400 tracking-wide mb-1.5">Analisis AI</p>
                <p className="text-xs text-slate-600 leading-relaxed bg-white border border-slate-200 rounded-xl p-3">
                  {result.reasoning}
                </p>
              </div>

              {/* Langkah Berikutnya */}
              {result.nextSteps && result.nextSteps.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold uppercase text-slate-400 tracking-wide mb-1.5">Langkah Berikutnya</p>
                  <div className="space-y-1.5">
                    {result.nextSteps.map((step, i) => (
                      <div key={i} className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-surface text-[10px] font-bold text-brand-500 mt-0.5">
                          {i + 1}
                        </span>
                        <span>{step}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tanda Bahaya */}
              {result.dangerSignsToWatch && result.dangerSignsToWatch.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold uppercase text-danger tracking-wide mb-1.5 flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" /> Tanda Bahaya
                  </p>
                  <ul className="space-y-1 rounded-xl bg-danger-soft border border-danger-line p-3 text-xs text-danger-strong">
                    {result.dangerSignsToWatch.map((sign, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-danger shrink-0" />
                        {sign}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Calm Support */}
              {result.calmSupport?.message && (
                <div className="rounded-xl border border-brand-100 bg-brand-50 p-3 text-xs text-brand-900 flex items-start gap-2">
                  <span className="text-base shrink-0">🌿</span>
                  <p className="leading-relaxed">{result.calmSupport.message}</p>
                </div>
              )}

              {/* Engine info */}
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Sparkles className="h-3 w-3 text-brand-500" />
                {isLiveAI === true
                  ? 'Medivue AI · mode langsung'
                  : isLiveAI === false
                    ? 'Medivue AI · mode pendamping'
                    : 'Medivue AI'}
              </div>
            </div>
          ) : (
            <div className="p-4">
              <BreathingExercise />
            </div>
          )}
        </div>

        {/* Sidebar Footer Buttons */}
        <div className="shrink-0 border-t border-slate-100 p-4 space-y-2">
          <button
            type="button"
            onClick={handleEndChat}
            disabled={isGeneratingLetter || isLoading || sync !== 'synced'}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50 transition shadow-sm"
          >
            {isGeneratingLetter ? (
              <><Skeleton className="h-2.5 w-6" />Menyusun surat…</>
            ) : (
              <><FileCheck2 className="h-4 w-4" />Akhiri & Buat Surat Dokter</>
            )}
          </button>
          <button
            type="button"
            disabled={isLoading || sync !== 'synced'} onClick={resetChat}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Gejala Baru
          </button>
        </div>
      </aside>

      {/* ══════════════════════════════════════════
          CHAT PANEL KANAN — Full Height
      ══════════════════════════════════════════ */}
      <div inert={isGeneratingLetter} className="flex min-h-0 flex-1 flex-col overflow-hidden">

        {/* Chat Top Bar */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 shrink-0">
          {/* Mobile: Back + brand */}
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" aria-haspopup="dialog" onClick={askToLeave}
              aria-label="Keluar dari chat, kembali ke dashboard"
              className="flex lg:hidden items-center justify-center h-8 w-8 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 transition shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>

            <button type="button" aria-haspopup="dialog" onClick={askToLeave}
              aria-label="Medivue — kembali ke dashboard"
              title="Kembali ke dashboard"
              className="flex items-center gap-2.5 min-w-0 rounded-lg text-left transition hover:opacity-80"
            >
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-brand-500 to-brand-700 text-white shadow-sm">
                <Bot className="h-5 w-5" />
                <span className="absolute -bottom-0.5 -right-0.5 flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-success border-2 border-white" />
                </span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-bold text-slate-900 text-sm truncate">Medivue AI Companion</p>
                  <span className={`hidden sm:inline-block shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeColor}`}>
                    {meta.label}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 truncate">
                  {formData.mainSymptom} • {formData.severity ?? 'sedang'} •{' '}
                  <span className="text-brand-500 font-semibold">
                    {isLiveAI === null ? 'Medivue AI' : isLiveAI ? 'AI aktif' : 'Mode pendamping'}
                  </span>
                </p>
              </div>
            </button>
          </div>

          {/* Right: actions */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Mobile: Akhiri & Surat */}
            <button
              type="button"
              onClick={handleEndChat}
              disabled={isGeneratingLetter || isLoading || sync !== 'synced'}
              className="flex items-center gap-1.5 rounded-xl bg-brand-500 px-3 py-2 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-50 transition"
            >
              {isGeneratingLetter
                ? <Skeleton className="h-2.5 w-5" />
                : <FileCheck2 className="h-3.5 w-3.5" />
              }
              <span className="hidden sm:inline">Akhiri &amp; Buat Surat Dokter</span>
              <span className="sm:hidden">Akhiri &amp; Surat</span>
            </button>
          </div>
        </div>

        {/* Ringkasan triase ringkas untuk mobile */}
        <div className="shrink-0 border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 items-center gap-2">
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${meta.badgeColor}`}>
                  {meta.label}
                </span>
                <span className="truncate text-[11px] text-slate-500">{meta.actionText}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-open:rotate-90" />
            </summary>

            <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Analisis</p>
                <p className="mt-1 text-xs leading-5 text-slate-700">{result.reasoning}</p>
              </div>
              {result.nextSteps && result.nextSteps.length > 0 && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Langkah berikutnya</p>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                    {result.nextSteps.slice(0, 3).map((step, index) => (
                      <li key={index} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-warning" />
                        {step}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {result.dangerSignsToWatch && result.dangerSignsToWatch.length > 0 && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-danger">Tanda bahaya</p>
                  <ul className="mt-1.5 space-y-1 text-xs text-danger-strong">
                    {result.dangerSignsToWatch.slice(0, 3).map((sign, index) => (
                      <li key={index} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-danger" />
                        {sign}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </details>
        </div>

        {/* Red Flag Alert */}
        {result.isRedFlagTriggered && (
          <div className="px-4 py-3 bg-danger-soft border-b border-danger-line shrink-0">
            <RedFlagAlert
              reason={result.reasoning}
              actionText={result.nextSteps?.[0] ?? 'Segera ke IGD atau hubungi 119'}
            />
          </div>
        )}

        {/* ── Chat Messages Area ── */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6 space-y-6 bg-slate-50"
          onScroll={(event) => {
            const list = event.currentTarget;
            followReply.current = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
          }}
        >

          {/* Session start indicator */}
          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 px-3 py-1 text-[11px] font-semibold text-slate-500 shadow-xs">
              <HeartPulse className="h-3 w-3 text-brand-600" />
              Sesi Konsultasi Dimulai
            </span>
          </div>

          {[opening, ...messages].map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                ref={!isUser && msg === messages.at(-1) ? latestReply : undefined}
                className={`flex items-end gap-2.5 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
              >
                {/* Avatar */}
                {isUser ? <UserAvatar className="shadow-sm" /> : (
                  <div className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-800 text-white shadow-sm">
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                {/* Bubble */}
                <div
                  className={`min-w-0 max-w-[calc(100%-2.75rem)] [overflow-wrap:anywhere] sm:max-w-[min(78%,65ch)] rounded-2xl px-4 py-3 shadow-xs ${
                    isUser
                      ? 'bg-brand-700 text-white rounded-br-sm'
                      : 'bg-white text-slate-800 border border-slate-200 rounded-bl-sm'
                  }`}
                >
                  {isUser
                    ? <p className="whitespace-pre-wrap text-[15px] leading-6">{msg.content}</p>
                    : msg.id !== 'msg-init' ? renderContent(msg.content, msg === firstReply && result.urgencyLevel !== 'darurat') : (
                      <div className="space-y-3 text-[15px] leading-6">
                        <p>{formal ? 'Halo' : 'Hai'}{name && <>, <strong>{name}</strong></>}{formal ? '.' : '!'}</p>
                        <p className="font-semibold text-brand-800">{URGENCY_META[welcome.urgencyLevel].label}</p>
                        {renderContent(welcome.reasoning)}
                        <p className="font-semibold">{formal ? 'Langkah yang bisa Anda lakukan' : 'Yang bisa kamu lakukan sekarang'}</p>
                        <ol className="list-decimal space-y-2 pl-5 marker:font-semibold marker:text-brand-700">
                          {welcome.nextSteps?.map((step, index) => <li key={index}>{step}</li>)}
                        </ol>
                        {welcome.urgencyLevel === 'darurat' && welcome.calmSupport?.message && renderContent(welcome.calmSupport.message)}
                        {formData.bpjsPreference === 'ya' && (
                          <details open={detail === 'detail'}>
                            <summary className="cursor-pointer font-semibold text-brand-700">Panduan BPJS Kesehatan</summary>
                            <ol className="mt-2 list-decimal space-y-2 pl-5">
                              {getBpjsGuidance(welcome.urgencyLevel).map(step => <li key={step}>{step}</li>)}
                            </ol>
                          </details>
                        )}
                        {welcome.urgencyLevel !== 'darurat' && <p>{formal ? 'Apa yang ingin Anda tanyakan?' : 'Mau tanya lebih lanjut soal apa?'}</p>}
                      </div>
                    )
                  }
                  {msg.id === 'msg-init' && formData.bpjsPreference === 'ya' && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3 text-xs font-semibold text-brand-700">
                      <a href={BPJS_GUIDE_URL} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-brand-200 px-3 py-2 hover:bg-surface">Panduan resmi JKN</a>
                      {result.urgencyLevel !== 'darurat' && (
                        <>
                          <a href={BPJS_FACILITY_URL} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-brand-200 px-3 py-2 hover:bg-surface">Cari faskes via Mobile JKN</a>
                          <a href={BPJS_QUEUE_URL} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-brand-200 px-3 py-2 hover:bg-surface">Cara ambil antrean</a>
                        </>
                      )}
                    </div>
                  )}
                  <p className={`mt-1.5 text-[10px] text-right ${isUser ? 'text-brand-100' : 'text-slate-400'}`}>
                    {msg.timestamp}
                  </p>
                </div>
              </div>
            );
          })}

          {/* Typing indicator */}
          {isLoading && !hasResponseStarted && (
            <div className="flex items-end gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-800 text-white shadow-sm">
                <Bot className="h-4 w-4" />
              </div>
              <div role="status" className="w-56 max-w-[72%] rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-4 py-3 text-slate-300 shadow-xs">
                <ResponseStatus />
              </div>
            </div>
          )}

          {failedQuestion && (
            <div className="ml-10 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
              <span role="status">Balasan belum selesai. Pertanyaanmu masih di sini.</span>
              <button type="button" disabled={isGeneratingLetter} onClick={() => handleSendMessage(failedQuestion, true)} className="rounded px-2 py-1.5 font-semibold text-brand-700 hover:underline">Coba kirim ulang</button>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {sync !== 'synced' && (
          <div role="status" className="shrink-0 bg-amber-50 px-4 py-2 text-sm text-amber-950">
            {sync === 'saving' ? 'Menyinkronkan chat…' : sync === 'local' ? 'Chat baru tersimpan di perangkat ini.' :
              sync === 'conflict' ? 'Ada versi chat yang berbeda. Salin pesan penting lalu buka ulang dari Riwayat.' : 'Chat belum tersimpan. Jangan tutup halaman ini.'}
            {sync !== 'saving' && <button disabled={isLoading} className="ml-2 font-semibold underline" onClick={() => saveConversation(messages)}>Coba sinkronkan</button>}
          </div>
        )}
        {/* ── Quick Chips ── */}
        <div className="border-t border-slate-200 bg-white px-4 py-2 overflow-x-auto shrink-0">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="text-[11px] font-bold text-slate-400 shrink-0 flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-brand-500" />
              Tanya cepat:
            </span>
            {(formData.bpjsPreference === 'ya' ? ['Bagaimana cara berobat menggunakan BPJS?', ...SUGGESTED_QUESTIONS] : SUGGESTED_QUESTIONS).map((q, i) => (
              <button
                key={i}
                type="button"
                disabled={isLoading || isGeneratingLetter}
                onClick={() => handleSendMessage(q)}
                className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600 hover:border-brand-300 hover:bg-surface hover:text-brand-700 disabled:opacity-50 transition"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* ── Input Bar ── */}
        <form
          onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }}
          className="border-t border-slate-200 bg-white px-4 py-3 shrink-0"
        >
          <div className="flex items-center gap-2">
            <textarea
              ref={inputRef}
              rows={1}
              aria-label="Tulis pesan"
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              maxLength={4000}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              disabled={isGeneratingLetter}
              placeholder={formal ? 'Tanyakan keluhan Anda…' : 'Tanyakan keluhanmu di sini…'}
              className="min-w-0 max-h-32 resize-none [field-sizing:content] flex-1 rounded-2xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-base text-slate-800 placeholder-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60 transition"
            />
            <button
              type="submit"
              aria-label={isLoading ? 'Menunggu balasan' : 'Kirim pertanyaan'}
              disabled={isLoading || isGeneratingLetter || !inputText.trim()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-500 text-white hover:bg-brand-700 disabled:opacity-40 transition shadow-sm"
            >
              {isLoading ? <Skeleton className="h-2.5 w-4" /> : <Send className="h-4 w-4" />}
            </button>
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 px-1">
            <span>{isLoading ? 'Kamu bisa mengetik pertanyaan berikutnya.' : <>Tekan <strong>Enter</strong> untuk kirim</>}</span>
            <button
              type="button"
              disabled={isLoading || sync !== 'synced'} onClick={resetChat}
              className="hover:text-slate-600 transition flex items-center gap-1"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Gejala
            </button>
          </div>
        </form>
      </div>

      {/* Doctor Letter Modal */}
      <dialog ref={exitDialog} aria-labelledby="leave-title" aria-describedby="leave-description"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl bg-white p-6 text-[#1b365d] shadow-xl backdrop:bg-slate-950/45 backdrop:backdrop-blur-sm">
        <span className="mb-4 grid size-11 place-items-center rounded-2xl bg-blue-50 text-brand-700">
          <ArrowLeft aria-hidden="true" size={22} />
        </span>
        <h2 id="leave-title" className="text-xl font-semibold">Yakin mau keluar dari chat?</h2>
        <div id="leave-description" className="mt-2 space-y-2 text-sm leading-6 text-slate-600">
          <p>{sync === 'synced'
            ? 'Chat ini belum diakhiri. Kamu bisa melanjutkannya nanti dari Riwayat.'
            : 'Chat belum tersinkron sepenuhnya. Pesan terbaru mungkin belum muncul di Riwayat.'}</p>
          {isLoading && <p>Balasan yang sedang diproses akan dibatalkan.</p>}
          {inputText.trim() && <p className="font-medium text-amber-800">Pesan yang belum dikirim akan hilang.</p>}
        </div>
        <div className="mt-6 flex flex-col gap-3 text-sm font-semibold sm:flex-row">
          <button type="button" className="min-h-11 flex-1 rounded-xl bg-[#1b365d] px-3 text-white hover:bg-brand-700"
            onClick={() => exitDialog.current?.close()}>Tetap di chat</button>
          <button type="button" className="min-h-11 flex-1 rounded-xl border border-brand-200 px-3 hover:bg-blue-50"
            onClick={goToDashboard}>Ke dashboard</button>
        </div>
      </dialog>

      {isGeneratingLetter && (
        <div role="status" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl space-y-6 rounded-2xl border border-slate-200 bg-white p-6 text-slate-300 shadow-xl sm:p-8">
            <p className="text-sm font-semibold text-brand-700">Menyiapkan surat dokter…</p>
            <Skeleton className="h-6 w-2/3" />
            <div className="border-y border-slate-100 py-5"><SkeletonLines /></div>
            <SkeletonLines />
          </div>
        </div>
      )}
      {doctorLetter && (
        <DoctorLetterModal
          fromChat
          basicLetter={basicLetter}
          letter={doctorLetter}
          healthSession={{
            id: sessionId, createdAt, symptomName: formData.mainSymptom, duration: formData.duration,
            urgencyLevel: result.urgencyLevel, reasoning: result.reasoning, doctorSummary: result.doctorSummary,
            formData, result,
          }}
          onClose={() => setDoctorLetter(null)}
          onFinish={() => { clearProgress(); goToDashboard(); }}
        />
      )}
    </div>
  );
}
