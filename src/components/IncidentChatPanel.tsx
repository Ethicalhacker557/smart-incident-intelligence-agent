import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Loader2, Send, User } from 'lucide-react';
import {
  saveIncidentChatMessage,
  subscribeToIncidentMessages,
} from '../lib/incidentStore';
import { findSimilarIncidents } from '../lib/similarity';
import type {
  FixRecord,
  IncidentMessage,
  IncidentRecord,
} from '../types/incident';
import { formatDateTime } from './StatusIndicators';

interface IncidentChatPanelProps {
  uid: string;
  incident: IncidentRecord | null;
  allIncidents: IncidentRecord[];
  allFixes: FixRecord[];
  onSelectIncident?: (incidentId: string) => void;
  showIncidentSelector?: boolean;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message?: string) => void;
}

const STARTER_QUESTIONS = [
  'Why did this error occur?',
  'What should I try first?',
  'Have we seen this issue before?',
  'Which previous fix worked, and why did another fail?',
  'How can I prevent this error?',
  'Explain this error in simple language.',
];

export function IncidentChatPanel({
  uid,
  incident,
  allIncidents,
  allFixes,
  onSelectIncident,
  showIncidentSelector = false,
  onNotify,
}: IncidentChatPanelProps) {
  const [messages, setMessages] = useState<IncidentMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!uid || !incident) {
      setMessages([]);
      return;
    }
    const unsubscribe = subscribeToIncidentMessages(uid, incident.id, (loaded) => {
      setMessages(loaded);
    });
    return unsubscribe;
  }, [uid, incident?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const incidentFixes = useMemo(() => {
    if (!incident) return [];
    return allFixes.filter((f) => f.incidentId === incident.id);
  }, [allFixes, incident]);

  const similarMatches = useMemo(() => {
    if (!incident) return [];
    return findSimilarIncidents(
      {
        incidentIdToExclude: incident.id,
        title: incident.title,
        errorLog: incident.errorLog,
        techStack: incident.techStack,
        errorCategory: incident.errorCategory,
        normalizedSignature: incident.normalizedSignature,
        keywords: incident.keywords,
      },
      allIncidents,
      allFixes,
      20
    );
  }, [incident, allIncidents, allFixes]);

  async function askQuestion(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || !incident || sending) return;

    setQuestion('');
    setSending(true);

    try {
      await saveIncidentChatMessage({
        uid,
        incidentId: incident.id,
        role: 'user',
        content: trimmed,
      });

      const response = await fetch('/api/incidents/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          incident: {
            incidentCode: incident.incidentCode,
            title: incident.title,
            techStack: incident.techStack,
            environment: incident.environment,
            errorCategory: incident.errorCategory,
            severity: incident.severity,
            status: incident.status,
            errorLog: incident.errorLog,
            aiSummary: incident.aiSummary,
            probableRootCause: incident.probableRootCause,
            finalRootCause: incident.finalRootCause,
            technicalExplanation: incident.technicalExplanation,
            resolutionOutcome: incident.resolutionOutcome,
          },
          fixes: incidentFixes.map((f) => ({
            title: f.title,
            description: f.description,
            outcome: f.outcome,
            notes: f.notes,
            historicalWarning: f.historicalWarning,
          })),
          similarIncidents: similarMatches.slice(0, 4).map((m) => ({
            incidentCode: m.incident.incidentCode,
            title: m.incident.title,
            errorCategory: m.incident.errorCategory,
            probableRootCause: m.incident.probableRootCause,
            finalRootCause: m.incident.finalRootCause,
            successfulFixSummary: m.incident.successfulFixSummary,
            failedFixSummary: m.incident.failedFixSummary,
            resolutionOutcome: m.incident.resolutionOutcome,
            similarityScore: m.similarityScore,
          })),
          history: messages.slice(-8).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          question: trimmed,
        }),
      });

      const data = (await response.json()) as { answer?: string; error?: string };
      if (!response.ok || !data.answer) {
        throw new Error(data.error || 'AI Assistant could not respond.');
      }

      await saveIncidentChatMessage({
        uid,
        incidentId: incident.id,
        role: 'assistant',
        content: data.answer,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reach AI Assistant.';
      onNotify('error', 'Chat Error', msg);
    } finally {
      setSending(false);
    }
  }

  if (!incident) {
    return (
      <div className="luxury-card rounded-xl p-8 text-center">
        <Bot className="w-8 h-8 text-[#D4AF37] mx-auto mb-3" />
        <h3 className="text-base font-semibold font-display text-[#F5F1E8]">
          Select an Incident to Start Investigating
        </h3>
        <p className="text-xs text-[#A5A5AD] mt-1.5 max-w-md mx-auto">
          Analyze a new log or load demo incidents first so the AI Assistant can ground its answers in your incident logs and historical memory.
        </p>
      </div>
    );
  }

  return (
    <div className="luxury-card rounded-xl flex flex-col h-[640px] overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-[#39352A] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#17171D]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <h3 className="text-sm font-semibold font-display text-[#F5F1E8] truncate">
              AI Incident Assistant
            </h3>
          </div>
          <p className="text-xs text-[#A5A5AD] truncate mt-0.5">
            Grounded in <span className="text-[#F1D78A] font-mono">{incident.incidentCode}</span> · {similarMatches.length} similar historical match
            {similarMatches.length === 1 ? '' : 'es'}
          </p>
        </div>

        {showIncidentSelector && onSelectIncident && (
          <select
            aria-label="Select incident context"
            value={incident.id}
            onChange={(e) => onSelectIncident(e.target.value)}
            className="rounded-lg bg-[#0C0C0F] border border-[#39352A] focus:border-[#D4AF37] px-3 py-1.5 text-xs text-[#F5F1E8] max-w-xs"
          >
            {allIncidents.map((item) => (
              <option key={item.id} value={item.id}>
                {item.incidentCode} — {item.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Starter Prompt Bar */}
      <div className="px-4 py-2.5 border-b border-[#39352A] flex items-center gap-2 overflow-x-auto bg-[#1B1B22]">
        {STARTER_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => void askQuestion(q)}
            className="luxury-btn-secondary px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#0C0C0F]/65">
        {messages.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm font-semibold text-[#F5F1E8]">
              Ask anything about {incident.incidentCode}
            </p>
            <p className="text-xs text-[#A5A5AD] max-w-md mx-auto">
              I have full context on this incident&apos;s logs, root cause hypothesis, attempted fixes, and {similarMatches.length} similar incidents in memory.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${
                msg.role === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {msg.role === 'assistant' && (
                <div className="w-7 h-7 rounded-lg bg-[#17171D] border border-[#A88932]/60 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-3.5 h-3.5 text-[#D4AF37]" />
                </div>
              )}

              <div
                className={`max-w-[82%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-br from-[#F1D78A] to-[#D4AF37] text-[#0C0C0F] font-medium shadow-sm'
                    : 'bg-[#222229] border border-[#39352A] text-[#F5F1E8] shadow-sm'
                }`}
              >
                <div>{msg.content}</div>
                <div
                  className={`text-[10px] mt-1.5 tabular-nums ${
                    msg.role === 'user' ? 'text-[#0C0C0F]/75' : 'text-[#A5A5AD]'
                  }`}
                >
                  {formatDateTime(msg.createdAtMs)}
                </div>
              </div>

              {msg.role === 'user' && (
                <div className="w-7 h-7 rounded-lg bg-[#222229] border border-[#A88932]/60 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-3.5 h-3.5 text-[#F1D78A]" />
                </div>
              )}
            </div>
          ))
        )}

        {sending && (
          <div className="flex items-center gap-2.5 text-xs text-[#F1D78A] font-medium">
            <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
            Querying incident memory &amp; Gemini...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askQuestion(question);
        }}
        className="p-3 border-t border-[#39352A] bg-[#17171D] flex items-center gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={`Ask about ${incident.incidentCode}, previous fixes, or prevention...`}
          className="flex-1 rounded-lg bg-[#0C0C0F] border border-[#39352A] focus:border-[#D4AF37] focus:outline-none px-3.5 py-2 text-sm text-[#F5F1E8] placeholder:text-[#A5A5AD]/55 transition-colors"
        />
        <button
          type="submit"
          disabled={sending || !question.trim()}
          className="luxury-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg disabled:opacity-45 font-semibold text-sm transition-all cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
          Send
        </button>
      </form>
    </div>
  );
}
