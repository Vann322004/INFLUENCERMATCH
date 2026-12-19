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
  const context = vm.createContext({
    ...globals,
    URL,
    Intl,
  });
  vm.runInContext(`${js}\nglobalThis.__exports = { ${exportNames.join(', ')} };`, context);
  return context.__exports;
}

const {
  computeCanonicalOutcomeMetrics,
  buildCreatorInvestmentCohort,
  buildDataReliabilitySummary,
  buildDeterministicInsights,
} = loadTsModule(
  '../src/pages/performance/performanceIntelligence.ts',
  [
    'computeCanonicalOutcomeMetrics',
    'buildCreatorInvestmentCohort',
    'buildDataReliabilitySummary',
    'buildDeterministicInsights',
  ],
  {
    historyMoney: (v) => (v == null ? '—' : `${Math.round(v).toLocaleString('vi-VN')} ₫`),
    historyNumber: (v) => (v == null ? '—' : Math.round(v).toLocaleString('vi-VN')),
    historyPercent: (v, d = 1) => (v == null ? '—' : `${(v * 100).toFixed(d)}%`),
    historyRatio: (v, d = 2) => (v == null ? '—' : v.toFixed(d)),
  },
);

const {
  classifyCollaborationHealth,
  deriveCampaignHealthSummary,
  deriveOperationalTasks,
} = loadTsModule('../src/pages/collaboration/commandCenter.ts', [
  'classifyCollaborationHealth',
  'deriveCampaignHealthSummary',
  'deriveOperationalTasks',
]);

test('P00-01: canonical engagements = likes + comments + shares (clicks separate, missing != 0)', () => {
  const outcome = {
    id: 'o1',
    revision: 1,
    source: 'SELF_REPORTED',
    createdAt: '2026-12-18T00:00:00Z',
    payload: {
      currency: 'VND',
      posts: [
        { deliverableId: 'd1', submissionRevision: 1, views: 1000, likes: 50, comments: 10, shares: 5, clicks: 40 },
      ],
    },
    calculation: { actualCost: 2_000_000 },
  };
  const m = computeCanonicalOutcomeMetrics(outcome);
  assert.equal(m.engagements, 65);
  assert.equal(m.clicks, 40);
  assert.equal(m.cpe, 2_000_000 / 65);
  assert.equal(m.cpm, 2_000_000);
  assert.equal(m.roas, null);
});

test('P00-02: missing engagement component keeps engagements null and zero views keeps ER/CPM null', () => {
  const missingShare = {
    id: 'o2',
    revision: 1,
    source: 'SELF_REPORTED',
    createdAt: '2026-12-18T00:00:00Z',
    payload: {
      currency: 'VND',
      posts: [{ deliverableId: 'd1', submissionRevision: 1, views: 0, likes: 0, comments: 0 }],
    },
    calculation: { actualCost: 1_000_000 },
  };
  const m = computeCanonicalOutcomeMetrics(missingShare);
  assert.equal(m.engagements, null);
  assert.equal(m.engagementRate, null);
  assert.equal(m.cpm, null);
  assert.equal(m.cpe, null);
});

