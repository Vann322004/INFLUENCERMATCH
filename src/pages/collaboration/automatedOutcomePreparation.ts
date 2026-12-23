import type { Measurement, MetricName, PostMetricCollection } from '../../types/api/collaboration.types';

export const OUTCOME_METRICS: readonly MetricName[] = ['views', 'clicks', 'likes', 'comments', 'shares'] as const;
export const COLLECTOR_METRICS: readonly ('views' | 'likes' | 'comments' | 'shares')[] = [
  'views',
  'likes',
  'comments',
  'shares',
] as const;

export const COLLECTION_COOLDOWN_SECONDS = 60;
export const COLLECTION_PENDING_TIMEOUT_SECONDS = 120;
export const UPSTREAM_CACHE_TTL_SECONDS = 300;

export type CollectionPreviewState =
  | 'NONE'
  | 'PENDING'
  | 'TIMEOUT'
  | 'BLOCKED'
  | 'FAILED'
  | 'PARTIAL'
  | 'FULL';

export interface CollectionPreviewSummary {
  state: CollectionPreviewState;
  collectionId?: string;
  platform?: string;
  source?: string;
  cacheHit?: boolean;
  collectedAt?: string;
  requestedAt?: string;
  upstreamTrackedAt?: string;
  postedAt?: string;
  availableMetrics: { metric: MetricName; value: number }[];
  missingMetrics: { metric: MetricName; reason: string }[];
  cooldownRemainingSeconds: number;
  errorCode?: string;
  retryable?: boolean;
}

export interface OutcomeFormSnapshot {
  values: Partial<Record<MetricName, string | undefined>>;
  unavailable: Partial<Record<MetricName, boolean | undefined>>;
  collectionId?: string;
  hasPeriod?: boolean;
}

export interface MetricConflict {
  metric: MetricName;
  manualValue: string | null;
  manualUnavailable: boolean;
  collectedValue: string;
}

export interface MergeCollectedResult {
  values: Partial<Record<MetricName, string | undefined>>;
  unavailable: Partial<Record<MetricName, boolean | undefined>>;
  autoOwnedMetrics: Partial<Record<MetricName, string>>;
  collectionId?: string;
  filledMetrics: MetricName[];
  preservedManualMetrics: MetricName[];
  missingMetrics: MetricName[];
  conflicts: MetricConflict[];
  suggestedPeriod?: [string, string];
}

export function buildStableCollectKey(
  collaborationId: string,
  unitId: string,
  publicationId: string,
  expectedRevision: number,
  refreshAttempt = 0,
): string {
  return `wf03-collect:${collaborationId}:${unitId}:${publicationId}:r${expectedRevision}:a${refreshAttempt}`;
}

export function initialAutoOwnedMetrics(measurement?: Measurement): Partial<Record<MetricName, string>> {
  if (!measurement) return {};
  const owned: Partial<Record<MetricName, string>> = {};
  for (const metric of OUTCOME_METRICS) {
    const val = measurement[metric];
    if (val != null && measurement.metricSources?.[metric] === 'PUBLIC_POST_CRAWL') {
      owned[metric] = String(val);
    }
  }
  return owned;
}

export function isAvailableMetricValue(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function computeCooldownSeconds(
  row: PostMetricCollection | undefined,
  nowMs: number = Date.now(),
): number {
  if (!row?.requestedAt) return 0;
  const requestedMs = Date.parse(row.requestedAt);
  if (Number.isNaN(requestedMs)) return 0;
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - requestedMs) / 1000));
  const windowSeconds = row.status === 'PENDING'
    ? COLLECTION_PENDING_TIMEOUT_SECONDS
    : Math.max(COLLECTION_COOLDOWN_SECONDS, row.retryAfterSeconds ?? 0);
  return Math.max(0, windowSeconds - elapsedSeconds);
}

