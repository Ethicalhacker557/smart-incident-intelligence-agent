import { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Info, Repeat, XCircle } from 'lucide-react';
import { detectRecurrenceClusters } from '../lib/similarity';
import type { FixRecord, IncidentRecord } from '../types/incident';
import { SeverityText, StatusText, formatRelativeDate } from './StatusIndicators';

interface RecurrenceViewProps {
  incidents: IncidentRecord[];
  fixes: FixRecord[];
  onSelectIncident: (incident: IncidentRecord) => void;
}

export function RecurrenceView({ incidents, fixes, onSelectIncident }: RecurrenceViewProps) {
  const clusters = useMemo(() => detectRecurrenceClusters(incidents), [incidents]);

  const fixesByIncident = useMemo(() => {
    const map = new Map<string, FixRecord[]>();
    for (const f of fixes) {
      const list = map.get(f.incidentId) || [];
      list.push(f);
      map.set(f.incidentId, list);
    }
    return map;
  }, [fixes]);

  return (
    <div className="space-y-6">
      {/* Statistical Transparency Banner */}
      <div className="luxury-gold-banner rounded-xl p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#F1D78A] shrink-0 mt-0.5" />
        <p className="text-xs text-[#F5F1E8] leading-relaxed">
          <strong className="text-[#F1D78A]">How Recurrence Detection Works:</strong> Patterns are clustered using normalized
          error signatures, matching error categories, and historical timestamps. Recurrence risk
          indicators represent <strong className="text-[#F1D78A]">statistical frequency warnings</strong> based on past
          incidents rather than guaranteed predictions.
        </p>
      </div>

      {clusters.length === 0 ? (
        <div className="luxury-card rounded-xl p-10 text-center space-y-2">
          <Repeat className="w-7 h-7 text-[#D4AF37] mx-auto" />
          <h3 className="text-sm font-semibold font-display text-[#F5F1E8]">
            No Recurring Incident Clusters Detected Yet
          </h3>
          <p className="text-xs text-[#A5A5AD] max-w-md mx-auto">
            When two or more stored incidents share a normalized error signature or repeat over time,
            they will be grouped here with historical fix evidence.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {clusters.map((cluster) => {
            const clusterFixes = cluster.incidents.flatMap(
              (inc) => fixesByIncident.get(inc.id) || []
            );
            const workedFixes = clusterFixes.filter((f) => f.outcome === 'successful');
            const failedFixes = clusterFixes.filter((f) => f.outcome === 'failed');

            return (
              <section key={cluster.signatureKey} className="luxury-card rounded-xl p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#39352A] pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <AlertTriangle
                        className={`w-4 h-4 ${
                          cluster.statisticalRisk === 'elevated'
                            ? 'text-[#EF4444]'
                            : 'text-[#F97316]'
                        }`}
                      />
                      <span
                        className={`font-semibold uppercase tracking-wider ${
                          cluster.statisticalRisk === 'elevated'
                            ? 'text-[#EF4444]'
                            : 'text-[#F97316]'
                        }`}
                      >
                        {cluster.statisticalRisk} statistical recurrence risk
                      </span>
                      <span className="text-[#39352A]">·</span>
                      <span className="text-[#F1D78A] font-medium">{cluster.category}</span>
                      <span className="text-[#39352A]">·</span>
                      <span className="text-[#A5A5AD]">{cluster.techStack}</span>
                    </div>
                    <h3 className="text-base font-semibold font-display text-[#F5F1E8]">
                      {cluster.label}
                    </h3>
                  </div>

                  <div className="flex items-center gap-5 text-xs tabular-nums shrink-0">
                    <div>
                      <span className="text-[#A5A5AD] block">Occurrences</span>
                      <strong className="text-base font-display text-[#EF4444]">
                        {cluster.count}x
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#A5A5AD] block">Mean Interval</span>
                      <strong className="text-sm text-[#F5F1E8]">
                        {cluster.avgIntervalHours !== null ? `${cluster.avgIntervalHours}h` : '—'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#A5A5AD] block">Latest Seen</span>
                      <strong className="text-sm text-[#F5F1E8]">
                        {formatRelativeDate(cluster.latestAtMs)}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Historical Evidence Summary */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="luxury-panel p-3.5 rounded-lg space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#10B981]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Fixes That Worked in This Pattern ({workedFixes.length})
                    </div>
                    {workedFixes.length === 0 ? (
                      <p className="text-xs text-[#A5A5AD]">No verified fix recorded yet.</p>
                    ) : (
                      <ul className="space-y-1 text-xs text-[#F5F1E8]">
                        {workedFixes.slice(0, 3).map((f) => (
                          <li key={f.id}>
                            • {f.title}
                            {f.notes ? ` — ${f.notes}` : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="luxury-panel p-3.5 rounded-lg space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#EF4444]">
                      <XCircle className="w-3.5 h-3.5" />
                      Fixes That Failed in This Pattern ({failedFixes.length})
                    </div>
                    {failedFixes.length === 0 ? (
                      <p className="text-xs text-[#A5A5AD]">No failed fixes recorded.</p>
                    ) : (
                      <ul className="space-y-1 text-xs text-[#F5F1E8]">
                        {failedFixes.slice(0, 3).map((f) => (
                          <li key={f.id}>
                            • {f.title}
                            {f.notes ? ` — ${f.notes}` : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Related Incidents */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#D4AF37]">
                    Clustered Incidents ({cluster.incidents.length})
                  </p>
                  <div className="divide-y divide-[#39352A] border border-[#39352A] rounded-lg overflow-hidden">
                    {cluster.incidents.map((inc) => (
                      <div
                        key={inc.id}
                        onClick={() => onSelectIncident(inc)}
                        className="px-3.5 py-2.5 bg-[#17171D] hover:bg-[#D4AF37]/8 flex flex-wrap items-center justify-between gap-3 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-xs font-semibold text-[#F1D78A] shrink-0">
                            {inc.incidentCode}
                          </span>
                          <span className="text-xs text-[#F5F1E8] truncate">{inc.title}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <SeverityText severity={inc.severity} />
                          <StatusText status={inc.status} />
                          <span className="text-xs text-[#A5A5AD] tabular-nums">
                            {formatRelativeDate(inc.createdAtMs)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
