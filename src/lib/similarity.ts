import type {
  FixRecord,
  IncidentRecord,
  RecurrenceCluster,
  RecommendedFixDraft,
  SimilarIncidentMatch,
} from '../types/incident';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'error', 'exception',
  'failed', 'failure', 'line', 'file', 'at', 'in', 'on', 'of', 'to', 'is', 'was',
  'are', 'not', 'null', 'unable', 'could', 'cannot', 'while', 'when', 'after', 'before',
]);

export function normalizeLogSignature(rawLog: string): string {
  return rawLog
    .replace(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?/g, '<TS>')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<UUID>')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g, '<IP>')
    .replace(/:\d+\b/g, ':<LINE>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 350);
}

export function extractTokens(text: string): Set<string> {
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z0-9_.\s-]/g, ' ')
    .split(/[\s./:-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));

  return new Set(normalized);
}

export function computeTextSimilarity(
  queryText: string,
  queryCategory: string,
  queryStack: string,
  querySignature: string,
  candidate: IncidentRecord
): { score: number; matchedTerms: string[]; signatureMatched: boolean } {
  const qTokens = extractTokens(queryText);
  const cText = [
    candidate.title,
    candidate.errorCategory,
    candidate.techStack,
    candidate.normalizedSignature,
    candidate.probableRootCause,
    candidate.finalRootCause,
    candidate.keywords.join(' '),
    candidate.errorPatterns.join(' '),
    candidate.errorLog.slice(0, 2000),
  ].join(' ');
  const cTokens = extractTokens(cText);

  if (qTokens.size === 0 || cTokens.size === 0) {
    return { score: 0, matchedTerms: [], signatureMatched: false };
  }

  const matchedTerms: string[] = [];
  qTokens.forEach((tok) => {
    if (cTokens.has(tok)) matchedTerms.push(tok);
  });

  const unionSize = new Set([...qTokens, ...cTokens]).size;
  const jaccard = unionSize > 0 ? matchedTerms.length / unionSize : 0;
  const recall = matchedTerms.length / Math.max(1, Math.min(qTokens.size, 18));

  let score = recall * 52 + jaccard * 28;

  // Category & stack weighting
  if (
    queryCategory &&
    candidate.errorCategory &&
    queryCategory.toLowerCase().trim() === candidate.errorCategory.toLowerCase().trim()
  ) {
    score += 14;
  }

  const qStackLower = queryStack.toLowerCase();
  const cStackLower = candidate.techStack.toLowerCase();
  if (
    qStackLower &&
    cStackLower &&
    (qStackLower.includes(cStackLower.split('/')[0].trim()) ||
      cStackLower.includes(qStackLower.split('/')[0].trim()))
  ) {
    score += 8;
  }

  // Normalized signature overlap check
  const qSigTokens = extractTokens(querySignature);
  const cSigTokens = extractTokens(candidate.normalizedSignature);
  let sigOverlap = 0;
  qSigTokens.forEach((t) => {
    if (cSigTokens.has(t)) sigOverlap++;
  });
  const sigRatio = qSigTokens.size > 0 ? sigOverlap / qSigTokens.size : 0;
  const signatureMatched = sigRatio >= 0.55;
  if (signatureMatched) {
    score += 16;
  }

  const finalScore = Math.min(99, Math.max(0, Math.round(score)));
  return {
    score: finalScore,
    matchedTerms: matchedTerms.slice(0, 8),
    signatureMatched,
  };
}

export function findSimilarIncidents(
  params: {
    incidentIdToExclude?: string;
    title: string;
    errorLog: string;
    techStack: string;
    errorCategory?: string;
    normalizedSignature?: string;
    keywords?: string[];
  },
  allIncidents: IncidentRecord[],
  allFixes: FixRecord[],
  minScore = 22
): SimilarIncidentMatch[] {
  const queryText = [
    params.title,
    params.errorCategory || '',
    params.techStack,
    params.normalizedSignature || normalizeLogSignature(params.errorLog),
    (params.keywords || []).join(' '),
    params.errorLog.slice(0, 2500),
  ].join(' ');

  const querySig = params.normalizedSignature || normalizeLogSignature(params.errorLog);

  const fixesByIncident = new Map<string, FixRecord[]>();
  for (const fix of allFixes) {
    const arr = fixesByIncident.get(fix.incidentId) || [];
    arr.push(fix);
    fixesByIncident.set(fix.incidentId, arr);
  }

  const results: SimilarIncidentMatch[] = [];
  for (const candidate of allIncidents) {
    if (params.incidentIdToExclude && candidate.id === params.incidentIdToExclude) continue;
    const { score, matchedTerms, signatureMatched } = computeTextSimilarity(
      queryText,
      params.errorCategory || '',
      params.techStack,
      querySig,
      candidate
    );
    if (score >= minScore) {
      const candidateFixes = fixesByIncident.get(candidate.id) || [];
      results.push({
        incident: candidate,
        similarityScore: score,
        matchedTerms,
        signatureMatched,
        successfulFixes: candidateFixes.filter((f) => f.outcome === 'successful'),
        failedFixes: candidateFixes.filter((f) => f.outcome === 'failed'),
      });
    }
  }

  return results.sort((a, b) => b.similarityScore - a.similarityScore).slice(0, 8);
}