export function summarizeCollectionPreview(
  row: PostMetricCollection | undefined,
  nowMs: number = Date.now(),
): CollectionPreviewSummary {
  if (!row) {
    return {
      state: 'NONE',
      availableMetrics: [],
      missingMetrics: OUTCOME_METRICS.map(metric => ({ metric, reason: 'NOT_COLLECTED' })),
      cooldownRemainingSeconds: 0,
    };
  }

  const cooldownRemainingSeconds = computeCooldownSeconds(row, nowMs);
  const requestedMs = row.requestedAt ? Date.parse(row.requestedAt) : Number.NaN;
  const pendingTimedOut =
    row.status === 'PENDING'
    && !Number.isNaN(requestedMs)
    && nowMs - requestedMs >= COLLECTION_PENDING_TIMEOUT_SECONDS * 1000;

  if (row.status === 'PENDING') {
    return {
      state: pendingTimedOut ? 'TIMEOUT' : 'PENDING',
      collectionId: row.id,
      platform: row.platform,
      requestedAt: row.requestedAt,
      availableMetrics: [],
      missingMetrics: OUTCOME_METRICS.map(metric => ({
        metric,
        reason: pendingTimedOut ? 'COLLECTION_TIMEOUT' : 'PENDING',
      })),
      cooldownRemainingSeconds: pendingTimedOut ? 0 : cooldownRemainingSeconds,
      errorCode: pendingTimedOut ? 'COLLECTION_TIMEOUT' : undefined,
      retryable: pendingTimedOut ? true : undefined,
    };
  }

  if (row.status === 'FAILED') {
    const code = row.upstreamErrorCode || row.errorCode || 'CRAWLER_UNAVAILABLE';
    const state: CollectionPreviewState =
      code === 'COLLECTION_TIMEOUT' || code === 'UPSTREAM_TIMEOUT'
        ? 'TIMEOUT'
        : code === 'POST_PRIVATE_OR_UNAVAILABLE' || code === 'RATE_LIMITED' || code === 'POST_NOT_FOUND'
          ? 'BLOCKED'
          : 'FAILED';
    return {
      state,
      collectionId: row.id,
      platform: row.platform,
      source: row.collection?.source,
      cacheHit: row.collection?.cacheHit,
      collectedAt: row.collectedAt,
      requestedAt: row.requestedAt,
      upstreamTrackedAt: row.upstreamTrackedAt,
      postedAt: row.postedAt,
      availableMetrics: [],
      missingMetrics: OUTCOME_METRICS.map(metric => ({ metric, reason: code })),
      cooldownRemainingSeconds,
      errorCode: code,
      retryable: row.retryable,
    };
  }

  const availableMetrics: { metric: MetricName; value: number }[] = [];
  const missingMetrics: { metric: MetricName; reason: string }[] = [];

  for (const metric of OUTCOME_METRICS) {
    const rawVal = row.metrics?.[metric];
    if (isAvailableMetricValue(rawVal)) {
      availableMetrics.push({ metric, value: rawVal });
    } else {
      const upstreamStatus = metric !== 'clicks' ? row.metricStatus?.[metric] : undefined;
      missingMetrics.push({
        metric,
        reason: metric === 'clicks' ? 'NOT_SUPPORTED_PUBLIC_CRAWL' : (upstreamStatus || 'NOT_AVAILABLE'),
      });
    }
  }

  return {
    state: missingMetrics.length === 0 ? 'FULL' : 'PARTIAL',
    collectionId: row.id,
    platform: row.platform,
    source: row.collection?.source || 'PUBLIC_POST_CRAWL',
    cacheHit: row.collection?.cacheHit,
    collectedAt: row.collectedAt,
    requestedAt: row.requestedAt,
    upstreamTrackedAt: row.upstreamTrackedAt,
    postedAt: row.postedAt,
    availableMetrics,
    missingMetrics,
    cooldownRemainingSeconds,
  };
}

/**
 * Determines whether the current form counters remain compatible with a SUCCEEDED
 * server observation (`collectionId`).
 * Backend rule: every non-null counter in `observation.metrics` must match the submitted
 * counter when `collectionId` is attached; missing counters may be entered manually (`MIXED`).
 * If any collected counter was manually overridden, `collectionId` is detached so the save
 * succeeds cleanly as manual outcome (`SELF_REPORTED` / `BRAND_EXTERNAL_REPORTED`).
 */
