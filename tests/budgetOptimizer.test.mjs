import test from 'node:test';
import assert from 'node:assert/strict';
import { optimizeCreatorsByBudget, resolveCandidatePrice } from '../src/utils/budgetOptimizer.ts';

const makeCand = (id, score, costVnd, confidenceScore = 0.8, platform = 'TIKTOK') => ({
  item: {
    creatorId: id,
    platform,
    displayName: `Creator ${id}`,
    userName: id,
    followers: 50000,
    niche: 'Beauty',
    finalScore: score,
    scoreBreakdown: { confidenceScore },
    reasoning: { summary: `Fit ${id}`, reasons: [], explanationAvailable: true, confidenceScore },
  },
  score,
  costVnd,
  priceSource: 'RATE_CARD',
  selectableForOutreach: true,
});

test('optimizeCreatorsByBudget supports MATCH, CONFIDENCE, and VALUE strategies', () => {
  const candidates = [
    makeCand('A', 92, 9_000_000, 0.3, 'TIKTOK'),
    makeCand('B', 85, 4_000_000, 0.95, 'INSTAGRAM'),
    makeCand('C', 80, 4_000_000, 0.9, 'FACEBOOK'),
  ];

  const matchRes = optimizeCreatorsByBudget(candidates, 9_000_000, { maxCreators: 1, strategy: 'MATCH' });
  assert.equal(matchRes.selected[0].item.creatorId, 'A');

  const confRes = optimizeCreatorsByBudget(candidates, 9_000_000, { maxCreators: 1, strategy: 'CONFIDENCE' });
  assert.equal(confRes.selected[0].item.creatorId, 'B');

  const valueRes = optimizeCreatorsByBudget(candidates, 9_000_000, { maxCreators: 2, strategy: 'VALUE' });
  assert.deepEqual(valueRes.selected.map(c => c.item.creatorId).sort(), ['B', 'C']);
});

test('optimizeCreatorsByBudget enforces pinnedIds and reports infeasibleReason when over budget', () => {
  const candidates = [
    makeCand('A', 95, 12_000_000, 0.9, 'TIKTOK'),
    makeCand('B', 85, 5_000_000, 0.9, 'INSTAGRAM'),
    makeCand('C', 80, 4_000_000, 0.9, 'FACEBOOK'),
  ];

  const pinnedOk = optimizeCreatorsByBudget(candidates, 10_000_000, {
    pinnedIds: new Set(['C']),
    strategy: 'MATCH',
  });
  assert.deepEqual(pinnedOk.selected.map(c => c.item.creatorId).sort(), ['B', 'C']);

  const pinnedFail = optimizeCreatorsByBudget(candidates, 10_000_000, {
    pinnedIds: new Set(['A']),
    strategy: 'MATCH',
  });
  assert.equal(pinnedFail.selected.length, 0);
  assert.ok(pinnedFail.infeasibleReason);
});

test('resolveCandidatePrice consumes Backend feeEstimate and rejects mixed rate cards without follower fallback', () => {
  const baseItem = {
    creatorId: 'c1',
    platform: 'TIKTOK',
    displayName: 'Creator 1',
    userName: 'c1',
    followers: 500_000,
    niche: 'Beauty',
    finalScore: 90,
  };

  const fromMedian = resolveCandidatePrice(
    {
      ...baseItem,
      feeEstimate: {
        source: 'HISTORICAL_MEDIAN',
        estimatedFeeVnd: 6_500_000,
        basis: 'Median of 3 comparable completed collaborations',
      },
    },
    undefined,
    {}
  );
  assert.equal(fromMedian.priceSource, 'HISTORICAL_MEDIAN');
  assert.equal(fromMedian.costVnd, 6_500_000);

  const quoteRequired = resolveCandidatePrice(
    {
      ...baseItem,
      feeEstimate: {
        source: 'QUOTE_REQUIRED',
        estimatedFeeVnd: null,
        basis: 'Insufficient evidence',
      },
    },
    [{ id: 'rc1', platform: 'TIKTOK', format: 'SHORT_VIDEO', name: 'Ignored', description: '', priceVnd: 2_000_000, turnaroundDays: 3, usageRightsDays: 30, deliverables: [] }],
    {}
  );
  assert.equal(quoteRequired.priceSource, 'QUOTE_REQUIRED');
  assert.equal(quoteRequired.costVnd, null);

  const legacyComboOnly = resolveCandidatePrice(
    baseItem,
    [{ id: 'rc-combo', platform: 'TIKTOK', format: 'COMBO', name: 'Combo', description: '', priceVnd: 9_000_000, turnaroundDays: 3, usageRightsDays: 30, deliverables: [] }],
    {}
  );
  assert.equal(legacyComboOnly.priceSource, 'QUOTE_REQUIRED');
  assert.equal(legacyComboOnly.costVnd, null);

  // GENERAL benchmark is informational by default and requires explicit opt-in
  const generalItem = {
    ...baseItem,
    creatorId: 'c-gen',
    followers: 50_001,
    feeEstimate: {
      source: 'MARKET_BENCHMARK',
      estimatedFeeVnd: 15_000_000,
      minFeeVnd: 10_000_000,
      maxFeeVnd: 20_000_000,
      benchmarkLevel: 'GENERAL',
      pricingConfidence: 'LOW',
      basis: 'Non-binding GENERAL cross-platform reference',
    },
  };
  const generalDefault = resolveCandidatePrice(generalItem, undefined, {});
  assert.equal(generalDefault.priceSource, 'QUOTE_REQUIRED');
  assert.equal(generalDefault.costVnd, null);
  assert.equal(generalDefault.informationalReferenceVnd, 15_000_000);

  const generalAccepted = resolveCandidatePrice(generalItem, undefined, {}, { acceptGeneralReference: true });
  assert.equal(generalAccepted.priceSource, 'MARKET_BENCHMARK');
  assert.equal(generalAccepted.costVnd, 15_000_000);
  assert.equal(generalAccepted.benchmarkLevel, 'GENERAL');
  assert.equal(generalAccepted.pricingConfidence, 'LOW');
});
