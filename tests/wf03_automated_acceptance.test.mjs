import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

function loadTsModule(relPath, exportNames, globals = {}) {
  const raw = readFileSync(new URL(relPath, import.meta.url), 'utf8')
    .replace(/^import[\s\S]*?from\s+['"][^'"]+['"];\r?\n/gm, '')
    .replace(/^import\s+['"][^'"]+['"];\r?\n/gm, '')
    .replace(/export\s+(async\s+function|function|const|interface|type)\s+/g, '$1 ');
  const js = stripTypeScriptTypes(raw);
  const ctx = vm.createContext({
    URL,
    Math,
    Number,
    String,
    Boolean,
    Date,
    Intl,
    Map,
    Set,
    Promise,
    ...globals,
  });
  vm.runInContext(`${js}\nglobalThis.__exports = { ${exportNames.join(', ')} };`, ctx);
  return ctx.__exports;
}

const plain = value => JSON.parse(JSON.stringify(value));

const prep = loadTsModule(
  '../src/pages/collaboration/automatedOutcomePreparation.ts',
  [
    'COLLECTION_COOLDOWN_SECONDS',
    'COLLECTION_PENDING_TIMEOUT_SECONDS',
    'UPSTREAM_CACHE_TTL_SECONDS',
    'buildStableCollectKey',
    'initialAutoOwnedMetrics',
    'computeCooldownSeconds',
    'summarizeCollectionPreview',
    'resolveEffectiveCollectionId',
    'mergeCollectedMetrics',
    'resolveMetricConflicts',
    'markEmptyMissingMetricsUnavailable',
    'benchmarkAcceptancePreparation',
  ],
);

test('WF03-03-TC01 (Spec Example 4): fills empty views=12000 & real likes=0, preserves manual shares, never turns missing into 0', () => {
  const observation = {
    id: 'obs-1',
    publicationId: 'pub-1',
    status: 'SUCCEEDED',
    postUrl: 'https://www.tiktok.com/@creator/video/123456',
    requestedAt: '2026-12-19T10:00:00Z',
    collectedAt: '2026-12-19T10:00:03Z',
    postedAt: '2026-12-18T09:30:00Z',
    platform: 'TIKTOK',
    metrics: {
      views: 12000,
      likes: 0,
      // comments & shares missing (null/undefined)
    },
    metricStatus: {
      views: 'AVAILABLE',
      likes: 'AVAILABLE',
      comments: 'NOT_AVAILABLE',
      shares: 'NOT_SUPPORTED',
    },
  };

  const currentForm = {
    values: {
      views: '',
      likes: undefined,
      shares: '85', // manual input already typed by Creator
      comments: undefined,
      clicks: undefined,
    },
    unavailable: {},
    hasPeriod: false,
  };

  const merged = prep.mergeCollectedMetrics(currentForm, observation, {});

  assert.equal(merged.values.views, '12000');
  assert.equal(merged.values.likes, '0', 'Real 0 likes must be filled as "0"');
  assert.equal(merged.values.shares, '85', 'Manual shares must be preserved when collector is missing shares');
  assert.equal(merged.values.comments, undefined, 'Missing comments must NEVER become "0"');
  assert.equal(merged.values.clicks, undefined, 'Missing clicks must NEVER become "0"');
  assert.equal(merged.conflicts.length, 0);
  assert.equal(merged.collectionId, 'obs-1', 'collectionId and provenance must be preserved for partial + manual supplement');
  assert.deepEqual(plain(merged.suggestedPeriod), ['2026-12-18T09:30:00Z', '2026-12-19T10:00:03Z']);
});