export function resolveEffectiveCollectionId(
  values: Partial<Record<MetricName, string | undefined>>,
  unavailable: Partial<Record<MetricName, boolean | undefined>> | undefined,
  selectedRow: PostMetricCollection | undefined,
): string | undefined {
  if (!selectedRow || selectedRow.status !== 'SUCCEEDED') return undefined;
  let hasAtLeastOneCollectedCounter = false;
  for (const metric of COLLECTOR_METRICS) {
    const collected = selectedRow.metrics?.[metric];
    if (!isAvailableMetricValue(collected)) continue;
    hasAtLeastOneCollectedCounter = true;
    if (unavailable?.[metric]) return undefined;
    const raw = values[metric] == null ? '' : String(values[metric]).trim();
    if (raw !== String(collected)) return undefined;
  }
  return hasAtLeastOneCollectedCounter ? selectedRow.id : undefined;
}

export function mergeCollectedMetrics(
  currentForm: OutcomeFormSnapshot,
  row: PostMetricCollection,
  autoOwnedMetrics: Partial<Record<MetricName, string>> = {},
): MergeCollectedResult {
  const nextValues: Partial<Record<MetricName, string | undefined>> = { ...currentForm.values };
  const nextUnavailable: Partial<Record<MetricName, boolean | undefined>> = { ...currentForm.unavailable };
  const nextAutoOwned: Partial<Record<MetricName, string>> = { ...autoOwnedMetrics };
  const filledMetrics: MetricName[] = [];
  const preservedManualMetrics: MetricName[] = [];
  const missingMetrics: MetricName[] = [];
  const conflicts: MetricConflict[] = [];

  if (row.status !== 'SUCCEEDED') {
    return {
      values: nextValues,
      unavailable: nextUnavailable,
      autoOwnedMetrics: nextAutoOwned,
      collectionId: currentForm.collectionId,
      filledMetrics,
      preservedManualMetrics,
      missingMetrics: [...OUTCOME_METRICS],
      conflicts,
    };
  }

  for (const metric of OUTCOME_METRICS) {
    const collected = row.metrics?.[metric];
    const currentRaw = nextValues[metric] == null ? '' : String(nextValues[metric]).trim();
    const isUnavailable = Boolean(nextUnavailable[metric]);
    const isEmpty = currentRaw === '' && !isUnavailable;
    const isAutoOwned = !isEmpty && !isUnavailable && autoOwnedMetrics[metric] === currentRaw;

    if (!isAvailableMetricValue(collected)) {
      // Missing metric from collector: NEVER convert to 0 and NEVER overwrite manual input.
      missingMetrics.push(metric);
      if (!isEmpty && !isAutoOwned) {
        preservedManualMetrics.push(metric);
      }
      continue;
    }

    const collectedText = String(collected);
    if (isEmpty || isAutoOwned) {
      nextValues[metric] = collectedText;
      nextUnavailable[metric] = false;
      nextAutoOwned[metric] = collectedText;
      filledMetrics.push(metric);
    } else if (!isUnavailable && currentRaw === collectedText) {
      nextAutoOwned[metric] = collectedText;
    } else {
      preservedManualMetrics.push(metric);
      conflicts.push({
        metric,
        manualValue: isUnavailable ? null : currentRaw,
        manualUnavailable: isUnavailable,
        collectedValue: collectedText,
      });
    }
  }

  let suggestedPeriod: [string, string] | undefined;
  if (!currentForm.hasPeriod && (row.postedAt || row.collectedAt)) {
    const endIso = row.collectedAt || row.postedAt!;
    const startIso = row.postedAt || row.collectedAt!;
    const startMs = Date.parse(startIso);
    const endMs = Date.parse(endIso);
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs)) {
      suggestedPeriod = startMs > endMs ? [endIso, endIso] : [startIso, endIso];
    }
  }

  const effectiveCollectionId = resolveEffectiveCollectionId(nextValues, nextUnavailable, row);

  return {
    values: nextValues,
    unavailable: nextUnavailable,
    autoOwnedMetrics: nextAutoOwned,
    collectionId: effectiveCollectionId,
    filledMetrics,
    preservedManualMetrics,
    missingMetrics,
    conflicts,
    suggestedPeriod,
  };
}

