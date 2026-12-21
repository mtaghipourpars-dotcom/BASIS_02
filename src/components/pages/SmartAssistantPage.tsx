import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Send,
  ShieldCheck,
  Building2,
  AlertOctagon,
  Coins,
  Scale,
  Zap,
  Layers,
  Copy,
  Check,
  RefreshCw,
  FileSpreadsheet,
  Cpu,
  Database,
  Info,
  Clock,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import {
  TOP_KPIS,
  PERFORMANCE_METRICS,
  PRIORITY_WARNINGS,
  JOBS_BREAKDOWN,
  LANDSCAPE_SYSTEMS,
} from '../../data/fixtures';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  attachedTelemetry?: boolean;
}

// Inline formatting for markdown bold, risk tags, percentages and highlights
const formatInlineText = (text: string): React.ReactNode => {
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          const boldContent = part.slice(2, -2);
          const isCritical = /CRITICAL|bhran|بحرانی|خطر|High Risk/i.test(boldContent);
          const isWarning = /WARNING|amber|هشدار|Medium Risk/i.test(boldContent);
          const isSuccess = /SAFE|healthy|ایمن|موفق|تایید|Low Risk/i.test(boldContent);

          if (isCritical) {
            return (
              <strong
                key={i}
                className="px-1.5 py-0.5 rounded bg-rose-950/90 text-rose-300 border border-rose-800/90 text-[11px] font-bold mx-0.5"
              >
                {boldContent}
              </strong>
            );
          }
          if (isWarning) {
            return (
              <strong
                key={i}
                className="px-1.5 py-0.5 rounded bg-amber-950/90 text-amber-300 border border-amber-800/90 text-[11px] font-bold mx-0.5"
              >
                {boldContent}
              </strong>
            );
          }
          if (isSuccess) {
            return (
              <strong
                key={i}
                className="px-1.5 py-0.5 rounded bg-emerald-950/90 text-emerald-300 border border-emerald-800/90 text-[11px] font-bold mx-0.5"
              >
                {boldContent}
              </strong>
            );
          }

          return (
            <strong key={i} className="font-extrabold text-cyan-200">
              {boldContent}
            </strong>
          );
        }
        return part;
      })}
    </>
  );
};

const FormattedMessage: React.FC<{ content: string; isUser: boolean }> = ({ content, isUser }) => {
  if (isUser) {
    return <p className="leading-relaxed whitespace-pre-wrap">{content}</p>;
  }

  const lines = content.split('\n');
  const renderedElements: React.ReactNode[] = [];

  let currentList: { type: 'bullet' | 'number'; items: string[] } | null = null;

  const flushList = (keyPrefix: string) => {
    if (!currentList) return;
    if (currentList.type === 'bullet') {
      renderedElements.push(
        <ul key={`${keyPrefix}-ul`} className="space-y-1.5 my-1.5 ps-1">
          {currentList.items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 text-[#d8e6f7] leading-relaxed">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-1.5 shrink-0" />
              <span>{formatInlineText(item)}</span>
            </li>
          ))}
        </ul>
      );
    } else {
      renderedElements.push(
        <div key={`${keyPrefix}-ol`} className="space-y-1.5 my-1.5">
          {currentList.items.map((item, idx) => (
            <div key={idx} className="flex items-start gap-2 text-[#e2ecf8] leading-relaxed">
              <span className="px-1.5 py-0.2 rounded bg-[#132840] text-cyan-300 font-mono text-[10px] font-bold border border-[#203c5d] shrink-0 mt-0.5">
                {idx + 1}
              </span>
              <span>{formatInlineText(item)}</span>
            </div>
          ))}
        </div>
      );
    }
    currentList = null;
  };

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      flushList(`line-${idx}`);
      return;
    }

    if (trimmed.startsWith('#')) {
      flushList(`line-${idx}`);
      const headerText = trimmed.replace(/^#+\s*/, '');
      renderedElements.push(
        <h3
          key={`h-${idx}`}
          className="text-xs font-black uppercase text-cyan-300 tracking-wider pt-2.5 pb-1 border-b border-[#1b324d] flex items-center gap-1.5"
        >
          <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>{formatInlineText(headerText)}</span>
        </h3>
      );
      return;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)/);
    const numMatch = trimmed.match(/^(\d+[.)]|[\u1F300-\u1F9FF][\uFE0F]?)\s*(.*)/);

    if (bulletMatch) {
      if (currentList && currentList.type !== 'bullet') flushList(`line-${idx}`);
      if (!currentList) currentList = { type: 'bullet', items: [] };
      currentList.items.push(bulletMatch[1]);
      return;
    }

    if (numMatch) {
      if (currentList && currentList.type !== 'number') flushList(`line-${idx}`);
      if (!currentList) currentList = { type: 'number', items: [] };
      currentList.items.push(numMatch[2] || numMatch[1]);
      return;
    }

    flushList(`line-${idx}`);
    renderedElements.push(
      <p key={`p-${idx}`} className="leading-relaxed text-[#dbe7f5]">
        {formatInlineText(trimmed)}
      </p>
    );
  });

  flushList('end');

  return <div className="space-y-2">{renderedElements}</div>;
};