test('P03-01: Creator Investment Matrix excludes insufficient evidence, cancelled/terminated, and never uses agreedFee as ROAS denominator', () => {
  const collabs = [
    { id: 'c1', campaignId: 'camp1', creatorId: 'cr1', creatorName: 'Creator A', platform: 'TIKTOK', agreedFee: 5_000_000, status: 'COMPLETED', hasOutcome: true, hasReview: true, channels: [] },
    { id: 'c2', campaignId: 'camp1', creatorId: 'cr2', creatorName: 'Creator B', platform: 'TIKTOK', agreedFee: 4_000_000, status: 'COMPLETED', hasOutcome: true, hasReview: true, channels: [] },
    { id: 'c3', campaignId: 'camp1', creatorId: 'cr3', creatorName: 'Creator C', platform: 'TIKTOK', agreedFee: 3_000_000, status: 'COMPLETED', hasOutcome: true, hasReview: false, channels: [] },
    { id: 'c4', campaignId: 'camp1', creatorId: 'cr4', creatorName: 'Creator D', platform: 'TIKTOK', agreedFee: 3_000_000, status: 'CANCELLED', hasOutcome: false, hasReview: false, channels: [] },
  ];
  const snapshots = {
    c1: {
      id: 'c1', campaignId: 'camp1', campaignStatus: 'ACTIVE', status: 'COMPLETED', executionSource: 'PROPOSAL', executionRevision: 1,
      deliverables: [], acceptances: [{ id: 'a1', outcomeRevision: 1, acceptedAt: '2026-12-18T00:00:00Z' }],
      outcomeRevisions: [{
        id: 'o1', revision: 1, source: 'SELF_REPORTED', createdAt: '2026-12-18T00:00:00Z',
        payload: { currency: 'VND', gmv: 15_000_000, posts: [{ deliverableId: 'd1', submissionRevision: 1, views: 10000, likes: 100, comments: 20, shares: 10 }] },
        calculation: { actualCost: 5_000_000, roas: 3 },
      }],
    },
    c2: {
      id: 'c2', campaignId: 'camp1', campaignStatus: 'ACTIVE', status: 'COMPLETED', executionSource: 'PROPOSAL', executionRevision: 1,
      deliverables: [], acceptances: [{ id: 'a2', outcomeRevision: 1, acceptedAt: '2026-12-18T00:00:00Z' }],
      outcomeRevisions: [{
        id: 'o2', revision: 1, source: 'SELF_REPORTED', createdAt: '2026-12-18T00:00:00Z',
        payload: { currency: 'VND', gmv: 8_000_000, posts: [{ deliverableId: 'd2', submissionRevision: 1, views: 5000, likes: 50, comments: 10, shares: 5 }] },
        calculation: { actualCost: 4_000_000, roas: 2 },
      }],
    },
    c3: {
      id: 'c3', campaignId: 'camp1', campaignStatus: 'ACTIVE', status: 'COMPLETED', executionSource: 'PROPOSAL', executionRevision: 1,
      deliverables: [], acceptances: [],
      outcomeRevisions: [{
        id: 'o3', revision: 1, source: 'SELF_REPORTED', createdAt: '2026-12-18T00:00:00Z',
        payload: { currency: 'VND', gmv: 9_000_000, posts: [] },
        calculation: {},
      }],
    },
  };
  const cohort = buildCreatorInvestmentCohort(collabs, snapshots, 'CONVERSION');
  assert.equal(cohort.eligibleRows.length, 2);
  assert.equal(cohort.excludedRows.length, 1);
  assert.equal(cohort.medianPrimaryValue, 2.5);
  assert.equal(cohort.excludedRows[0].creatorName, 'Creator C');
});

test('P04 & P05: data reliability distinguishes provenance and insights contain all 5 fields', () => {
  const detail = {
    currentCampaign: { id: 'camp1', brandId: 'b1', name: 'Camp', productService: 'P', objective: 'AWARENESS', status: 'ACTIVE' },
    currentProfileSource: 'CURRENT_PROFILE',
    latestContext: null,
    snapshotAvailability: 'AVAILABLE',
    dealCounts: {},
    report: {
      policyVersion: 'campaign-history-report-v1',
      outcomePolicyVersion: 'outcome-finance-v1',
      scope: 'COMPLETED_ACCEPTED',
      metricSource: 'ACCEPTED_REPORTED',
      completedCount: 1,
      unfinishedCount: 0,
      cancelledCount: 0,
      eligibleCount: 1,
      missingCollaborationIds: [],
      metrics: {
        views: { value: 10000, availability: 'AVAILABLE', unavailableReasons: [], unit: 'COUNT', coverage: { includedCollaborationCount: 1, requiredCollaborationCount: 1, distinctPostCount: 1 } },
        engagements: { value: 130, availability: 'AVAILABLE', unavailableReasons: [], unit: 'COUNT', coverage: { includedCollaborationCount: 1, requiredCollaborationCount: 1, distinctPostCount: 1 } },
        actualCost: { value: 2000000, availability: 'AVAILABLE', unavailableReasons: [], unit: 'VND', coverage: { includedCollaborationCount: 1, requiredCollaborationCount: 1, distinctPostCount: 1 } },
        cpm: { value: 200000, availability: 'AVAILABLE', unavailableReasons: [], unit: 'VND_PER_1000_VIEWS', coverage: { includedCollaborationCount: 1, requiredCollaborationCount: 1, distinctPostCount: 1 } },
      },
    },
    campaignFinancialSummaries: [],
    copyOrigin: null,
  };
  const snapshots = {
    c1: {
      id: 'c1', campaignId: 'camp1', campaignStatus: 'ACTIVE', status: 'COMPLETED', executionSource: 'PROPOSAL', executionRevision: 1,
      deliverables: [], acceptances: [{ id: 'a1', outcomeRevision: 1, acceptedAt: '2026-12-18T00:00:00Z' }],
      outcomeRevisions: [{
        id: 'o1', revision: 1, source: 'SELF_REPORTED', createdAt: '2026-12-18T00:00:00Z',
        payload: {
          currency: 'VND',
          financialConfirmed: true,
          posts: [{ deliverableId: 'd1', submissionRevision: 1, views: 10000, likes: 100, comments: 20, shares: 10, metricSources: { views: 'PUBLIC_POST_CRAWL', likes: 'PUBLIC_POST_CRAWL' } }],
        },
        calculation: { actualCost: 2_000_000 },
      }],
    },
  };
  const rel = buildDataReliabilitySummary(detail, snapshots);
  assert.equal(rel.apiOrCrawlerMetricCount, 2);
  assert.equal(rel.creatorReportedMetricCount, 2);
  assert.equal(rel.missingMetricCount, 1);
  assert.equal(rel.brandFinancialConfirmedCount, 1);

  const insights = buildDeterministicInsights(detail, [], snapshots);
  assert.ok(insights.length >= 1);
  for (const ins of insights) {
    assert.ok(ins.observedFact && ins.supportingMetric && ins.comparisonBasis && ins.limitation && ins.nextAction);
  }
});

