import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Repeat,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { FixOutcome, IncidentStatus, ResolutionOutcome, SeverityLevel } from '../types/incident';

export function SeverityText({ severity }: { severity: SeverityLevel }) {
  const config: Record<SeverityLevel, { label: string; color: string; Icon: typeof AlertOctagon }> = {
    critical: { label: 'Critical', color: 'text-[#EF4444]', Icon: AlertOctagon },
    high: { label: 'High', color: 'text-[#F97316]', Icon: AlertTriangle },
    medium: { label: 'Medium', color: 'text-[#3B82F6]', Icon: ShieldAlert },
    low: { label: 'Low', color: 'text-[#10B981]', Icon: ShieldCheck },
  };
  const { label, color, Icon } = config[severity] || config.medium;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {label}
    </span>
  );
}

export function StatusText({ status }: { status: IncidentStatus }) {
  const config: Record<IncidentStatus, { label: string; color: string; Icon: typeof Clock }> = {
    open: { label: 'Open', color: 'text-[#F1D78A]', Icon: Clock },
    investigating: { label: 'Investigating', color: 'text-[#D4AF37]', Icon: HelpCircle },
    resolved: { label: 'Resolved', color: 'text-[#10B981]', Icon: CheckCircle2 },
    recurring: { label: 'Recurring', color: 'text-[#EF4444]', Icon: Repeat },
    archived: { label: 'Archived', color: 'text-[#A5A5AD]', Icon: Clock },
  };
  const { label, color, Icon } = config[status] || config.open;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {label}
    </span>
  );
}

export function FixOutcomeText({ outcome }: { outcome: FixOutcome }) {
  const config: Record<FixOutcome, { label: string; color: string; Icon: typeof CheckCircle2 }> = {
    successful: { label: 'Successful', color: 'text-[#10B981]', Icon: CheckCircle2 },
    failed: { label: 'Failed', color: 'text-[#EF4444]', Icon: AlertOctagon },
    partially_successful: { label: 'Partially Successful', color: 'text-[#F97316]', Icon: AlertTriangle },
    not_tested: { label: 'Not Tested', color: 'text-[#A5A5AD]', Icon: Clock },
  };
  const { label, color, Icon } = config[outcome] || config.not_tested;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {label}
    </span>
  );
}

export function ResolutionOutcomeText({ outcome }: { outcome: ResolutionOutcome }) {
  const config: Record<ResolutionOutcome, { label: string; color: string }> = {
    resolved: { label: 'Resolved', color: 'text-[#10B981]' },
    partially_resolved: { label: 'Partially Resolved', color: 'text-[#F97316]' },
    unresolved: { label: 'Unresolved', color: 'text-[#EF4444]' },
    pending: { label: 'Pending', color: 'text-[#A5A5AD]' },
  };
  const { label, color } = config[outcome] || config.pending;
  return <span className={`text-xs font-semibold whitespace-nowrap ${color}`}>{label}</span>;
}

export function formatRelativeDate(ms: number): string {
  if (!ms) return '—';
  const date = new Date(ms);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(ms: number): string {
  if (!ms) return '—';
  const date = new Date(ms);
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
