// Synchronized volumetric and regex constraints matching firebase-blueprint.json & firestore.rules

export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export const LIMITS = {
  incidentCodeMax: 32,
  ownerIdMax: 128,
  titleMin: 3,
  titleMax: 200,
  errorLogMin: 1,
  errorLogMax: 25000,
  normalizedSignatureMax: 500,
  techStackMax: 100,
  environmentMax: 200,
  errorCategoryMax: 100,
  aiSummaryMax: 2000,
  probableRootCauseMax: 1500,
  technicalExplanationMax: 5000,
  finalRootCauseMax: 1500,
  resolutionNotesMax: 3000,
  successfulFixSummaryMax: 1000,
  failedFixSummaryMax: 1000,
  keywordsMaxItems: 15,
  errorPatternsMaxItems: 10,
  troubleshootingStepsMaxItems: 15,
  preventionMaxItems: 10,
  recommendedFixTitlesMaxItems: 10,
  fixTitleMin: 2,
  fixTitleMax: 200,
  fixDescriptionMax: 2000,
  fixCommandMax: 2000,
  fixNotesMax: 2000,
  fixWarningMax: 500,
  messageContentMax: 8000,
  maxUploadBytes: 512 * 1024, // 512 KB
} as const;

export function clampStr(val: string | undefined | null, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : '';
  const result = s || fallback;
  return result.length > maxLen ? result.slice(0, maxLen) : result;
}

export function clampStrArray(arr: string[] | undefined, maxItems: number, maxItemLen = 300): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .slice(0, maxItems)
    .map((x) => clampStr(x, maxItemLen));
}

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

export function validateLogFile(file: File): { valid: boolean; error?: string } {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.txt') && !lower.endsWith('.log')) {
    return { valid: false, error: 'Only .txt and .log files are supported.' };
  }
  if (file.size === 0) {
    return { valid: false, error: 'The selected file is empty.' };
  }
  if (file.size > LIMITS.maxUploadBytes) {
    return { valid: false, error: 'File exceeds the 512 KB maximum size limit.' };
  }
  return { valid: true };
}