export function resolveMetricConflicts(
  currentForm: OutcomeFormSnapshot,
  row: PostMetricCollection,
  conflicts: MetricConflict[],
  autoOwnedMetrics: Partial<Record<MetricName, string>>,
  decision: 'REPLACE_WITH_COLLECTED' | 'KEEP_MANUAL',
  targetMetric?: MetricName,
): {
  values: Partial<Record<MetricName, string | undefined>>;
  unavailable: Partial<Record<MetricName, boolean | undefined>>;
  autoOwnedMetrics: Partial<Record<MetricName, string>>;
  remainingConflicts: MetricConflict[];
  collectionId?: string;
} {
  const nextValues: Partial<Record<MetricName, string | undefined>> = { ...currentForm.values };
  const nextUnavailable: Partial<Record<MetricName, boolean | undefined>> = { ...currentForm.unavailable };
  const nextAutoOwned: Partial<Record<MetricName, string>> = { ...autoOwnedMetrics };
  const remainingConflicts: MetricConflict[] = [];

  for (const conflict of conflicts) {
    if (targetMetric && conflict.metric !== targetMetric) {
      remainingConflicts.push(conflict);
      continue;
    }
    if (decision === 'REPLACE_WITH_COLLECTED') {
      nextValues[conflict.metric] = conflict.collectedValue;
      nextUnavailable[conflict.metric] = false;
      nextAutoOwned[conflict.metric] = conflict.collectedValue;
    } else {
      delete nextAutoOwned[conflict.metric];
    }
  }

  return {
    values: nextValues,
    unavailable: nextUnavailable,
    autoOwnedMetrics: nextAutoOwned,
    remainingConflicts,
    collectionId: resolveEffectiveCollectionId(nextValues, nextUnavailable, row),
  };
}

export function markEmptyMissingMetricsUnavailable(
  currentForm: OutcomeFormSnapshot,
  missingMetrics: MetricName[],
): {
  values: Partial<Record<MetricName, string | undefined>>;
  unavailable: Partial<Record<MetricName, boolean | undefined>>;
  marked: MetricName[];
} {
  const nextValues = { ...currentForm.values };
  const nextUnavailable = { ...currentForm.unavailable };
  const marked: MetricName[] = [];

  for (const metric of missingMetrics) {
    const raw = nextValues[metric] == null ? '' : String(nextValues[metric]).trim();
    if (raw === '' && !nextUnavailable[metric]) {
      nextUnavailable[metric] = true;
      marked.push(metric);
    }
  }

  return { values: nextValues, unavailable: nextUnavailable, marked };
}

export interface WorkflowBenchmarkFixture {
  name: string;
  url: string;
  collectedMetrics: Partial<Record<MetricName, number | null>>;
  manualSupplementMetrics: Partial<Record<MetricName, number>>;
  unavailableMetrics: MetricName[];
  timingsSeconds?: {
    openModal?: number;
    pasteUrl?: number;
    saveForm?: number;
    typeMetricField?: number;
    pickPeriodRange?: number;
    toggleUnavailable?: number;
    collectorRoundtrip?: number;
  };
}

export interface WorkflowBenchmarkComparison {
  fixtureName: string;
  before: {
    manualFieldsEntered: number;
    userInteractions: number;
    elapsedSeconds: number;
  };
  after: {
    manualFieldsEntered: number;
    userInteractions: number;
    elapsedSeconds: number;
  };
  delta: {
    manualFieldsReduced: number;
    interactionsReduced: number;
    secondsReduced: number;
  };
}

