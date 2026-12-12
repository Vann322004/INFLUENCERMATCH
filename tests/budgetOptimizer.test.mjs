import test from 'node:test';
import assert from 'node:assert/strict';
import { optimizeCreatorsByBudget } from '../src/utils/budgetOptimizer.ts';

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
