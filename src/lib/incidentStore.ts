import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { DEMO_INCIDENTS } from './demoIncidents';
import { db, handleFirestoreError, OperationType } from './firebase';
import { findSimilarIncidents, normalizeLogSignature } from './similarity';
import { clampStr, clampStrArray, LIMITS, sanitizeId } from './validation';
import type {
  FixOutcome,
  FixRecord,
  IncidentAnalysisResult,
  IncidentMessage,
  IncidentRecord,
  IncidentStatus,
  ResolutionOutcome,
  SeverityLevel,
} from '../types/incident';

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number') return val;
  return Date.now();
}

export function subscribeToIncidents(
  uid: string,
  onData: (incidents: IncidentRecord[]) => void
): Unsubscribe {
  const path = 'incidents';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: IncidentRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          incidentCode: String(data.incidentCode || d.id),
          ownerId: String(data.ownerId || uid),
          title: String(data.title || 'Untitled Incident'),
          errorLog: String(data.errorLog || ''),
          normalizedSignature: String(data.normalizedSignature || ''),
          techStack: String(data.techStack || 'General'),
          environment: String(data.environment || 'Production'),
          errorCategory: String(data.errorCategory || 'Runtime Error'),
          severity: (data.severity || 'medium') as SeverityLevel,
          status: (data.status || 'open') as IncidentStatus,
          aiSummary: String(data.aiSummary || ''),
          probableRootCause: String(data.probableRootCause || ''),
          rootCauseConfidence: data.rootCauseConfidence || 'medium',
          technicalExplanation: String(data.technicalExplanation || ''),
          finalRootCause: String(data.finalRootCause || ''),
          resolutionOutcome: (data.resolutionOutcome || 'pending') as ResolutionOutcome,
          resolutionNotes: String(data.resolutionNotes || ''),
          resolutionMinutes: Number(data.resolutionMinutes || 0),
          isDemo: Boolean(data.isDemo),
          recurrenceCount: Number(data.recurrenceCount || 1),
          successfulFixSummary: String(data.successfulFixSummary || ''),
          failedFixSummary: String(data.failedFixSummary || ''),
          successfulFixCount: Number(data.successfulFixCount || 0),
          failedFixCount: Number(data.failedFixCount || 0),
          partialFixCount: Number(data.partialFixCount || 0),
          keywords: Array.isArray(data.keywords) ? data.keywords.map(String) : [],
          errorPatterns: Array.isArray(data.errorPatterns) ? data.errorPatterns.map(String) : [],
          troubleshootingSteps: Array.isArray(data.troubleshootingSteps)
            ? data.troubleshootingSteps.map(String)
            : [],
          preventionRecommendations: Array.isArray(data.preventionRecommendations)
            ? data.preventionRecommendations.map(String)
            : [],
          recommendedFixTitles: Array.isArray(data.recommendedFixTitles)
            ? data.recommendedFixTitles.map(String)
            : [],
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
          resolvedAtMs: data.resolvedAt ? tsToMs(data.resolvedAt) : null,
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeToFixRecords(
  uid: string,
  onData: (fixes: FixRecord[]) => void
): Unsubscribe {
  const path = 'fixRecords';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(400));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: FixRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          incidentId: String(data.incidentId || ''),
          ownerId: String(data.ownerId || uid),
          title: String(data.title || 'Fix'),
          description: String(data.description || ''),
          commandOrCode: String(data.commandOrCode || ''),
          outcome: (data.outcome || 'not_tested') as FixOutcome,
          notes: String(data.notes || ''),
          isAiRecommended: Boolean(data.isAiRecommended),
          historicalWarning: String(data.historicalWarning || ''),
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeToIncidentMessages(
  uid: string,
  incidentId: string,
  onData: (messages: IncidentMessage[]) => void
): Unsubscribe {
  const path = `incidents/${incidentId}/messages`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: IncidentMessage[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          incidentId: String(data.incidentId || incidentId),
          ownerId: String(data.ownerId || uid),
          role: data.role === 'assistant' ? 'assistant' : 'user',
          content: String(data.content || ''),
          createdAtMs: tsToMs(data.createdAt),
        };
      });
      items.sort((a, b) => a.createdAtMs - b.createdAtMs);
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createIncidentWithFixes(params: {
  uid: string;
  title: string;
  errorLog: string;
  techStack: string;
  environment: string;
  severity: SeverityLevel;
  analysis: IncidentAnalysisResult;
  existingIncidents: IncidentRecord[];
  existingFixes: FixRecord[];
}): Promise<{ incidentId: string; incidentCode: string; recurringMatchCount: number }> {
  const { uid, title, errorLog, techStack, environment, severity, analysis, existingIncidents, existingFixes } =
    params;

  // Generate sequential readable code like INC-1009
  const maxNum = existingIncidents.reduce((max, inc) => {
    const match = inc.incidentCode.match(/INC-(\d+)/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 1000);
  const incidentCode = sanitizeId(`INC-${maxNum + 1}`);
  const incidentId = sanitizeId(`inc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);

  const normalizedSignature = clampStr(
    analysis.normalizedSignature || normalizeLogSignature(errorLog),
    LIMITS.normalizedSignatureMax,
    'runtime-error'
  );

  // Check if similar incidents exist to flag recurrence automatically
  const matches = findSimilarIncidents(
    {
      title: title || analysis.suggestedTitle,
      errorLog,
      techStack,
      errorCategory: analysis.errorCategory,
      normalizedSignature,
      keywords: analysis.searchKeywords,
    },
    existingIncidents,
    existingFixes,
    52
  );

  const isRecurring = matches.length > 0;
  const maxPriorRecurrence = matches.reduce(
    (acc, m) => Math.max(acc, m.incident.recurrenceCount || 1),
    0
  );
  const recurrenceCount = isRecurring ? maxPriorRecurrence + 1 : 1;

  const incidentDoc = {
    incidentCode: clampStr(incidentCode, LIMITS.incidentCodeMax),
    ownerId: clampStr(uid, LIMITS.ownerIdMax),
    title: clampStr(title || analysis.suggestedTitle, LIMITS.titleMax, 'Analyzed Incident'),
    errorLog: clampStr(errorLog, LIMITS.errorLogMax, 'Empty log'),
    normalizedSignature,
    techStack: clampStr(techStack, LIMITS.techStackMax, 'General'),
    environment: clampStr(environment, LIMITS.environmentMax, 'Production'),
    errorCategory: clampStr(analysis.errorCategory, LIMITS.errorCategoryMax, 'Runtime Error'),
    severity,
    status: (isRecurring ? 'recurring' : 'open') as IncidentStatus,
    aiSummary: clampStr(analysis.errorSummary, LIMITS.aiSummaryMax, 'AI summary pending.'),
    probableRootCause: clampStr(
      analysis.probableRootCause,
      LIMITS.probableRootCauseMax,
      'Probable root cause requires verification.'
    ),
    rootCauseConfidence: analysis.rootCauseConfidence,
    technicalExplanation: clampStr(
      analysis.technicalExplanation,
      LIMITS.technicalExplanationMax,
      'Technical analysis completed.'
    ),
    finalRootCause: '',
    resolutionOutcome: 'pending' as ResolutionOutcome,
    resolutionNotes: '',
    resolutionMinutes: 0,
    isDemo: false,
    recurrenceCount,
    successfulFixSummary: '',
    failedFixSummary: '',
    successfulFixCount: 0,
    failedFixCount: 0,
    partialFixCount: 0,
    keywords: clampStrArray(analysis.searchKeywords, LIMITS.keywordsMaxItems, 60),
    errorPatterns: clampStrArray(analysis.errorPatterns, LIMITS.errorPatternsMaxItems, 220),
    troubleshootingSteps: clampStrArray(
      analysis.troubleshootingSteps,
      LIMITS.troubleshootingStepsMaxItems,
      300
    ),
    preventionRecommendations: clampStrArray(
      analysis.preventionRecommendations,
      LIMITS.preventionMaxItems,
      300
    ),
    recommendedFixTitles: clampStrArray(
      analysis.recommendedFixes.map((f) => f.title),
      LIMITS.recommendedFixTitlesMaxItems,
      180
    ),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  // Step 1: Commit incident first so fixRecords security rule exists() check passes
  try {
    await setDoc(doc(db, 'incidents', incidentId), incidentDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `incidents/${incidentId}`);
  }

  // Step 2: Commit recommended fix records in a batch
  if (analysis.recommendedFixes.length > 0) {
    const batch = writeBatch(db);
    analysis.recommendedFixes.slice(0, 6).forEach((fix, idx) => {
      const fixId = sanitizeId(`fix_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`);
      batch.set(doc(db, 'fixRecords', fixId), {
        incidentId,
        ownerId: clampStr(uid, LIMITS.ownerIdMax),
        title: clampStr(fix.title, LIMITS.fixTitleMax, 'Recommended Fix'),
        description: clampStr(fix.description, LIMITS.fixDescriptionMax, 'Apply fix and verify.'),
        commandOrCode: clampStr(fix.commandOrCode, LIMITS.fixCommandMax, ''),
        outcome: 'not_tested',
        notes: '',
        isAiRecommended: true,
        historicalWarning: clampStr(fix.historicalWarning, LIMITS.fixWarningMax, ''),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'fixRecords');
    }
  }

  // Step 3: Increment recurrence on top matching historical incident (if not archived)
  if (matches.length > 0) {
    const topPrev = matches[0].incident;
    if (topPrev.status !== 'archived') {
      try {
        await updateDoc(doc(db, 'incidents', topPrev.id), {
          recurrenceCount: Math.max(1, topPrev.recurrenceCount) + 1,
          status: topPrev.status === 'resolved' ? 'recurring' : topPrev.status,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `incidents/${topPrev.id}`);
      }
    }
  }

  return {
    incidentId,
    incidentCode,
    recurringMatchCount: matches.length,
  };
}

export async function updateFixOutcomeAndSyncIncident(params: {
  fix: FixRecord;
  outcome: FixOutcome;
  notes: string;
  incidentFixes: FixRecord[];
}): Promise<void> {
  const { fix, outcome, notes, incidentFixes } = params;
  const clampedNotes = clampStr(notes, LIMITS.fixNotesMax, '');

  try {
    await updateDoc(doc(db, 'fixRecords', fix.id), {
      outcome,
      notes: clampedNotes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `fixRecords/${fix.id}`);
  }

  // Recompute summary metrics for parent incident
  const updatedList = incidentFixes.map((item) =>
    item.id === fix.id ? { ...item, outcome, notes: clampedNotes } : item
  );

  const successful = updatedList.filter((f) => f.outcome === 'successful');
  const failed = updatedList.filter((f) => f.outcome === 'failed');
  const partial = updatedList.filter((f) => f.outcome === 'partially_successful');

  const successfulFixSummary = clampStr(
    successful.map((f) => (f.notes ? `${f.title} (${f.notes})` : f.title)).join(' | '),
    LIMITS.successfulFixSummaryMax,
    ''
  );
  const failedFixSummary = clampStr(
    failed.map((f) => (f.notes ? `${f.title} (${f.notes})` : f.title)).join(' | '),
    LIMITS.failedFixSummaryMax,
    ''
  );

  try {
    await updateDoc(doc(db, 'incidents', fix.incidentId), {
      successfulFixSummary,
      failedFixSummary,
      successfulFixCount: successful.length,
      failedFixCount: failed.length,
      partialFixCount: partial.length,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `incidents/${fix.incidentId}`);
  }
}

export async function addCustomFixRecord(params: {
  uid: string;
  incidentId: string;
  title: string;
  description: string;
  commandOrCode: string;
  outcome: FixOutcome;
  notes: string;
  incidentFixes: FixRecord[];
}): Promise<void> {
  const fixId = sanitizeId(`fix_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const newFix = {
    incidentId: sanitizeId(params.incidentId),
    ownerId: clampStr(params.uid, LIMITS.ownerIdMax),
    title: clampStr(params.title, LIMITS.fixTitleMax, 'Developer Fix'),
    description: clampStr(params.description, LIMITS.fixDescriptionMax, 'Applied manual remediation.'),
    commandOrCode: clampStr(params.commandOrCode, LIMITS.fixCommandMax, ''),
    outcome: params.outcome,
    notes: clampStr(params.notes, LIMITS.fixNotesMax, ''),
    isAiRecommended: false,
    historicalWarning: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'fixRecords', fixId), newFix);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `fixRecords/${fixId}`);
  }

  const combined: FixRecord[] = [
    ...params.incidentFixes,
    {
      ...newFix,
      id: fixId,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    },
  ];

  const successful = combined.filter((f) => f.outcome === 'successful');
  const failed = combined.filter((f) => f.outcome === 'failed');
  const partial = combined.filter((f) => f.outcome === 'partially_successful');

  try {
    await updateDoc(doc(db, 'incidents', params.incidentId), {
      successfulFixSummary: clampStr(
        successful.map((f) => (f.notes ? `${f.title} (${f.notes})` : f.title)).join(' | '),
        LIMITS.successfulFixSummaryMax,
        ''
      ),
      failedFixSummary: clampStr(
        failed.map((f) => (f.notes ? `${f.title} (${f.notes})` : f.title)).join(' | '),
        LIMITS.failedFixSummaryMax,
        ''
      ),
      successfulFixCount: successful.length,
      failedFixCount: failed.length,
      partialFixCount: partial.length,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `incidents/${params.incidentId}`);
  }
}

export async function resolveIncidentInMemory(params: {
  incident: IncidentRecord;
  finalRootCause: string;
  resolutionOutcome: ResolutionOutcome;
  resolutionNotes: string;
  resolutionMinutes: number;
}): Promise<void> {
  const { incident, finalRootCause, resolutionOutcome, resolutionNotes, resolutionMinutes } = params;
  const nextStatus: IncidentStatus =
    resolutionOutcome === 'resolved'
      ? 'resolved'
      : resolutionOutcome === 'partially_resolved'
      ? 'investigating'
      : incident.status === 'recurring'
      ? 'recurring'
      : 'open';

  try {
    await updateDoc(doc(db, 'incidents', incident.id), {
      status: nextStatus,
      finalRootCause: clampStr(finalRootCause, LIMITS.finalRootCauseMax, ''),
      resolutionOutcome,
      resolutionNotes: clampStr(resolutionNotes, LIMITS.resolutionNotesMax, ''),
      resolutionMinutes: Math.max(0, Math.min(1000000, Math.round(resolutionMinutes || 0))),
      resolvedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `incidents/${incident.id}`);
  }
}

export async function updateIncidentStatus(incidentId: string, status: IncidentStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'incidents', incidentId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `incidents/${incidentId}`);
  }
}

