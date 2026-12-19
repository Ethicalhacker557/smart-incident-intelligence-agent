import { useMemo, useState } from 'react';
import { ArrowUpDown, MessageSquare, Search } from 'lucide-react';
import type { IncidentRecord, IncidentStatus, SeverityLevel } from '../types/incident';
import {
  ResolutionOutcomeText,
  SeverityText,
  StatusText,
  formatRelativeDate,
} from './StatusIndicators';

interface IncidentHistoryViewProps {
  incidents: IncidentRecord[];
  onSelectIncident: (incident: IncidentRecord) => void;
  onOpenChat: (incidentId: string) => void;
}

const SEVERITY_WEIGHT: Record<SeverityLevel, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export function IncidentHistoryView({
  incidents,
  onSelectIncident,
  onOpenChat,
}: IncidentHistoryViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | SeverityLevel>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | IncidentStatus>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'severity' | 'recurrence'>('newest');

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const inc of incidents) {
      if (inc.errorCategory) set.add(inc.errorCategory);
    }
    return Array.from(set).sort();
  }, [incidents]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = incidents.filter((inc) => {
      if (severityFilter !== 'all' && inc.severity !== severityFilter) return false;
      if (categoryFilter !== 'all' && inc.errorCategory !== categoryFilter) return false;
      if (statusFilter !== 'all' && inc.status !== statusFilter) return false;
      if (q) {
        const haystack = [
          inc.incidentCode,
          inc.title,
          inc.techStack,
          inc.errorCategory,
          inc.probableRootCause,
          inc.finalRootCause,
          inc.errorLog.slice(0, 1500),
          inc.keywords.join(' '),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return a.createdAtMs - b.createdAtMs;
      if (sortBy === 'severity') return SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity];
      if (sortBy === 'recurrence') return b.recurrenceCount - a.recurrenceCount;
      return b.createdAtMs - a.createdAtMs;
    });
  }, [incidents, searchTerm, severityFilter, categoryFilter, statusFilter, sortBy]);

  return (
    <div className="space-y-5">
      {/* Filter Controls */}
      <div className="luxury-card rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-4 relative">
          <Search className="w-4 h-4 text-[#D4AF37] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search ID, title, log, root cause, keyword..."
            className="w-full rounded-lg bg-[#17171D] border border-[#39352A] focus:border-[#D4AF37] focus:outline-none pl-9 pr-3 py-2 text-xs text-[#F5F1E8] placeholder:text-[#A5A5AD]/55 transition-colors"
          />
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'all' | SeverityLevel)}
            className="w-full rounded-lg bg-[#17171D] border border-[#39352A] focus:border-[#D4AF37] px-3 py-2 text-xs text-[#F5F1E8]"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full rounded-lg bg-[#17171D] border border-[#39352A] focus:border-[#D4AF37] px-3 py-2 text-xs text-[#F5F1E8]"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | IncidentStatus)}
            className="w-full rounded-lg bg-[#17171D] border border-[#39352A] focus:border-[#D4AF37] px-3 py-2 text-xs text-[#F5F1E8]"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="investigating">Investigating</option>
            <option value="resolved">Resolved</option>
            <option value="recurring">Recurring</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-1.5">
          <ArrowUpDown className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
          <select
            aria-label="Sort incidents"
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'newest' | 'oldest' | 'severity' | 'recurrence')
            }
            className="w-full rounded-lg bg-[#17171D] border border-[#39352A] focus:border-[#D4AF37] px-2.5 py-2 text-xs text-[#F5F1E8]"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="severity">Highest Severity</option>
            <option value="recurrence">Most Recurring</option>
          </select>
        </div>
      </div>

      {/* Results Table */}
      <div className="luxury-card rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#39352A] flex items-center justify-between text-xs text-[#A5A5AD] bg-[#17171D]/80">
          <span className="tabular-nums">
            Showing <strong className="text-[#F1D78A]">{filtered.length}</strong> of{' '}
            {incidents.length} stored incidents
          </span>
          {(searchTerm || severityFilter !== 'all' || categoryFilter !== 'all' || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSeverityFilter('all');
                setCategoryFilter('all');
                setStatusFilter('all');
              }}
              className="text-[#D4AF37] hover:text-[#F1D78A] font-semibold underline underline-offset-4 cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#A5A5AD]">
            No incidents match your current search or filter criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#39352A] text-xs font-semibold text-[#A5A5AD] bg-[#17171D]/60">
                  <th className="py-3 px-4 whitespace-nowrap">Incident ID</th>
                  <th className="py-3 px-4">Title &amp; Stack</th>
                  <th className="py-3 px-4 whitespace-nowrap">Category</th>
                  <th className="py-3 px-4 whitespace-nowrap">Severity</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 whitespace-nowrap">Outcome</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Recurrence</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Date</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#39352A]/75 text-sm">
                {filtered.map((inc) => (
                  <tr
                    key={inc.id}
                    onClick={() => onSelectIncident(inc)}
                    className="hover:bg-[#D4AF37]/8 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono text-xs text-[#F1D78A] font-semibold whitespace-nowrap tabular-nums">
                      {inc.incidentCode}
                    </td>
                    <td className="py-3 px-4 max-w-sm">
                      <div className="font-medium text-[#F5F1E8] truncate">{inc.title}</div>
                      <div className="text-xs text-[#A5A5AD] mt-0.5 truncate">
                        {inc.techStack} · {inc.environment}
                        {inc.isDemo ? ' · Demo Data' : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#F5F1E8] whitespace-nowrap">
                      {inc.errorCategory}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <SeverityText severity={inc.severity} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusText status={inc.status} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <ResolutionOutcomeText outcome={inc.resolutionOutcome} />
                    </td>
                    <td className="py-3 px-4 text-xs text-right tabular-nums whitespace-nowrap">
                      <span
                        className={
                          inc.recurrenceCount > 1 ? 'text-[#F97316] font-semibold' : 'text-[#A5A5AD]'
                        }
                      >
                        {inc.recurrenceCount}x
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#A5A5AD] text-right whitespace-nowrap tabular-nums">
                      {formatRelativeDate(inc.createdAtMs)}
                    </td>
                    <td
                      className="py-3 px-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenChat(inc.id)}
                        title="Ask AI Assistant"
                        className="luxury-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium cursor-pointer"
                      >
                        <MessageSquare className="w-3 h-3 text-[#D4AF37]" />
                        Ask AI
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