test('WF03-03-TC02: conflict with manual value requires explicit confirmation before replacing or falling back to manual source', () => {
  const observation = {
    id: 'obs-2',
    publicationId: 'pub-1',
    status: 'SUCCEEDED',
    postUrl: 'https://www.tiktok.com/@creator/video/123456',
    requestedAt: '2026-12-19T11:00:00Z',
    collectedAt: '2026-12-19T11:00:02Z',
    metrics: {
      views: 15000,
      likes: 120,
    },
  };

  const currentForm = {
    values: {
      views: '',
      likes: '140', // manually entered value that conflicts with 120
      shares: '30',
    },
    unavailable: {},
    hasPeriod: true,
  };

  const merged = prep.mergeCollectedMetrics(currentForm, observation, {});
  assert.equal(merged.values.views, '15000', 'Empty views is still filled immediately');
  assert.equal(merged.values.likes, '140', 'Conflicting manual likes is NOT overwritten without confirmation');
  assert.equal(merged.conflicts.length, 1);
  assert.equal(merged.conflicts[0].metric, 'likes');
  assert.equal(merged.conflicts[0].manualValue, '140');
  assert.equal(merged.conflicts[0].collectedValue, '120');
  // Because likes=140 differs from observation likes=120, effective collectionId detaches until confirmed
  assert.equal(merged.collectionId, undefined);

  // Branch A: User confirms replacing manual value with collected value
  const replaced = prep.resolveMetricConflicts(
    { values: merged.values, unavailable: merged.unavailable },
    observation,
    merged.conflicts,
    merged.autoOwnedMetrics,
    'REPLACE_WITH_COLLECTED',
  );
  assert.equal(replaced.values.likes, '120');
  assert.equal(replaced.remainingConflicts.length, 0);
  assert.equal(replaced.collectionId, 'obs-2', 'collectionId provenance restored once conflict is replaced with observation');

  // Branch B: User keeps manual value -> fallback manual outcome without forged collectionId
  const kept = prep.resolveMetricConflicts(
    { values: merged.values, unavailable: merged.unavailable },
    observation,
    merged.conflicts,
    merged.autoOwnedMetrics,
    'KEEP_MANUAL',
  );
  assert.equal(kept.values.likes, '140');
  assert.equal(kept.remainingConflicts.length, 0);
  assert.equal(kept.collectionId, undefined, 'Detaches collectionId for clean SELF_REPORTED manual fallback');
});

test('WF03-03-TC03: refresh before acceptance updates prior auto-crawled metrics cleanly while preserving manual supplements', () => {
  const priorMeasurement = {
    deliverableId: 'u1',
    submissionRevision: 1,
    periodStart: '2026-12-18T00:00:00Z',
    periodEnd: '2026-12-19T00:00:00Z',
    collectionId: 'obs-old',
    views: 10000,
    likes: 50,
    shares: 25,
    unavailableMetrics: ['comments', 'clicks'],
    metricSources: {
      views: 'PUBLIC_POST_CRAWL',
      likes: 'PUBLIC_POST_CRAWL',
      shares: 'SELF_REPORTED',
    },
  };

  const autoOwned = prep.initialAutoOwnedMetrics(priorMeasurement);
  assert.deepEqual(plain(autoOwned), { views: '10000', likes: '50' });

  const refreshedObs = {
    id: 'obs-new',
    publicationId: 'pub-1',
    status: 'SUCCEEDED',
    postUrl: 'https://www.tiktok.com/@creator/video/123456',
    requestedAt: '2026-12-19T12:05:00Z',
    collectedAt: '2026-12-19T12:05:04Z',
    metrics: {
      views: 18500,
      likes: 95,
      // shares still missing from crawler
    },
  };

  const merged = prep.mergeCollectedMetrics(
    {
      values: { views: '10000', likes: '50', shares: '25' },
      unavailable: { comments: true, clicks: true },
      collectionId: 'obs-old',
      hasPeriod: true,
    },
    refreshedObs,
    autoOwned,
  );

  assert.equal(merged.values.views, '18500', 'Auto-owned views updates seamlessly without false conflict');
  assert.equal(merged.values.likes, '95', 'Auto-owned likes updates seamlessly without false conflict');
  assert.equal(merged.values.shares, '25', 'Manual SELF_REPORTED shares is preserved');
  assert.equal(merged.unavailable.comments, true);
  assert.equal(merged.unavailable.clicks, true);
  assert.equal(merged.conflicts.length, 0);
  assert.equal(merged.collectionId, 'obs-new', 'Updates collectionId to latest refreshed observation');
});

