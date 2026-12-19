import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Database,
  Plus,
  Repeat,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { detectRecurrenceClusters } from '../lib/similarity';
import type { FixRecord, IncidentRecord } from '../types/incident';
import { SeverityText, StatusText, formatRelativeDate } from './StatusIndicators';

interface DashboardViewProps {
  incidents: IncidentRecord[];
  fixes: FixRecord[];
  loading: boolean;
  onNavigateAnalyze: () => void;
  onNavigateRecurrence: () => void;
  onSelectIncident: (incident: IncidentRecord) => void;
  onLoadDemo: () => void;
  seedingDemo: boolean;
}

const SEVERITY_COLORS: Record<string, string> = {
  Critical: '#EF4444',
  High: '#F97316',
  Medium: '#3B82F6',
  Low: '#10B981',
};

const FIX_OUTCOME_COLORS: Record<string, string> = {
  Successful: '#10B981',
  Failed: '#EF4444',
  Partial: '#F97316',
  Untested: '#A88932',
};

export function DashboardView({
  incidents,
  fixes,
  loading,
  onNavigateAnalyze,
  onNavigateRecurrence,
  onSelectIncident,
  onLoadDemo,
  seedingDemo,
}: DashboardViewProps) {
  const stats = useMemo(() => {
    const total = incidents.length;
    const critical = incidents.filter((i) => i.severity === 'critical').length;
    const resolved = incidents.filter(
      (i) => i.status === 'resolved' || i.resolutionOutcome === 'resolved'
    ).length;
    const recurrenceClusters = detectRecurrenceClusters(incidents);
    const recurringCount = incidents.filter(
      (i) => i.status === 'recurring' || i.recurrenceCount > 1
    ).length;

    const successRate = total > 0 ? Math.round((resolved / total) * 100) : 0;

    const timedIncidents = incidents.filter((i) => i.resolutionMinutes > 0);
    const avgMinutes =
      timedIncidents.length > 0
        ? Math.round(
            timedIncidents.reduce((sum, i) => sum + i.resolutionMinutes, 0) / timedIncidents.length
          )
        : 0;

    return {
      total,
      critical,
      resolved,
      recurringCount,
      recurrenceClusters,
      successRate,
      avgMinutes,
    };
  }, [incidents]);

  const timelineData = useMemo(() => {
    const byDay = new Map<string, { date: string; count: number; critical: number; ts: number }>();
    const sorted = [...incidents].sort((a, b) => a.createdAtMs - b.createdAtMs);
    for (const inc of sorted) {
      const d = new Date(inc.createdAtMs);
      const key = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const existing = byDay.get(key) || { date: key, count: 0, critical: 0, ts: inc.createdAtMs };
      existing.count += 1;
      if (inc.severity === 'critical') existing.critical += 1;
      byDay.set(key, existing);
    }
    return Array.from(byDay.values());
  }, [incidents]);

  const severityData = useMemo(() => {
    const counts = { Critical: 0, High: 0, Medium: 0, Low: 0 };
    for (const inc of incidents) {
      if (inc.severity === 'critical') counts.Critical += 1;
      else if (inc.severity === 'high') counts.High += 1;
      else if (inc.severity === 'medium') counts.Medium += 1;
      else counts.Low += 1;
    }
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [incidents]);

  const fixOutcomeData = useMemo(() => {
    let successful = 0;
    let failed = 0;
    let partial = 0;
    let untested = 0;
    for (const f of fixes) {
      if (f.outcome === 'successful') successful += 1;
      else if (f.outcome === 'failed') failed += 1;
      else if (f.outcome === 'partially_successful') partial += 1;
      else untested += 1;
    }
    return [
      { name: 'Successful', value: successful },
      { name: 'Failed', value: failed },
      { name: 'Partial', value: partial },
      { name: 'Untested', value: untested },
    ];
  }, [fixes]);

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const inc of incidents) {
      const cat = inc.errorCategory || 'Uncategorized';
      map.set(cat, (map.get(cat) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [incidents]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-24 bg-[#222229] border border-[#39352A] rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 bg-[#222229] border border-[#39352A] rounded-xl" />
          <div className="h-72 bg-[#222229] border border-[#39352A] rounded-xl" />
        </div>
        <div className="h-64 bg-[#222229] border border-[#39352A] rounded-xl" />
      </div>
    );
  }

  if (incidents.length === 0) {
    return (
      <div className="luxury-card rounded-xl p-10 text-center max-w-2xl mx-auto mt-8">
        <div className="w-12 h-12 rounded-xl bg-[#17171D] border border-[#A88932]/60 flex items-center justify-center mx-auto mb-5">
          <Database className="w-6 h-6 text-[#D4AF37]" />
        </div>
        <h2 className="text-xl font-semibold font-display text-[#F5F1E8]">
          Your Incident Memory Is Ready
        </h2>
        <p className="text-sm text-[#A5A5AD] mt-2 max-w-lg mx-auto leading-relaxed">
          Analyze a real error log with Gemini AI or load realistic sample incidents to explore
          similar incident search, historical fix warnings, recurrence detection, and analytics.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
          <button
            type="button"
            onClick={onNavigateAnalyze}
            className="luxury-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-sm transition-all whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Analyze First Incident
          </button>
          <button
            type="button"
            onClick={onLoadDemo}
            disabled={seedingDemo}
            className="luxury-btn-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm transition-all whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <Database className="w-4 h-4 text-[#D4AF37]" />
            {seedingDemo ? 'Loading Demo Incidents...' : 'Load Demo Incidents'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard label="Total Incidents" value={String(stats.total)} subtext="Stored in memory" />
        <KpiCard
          label="Critical Severity"
          value={String(stats.critical)}
          subtext={stats.critical > 0 ? 'Requires priority triage' : 'No critical incidents'}
          tone={stats.critical > 0 ? 'critical' : 'neutral'}
        />
        <KpiCard
          label="Resolved"
          value={String(stats.resolved)}
          subtext="Verified outcomes"
          tone="success"
        />
        <KpiCard
          label="Recurring"
          value={String(stats.recurringCount)}
          subtext={`${stats.recurrenceClusters.length} pattern clusters`}
          tone={stats.recurringCount > 0 ? 'warning' : 'neutral'}
        />
        <KpiCard
          label="Resolution Rate"
          value={`${stats.successRate}%`}
          subtext="Resolved / total"
          tone="gold"
        />
        <KpiCard
          label="Avg Resolution Time"
          value={stats.avgMinutes > 0 ? `${stats.avgMinutes}m` : '—'}
          subtext={stats.avgMinutes > 0 ? 'Mean time to resolve' : 'Log times on resolve'}
        />
      </div>

      {/* Champagne Gold Statistical Recurrence Spotlight */}
      {stats.recurrenceClusters.length > 0 && (
        <div className="luxury-gold-banner rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#F1D78A] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#F5F1E8]">
                Recurring Pattern Detected: {stats.recurrenceClusters[0].label}
              </p>
              <p className="text-xs text-[#A5A5AD] mt-0.5 leading-relaxed">
                {stats.recurrenceClusters[0].warningMessage}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onNavigateRecurrence}
            className="luxury-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer"
          >
            Inspect {stats.recurrenceClusters.length} Recurring Pattern
            {stats.recurrenceClusters.length > 1 ? 's' : ''}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Charts Grid (2x2) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Incidents Over Time */}
        <section className="luxury-card rounded-xl p-5 hover:border-[#A88932]/65">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold font-display text-[#F5F1E8]">
                Incidents Over Time
              </h3>
              <p className="text-xs text-[#A5A5AD] mt-0.5">
                Daily incident volume and critical spikes
              </p>
            </div>
            <TrendingUp className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="luxuryGoldAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#D4AF37" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#D4AF37" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#39352A" strokeOpacity={0.85} vertical={false} />
                <XAxis dataKey="date" stroke="#A5A5AD" fontSize={11} tickLine={false} />
                <YAxis stroke="#A5A5AD" fontSize={11} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#17171D',
                    borderColor: '#A88932',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F5F1E8',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="count"
                  name="Total Incidents"
                  stroke="#F1D78A"
                  strokeWidth={2.2}
                  fillOpacity={1}
                  fill="url(#luxuryGoldAreaGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="critical"
                  name="Critical"
                  stroke="#EF4444"
                  strokeWidth={2}
                  fillOpacity={0}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 2. Incident Severity Distribution */}
        <section className="luxury-card rounded-xl p-5 hover:border-[#A88932]/65">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold font-display text-[#F5F1E8]">
                Severity Distribution
              </h3>
              <p className="text-xs text-[#A5A5AD] mt-0.5">
                Breakdown across stored operational incidents
              </p>
            </div>
            <ShieldAlert className="w-4 h-4 text-[#F97316]" />
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={severityData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#39352A" strokeOpacity={0.85} vertical={false} />
                <XAxis dataKey="name" stroke="#A5A5AD" fontSize={11} tickLine={false} />
                <YAxis stroke="#A5A5AD" fontSize={11} tickLine={false} allowDecimals={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(212, 175, 55, 0.08)' }}
                  contentStyle={{
                    backgroundColor: '#17171D',
                    borderColor: '#A88932',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F5F1E8',
                  }}
                />
                <Bar dataKey="value" name="Incidents" radius={[6, 6, 0, 0]} maxBarSize={48}>
                  {severityData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={SEVERITY_COLORS[entry.name] || '#D4AF37'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 3. Successful vs Unsuccessful Fixes */}
        <section className="luxury-card rounded-xl p-5 hover:border-[#A88932]/65">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold font-display text-[#F5F1E8]">
                Fix Outcome Telemetry
              </h3>
              <p className="text-xs text-[#A5A5AD] mt-0.5">
                Historical effectiveness across {fixes.length} recorded fix attempts
              </p>
            </div>
            <Clock className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={fixOutcomeData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#39352A" strokeOpacity={0.85} vertical={false} />
                <XAxis dataKey="name" stroke="#A5A5AD" fontSize={11} tickLine={false} />
                <YAxis stroke="#A5A5AD" fontSize={11} tickLine={false} allowDecimals={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(212, 175, 55, 0.08)' }}
                  contentStyle={{
                    backgroundColor: '#17171D',
                    borderColor: '#A88932',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F5F1E8',
                  }}
                />
                <Bar dataKey="value" name="Fix Attempts" radius={[6, 6, 0, 0]} maxBarSize={48}>
                  {fixOutcomeData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={FIX_OUTCOME_COLORS[entry.name] || '#A88932'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 4. Most Common Error Categories */}
        <section className="luxury-card rounded-xl p-5 hover:border-[#A88932]/65">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold font-display text-[#F5F1E8]">
                Most Common Error Categories
              </h3>
              <p className="text-xs text-[#A5A5AD] mt-0.5">
                Top failure classifications across incident memory
              </p>
            </div>
            <Repeat className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="luxuryGoldBarGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#A88932" />
                    <stop offset="55%" stopColor="#D4AF37" />
                    <stop offset="100%" stopColor="#F1D78A" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#39352A" strokeOpacity={0.85} horizontal={false} />
                <XAxis type="number" stroke="#A5A5AD" fontSize={11} tickLine={false} allowDecimals={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  stroke="#F5F1E8"
                  fontSize={11}
                  tickLine={false}
                  width={125}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(212, 175, 55, 0.08)' }}
                  contentStyle={{
                    backgroundColor: '#17171D',
                    borderColor: '#A88932',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F5F1E8',
                  }}
                />
                <Bar
                  dataKey="count"
                  name="Incidents"
                  fill="url(#luxuryGoldBarGrad)"
                  radius={[0, 6, 6, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Recent Incidents Table */}
      <section className="luxury-card rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#39352A] flex items-center justify-between gap-4 bg-[#17171D]/80">
          <div>
            <h3 className="text-sm font-semibold font-display text-[#F5F1E8]">Recent Incidents</h3>
            <p className="text-xs text-[#A5A5AD] mt-0.5">
              Click any incident to review AI analysis, fix outcomes, and historical context
            </p>
          </div>
          <span className="text-xs text-[#F1D78A] font-medium tabular-nums">
            Showing {Math.min(incidents.length, 8)} of {incidents.length}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#39352A] text-xs font-semibold text-[#A5A5AD] bg-[#17171D]/60">
                <th className="py-3 px-4 whitespace-nowrap">Incident ID</th>
                <th className="py-3 px-4">Error Title</th>
                <th className="py-3 px-4 whitespace-nowrap">Category</th>
                <th className="py-3 px-4 whitespace-nowrap">Severity</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4">Root Cause</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Created Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#39352A]/75 text-sm">
              {incidents.slice(0, 8).map((inc) => (
                <tr
                  key={inc.id}
                  onClick={() => onSelectIncident(inc)}
                  className="hover:bg-[#D4AF37]/8 transition-colors cursor-pointer"
                >
                  <td className="py-3 px-4 font-mono text-xs text-[#F1D78A] font-semibold whitespace-nowrap tabular-nums">
                    {inc.incidentCode}
                  </td>
                  <td className="py-3 px-4 max-w-xs">
                    <div className="font-medium text-[#F5F1E8] truncate">{inc.title}</div>
                    <div className="text-xs text-[#A5A5AD] mt-0.5 truncate">
                      {inc.techStack}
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
                  <td className="py-3 px-4 max-w-xs">
                    <p className="text-xs text-[#A5A5AD] truncate">
                      {inc.finalRootCause || inc.probableRootCause}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#A5A5AD] whitespace-nowrap text-right tabular-nums">
                    {formatRelativeDate(inc.createdAtMs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function KpiCard({
  label,
  value,
  subtext,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  subtext: string;
  tone?: 'neutral' | 'critical' | 'success' | 'warning' | 'gold';
}) {
  const valueToneMap = {
    neutral: 'text-[#F5F1E8]',
    critical: 'text-[#EF4444]',
    success: 'text-[#10B981]',
    warning: 'text-[#F97316]',
    gold: 'text-[#F1D78A]',
  };

  return (
    <div className="luxury-card rounded-xl p-4 hover:border-[#A88932]/75">
      <p className="text-xs font-medium text-[#A5A5AD] truncate">{label}</p>
      <p className={`text-2xl font-bold font-display mt-1.5 tabular-nums ${valueToneMap[tone]}`}>
        {value}
      </p>
      <p className="text-xs text-[#A5A5AD]/85 mt-1 truncate">{subtext}</p>
    </div>
  );
}
