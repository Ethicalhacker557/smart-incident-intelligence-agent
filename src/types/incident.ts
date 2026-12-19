export type SeverityLevel = 'critical' | 'high' | 'medium' | 'low';

export type IncidentStatus = 'open' | 'investigating' | 'resolved' | 'recurring' | 'archived';

export type RootCauseConfidence = 'low' | 'medium' | 'high';

export type ResolutionOutcome = 'pending' | 'resolved' | 'partially_resolved' | 'unresolved';

export type FixOutcome = 'not_tested' | 'successful' | 'failed' | 'partially_successful';

export interface RecommendedFixDraft {
  title: string;
  description: string;
  commandOrCode: string;
  historicalWarning?: string;
  supportingIncidentCode?: string;
}

export interface IncidentAnalysisResult {
  suggestedTitle: string;
  errorSummary: string;
  errorCategory: string;
  severity: SeverityLevel;
  probableRootCause: string;
  rootCauseConfidence: RootCauseConfidence;
  technicalExplanation: string;
  errorPatterns: string[];
  recommendedFixes: RecommendedFixDraft[];
  troubleshootingSteps: string[];
  preventionRecommendations: string[];
  searchKeywords: string[];
  normalizedSignature: string;
}

export interface IncidentRecord {
  id: string;
  incidentCode: string;
  ownerId: string;
  title: string;
  errorLog: string;
  normalizedSignature: string;
  techStack: string;
  environment: string;
  errorCategory: string;
  severity: SeverityLevel;
  status: IncidentStatus;
  aiSummary: string;
  probableRootCause: string;
  rootCauseConfidence: RootCauseConfidence;
  technicalExplanation: string;
  finalRootCause: string;
  resolutionOutcome: ResolutionOutcome;
  resolutionNotes: string;
  resolutionMinutes: number;
  isDemo: boolean;
  recurrenceCount: number;
  successfulFixSummary: string;
  failedFixSummary: string;
  successfulFixCount: number;
  failedFixCount: number;
  partialFixCount: number;
  keywords: string[];
  errorPatterns: string[];
  troubleshootingSteps: string[];
  preventionRecommendations: string[];
  recommendedFixTitles: string[];
  createdAtMs: number;
  updatedAtMs: number;
  resolvedAtMs: number | null;
}

export interface FixRecord {
  id: string;
  incidentId: string;
  ownerId: string;
  title: string;
  description: string;
  commandOrCode: string;
  outcome: FixOutcome;
  notes: string;
  isAiRecommended: boolean;
  historicalWarning: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface IncidentMessage {
  id: string;
  incidentId: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAtMs: number;
}

export interface SimilarIncidentMatch {
  incident: IncidentRecord;
  similarityScore: number;
  matchedTerms: string[];
  signatureMatched: boolean;
  successfulFixes: FixRecord[];
  failedFixes: FixRecord[];
}

export interface RecurrenceCluster {
  signatureKey: string;
  label: string;
  category: string;
  techStack: string;
  count: number;
  incidents: IncidentRecord[];
  latestAtMs: number;
  firstAtMs: number;
  avgIntervalHours: number | null;
  statisticalRisk: 'elevated' | 'moderate' | 'low';
  warningMessage: string;
}

export interface ToastNotification {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message?: string;
}
