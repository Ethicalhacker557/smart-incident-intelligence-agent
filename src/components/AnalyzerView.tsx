import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileText,
  History,
  Loader2,
  MessageSquare,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { createIncidentWithFixes } from '../lib/incidentStore';
import { attachHistoricalFixWarnings, findSimilarIncidents, normalizeLogSignature } from '../lib/similarity';
import { LIMITS, validateLogFile } from '../lib/validation';
import type {
  FixRecord,
  IncidentAnalysisResult,
  IncidentRecord,
  SeverityLevel,
  SimilarIncidentMatch,
} from '../types/incident';
import { ResolutionOutcomeText, SeverityText, formatRelativeDate } from './StatusIndicators';

interface AnalyzerViewProps {
  uid: string;
  incidents: IncidentRecord[];
  fixes: FixRecord[];
  onIncidentCreated: (incidentId: string) => void;
  onOpenChatForIncident: (incidentId: string) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message?: string) => void;
}

const SAMPLE_TEST_LOG = `2026-12-18T05:40:12.104Z ERROR [checkout-worker] java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out after 30000ms.
\tat com.zaxxer.hikari.pool.HikariPool.createTimeoutException(HikariPool.java:696)
\tat com.zaxxer.hikari.pool.HikariPool.getConnection(HikariPool.java:197)
\tat com.acme.checkout.repo.OrderRepository.saveOrder(OrderRepository.java:78)
ActiveConnections=20 IdleConnections=0 WaitingThreads=28`;