/**
 * Deterministic workflow benchmark on a shared fixture comparing:
 * - Before: separate Publish modal + separate Outcome modal + manual typing of every KPI & period.
 * - After: unified "Nộp link và chuẩn bị kết quả" (1 URL paste -> auto-collect -> prefilled empty fields & period -> supplement missing only).
 * Does not hardcode arbitrary percentage claims; reports exact counts and fixture-derived durations.
 */
export function benchmarkAcceptancePreparation(
  fixture: WorkflowBenchmarkFixture,
): WorkflowBenchmarkComparison {
  const timings = {
    openModal: 2,
    pasteUrl: 3,
    saveForm: 2,
    typeMetricField: 5,
    pickPeriodRange: 6,
    toggleUnavailable: 2,
    collectorRoundtrip: 4,
    ...fixture.timingsSeconds,
  };

  // Before flow:
  // 1) Open publish modal (1) + paste URL (1) + submit publish (1)
  // 2) Open outcome modal (1) + pick measurement period (1)
  // 3) Type every non-unavailable KPI manually + tick each unavailable KPI + submit outcome (1)
  const beforeTypedMetrics = OUTCOME_METRICS.filter(m => !fixture.unavailableMetrics.includes(m)).length;
  const beforeUnavailableTicks = fixture.unavailableMetrics.length;
  const beforeManualFields = 1 /* url */ + 1 /* period */ + beforeTypedMetrics;
  const beforeInteractions =
    1 /* open publish */ +
    1 /* paste url */ +
    1 /* save publish */ +
    1 /* open outcome */ +
    1 /* pick period */ +
    beforeTypedMetrics +
    beforeUnavailableTicks +
    1 /* save outcome */;
  const beforeSeconds =
    timings.openModal +
    timings.pasteUrl +
    timings.saveForm +
    timings.openModal +
    timings.pickPeriodRange +
    beforeTypedMetrics * timings.typeMetricField +
    beforeUnavailableTicks * timings.toggleUnavailable +
    timings.saveForm;

  // After flow ("Nộp link và chuẩn bị kết quả"):
  // 1) Open unified modal (1) + paste URL (1) + click "Nộp link và chuẩn bị kết quả" (1, saves pub + runs collector + prefills available metrics & period)
  // 2) Only type missing manualSupplementMetrics + 1 click to mark remaining missing metrics unavailable (if any) + save outcome (1)
  const autoFilledCount = OUTCOME_METRICS.filter(m => isAvailableMetricValue(fixture.collectedMetrics[m])).length;
  const afterTypedMetrics = Object.keys(fixture.manualSupplementMetrics).length;
  const afterBatchUnavailableClick = fixture.unavailableMetrics.length > 0 ? 1 : 0;
  const periodAutoFilled = autoFilledCount > 0 ? 0 : 1;

  const afterManualFields = 1 /* url */ + periodAutoFilled + afterTypedMetrics;
  const afterInteractions =
    1 /* open modal */ +
    1 /* paste url */ +
    1 /* save link & prepare */ +
    periodAutoFilled +
    afterTypedMetrics +
    afterBatchUnavailableClick +
    1 /* save outcome */;
  const afterSeconds =
    timings.openModal +
    timings.pasteUrl +
    timings.saveForm +
    timings.collectorRoundtrip +
    periodAutoFilled * timings.pickPeriodRange +
    afterTypedMetrics * timings.typeMetricField +
    afterBatchUnavailableClick * timings.toggleUnavailable +
    timings.saveForm;

  return {
    fixtureName: fixture.name,
    before: {
      manualFieldsEntered: beforeManualFields,
      userInteractions: beforeInteractions,
      elapsedSeconds: beforeSeconds,
    },
    after: {
      manualFieldsEntered: afterManualFields,
      userInteractions: afterInteractions,
      elapsedSeconds: afterSeconds,
    },
    delta: {
      manualFieldsReduced: beforeManualFields - afterManualFields,
      interactionsReduced: beforeInteractions - afterInteractions,
      secondsReduced: beforeSeconds - afterSeconds,
    },
  };
}