export async function deleteIncidentAndRelated(uid: string, incidentId: string): Promise<void> {
  // Delete child messages first
  try {
    const msgSnap = await getDocs(
      query(collection(db, `incidents/${incidentId}/messages`), where('ownerId', '==', uid), limit(100))
    );
    for (const d of msgSnap.docs) {
      await deleteDoc(d.ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `incidents/${incidentId}/messages`);
  }

  // Delete related fix records
  try {
    const fixSnap = await getDocs(
      query(
        collection(db, 'fixRecords'),
        where('ownerId', '==', uid),
        where('incidentId', '==', incidentId),
        limit(100)
      )
    );
    for (const d of fixSnap.docs) {
      await deleteDoc(d.ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'fixRecords');
  }

  // Delete incident document
  try {
    await deleteDoc(doc(db, 'incidents', incidentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `incidents/${incidentId}`);
  }
}

export async function saveIncidentChatMessage(params: {
  uid: string;
  incidentId: string;
  role: 'user' | 'assistant';
  content: string;
}): Promise<void> {
  const messageId = sanitizeId(`msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `incidents/${params.incidentId}/messages/${messageId}`;
  try {
    await setDoc(doc(db, 'incidents', params.incidentId, 'messages', messageId), {
      incidentId: sanitizeId(params.incidentId),
      ownerId: clampStr(params.uid, LIMITS.ownerIdMax),
      role: params.role,
      content: clampStr(params.content, LIMITS.messageContentMax, '...'),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function seedDemoIncidents(
  uid: string,
  existingIncidents: IncidentRecord[]
): Promise<{ inserted: number; skipped: boolean }> {
  const existingDemoCodes = new Set(
    existingIncidents.filter((i) => i.isDemo).map((i) => i.incidentCode)
  );
  const seedsToInsert = DEMO_INCIDENTS.filter((s) => !existingDemoCodes.has(s.incidentCode));

  if (seedsToInsert.length === 0) {
    return { inserted: 0, skipped: true };
  }

  const incidentBatch = writeBatch(db);
  const fixQueue: Array<{ fixId: string; payload: Record<string, unknown> }> = [];

  for (const seed of seedsToInsert) {
    const incidentId = sanitizeId(`demo_${seed.incidentCode.toLowerCase()}_${uid.slice(0, 8)}`);
    const successful = seed.fixes.filter((f) => f.outcome === 'successful');
    const failed = seed.fixes.filter((f) => f.outcome === 'failed');
    const partial = seed.fixes.filter((f) => f.outcome === 'partially_successful');

    const basePayload: Record<string, unknown> = {
      incidentCode: clampStr(seed.incidentCode, LIMITS.incidentCodeMax),
      ownerId: clampStr(uid, LIMITS.ownerIdMax),
      title: clampStr(seed.title, LIMITS.titleMax),
      errorLog: clampStr(seed.errorLog, LIMITS.errorLogMax),
      normalizedSignature: clampStr(seed.normalizedSignature, LIMITS.normalizedSignatureMax),
      techStack: clampStr(seed.techStack, LIMITS.techStackMax),
      environment: clampStr(seed.environment, LIMITS.environmentMax),
      errorCategory: clampStr(seed.errorCategory, LIMITS.errorCategoryMax),
      severity: seed.severity,
      status: seed.status,
      aiSummary: clampStr(seed.aiSummary, LIMITS.aiSummaryMax),
      probableRootCause: clampStr(seed.probableRootCause, LIMITS.probableRootCauseMax),
      rootCauseConfidence: seed.rootCauseConfidence,
      technicalExplanation: clampStr(seed.technicalExplanation, LIMITS.technicalExplanationMax),
      finalRootCause: clampStr(seed.finalRootCause, LIMITS.finalRootCauseMax),
      resolutionOutcome: seed.resolutionOutcome,
      resolutionNotes: clampStr(seed.resolutionNotes, LIMITS.resolutionNotesMax),
      resolutionMinutes: seed.resolutionMinutes,
      isDemo: true,
      recurrenceCount: seed.recurrenceCount,
      successfulFixSummary: clampStr(
        successful.map((f) => (f.notes ? `${f.title} (${f.notes})` : f.title)).join(' | '),
        LIMITS.successfulFixSummaryMax,
        ''
      ),
      failedFixSummary: clampStr(
        failed.map((f) => (f.notes ? `${f.title} (${f.notes})` : f.title)).join(' | '),
        LIMITS.failedFixSummaryMax,
        ''
      ),
      successfulFixCount: successful.length,
      failedFixCount: failed.length,
      partialFixCount: partial.length,
      keywords: clampStrArray(seed.keywords, LIMITS.keywordsMaxItems, 60),
      errorPatterns: clampStrArray(seed.errorPatterns, LIMITS.errorPatternsMaxItems, 220),
      troubleshootingSteps: clampStrArray(
        seed.troubleshootingSteps,
        LIMITS.troubleshootingStepsMaxItems,
        300
      ),
      preventionRecommendations: clampStrArray(
        seed.preventionRecommendations,
        LIMITS.preventionMaxItems,
        300
      ),
      recommendedFixTitles: clampStrArray(
        seed.fixes.map((f) => f.title),
        LIMITS.recommendedFixTitlesMaxItems,
        180
      ),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (seed.resolutionOutcome === 'resolved' || seed.resolutionOutcome === 'partially_resolved') {
      basePayload.resolvedAt = serverTimestamp();
    }

    incidentBatch.set(doc(db, 'incidents', incidentId), basePayload);

    seed.fixes.forEach((fix, idx) => {
      const fixId = sanitizeId(`demofix_${seed.incidentCode.toLowerCase()}_${idx}_${uid.slice(0, 6)}`);
      fixQueue.push({
        fixId,
        payload: {
          incidentId,
          ownerId: clampStr(uid, LIMITS.ownerIdMax),
          title: clampStr(fix.title, LIMITS.fixTitleMax),
          description: clampStr(fix.description, LIMITS.fixDescriptionMax),
          commandOrCode: clampStr(fix.commandOrCode, LIMITS.fixCommandMax),
          outcome: fix.outcome,
          notes: clampStr(fix.notes, LIMITS.fixNotesMax),
          isAiRecommended: fix.isAiRecommended,
          historicalWarning: clampStr(fix.historicalWarning, LIMITS.fixWarningMax),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    });
  }

  // Commit incidents first, then fixes so rules exists() checks pass cleanly
  try {
    await incidentBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'incidents');
  }

  if (fixQueue.length > 0) {
    const fixBatch = writeBatch(db);
    for (const item of fixQueue) {
      fixBatch.set(doc(db, 'fixRecords', item.fixId), item.payload);
    }
    try {
      await fixBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'fixRecords');
    }
  }

  return { inserted: seedsToInsert.length, skipped: false };
}
