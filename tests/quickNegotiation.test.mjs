import test from 'node:test';
import assert from 'node:assert/strict';
import { compareProposals, buildQuickAdjustmentFormValues } from '../src/pages/crm/quickNegotiation.ts';
const plain = value => JSON.parse(JSON.stringify(value));

const baseOffer = {
  revision: 2,
  kind: 'OFFER',
  fee: 5_000_000,
  currency: 'VND',
  terms: 'Giao file sạch HD',
  kpiType: 'VIEWS',
  kpiTarget: 10000,
  deliverables: [
    {
      creatorId: 'c1',
      contentType: 'TikTok Video',
      quantity: 2,
      dueAt: '2026-12-25T10:00:00Z',
      acceptanceChecklist: ['Gắn hashtag', 'Quay rõ sản phẩm'],
      maxRevisionRounds: 3,
    },
  ],
  createdAt: '2026-12-18T00:00:00Z',
};

test('single-field fee adjustment inherits deliverables, KPI, deadline and checklist', () => {
  const result = plain(
    buildQuickAdjustmentFormValues(
      baseOffer,
      ['fee'],
      { fee: 6_000_000, reason: 'Tăng thêm công quay' },
      iso => iso.slice(0, 10),
    ),
  );
  assert.equal(result.fee, 6_000_000);
  assert.equal(result.kpiType, 'VIEWS');
  assert.equal(result.kpiTarget, 10000);
  assert.equal(result.units[0].quantity, 2);
  assert.equal(result.units[0].dueAt, '2026-12-25');
  assert.equal(result.units[0].maxRevisionRounds, 3);
  assert.equal(result.units[0].checklist, 'Gắn hashtag\nQuay rõ sản phẩm');
  assert.ok(result.terms.includes('[Lý do điều chỉnh]: Tăng thêm công quay'));
});

test('single-field deadline adjustment inherits 5.5M fee and KPI', () => {
  const offer55 = { ...baseOffer, revision: 4, fee: 5_500_000 };
  const result = plain(
    buildQuickAdjustmentFormValues(
      offer55,
      ['schedule'],
      { dueDates: ['2026-12-28'], revisions: [3] },
      iso => iso.slice(0, 10),
    ),
  );
  assert.equal(result.fee, 5_500_000);
  assert.equal(result.units[0].dueAt, '2026-12-28');
  assert.equal(result.units[0].maxRevisionRounds, 3);
  assert.equal(result.kpiTarget, 10000);
});

test('compareProposals highlights fee diff, KPI change, and classifies updated deliverable without false remove+add', () => {
  const updated = {
    ...baseOffer,
    revision: 3,
    kind: 'COUNTEROFFER',
    fee: 6_000_000,
    deliverables: [
      {
        ...baseOffer.deliverables[0],
        contentType: 'TikTok Video 60s',
        dueAt: '2026-12-28T10:00:00Z',
      },
    ],
  };
  const diff = plain(compareProposals(updated, baseOffer));
  assert.equal(diff.feeChanged, true);
  assert.equal(diff.feeDiff, 1_000_000);
  assert.equal(diff.feePct, 20);
  assert.equal(diff.kpiChanged, false);
  assert.equal(diff.unitDiffs.length, 1);
  assert.equal(diff.unitDiffs[0].kind, 'UPDATED');
  assert.ok(diff.unitDiffs[0].detail.includes('TikTok Video → TikTok Video 60s'));
});

test('a time-only change on the same Vietnam date is visible', () => {
  const current = { ...baseOffer, deliverables: [{ ...baseOffer.deliverables[0], dueAt: '2026-12-25T11:00:00Z' }] };
  const change = compareProposals(current, baseOffer).unitDiffs[0];
  assert.equal(change.kind, 'UPDATED');
  assert.match(change.detail, /17:00.*18:00/);
});

test('percentage changes use comparable targets and retain fractional fee changes', () => {
  const previous = { ...baseOffer, fee: 2000000 };
  const updated = { ...previous, fee: 3330000, kpiTarget: 15000 };
  const result = compareProposals(updated, previous);
  assert.equal(result.feePct, 66.5);
  assert.equal(result.kpiDiff, 5000);
  assert.equal(result.kpiPct, 50);
  assert.equal(compareProposals(updated, {...previous, kpiTarget: 20000}).kpiPct, -25);
  for (const kpiTarget of [0, null, undefined])
    assert.equal(compareProposals(updated, {...previous, kpiTarget}).kpiPct, null);
  assert.equal(compareProposals(updated, {...previous, kpiType: 'LIKES'}).kpiDiff, null);
});