export function AnalyzerView({
  uid,
  incidents,
  fixes,
  onIncidentCreated,
  onOpenChatForIncident,
  onNotify,
}: AnalyzerViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState('');
  const [techStack, setTechStack] = useState('Java / Spring Boot');
  const [environment, setEnvironment] = useState('Production · us-east-1 · Kubernetes');
  const [severityHint, setSeverityHint] = useState<'auto' | SeverityLevel>('auto');
  const [errorLog, setErrorLog] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<IncidentAnalysisResult | null>(null);
  const [similarMatches, setSimilarMatches] = useState<SimilarIncidentMatch[]>([]);
  const [savedInfo, setSavedInfo] = useState<{
    incidentId: string;
    incidentCode: string;
    recurringMatchCount: number;
  } | null>(null);

  async function processUploadedFile(file: File) {
    const check = validateLogFile(file);
    if (!check.valid) {
      setErrorMessage(check.error || 'Invalid log file.');
      onNotify('error', 'File Rejected', check.error);
      return;
    }

    try {
      const content = await file.text();
      if (!content.trim()) {
        setErrorMessage('The uploaded file contains only whitespace.');
        return;
      }
      const trimmed = content.slice(0, LIMITS.errorLogMax);
      setErrorLog(trimmed);
      setUploadedFileName(file.name);
      setErrorMessage(null);
      if (content.length > LIMITS.errorLogMax) {
        onNotify(
          'warning',
          'Log Truncated to 25,000 Characters',
          'Large log content was trimmed to fit the analysis and storage boundary.'
        );
      } else {
        onNotify('info', 'Log File Loaded', `Read ${file.name} (${content.split('\n').length} lines).`);
      }
    } catch {
      setErrorMessage('Could not read the selected file.');
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void processUploadedFile(file);
    e.target.value = '';
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processUploadedFile(file);
  }

  async function handleAnalyze() {
    setErrorMessage(null);
    if (errorLog.trim().length < 5) {
      setErrorMessage('Please paste an error log or upload a .txt / .log file first.');
      return;
    }

    setAnalyzing(true);
    setAnalysisResult(null);
    setSavedInfo(null);

    try {
      const preMatches = findSimilarIncidents(
        {
          title: title.trim() || errorLog.split('\n')[0].slice(0, 120),
          errorLog,
          techStack,
          normalizedSignature: normalizeLogSignature(errorLog),
        },
        incidents,
        fixes,
        20
      );

      const historicalContext = preMatches.slice(0, 5).map((m) => ({
        incidentCode: m.incident.incidentCode,
        title: m.incident.title,
        errorCategory: m.incident.errorCategory,
        probableRootCause: m.incident.probableRootCause,
        finalRootCause: m.incident.finalRootCause,
        successfulFixSummary: m.incident.successfulFixSummary,
        failedFixSummary: m.incident.failedFixSummary,
        resolutionOutcome: m.incident.resolutionOutcome,
        similarityScore: m.similarityScore,
      }));

      const response = await fetch('/api/incidents/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          errorLog: errorLog.slice(0, LIMITS.errorLogMax),
          techStack,
          environment,
          severityHint: severityHint === 'auto' ? undefined : severityHint,
          historicalContext,
        }),
      });

      const payload = (await response.json()) as {
        analysis?: IncidentAnalysisResult;
        error?: string;
      };

      if (!response.ok || !payload.analysis) {
        throw new Error(payload.error || `Analysis failed with status ${response.status}.`);
      }

      const aiAnalysis = payload.analysis;

      const refinedMatches = findSimilarIncidents(
        {
          title: title.trim() || aiAnalysis.suggestedTitle,
          errorLog,
          techStack,
          errorCategory: aiAnalysis.errorCategory,
          normalizedSignature: aiAnalysis.normalizedSignature,
          keywords: aiAnalysis.searchKeywords,
        },
        incidents,
        fixes,
        20
      );

      const enrichedFixes = attachHistoricalFixWarnings(
        aiAnalysis.recommendedFixes,
        refinedMatches
      );
      const finalAnalysis: IncidentAnalysisResult = {
        ...aiAnalysis,
        recommendedFixes: enrichedFixes,
      };

      const finalSeverity: SeverityLevel =
        severityHint === 'auto' ? finalAnalysis.severity : severityHint;

      const saved = await createIncidentWithFixes({
        uid,
        title: title.trim() || finalAnalysis.suggestedTitle,
        errorLog: errorLog.slice(0, LIMITS.errorLogMax),
        techStack,
        environment,
        severity: finalSeverity,
        analysis: finalAnalysis,
        existingIncidents: incidents,
        existingFixes: fixes,
      });

      setAnalysisResult({ ...finalAnalysis, severity: finalSeverity });
      setSimilarMatches(refinedMatches);
      setSavedInfo(saved);

      onNotify(
        'success',
        `Incident ${saved.incidentCode} Analyzed & Saved`,
        saved.recurringMatchCount > 0
          ? `Detected ${saved.recurringMatchCount} similar historical pattern(s).`
          : 'Stored in persistent Firestore incident memory.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to analyze incident.';
      setErrorMessage(msg);
      onNotify('error', 'Analysis Failed', msg);
    } finally {
      setAnalyzing(false);
    }
  }

  const lineCount = errorLog ? errorLog.split('\n').length : 0;

  return (
    <div className="space-y-6">
      {/* Intake & Configuration Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 luxury-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold font-display text-[#F5F1E8]">
                Raw Error Log Input
              </h2>
              <p className="text-xs text-[#A5A5AD] mt-0.5">
                Upload a .txt or .log file, or paste stack traces directly. Logs are analyzed strictly as diagnostic text.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setErrorLog(SAMPLE_TEST_LOG);
                setTechStack('Java / Spring Boot');
                setUploadedFileName(null);
                setErrorMessage(null);
              }}
              className="text-xs font-semibold text-[#D4AF37] hover:text-[#F1D78A] underline underline-offset-4 whitespace-nowrap cursor-pointer transition-colors"
            >
              Insert Sample Log
            </button>
          </div>

          {/* Drag-and-drop file upload zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border border-dashed rounded-lg px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
              dragActive
                ? 'border-[#D4AF37] bg-[#D4AF37]/12'
                : 'border-[#39352A] bg-[#17171D] hover:border-[#A88932] hover:bg-[#1D1D24]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <Upload className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F5F1E8] truncate">
                  {uploadedFileName
                    ? `Loaded file: ${uploadedFileName}`
                    : 'Drop .log or .txt file here, or click to browse'}
                </p>
                <p className="text-[11px] text-[#A5A5AD]">Max size 512 KB · Plain text logs only</p>
              </div>
            </div>
            <span className="luxury-btn-secondary text-xs font-semibold px-2.5 py-1 rounded whitespace-nowrap">
              Choose File
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.log,text/plain"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="log-input" className="text-xs font-semibold text-[#F5F1E8]">
                Log Contents
              </label>
              <span className="text-[11px] font-mono text-[#D4AF37] tabular-nums">
                {lineCount} lines · {errorLog.length.toLocaleString()} / {LIMITS.errorLogMax.toLocaleString()} chars
              </span>
            </div>
            <textarea
              id="log-input"
              value={errorLog}
              onChange={(e) => setErrorLog(e.target.value)}
              rows={11}
              placeholder="Paste stack trace, exception logs, HTTP error output, or container crash trace..."
              className="luxury-code w-full rounded-lg focus:border-[#D4AF37] focus:outline-none px-3.5 py-3 text-xs font-mono placeholder:text-[#A5A5AD]/50 leading-relaxed resize-y transition-colors"
            />
          </div>
        </div>

        {/* Context Form */}
        <div className="lg:col-span-5 luxury-card rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold font-display text-[#F5F1E8]">
                Incident Context
              </h2>
              <p className="text-xs text-[#A5A5AD] mt-0.5">
                Provide stack and environment context to improve root-cause hypothesis and memory search.
              </p>
            </div>

            <div>
              <label htmlFor="inc-title" className="block text-xs font-semibold text-[#F5F1E8] mb-1.5">
                Incident Title (optional — AI suggests if blank)
              </label>
              <input
                id="inc-title"
                type="text"
                maxLength={LIMITS.titleMax}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Checkout worker database connection timeout"
                className="w-full rounded-lg bg-[#17171D] border border-[#39352A] focus:border-[#D4AF37] focus:outline-none px-3 py-2 text-sm text-[#F5F1E8] placeholder:text-[#A5A5AD]/50 transition-colors"
              />
            </div>

            <div>
              <label htmlFor="inc-stack" className="block text-xs font-semibold text-[#F5F1E8] mb-1.5">
                Technology / Language
              </label>
              <select
                id="inc-stack"
                value={techStack}
                onChange={(e) => setTechStack(e.target.value)}
                className="w-full rounded-lg bg-[#17171D] border border-[#39352A] focus:border-[#D4AF37] focus:outline-none px-3 py-2 text-sm text-[#F5F1E8] transition-colors"
              >
                <option value="Java / Spring Boot">Java / Spring Boot</option>
                <option value="Node.js / TypeScript">Node.js / TypeScript</option>
                <option value="Python / FastAPI">Python / FastAPI</option>
                <option value="React / TypeScript">React / TypeScript</option>
                <option value="MySQL / Python">MySQL / Database</option>
                <option value="PostgreSQL / Backend">PostgreSQL / Database</option>
                <option value="Docker / Kubernetes">Docker / Kubernetes</option>
                <option value="Go / Microservices">Go / Microservices</option>
                <option value="General / Multi-Stack">General / Multi-Stack</option>
              </select>
            </div>

            <div>
              <label htmlFor="inc-env" className="block text-xs font-semibold text-[#F5F1E8] mb-1.5">
                Environment Details
              </label>
              <input
                id="inc-env"
                type="text"
                maxLength={LIMITS.environmentMax}
                value={environment}
                onChange={(e) => setEnvironment(e.target.value)}
                placeholder="Production · us-east-1 · Kubernetes"
                className="w-full rounded-lg bg-[#17171D] border border-[#39352A] focus:border-[#D4AF37] focus:outline-none px-3 py-2 text-sm text-[#F5F1E8] placeholder:text-[#A5A5AD]/50 transition-colors"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#F5F1E8] mb-1.5">Severity</span>
              <div className="grid grid-cols-5 gap-1 p-1 bg-[#17171D] border border-[#39352A] rounded-lg">
                {(['auto', 'critical', 'high', 'medium', 'low'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSeverityHint(lvl)}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                      severityHint === lvl
                        ? 'bg-gradient-to-br from-[#F1D78A] to-[#D4AF37] text-[#0C0C0F] font-semibold shadow-sm'
                        : 'text-[#A5A5AD] hover:text-[#F5F1E8] hover:bg-[#222229]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {errorMessage && (
            <div className="rounded-lg p-3 text-xs text-[#F5F1E8] bg-[#EF4444]/12 border border-[#EF4444]/40 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={analyzing || errorLog.trim().length < 5}
            className="luxury-btn-primary w-full py-2.5 px-4 rounded-lg disabled:opacity-45 disabled:cursor-not-allowed font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Analyzing Log & Searching Memory...
              </>
            ) : (
              <>
                <Cpu className="w-4 h-4" />
                Analyze Incident with Gemini AI
              </>
            )}
          </button>
        </div>
      </div>

      {/* Analysis Results */}
      {analysisResult && savedInfo && (
        <div className="space-y-6">
          {/* Persistence & Recurrence Banner */}
          <div className="luxury-gold-banner rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-[#F5F1E8]">
                  Saved to Persistent Memory as {savedInfo.incidentCode}: {analysisResult.suggestedTitle}
                </p>
                <p className="text-xs text-[#A5A5AD] mt-0.5">
                  {savedInfo.recurringMatchCount > 0
                    ? `Statistical warning: ${savedInfo.recurringMatchCount} similar historical incident(s) matched this error pattern.`
                    : 'No recurring pattern match yet; stored for future similarity search.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onOpenChatForIncident(savedInfo.incidentId)}
                className="luxury-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#D4AF37]" />
                Ask AI Assistant
              </button>
              <button
                type="button"
                onClick={() => onIncidentCreated(savedInfo.incidentId)}
                className="luxury-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Track Fixes & Resolve
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Summary & Probable Root Cause */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 luxury-card rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#39352A] pb-3">
                <div className="flex items-center gap-2 text-xs text-[#A5A5AD]">
                  <span className="font-mono text-[#F1D78A] font-semibold">{savedInfo.incidentCode}</span>
                  <span>·</span>
                  <span>{analysisResult.errorCategory}</span>
                  <span>·</span>
                  <span>{techStack}</span>
                </div>
                <SeverityText severity={analysisResult.severity} />
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider">
                  Error Summary
                </h3>
                <p className="text-sm text-[#F5F1E8] mt-1.5 leading-relaxed">
                  {analysisResult.errorSummary}
                </p>
              </div>

              <div className="pt-2 border-t border-[#39352A]/75">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider">
                    Probable Root Cause Hypothesis
                  </h3>
                  <span className="text-xs font-semibold text-[#F1D78A] capitalize">
                    Confidence: {analysisResult.rootCauseConfidence} (Unconfirmed)
                  </span>
                </div>
                <p className="text-sm text-[#F5F1E8] mt-1.5 leading-relaxed">
                  {analysisResult.probableRootCause}
                </p>
              </div>

              <div className="pt-2 border-t border-[#39352A]/75">
                <h3 className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider">
                  Technical Explanation
                </h3>
                <p className="text-sm text-[#A5A5AD] mt-1.5 leading-relaxed whitespace-pre-line">
                  {analysisResult.technicalExplanation}
                </p>
              </div>
            </div>

            {/* Patterns, Troubleshooting & Prevention */}
            <div className="lg:col-span-5 luxury-card rounded-xl p-5 space-y-5">
              <div>
                <h3 className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider mb-2">
                  Detected Error Patterns
                </h3>
                <ul className="space-y-1.5">
                  {analysisResult.errorPatterns.map((pat, i) => (
                    <li
                      key={i}
                      className="luxury-code text-xs font-mono text-[#F1D78A] rounded px-2.5 py-1.5"
                    >
                      {pat}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider mb-2">
                  Step-by-Step Troubleshooting
                </h3>
                <ol className="space-y-1.5 text-xs text-[#F5F1E8] list-decimal list-inside">
                  {analysisResult.troubleshootingSteps.map((step, i) => (
                    <li key={i} className="leading-relaxed">
                      {step}
                    </li>
                  ))}
                </ol>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider mb-2">
                  Prevention Recommendations
                </h3>
                <ul className="space-y-1.5 text-xs text-[#F5F1E8] list-disc list-inside">
                  {analysisResult.preventionRecommendations.map((prev, i) => (
                    <li key={i} className="leading-relaxed">
                      {prev}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 border-t border-[#39352A]">
                <p className="text-[11px] text-[#A5A5AD]">
                  Search keywords: {analysisResult.searchKeywords.join(' · ')}
                </p>
              </div>
            </div>
          </div>

          {/* Recommended Fixes with Historical Failed-Fix Warnings */}
          <section className="luxury-card rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold font-display text-[#F5F1E8]">
                  Recommended Solutions
                </h3>
                <p className="text-xs text-[#A5A5AD] mt-0.5">
                  Cross-checked against historical failed fixes in similar incidents
                </p>
              </div>
              <FileText className="w-4 h-4 text-[#D4AF37]" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {analysisResult.recommendedFixes.map((fix, idx) => (
                <div
                  key={idx}
                  className={`p-4 rounded-lg bg-[#17171D] border ${
                    fix.historicalWarning ? 'border-[#D4AF37]/60' : 'border-[#39352A]'
                  } space-y-2.5`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-semibold text-[#F5F1E8]">{fix.title}</h4>
                    <span className="text-[11px] font-mono text-[#D4AF37]">#{idx + 1}</span>
                  </div>

                  {fix.historicalWarning && (
                    <div className="luxury-gold-banner p-2.5 rounded text-xs text-[#F5F1E8] flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
                      <span>{fix.historicalWarning}</span>
                    </div>
                  )}

                  <p className="text-xs text-[#A5A5AD] leading-relaxed">{fix.description}</p>

                  {fix.commandOrCode && (
                    <pre className="luxury-code p-2.5 rounded text-[11px] font-mono overflow-x-auto">
                      {fix.commandOrCode}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Similar Past Incidents */}
          <section className="luxury-card rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold font-display text-[#F5F1E8]">
                  Similar Historical Incidents
                </h3>
                <p className="text-xs text-[#A5A5AD] mt-0.5">
                  Ranked by normalized signature, category, stack, and keyword similarity
                </p>
              </div>
              <History className="w-4 h-4 text-[#D4AF37]" />
            </div>

            {similarMatches.length === 0 ? (
              <p className="text-xs text-[#A5A5AD]">
                No similar incidents found in memory yet. As you resolve incidents, future matches will appear here.
              </p>
            ) : (
              <div className="space-y-3">
                {similarMatches.map((m) => (
                  <div
                    key={m.incident.id}
                    className="p-4 rounded-lg bg-[#17171D] border border-[#39352A] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono text-[#F1D78A] font-semibold">
                          {m.incident.incidentCode}
                        </span>
                        <span className="text-[#39352A]">·</span>
                        <span className="font-semibold text-[#F5F1E8]">{m.incident.title}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs tabular-nums">
                        <span className="text-[#D4AF37] font-mono font-semibold">
                          {m.similarityScore}% match
                        </span>
                        <span className="text-[#39352A]">·</span>
                        <ResolutionOutcomeText outcome={m.incident.resolutionOutcome} />
                        <span className="text-[#39352A]">·</span>
                        <span className="text-[#A5A5AD]">
                          {formatRelativeDate(m.incident.createdAtMs)}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-[#A5A5AD]">
                      <strong className="text-[#F5F1E8]">Root Cause:</strong>{' '}
                      {m.incident.finalRootCause || m.incident.probableRootCause}
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <div className="text-xs text-[#10B981]">
                        <span className="font-semibold">Worked: </span>
                        {m.successfulFixes.length > 0
                          ? m.successfulFixes.map((f) => f.title).join('; ')
                          : m.incident.successfulFixSummary || 'No successful fix recorded yet'}
                      </div>
                      <div className="text-xs text-[#EF4444]">
                        <span className="font-semibold">Failed: </span>
                        {m.failedFixes.length > 0
                          ? m.failedFixes.map((f) => f.title).join('; ')
                          : m.incident.failedFixSummary || 'None recorded'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