export function attachHistoricalFixWarnings(
  fixes: RecommendedFixDraft[],
  similarMatches: SimilarIncidentMatch[]
): RecommendedFixDraft[] {
  return fixes.map((fix) => {
    const fixTokens = extractTokens(`${fix.title} ${fix.description}`);
    for (const match of similarMatches) {
      if (match.similarityScore < 30) continue;
      for (const failedFix of match.failedFixes) {
        const failedTokens = extractTokens(`${failedFix.title} ${failedFix.description}`);
        let overlap = 0;
        fixTokens.forEach((t) => {
          if (failedTokens.has(t)) overlap++;
        });
        const overlapRatio =
          fixTokens.size > 0 ? overlap / Math.min(fixTokens.size, failedTokens.size || 1) : 0;
        if (overlapRatio >= 0.35 || overlap >= 2) {
          const noteSuffix = failedFix.notes ? ` Evidence: "${failedFix.notes}"` : '';
          return {
            ...fix,
            historicalWarning: `Warning: This fix was attempted in a previous similar incident (${match.incident.incidentCode}, ${match.similarityScore}% match) and did not resolve the problem.${noteSuffix}`.slice(
              0,
              480
            ),
            supportingIncidentCode: match.incident.incidentCode,
          };
        }
      }
    }
    return fix;
  });
}

export function detectRecurrenceClusters(incidents: IncidentRecord[]): RecurrenceCluster[] {
  const groups = new Map<string, IncidentRecord[]>();

  for (const inc of incidents) {
    // Group by normalized category + canonical signature tokens
    const sigTokens = Array.from(extractTokens(inc.normalizedSignature || inc.title))
      .slice(0, 4)
      .sort()
      .join('_');
    const key = `${inc.errorCategory.toLowerCase().trim()}::${sigTokens || inc.title.toLowerCase().slice(0, 30)}`;

    // Also try merging into existing cluster if high similarity with cluster head
    let placed = false;
    for (const [existingKey, group] of groups.entries()) {
      const head = group[0];
      if (head.errorCategory.toLowerCase() === inc.errorCategory.toLowerCase()) {
        const sim = computeTextSimilarity(
          `${inc.title} ${inc.normalizedSignature}`,
          inc.errorCategory,
          inc.techStack,
          inc.normalizedSignature,
          head
        );
        if (sim.score >= 52 || sim.signatureMatched) {
          group.push(inc);
          placed = true;
          break;
        }
      }
      if (existingKey === key) {
        group.push(inc);
        placed = true;
        break;
      }
    }
    if (!placed) {
      groups.set(key, [inc]);
    }
  }

  const clusters: RecurrenceCluster[] = [];
  for (const [signatureKey, list] of groups.entries()) {
    const totalCount = list.reduce((sum, item) => sum + Math.max(1, item.recurrenceCount || 1), 0);
    if (list.length < 2 && totalCount < 2) continue;

    const sorted = [...list].sort((a, b) => a.createdAtMs - b.createdAtMs);
    const firstAtMs = sorted[0].createdAtMs;
    const latestAtMs = sorted[sorted.length - 1].createdAtMs;

    let avgIntervalHours: number | null = null;
    if (sorted.length >= 2) {
      const spanHours = (latestAtMs - firstAtMs) / (1000 * 60 * 60);
      avgIntervalHours = Math.max(0.1, Number((spanHours / (sorted.length - 1)).toFixed(1)));
    }

    const head = sorted[sorted.length - 1];
    const statisticalRisk: 'elevated' | 'moderate' | 'low' =
      totalCount >= 3 || list.length >= 3 ? 'elevated' : totalCount >= 2 ? 'moderate' : 'low';

    clusters.push({
      signatureKey,
      label: head.errorCategory === 'Connection Pool' || head.title.toLowerCase().includes('timeout')
        ? `${head.errorCategory} (${head.techStack})`
        : head.title,
      category: head.errorCategory,
      techStack: head.techStack,
      count: Math.max(list.length, totalCount),
      incidents: sorted.reverse(),
      latestAtMs,
      firstAtMs,
      avgIntervalHours,
      statisticalRisk,
      warningMessage: `Recurring incident pattern detected: ${head.errorCategory} in ${head.techStack}. Based on historical frequency (not a deterministic prediction), this signature has appeared across ${list.length} stored incidents (${totalCount} cumulative occurrences).`,
    });
  }

  return clusters.sort((a, b) => b.count - a.count || b.latestAtMs - a.latestAtMs);
}