export const SmartAssistantPage: React.FC = () => {
  const { locale, t } = useApp();
  const { getIdToken, refreshAuthorization, canPerformAction } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-msg',
      role: 'assistant',
      content:
        locale === 'fa'
          ? `سلام. من **Smart AI Auditor (ممیز هوشمند)** هستم — ممیز متخصص و پایبند به محدوده، فرآیندها و داده‌های تعریف‌شده پروژه شما.

اصول ممیزی من:
🔍 **محدوده-محور (Scope-bound)**: ممیزی صرفاً بر اساس محدوده اعلام‌شده، فرآیندها و اطلاعات ارائه‌شده. هیچ فرض برون‌پروژه‌ای وارد نمی‌شود.
🎯 **انطباق لحن و ادبیات (Tone-matched)**: بازتاب و استفاده از واژگان، اصطلاحات و لحن دقیق پروژه.
📊 **مستند به داده‌ها (Information-grounded)**: ارزیابی ۱۰۰٪ متکی بر اسناد و شواهد ارائه شده. هرگونه ابهام یا داده مفقود، صراحتاً به عنوان «شکاف اطلاعاتی» ثبت می‌شود.
🚫 **عدم انحراف و تغییر (No drift)**: بدون پیشنهاد بازطراحی یا تحریف — گزارش‌دهی، ارزیابی و نگاشت دقیق وضعیت.

ساختار خروجی ممیزی:
۱. **بررسی محدوده (Scope Check)**: ارزیابی همسویی با محدوده مصوب و فهرست اقلام خارج از محدوده.
۲. **بازبینی فرآیندها (Process Review)**: بررسی کفایت، سازگاری و رعایت فرآیندها و شناسایی تداخلات.
۳. **صحت و یکپارچگی اطلاعات (Information Integrity)**: اعتبارسنجی کفایت، دقت و تناقضات.
۴. **یافته‌ها و اولویت‌ها (Findings)**: اولویت‌بندی شده (بحرانی Critical / عمده Major / جزئی Minor) متصل به بندهای مشخص.
۵. **یادداشت لحن و واژگان (Tone & Terminology Note)**: تایید انطباق زبانی و ثبت ناهمخوانی‌ها.

لطفاً اسناد، فرآیندها، لاگ‌ها یا اطلاعات مورد نظر را جهت ممیزی دقیق ارسال فرمایید.`
          : `Greetings. I am **Smart AI Auditor** — an expert auditor that reviews projects strictly within their defined scope, processes, and information. I do not change, rename, or alter anything in the input. My job is to audit only what is provided.

Core behavior:
🔍 **Scope-bound**: Audit only against the project's stated scope, processes, and provided information. Never introduce outside assumptions, features, or requirements.
🎯 **Tone-matched**: Detect and mirror the project's tone, terminology, and style. Use the project's own vocabulary without generic audit fluff.
📊 **Information-grounded**: Base every finding strictly on the provided materials. If something is missing or unclear, flag it as a gap — do not invent or fill in.
🚫 **No drift**: Do not suggest redesigns, rewrites, or changes. Report, assess, and map — do not modify.

Audit output structure:
1. **Scope Check** — Is the project aligned with its stated scope? List any out-of-scope items found.
2. **Process Review** — Are the described processes complete, consistent, and followed? Identify gaps or conflicts.
3. **Information Integrity** — Is the provided information sufficient, accurate, and consistent? Flag missing or contradictory info.
4. **Findings** — Concise, prioritized (Critical / Major / Minor), each tied directly to a specific scope item, process step, or information source.
5. **Tone & Terminology Note** — Confirm the audit used the project's tone and language; list any mismatches detected.

Please provide your project scope, processes, telemetry, or materials to begin the audit.`,
      timestamp: new Date().toLocaleTimeString(locale === 'fa' ? 'fa-IR' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    },
  ]);

  const [inputPrompt, setInputPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [attachTelemetry, setAttachTelemetry] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const isRtl = locale === 'fa';

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const presetAuditPrompts = [
    {
      id: 'p1',
      titleFa: 'بررسی همسویی با محدوده (Scope Check)',
      titleEn: 'Scope Alignment Check',
      icon: <ShieldCheck className="w-4 h-4 text-cyan-400" />,
      promptFa:
        'لطفاً اطلاعات، وضعیت و فرآیندهای پروژه را بر اساس محدوده مصوب بررسی کنید و هرگونه قلم خارج از محدوده (Out-of-Scope) را مشخص فرمایید.',
      promptEn:
        'Please audit project alignment against stated scope, processes, and provided materials, listing any out-of-scope items detected.',
    },
    {
      id: 'p2',
      titleFa: 'بازبینی فرآیندها و تداخلات (Process Review)',
      titleEn: 'Process Review & Gap Analysis',
      icon: <Scale className="w-4 h-4 text-amber-400" />,
      promptFa:
        'فرآیندهای توصیف‌شده را از منظر یکپارچگی، کامل بودن، تعارضات عملیاتی و شکاف‌های اجرایی ممیزی کنید.',
      promptEn:
        'Review described processes for completeness, consistency, compliance, and identify any procedural conflicts or gaps.',
    },
    {
      id: 'p3',
      titleFa: 'صحت و کفایت اطلاعات (Information Integrity)',
      titleEn: 'Information Integrity Audit',
      icon: <Coins className="w-4 h-4 text-purple-400" />,
      promptFa:
        'داده‌ها و شواهد ارائه‌شده را از نظر کفایت، صحت و عدم تناقض ممیزی کنید و موارد مبهم یا مفقود را مشخص نمایید.',
      promptEn:
        'Audit provided information for sufficiency, accuracy, and consistency, flagging missing or contradictory data as explicit gaps.',
    },
    {
      id: 'p4',
      titleFa: 'ماتریس یافته‌های اولویت‌بندی‌شده (Findings)',
      titleEn: 'Prioritized Findings Matrix',
      icon: <AlertOctagon className="w-4 h-4 text-rose-400" />,
      promptFa:
        'یافته‌های ممیزی را به تفکیک اولویت (بحرانی Critical / عمده Major / جزئی Minor) و مرتبط با بند دقیق محدوده و گام‌های فرآیند گزارش کنید.',
      promptEn:
        'Compile a concise, prioritized Findings report (Critical / Major / Minor), each tied directly to a specific scope item, process step, or information source.',
    },
    {
      id: 'p5',
      titleFa: 'پایش لحن و واژگان تخصصی (Tone & Terminology)',
      titleEn: 'Tone & Terminology Verification',
      icon: <Layers className="w-4 h-4 text-emerald-400" />,
      promptFa:
        'انطباق واژگان، لحن و اصطلاحات گزارش با ادبیات پروژه را تایید کرده و هرگونه ناهمخوانی اصطلاح‌شناسی را فهرست نمایید.',
      promptEn:
        'Verify that the audit strictly mirrors the project vocabulary, tone, and style, listing any terminology mismatches detected.',
    },
    {
      id: 'p6',
      titleFa: 'ممیزی جامع بر اساس ساختار ۵ مرحله‌ای',
      titleEn: 'Full 5-Pillar Smart AI Audit',
      icon: <Cpu className="w-4 h-4 text-blue-400" />,
      promptFa:
        'بر اساس اطلاعات و تله‌متری ارائه‌شده، ممیزی کامل شامل: Scope Check، Process Review، Information Integrity، Findings و Tone Note را ارائه دهید.',
      promptEn:
        'Execute a full Smart AI Audit across: Scope Check, Process Review, Information Integrity, Prioritized Findings, and Tone & Terminology Note.',
    },
  ];

  const handleSendMessage = async (textToSend?: string) => {
    const promptText = textToSend || inputPrompt;
    if (!promptText.trim() || isLoading) return;

    const userMsgId = `user-${Date.now()}`;
    const newMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      content: promptText,
      timestamp: new Date().toLocaleTimeString(isRtl ? 'fa-IR' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      attachedTelemetry: attachTelemetry,
    };

    setMessages((prev) => [...prev, newMsg]);
    if (!textToSend) setInputPrompt('');
    setIsLoading(true);

    try {
      const liveSystemContext = attachTelemetry
        ? {
            kpis: TOP_KPIS,
            metrics: PERFORMANCE_METRICS,
            priorityWarnings: PRIORITY_WARNINGS,
            jobs: JOBS_BREAKDOWN,
            systemsSummary: LANDSCAPE_SYSTEMS.map((s) => ({
              id: s.id,
              name: s.name,
              status: s.status,
              availability: s.availabilityPercent,
            })),
          }
        : undefined;

      const idToken = await getIdToken();
      if (!idToken) {
        throw new Error(
          isRtl
            ? 'نشست احراز هویت معتبر نیست. لطفاً دوباره وارد شوید.'
            : 'No valid authentication session. Please sign in again.'
        );
      }

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          message: promptText,
          systemContext: liveSystemContext,
          history: messages.slice(-8).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const data = await res.json();

      if (res.status === 401 || res.status === 403) {
        void refreshAuthorization();
      }

      if (!res.ok) {
        throw new Error(data.details || data.error || 'API Request failed');
      }

      const assistantMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: data.response || 'هیچ پاسخی دریافت نشد.',
        timestamp: new Date().toLocaleTimeString(isRtl ? 'fa-IR' : 'en-US', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      console.error('Executive Audit Call Error:', err);
      const errorMsg: ChatMessage = {
        id: `error-${Date.now()}`,
        role: 'assistant',
        content:
          isRtl
            ? `⚠️ **خطا در ممیزی هوشمند**: ${err.message || 'مشکل در برقراری ارتباط با سرور ممیزی.'}`
            : `⚠️ **Executive Audit Error**: ${err.message || 'Failed to connect to executive audit server.'}`,
        timestamp: new Date().toLocaleTimeString(isRtl ? 'fa-IR' : 'en-US', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const exportReport = () => {
    if (!canPerformAction('ai.export')) return;
    const reportHeader = `====================================================\nMAPNA PARS GENERATOR - EXECUTIVE AI AUDIT REPORT (MANG_03)\nPARS Value Protection Tower\nGenerated: ${new Date().toLocaleString()}\n====================================================\n\n`;
    const fullContent = messages
      .map(
        (m) =>
          `[${m.timestamp}] ${m.role.toUpperCase()}:\n${m.content}\n----------------------------------------------------`
      )
      .join('\n\n');

    const blob = new Blob([reportHeader + fullContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `MAPNA_Executive_Audit_Report_${Date.now()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 max-w-[1720px] mx-auto pb-8">
      {/* Executive Header Banner */}
      <div className="bg-gradient-to-r from-[#0a1829] via-[#0d223a] to-[#071322] border border-[#1b324d] rounded-2xl p-5 shadow-lg relative overflow-hidden">
        <div className="absolute top-0 end-0 w-96 h-96 bg-cyan-500/5 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-wrap items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-cyan-900/40 border border-cyan-300/30">
              <ShieldCheck className="w-7 h-7 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-950 text-cyan-300 border border-cyan-800 tracking-wide uppercase">
                  Smart AI Auditor
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-950 text-amber-300 border border-amber-800 tracking-wide uppercase">
                  Scope-Bound & Zero-Drift
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white mt-1">
                {isRtl ? 'Smart AI Auditor · ممیز هوشمند' : 'Smart AI Auditor'}
              </h1>
              <p className="text-xs text-[#87a3c1] mt-0.5">
                {isRtl
                  ? 'ممیزی تخصصی و بی‌طرفانه صرفاً در چارچوب محدوده، فرآیندها و اطلاعات تعریف‌شده · بدون تحریف و بدون انحراف'
                  : 'Expert auditor reviewing strictly within defined scope, processes, and information · Zero-Drift'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Live Context Toggle Button */}
            <button
              type="button"
              onClick={() => setAttachTelemetry(!attachTelemetry)}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                attachTelemetry
                  ? 'bg-cyan-950/80 border-cyan-500/60 text-cyan-300 shadow-sm shadow-cyan-900/30'
                  : 'bg-[#102033] border-[#1b2f48] text-[#7893b0] hover:text-white'
              }`}
            >
              <Cpu className={`w-4 h-4 ${attachTelemetry ? 'text-cyan-400 animate-pulse' : ''}`} />
              <span>
                {isRtl
                  ? attachTelemetry
                    ? 'تله‌متری زنده متصل است'
                    : 'اتصال تله‌متری زنده'
                  : attachTelemetry
                  ? 'Live Telemetry Attached'
                  : 'Attach Live Telemetry'}
              </span>
            </button>

            {/* Export Audit Report */}
            {canPerformAction('ai.export') && (
              <button
                type="button"
                onClick={exportReport}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#14283e] hover:bg-[#1a3350] border border-[#213f63] text-white transition-all cursor-pointer shadow-sm"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                <span>{isRtl ? 'خروجی گزارش ممیزی' : 'Export Audit Log'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Preset Audit Action Cards */}
      <div>
        <div className="text-xs font-bold text-[#8ba5c4] uppercase tracking-wider mb-2.5 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-cyan-400" />
          <span>{isRtl ? 'سناریوهای کلیدی ممیزی عدم انحراف' : 'Executive Audit Scenarios'}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {presetAuditPrompts.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSendMessage(isRtl ? p.promptFa : p.promptEn)}
              disabled={isLoading}
              className="p-3.5 rounded-xl bg-[#0a1626] hover:bg-[#0e2038] border border-[#1b2f4a] hover:border-cyan-500/50 text-start transition-all cursor-pointer group flex flex-col justify-between space-y-2 shadow-sm disabled:opacity-50"
            >
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-[#12233a] border border-[#1d3556] group-hover:bg-cyan-950 group-hover:border-cyan-700 transition-colors">
                  {p.icon}
                </div>
                <div className="text-xs font-bold text-white group-hover:text-cyan-300 transition-colors">
                  {isRtl ? p.titleFa : p.titleEn}
                </div>
              </div>
              <p className="text-[11px] text-[#7693b3] line-clamp-2 leading-relaxed">
                {isRtl ? p.promptFa : p.promptEn}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Main Chat Conversation Canvas */}
      <div className="bg-[#081220] border border-[#1b2e46] rounded-2xl flex flex-col h-[580px] shadow-xl overflow-hidden">
        {/* Chat Messages Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex gap-3.5 max-w-4xl ${
                  isUser ? 'ms-auto flex-row-reverse' : 'me-auto'
                }`}
              >
                {/* Avatar Icon */}
                <div
                  className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center font-bold text-xs shadow-md ${
                    isUser
                      ? 'bg-gradient-to-tr from-amber-500 to-amber-600 text-slate-950 font-mono'
                      : 'bg-gradient-to-tr from-cyan-600 to-blue-700 text-white border border-cyan-400/30'
                  }`}
                >
                  {isUser ? (
                    'PRJ'
                  ) : (
                    <ShieldCheck className="w-5 h-5 text-white" />
                  )}
                </div>

                {/* Message Content Bubble */}
                <div
                  className={`rounded-2xl p-4 text-xs leading-relaxed space-y-2 shadow-sm ${
                    isUser
                      ? 'bg-[#152a42] text-white border border-[#213f63] rounded-tr-none'
                      : 'bg-[#0c1a2c] text-[#e2ecf8] border border-[#1a314d] rounded-tl-none shadow-md shadow-cyan-950/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 pb-1.5 border-b border-[#182e47]/60 text-[10px] text-[#6b87a8]">
                    <span className="font-bold text-[#8fa8c7]">
                      {isUser
                        ? isRtl
                          ? 'مستندات و ورودی پروژه'
                          : 'Project Input / Materials'
                        : isRtl
                        ? 'Smart AI Auditor · گزارش ممیزی'
                        : 'Smart AI Auditor Report'}
                    </span>
                    <div className="flex items-center gap-2">
                      {msg.attachedTelemetry && (
                        <span className="px-1.5 py-0.2 rounded bg-cyan-950 text-cyan-300 border border-cyan-800 text-[9px] font-mono">
                          Telemetry Attached
                        </span>
                      )}
                      <span>{msg.timestamp}</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(msg.content, msg.id)}
                        className="p-1 hover:text-white transition-colors cursor-pointer"
                        title="Copy text"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Text Rendering with Paragraph / Markdown formatting */}
                  <div className="font-sans">
                    <FormattedMessage content={msg.content} isUser={isUser} />
                  </div>
                </div>
              </div>
            );
          })}

          {isLoading && (
            <div className="flex gap-3.5 max-w-2xl me-auto items-center">
              <div className="w-9 h-9 rounded-xl bg-cyan-950 border border-cyan-800 flex items-center justify-center text-cyan-400">
                <RefreshCw className="w-5 h-5 animate-spin" />
              </div>
              <div className="bg-[#0c1a2c] border border-[#1a314d] rounded-2xl p-4 text-xs text-cyan-300 flex items-center gap-3">
                <span className="inline-flex gap-1 text-cyan-400 animate-pulse">
                  ● ● ●
                </span>
                <span>
                  {isRtl
                    ? 'Smart AI Auditor در حال بررسی انطباق با محدوده، فرآیندها و یکپارچگی داده‌ها...'
                    : 'Smart AI Auditor reviewing scope alignment, processes, and information integrity...'}
                </span>
              </div>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* Chat Input Bar */}
        <div className="p-3.5 bg-[#0a1525] border-t border-[#182a40]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              placeholder={
                isRtl
                  ? 'محدوده، فرآیندها، مستندات یا سوال ممیزی خود را وارد نمایید...'
                  : 'Enter project scope, processes, documentation, or audit prompt...'
              }
              disabled={isLoading}
              className="flex-1 bg-[#0f2136] border border-[#1d3554] focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 rounded-xl px-4 py-2.5 text-xs text-white placeholder-[#5e7c9f] focus:outline-none transition-all disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={isLoading || !inputPrompt.trim()}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-cyan-900/40 transition-all disabled:opacity-50 cursor-pointer"
            >
              <span>{isRtl ? 'اجرای ممیزی' : 'Run Audit'}</span>
              <Send className="w-4 h-4 rtl:rotate-180" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
