import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  History,
  MessageSquare,
  Plus,
  ShieldAlert,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  addCustomFixRecord,
  deleteIncidentAndRelated,
  resolveIncidentInMemory,
  updateFixOutcomeAndSyncIncident,
  updateIncidentStatus,
} from '../lib/incidentStore';
import { attachHistoricalFixWarnings, findSimilarIncidents } from '../lib/similarity';
import { LIMITS } from '../lib/validation';
import type {
  FixOutcome,
  FixRecord,
  IncidentRecord,
  IncidentStatus,
  ResolutionOutcome,
} from '../types/incident';
import { IncidentChatPanel } from './IncidentChatPanel';
import {
  FixOutcomeText,
  ResolutionOutcomeText,
  SeverityText,
  StatusText,
  formatDateTime,
  formatRelativeDate,
} from './StatusIndicators';

interface IncidentDetailPanelProps {
  uid: string;
  incident: IncidentRecord;
  allIncidents: IncidentRecord[];
  allFixes: FixRecord[];
  onBack: () => void;
  onSelectIncident: (incident: IncidentRecord) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message?: string) => void;
}

export function IncidentDetailPanel({
  uid,
  incident,
  allIncidents,
  allFixes,
  onBack,
  onSelectIncident,
  onNotify,
}: IncidentDetailPanelProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'fixes' | 'similar' | 'chat'>('overview');

  const [finalRootCause, setFinalRootCause] = useState(
    incident.finalRootCause || incident.probableRootCause
  );
  const [resolutionOutcome, setResolutionOutcome] = useState<ResolutionOutcome>(
    incident.resolutionOutcome
  );
  const [resolutionNotes, setResolutionNotes] = useState(incident.resolutionNotes);
  const [resolutionMinutes, setResolutionMinutes] = useState<number>(
    incident.resolutionMinutes || 30
  );
  const [savingResolution, setSavingResolution] = useState(false);

  const [showAddFix, setShowAddFix] = useState(false);
  const [customFixTitle, setCustomFixTitle] = useState('');
  const [customFixDesc, setCustomFixDesc] = useState('');
  const [customFixCmd, setCustomFixCmd] = useState('');
  const [customFixOutcome, setCustomFixOutcome] = useState<FixOutcome>('successful');
  const [customFixNotes, setCustomFixNotes] = useState('');
  const [savingCustomFix, setSavingCustomFix] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setFinalRootCause(incident.finalRootCause || incident.probableRootCause);
    setResolutionOutcome(incident.resolutionOutcome);
    setResolutionNotes(incident.resolutionNotes);
    setResolutionMinutes(incident.resolutionMinutes || 30);
    setConfirmDelete(false);
  }, [incident.id]);

  const incidentFixes = useMemo(
    () => allFixes.filter((f) => f.incidentId === incident.id),
    [allFixes, incident.id]
  );

  const similarMatches = useMemo(
    () =>
      findSimilarIncidents(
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
      ),
    [incident, allIncidents, allFixes]
  );

  const dynamicWarningsByFixId = useMemo(() => {
    const map = new Map<string, string>();
    const evaluated = attachHistoricalFixWarnings(
      incidentFixes.map((f) => ({
        title: f.title,
        description: f.description,
        commandOrCode: f.commandOrCode,
        historicalWarning: f.historicalWarning,
      })),
      similarMatches
    );
    incidentFixes.forEach((f, idx) => {
      const warning = evaluated[idx]?.historicalWarning || f.historicalWarning;
      if (warning) map.set(f.id, warning);
    });
    return map;
  }, [incidentFixes, similarMatches]);

  async function handleStatusChange(nextStatus: IncidentStatus) {
    try {
      await updateIncidentStatus(incident.id, nextStatus);
      onNotify('success', 'Status Updated', `${incident.incidentCode} marked as ${nextStatus}.`);
    } catch (err) {
      onNotify(
        'error',
        'Status Update Failed',
        err instanceof Error ? err.message : 'Unable to update status.'
      );
    }
  }

  async function handleSaveResolution() {
    setSavingResolution(true);
    try {
      await resolveIncidentInMemory({
        incident,
        finalRootCause,
        resolutionOutcome,
        resolutionNotes,
        resolutionMinutes,
      });
      onNotify(
        'success',
        'Incident Memory Updated',
        `Saved final root cause and ${resolutionOutcome.replace('_', ' ')} outcome for future retrieval.`
      );
    } catch (err) {
      onNotify(
        'error',
        'Failed to Save Resolution',
        err instanceof Error ? err.message : 'Unable to save resolution.'
      );
    } finally {
      setSavingResolution(false);
    }
  }

  async function handleAddCustomFix() {
    if (customFixTitle.trim().length < 2) return;
    setSavingCustomFix(true);
    try {
      await addCustomFixRecord({
        uid,
        incidentId: incident.id,
        title: customFixTitle,
        description: customFixDesc || customFixTitle,
        commandOrCode: customFixCmd,
        outcome: customFixOutcome,
        notes: customFixNotes,
        incidentFixes,
      });
      setCustomFixTitle('');
      setCustomFixDesc('');
      setCustomFixCmd('');
      setCustomFixNotes('');
      setShowAddFix(false);
      onNotify('success', 'Fix Recorded', 'Developer fix attempt added to incident memory.');
    } catch (err) {
      onNotify(
        'error',
        'Failed to Record Fix',
        err instanceof Error ? err.message : 'Unable to save fix.'
      );
    } finally {
      setSavingCustomFix(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteIncidentAndRelated(uid, incident.id);
      onNotify('info', 'Incident Deleted', `${incident.incidentCode} removed from memory.`);
      onBack();
    } catch (err) {
      onNotify(
        'error',
        'Delete Failed',
        err instanceof Error ? err.message : 'Unable to delete incident.'
      );
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="luxury-card rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4AF37] hover:text-[#F1D78A] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to List
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="detail-status" className="text-xs font-medium text-[#A5A5AD]">
              Status
            </label>
            <select
              id="detail-status"
              value={incident.status}
              disabled={incident.status === 'archived'}
              onChange={(e) => void handleStatusChange(e.target.value as IncidentStatus)}
              className="rounded-lg bg-[#17171D] border border-[#39352A] focus:border-[#D4AF37] px-3 py-1.5 text-xs text-[#F5F1E8] font-medium disabled:opacity-60"
            >
              <option value="open">Open</option>
              <option value="investigating">Investigating</option>
              <option value="resolved">Resolved</option>
              <option value="recurring">Recurring</option>
              <option value="archived">Archived (Lock)</option>
            </select>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#39352A] hover:border-[#EF4444]/60 hover:bg-[#EF4444]/10 text-xs font-medium text-[#A5A5AD] hover:text-[#EF4444] transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDelete()}
                  className="px-3 py-1.5 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-xs font-semibold text-white cursor-pointer"
                >
                  {deleting ? 'Deleting...' : 'Confirm Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="luxury-btn-secondary px-2.5 py-1.5 rounded-lg text-xs cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#A5A5AD]">
            <span className="font-mono font-semibold text-[#F1D78A]">{incident.incidentCode}</span>
            <span>·</span>
            <span>{incident.errorCategory}</span>
            <span>·</span>
            <span>{incident.techStack}</span>
            <span>·</span>
            <span>{incident.environment}</span>
            {incident.isDemo && (
              <>
                <span>·</span>
                <span className="text-[#D4AF37] font-semibold">Demo Data</span>
              </>
            )}
          </div>

          <h2 className="text-xl font-bold font-display text-[#F5F1E8]">{incident.title}</h2>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <SeverityText severity={incident.severity} />
            <StatusText status={incident.status} />
            <span className="text-xs text-[#A5A5AD] tabular-nums">
              Recurrence count: <strong className="text-[#F5F1E8]">{incident.recurrenceCount}</strong>
            </span>
            <span className="text-xs text-[#A5A5AD] tabular-nums">
              Created {formatDateTime(incident.createdAtMs)}
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 bg-[#17171D] border border-[#39352A] rounded-lg w-fit overflow-x-auto max-w-full">
          {[
            { id: 'overview', label: 'Diagnosis & Resolution' },
            { id: 'fixes', label: `Fix Tracking (${incidentFixes.length})` },
            { id: 'similar', label: `Similar Memory (${similarMatches.length})` },
            { id: 'chat', label: 'AI Incident Chat' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-gradient-to-br from-[#F1D78A] to-[#D4AF37] text-[#0C0C0F] font-semibold shadow-sm'
                  : 'text-[#A5A5AD] hover:text-[#F5F1E8] hover:bg-[#222229]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab 1: Overview & Resolution Feedback */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            {/* AI Analysis Summary */}
            <section className="luxury-card rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider">
                  AI Error Summary
                </h3>
                <p className="text-sm text-[#F5F1E8] mt-1.5 leading-relaxed">{incident.aiSummary}</p>
              </div>

              <div className="pt-3 border-t border-[#39352A]">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider">
                    Probable Root Cause (AI Hypothesis)
                  </h3>
                  <span className="text-xs font-semibold text-[#F1D78A] capitalize">
                    Confidence: {incident.rootCauseConfidence}
                  </span>
                </div>
                <p className="text-sm text-[#F5F1E8] mt-1.5 leading-relaxed">
                  {incident.probableRootCause}
                </p>
              </div>

              <div className="pt-3 border-t border-[#39352A]">
                <h3 className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider">
                  Technical Explanation
                </h3>
                <p className="text-sm text-[#A5A5AD] mt-1.5 leading-relaxed whitespace-pre-line">
                  {incident.technicalExplanation}
                </p>
              </div>

              {incident.troubleshootingSteps.length > 0 && (
                <div className="pt-3 border-t border-[#39352A]">
                  <h3 className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider mb-2">
                    Troubleshooting Steps
                  </h3>
                  <ol className="list-decimal list-inside space-y-1 text-xs text-[#F5F1E8]">
                    {incident.troubleshootingSteps.map((s, i) => (
                      <li key={i} className="leading-relaxed">
                        {s}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {incident.preventionRecommendations.length > 0 && (
                <div className="pt-3 border-t border-[#39352A]">
                  <h3 className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider mb-2">
                    Prevention Recommendations
                  </h3>
                  <ul className="list-disc list-inside space-y-1 text-xs text-[#F5F1E8]">
                    {incident.preventionRecommendations.map((p, i) => (
                      <li key={i} className="leading-relaxed">
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* Raw Error Log */}
            <section className="luxury-card rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold font-display text-[#F5F1E8]">
                  Original Error Log
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(incident.errorLog);
                    onNotify('info', 'Copied', 'Error log copied to clipboard.');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4AF37] hover:text-[#F1D78A] cursor-pointer transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Log
                </button>
              </div>
              <pre className="luxury-code p-3.5 rounded-lg text-xs font-mono overflow-x-auto max-h-80 leading-relaxed">
                {incident.errorLog}
              </pre>
            </section>
          </div>

          {/* Right Column: Continuous Learning Resolution Form */}
          <div className="lg:col-span-5 space-y-6">
            <section className="luxury-card rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold font-display text-[#F5F1E8]">
                  Continuous Learning &amp; Resolution
                </h3>
                <p className="text-xs text-[#A5A5AD] mt-1 leading-relaxed">
                  Saving the developer-confirmed root cause and resolution outcome updates persistent
                  Firestore memory so future incidents receive verified recommendations.
                </p>
              </div>

              <div>
                <label htmlFor="res-root-cause" className="block text-xs font-semibold text-[#F5F1E8] mb-1.5">
                  Confirmed Final Root Cause
                </label>
                <textarea
                  id="res-root-cause"
                  rows={3}
                  maxLength={LIMITS.finalRootCauseMax}
                  value={finalRootCause}
                  onChange={(e) => setFinalRootCause(e.target.value)}
                  placeholder="Confirm what actually caused this incident..."
                  className="w-full rounded-lg bg-[#17171D] border border-[#39352A] focus:border-[#D4AF37] focus:outline-none px-3 py-2 text-xs text-[#F5F1E8] leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="res-outcome" className="block text-xs font-semibold text-[#F5F1E8] mb-1.5">
                    Resolution Outcome
                  </label>
                  <select
                    id="res-outcome"
                    value={resolutionOutcome}
                    onChange={(e) => setResolutionOutcome(e.target.value as ResolutionOutcome)}
                    className="w-full rounded-lg bg-[#17171D] border border-[#39352A] focus:border-[#D4AF37] px-3 py-2 text-xs text-[#F5F1E8]"
                  >
                    <option value="pending">Pending</option>
                    <option value="resolved">Resolved</option>
                    <option value="partially_resolved">Partially Resolved</option>
                    <option value="unresolved">Unresolved</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="res-minutes" className="block text-xs font-semibold text-[#F5F1E8] mb-1.5">
                    Resolution Time (mins)
                  </label>
                  <input
                    id="res-minutes"
                    type="number"
                    min={0}
                    max={100000}
                    value={resolutionMinutes}
                    onChange={(e) => setResolutionMinutes(Number(e.target.value))}
                    className="w-full rounded-lg bg-[#17171D] border border-[#39352A] focus:border-[#D4AF37] px-3 py-2 text-xs text-[#F5F1E8] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="res-notes" className="block text-xs font-semibold text-[#F5F1E8] mb-1.5">
                  Resolution Summary &amp; Lessons Learned
                </label>
                <textarea
                  id="res-notes"
                  rows={3}
                  maxLength={LIMITS.resolutionNotesMax}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Document what verified the fix and any follow-up actions..."
                  className="w-full rounded-lg bg-[#17171D] border border-[#39352A] focus:border-[#D4AF37] focus:outline-none px-3 py-2 text-xs text-[#F5F1E8] leading-relaxed"
                />
              </div>

              <button
                type="button"
                disabled={savingResolution || incident.status === 'archived'}
                onClick={() => void handleSaveResolution()}
                className="luxury-btn-primary w-full py-2.5 px-4 rounded-lg disabled:opacity-50 font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {savingResolution ? 'Updating Incident Memory...' : 'Save Resolution to Memory'}
              </button>
            </section>

            {/* Quick AI Chat Shortcut */}
            <section className="luxury-panel rounded-xl p-5 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold font-display text-[#F5F1E8]">
                  Need Debugging Help?
                </h3>
                <p className="text-xs text-[#A5A5AD] mt-0.5">
                  Ask Gemini questions grounded in this log and historical memory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('chat')}
                className="luxury-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold text-xs whitespace-nowrap cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Open Chat
              </button>
            </section>
          </div>
        </div>
      )}

      {/* Tab 2: Successful & Failed Fix Tracking */}
      {activeTab === 'fixes' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold font-display text-[#F5F1E8]">
                Fix Outcome Tracking
              </h3>
              <p className="text-xs text-[#A5A5AD] mt-0.5">
                Mark whether each solution worked or failed. Failed fixes trigger warnings on future similar incidents.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddFix((prev) => !prev)}
              className="luxury-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold text-xs whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Log Custom Fix Attempt
            </button>
          </div>

          {showAddFix && (
            <div className="luxury-panel rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-semibold text-[#F5F1E8]">Record Developer Fix Attempt</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  maxLength={LIMITS.fixTitleMax}
                  value={customFixTitle}
                  onChange={(e) => setCustomFixTitle(e.target.value)}
                  placeholder="Fix title (e.g., Added connection pool leak threshold)"
                  className="rounded-lg bg-[#0C0C0F] border border-[#39352A] focus:border-[#D4AF37] px-3 py-2 text-xs text-[#F5F1E8]"
                />
                <select
                  value={customFixOutcome}
                  onChange={(e) => setCustomFixOutcome(e.target.value as FixOutcome)}
                  className="rounded-lg bg-[#0C0C0F] border border-[#39352A] focus:border-[#D4AF37] px-3 py-2 text-xs text-[#F5F1E8]"
                >
                  <option value="successful">Successful</option>
                  <option value="failed">Failed</option>
                  <option value="partially_successful">Partially Successful</option>
                  <option value="not_tested">Not Tested</option>
                </select>
              </div>
              <textarea
                rows={2}
                maxLength={LIMITS.fixDescriptionMax}
                value={customFixDesc}
                onChange={(e) => setCustomFixDesc(e.target.value)}
                placeholder="What change was applied?"
                className="w-full rounded-lg bg-[#0C0C0F] border border-[#39352A] focus:border-[#D4AF37] px-3 py-2 text-xs text-[#F5F1E8]"
              />
              <input
                type="text"
                maxLength={LIMITS.fixCommandMax}
                value={customFixCmd}
                onChange={(e) => setCustomFixCmd(e.target.value)}
                placeholder="Command or code snippet (optional)"
                className="w-full rounded-lg bg-[#0C0C0F] border border-[#39352A] focus:border-[#D4AF37] px-3 py-2 text-xs font-mono text-[#F5F1E8]"
              />
              <input
                type="text"
                maxLength={LIMITS.fixNotesMax}
                value={customFixNotes}
                onChange={(e) => setCustomFixNotes(e.target.value)}
                placeholder="Outcome notes (why it worked or failed)"
                className="w-full rounded-lg bg-[#0C0C0F] border border-[#39352A] focus:border-[#D4AF37] px-3 py-2 text-xs text-[#F5F1E8]"
              />
              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowAddFix(false)}
                  className="luxury-btn-secondary px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingCustomFix || customFixTitle.trim().length < 2}
                  onClick={() => void handleAddCustomFix()}
                  className="luxury-btn-primary px-4 py-1.5 rounded-lg font-semibold text-xs cursor-pointer disabled:opacity-50"
                >
                  {savingCustomFix ? 'Saving...' : 'Save Fix Attempt'}
                </button>
              </div>
            </div>
          )}

          {incidentFixes.length === 0 ? (
            <div className="luxury-card rounded-xl p-8 text-center text-xs text-[#A5A5AD]">
              No fix records logged for this incident yet.
            </div>
          ) : (
            <div className="space-y-4">
              {incidentFixes.map((fix) => (
                <FixOutcomeCard
                  key={fix.id}
                  fix={fix}
                  warning={dynamicWarningsByFixId.get(fix.id) || fix.historicalWarning}
                  allIncidentFixes={incidentFixes}
                  onNotify={onNotify}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Similar Historical Incidents */}
      {activeTab === 'similar' && (
        <div className="luxury-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold font-display text-[#F5F1E8]">
                Similar Historical Incidents
              </h3>
              <p className="text-xs text-[#A5A5AD] mt-0.5">
                Ranked using normalized log signature, category, tech stack, and keyword overlap
              </p>
            </div>
            <History className="w-4 h-4 text-[#D4AF37]" />
          </div>

          {similarMatches.length === 0 ? (
            <p className="text-xs text-[#A5A5AD] py-4">
              No similar historical incidents found in your database yet.
            </p>
          ) : (
            <div className="space-y-3">
              {similarMatches.map((m) => (
                <div
                  key={m.incident.id}
                  className="p-4 rounded-lg bg-[#17171D] border border-[#39352A] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onSelectIncident(m.incident)}
                        className="font-mono font-semibold text-[#F1D78A] hover:underline cursor-pointer"
                      >
                        {m.incident.incidentCode}
                      </button>
                      <span className="text-[#39352A]">·</span>
                      <span className="font-semibold text-[#F5F1E8]">{m.incident.title}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs tabular-nums">
                      <span className="font-mono font-semibold text-[#D4AF37]">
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
                    <strong className="text-[#F5F1E8]">Previous Root Cause:</strong>{' '}
                    {m.incident.finalRootCause || m.incident.probableRootCause}
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="text-[#10B981]">
                      <span className="font-semibold">Successful Solution: </span>
                      {m.successfulFixes.length > 0
                        ? m.successfulFixes.map((f) => f.title).join('; ')
                        : m.incident.successfulFixSummary || 'None recorded'}
                    </div>
                    <div className="text-[#EF4444]">
                      <span className="font-semibold">Failed Solution: </span>
                      {m.failedFixes.length > 0
                        ? m.failedFixes.map((f) => f.title).join('; ')
                        : m.incident.failedFixSummary || 'None recorded'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Embedded AI Incident Chat */}
      {activeTab === 'chat' && (
        <IncidentChatPanel
          uid={uid}
          incident={incident}
          allIncidents={allIncidents}
          allFixes={allFixes}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

function FixOutcomeCard({
  fix,
  warning,
  allIncidentFixes,
  onNotify,
}: {
  fix: FixRecord;
  warning: string;
  allIncidentFixes: FixRecord[];
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message?: string) => void;
}) {
  const [outcome, setOutcome] = useState<FixOutcome>(fix.outcome);
  const [notes, setNotes] = useState(fix.notes);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setOutcome(fix.outcome);
    setNotes(fix.notes);
  }, [fix.id, fix.outcome, fix.notes]);

  async function handleSave() {
    setSaving(true);
    try {
      await updateFixOutcomeAndSyncIncident({
        fix,
        outcome,
        notes,
        incidentFixes: allIncidentFixes,
      });
      onNotify('success', 'Fix Outcome Saved', `${fix.title} marked as ${outcome.replace('_', ' ')}.`);
    } catch (err) {
      onNotify(
        'error',
        'Save Failed',
        err instanceof Error ? err.message : 'Unable to update fix.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className={`luxury-card ${
        warning ? 'border-[#D4AF37]/60' : ''
      } rounded-xl p-5 space-y-3`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <h4 className="text-sm font-semibold text-[#F5F1E8]">{fix.title}</h4>
          </div>
          <p className="text-xs text-[#A5A5AD]">
            {fix.isAiRecommended ? 'AI Recommended Solution' : 'Developer Logged Fix'} · Updated{' '}
            {formatRelativeDate(fix.updatedAtMs)}
          </p>
        </div>
        <FixOutcomeText outcome={fix.outcome} />
      </div>

      {warning && (
        <div className="luxury-gold-banner p-3 rounded-lg text-xs text-[#F5F1E8] flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
          <span>{warning}</span>
        </div>
      )}

      <p className="text-xs text-[#A5A5AD] leading-relaxed">{fix.description}</p>

      {fix.commandOrCode && (
        <pre className="luxury-code p-3 rounded-lg text-xs font-mono overflow-x-auto">
          {fix.commandOrCode}
        </pre>
      )}

      <div className="pt-2 border-t border-[#39352A] grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-4 flex flex-wrap gap-1.5">
          {(
            [
              { id: 'successful', label: 'Successful' },
              { id: 'failed', label: 'Failed' },
              { id: 'partially_successful', label: 'Partial' },
              { id: 'not_tested', label: 'Untested' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setOutcome(opt.id)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                outcome === opt.id
                  ? opt.id === 'successful'
                    ? 'bg-[#10B981] text-[#0C0C0F] font-semibold'
                    : opt.id === 'failed'
                    ? 'bg-[#EF4444] text-white font-semibold'
                    : opt.id === 'partially_successful'
                    ? 'bg-[#F97316] text-[#0C0C0F] font-semibold'
                    : 'bg-gradient-to-br from-[#F1D78A] to-[#D4AF37] text-[#0C0C0F] font-semibold'
                  : 'bg-[#17171D] border border-[#39352A] text-[#A5A5AD] hover:text-[#F5F1E8] hover:border-[#A88932]/60'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="md:col-span-6">
          <input
            type="text"
            maxLength={LIMITS.fixNotesMax}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add developer notes on why this worked or failed..."
            className="w-full rounded-lg bg-[#17171D] border border-[#39352A] focus:border-[#D4AF37] focus:outline-none px-3 py-1.5 text-xs text-[#F5F1E8]"
          />
        </div>

        <div className="md:col-span-2 flex justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="luxury-btn-primary w-full md:w-auto px-3.5 py-1.5 rounded-lg font-semibold text-xs whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Fix'}
          </button>
        </div>
      </div>
    </div>
  );
}