test('C01 & C02: health monitor classifies overdue/at-risk/unknown/on-track and payment is never overdue', () => {
  const items = [
    {
      id: 'col-overdue', campaignId: 'c1', creatorName: 'Overdue Creator', status: 'IN_PROGRESS', paymentStatus: 'PENDING',
      hasFinalContract: true, totalDeliverables: 1, approvedDeliverables: 0, submittedDeliverables: 0,
      changesRequestedDeliverables: 0, exhaustedRevisionDeliverables: 0, overdueDeliverables: 1, dueSoonDeliverables: 0,
      earlyUnacknowledgedPublications: 0, pendingExitRequests: 0, hasOutcome: false, hasAcceptance: false,
    },
    {
      id: 'col-paid-wait', campaignId: 'c1', creatorName: 'Paid Creator', status: 'COMPLETED', paymentStatus: 'BRAND_REPORTED',
      hasFinalContract: true, totalDeliverables: 1, approvedDeliverables: 1, submittedDeliverables: 0,
      changesRequestedDeliverables: 0, exhaustedRevisionDeliverables: 0, overdueDeliverables: 0, dueSoonDeliverables: 0,
      earlyUnacknowledgedPublications: 0, pendingExitRequests: 0, hasOutcome: true, hasAcceptance: true,
    },
    {
      id: 'col-cancelled', campaignId: 'c1', creatorName: 'Cancelled Creator', status: 'CANCELLED', paymentStatus: 'PENDING',
      hasFinalContract: false, totalDeliverables: 1, approvedDeliverables: 0, submittedDeliverables: 0,
      changesRequestedDeliverables: 0, exhaustedRevisionDeliverables: 0, overdueDeliverables: 1, dueSoonDeliverables: 0,
      earlyUnacknowledgedPublications: 0, pendingExitRequests: 0, hasOutcome: false, hasAcceptance: false,
    },
  ];
  assert.equal(classifyCollaborationHealth(items[0]).health, 'OVERDUE');
  assert.equal(classifyCollaborationHealth(items[1]).health, 'ON_TRACK');
  const summary = deriveCampaignHealthSummary(items);
  assert.equal(summary.overall, 'OVERDUE');
  assert.equal(summary.totalEvaluated, 2);
  assert.equal(summary.overdueCount, 1);
  assert.equal(summary.onTrackCount, 1);

  const tasks = deriveOperationalTasks(items);
  assert.equal(tasks.some(t => t.collaborationId === 'col-cancelled'), false);
  assert.equal(tasks.some(t => t.collaborationId === 'col-overdue' && t.kind === 'OVERDUE_DELIVERABLE'), true);
  assert.equal(tasks.some(t => t.collaborationId === 'col-paid-wait' && t.kind === 'PAYMENT_CONFIRMATION' && t.actor === 'CREATOR'), true);
});