test('WF03-03-TC04: cooldown 60s, pending timeout 120s, blocked/partial preview, and stable idempotency keys', () => {
  assert.equal(prep.COLLECTION_COOLDOWN_SECONDS, 60);
  assert.equal(prep.COLLECTION_PENDING_TIMEOUT_SECONDS, 120);
  assert.equal(prep.UPSTREAM_CACHE_TTL_SECONDS, 300);

  const k1 = prep.buildStableCollectKey('c1', 'u1', 'p1', 4, 0);
  const k1Same = prep.buildStableCollectKey('c1', 'u1', 'p1', 4, 0);
  const kNextRev = prep.buildStableCollectKey('c1', 'u1', 'p1', 5, 0);
  const kNextAttempt = prep.buildStableCollectKey('c1', 'u1', 'p1', 4, 1);
  assert.equal(k1, k1Same);
  assert.notEqual(k1, kNextRev);
  assert.notEqual(k1, kNextAttempt);

  const baseMs = Date.parse('2026-12-19T12:00:00Z');
  const pendingRow = {
    id: 'obs-p',
    publicationId: 'p1',
    status: 'PENDING',
    postUrl: 'https://www.tiktok.com/@c/video/1',
    requestedAt: '2026-12-19T12:00:00Z',
  };
  const at30s = prep.summarizeCollectionPreview(pendingRow, baseMs + 30_000);
  assert.equal(at30s.state, 'PENDING');
  assert.equal(at30s.cooldownRemainingSeconds, 90);

  const at125s = prep.summarizeCollectionPreview(pendingRow, baseMs + 125_000);
  assert.equal(at125s.state, 'TIMEOUT');
  assert.equal(at125s.cooldownRemainingSeconds, 0);

  const blockedRow = {
    id: 'obs-b',
    publicationId: 'p1',
    status: 'FAILED',
    postUrl: 'https://www.tiktok.com/@c/video/1',
    requestedAt: '2026-12-19T12:00:00Z',
    errorCode: 'RATE_LIMITED',
    retryAfterSeconds: 90,
  };
  const blockedSummary = prep.summarizeCollectionPreview(blockedRow, baseMs + 20_000);
  assert.equal(blockedSummary.state, 'BLOCKED');
  assert.equal(blockedSummary.cooldownRemainingSeconds, 70);
});

test('WF03-03-TC05: markEmptyMissingMetricsUnavailable marks only empty missing fields and preserves manual inputs', () => {
  const result = prep.markEmptyMissingMetricsUnavailable(
    {
      values: { views: '12000', likes: '0', shares: '40', comments: '', clicks: undefined },
      unavailable: {},
    },
    ['shares', 'comments', 'clicks'],
  );
  assert.deepEqual(plain(result.marked), ['comments', 'clicks']);
  assert.equal(result.unavailable.shares, undefined);
  assert.equal(result.unavailable.comments, true);
  assert.equal(result.unavailable.clicks, true);
});

test('WF03-03-TC06 (Spec Section 6): deterministic benchmark on shared fixture measures fields, interactions, and time', () => {
  const comparison = prep.benchmarkAcceptancePreparation({
    name: 'tiktok-partial-crawl-fixture',
    url: 'https://www.tiktok.com/@creator/video/7649262001746758932',
    collectedMetrics: { views: 12000, likes: 0, comments: 34, shares: null, clicks: null },
    manualSupplementMetrics: { shares: 15 },
    unavailableMetrics: ['clicks'],
  });

  assert.equal(comparison.before.manualFieldsEntered, 6);
  assert.equal(comparison.after.manualFieldsEntered, 2);
  assert.ok(comparison.delta.manualFieldsReduced > 0);
  assert.ok(comparison.delta.interactionsReduced > 0);
  assert.ok(comparison.delta.secondsReduced > 0);
});
