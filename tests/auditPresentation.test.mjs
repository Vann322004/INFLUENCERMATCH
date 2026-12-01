import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';
const source = readFileSync(new URL('../src/services/auditPresentation.ts', import.meta.url), 'utf8').replace(/export /g, '');
const context = vm.createContext({ URL });
vm.runInContext(stripTypeScriptTypes(source) + '\nglobalThis.api = { auditOutcome, auditRecommendation, auditActionLabel };', context);
const { auditOutcome, auditRecommendation, auditActionLabel } = context.api;

test('a positive database proposal is not an approved creator', () => {
  const item = { status: 'PROPOSED_RECLASSIFICATION', requiresHumanReview: true, verdict: 'KOC' };
  assert.equal(auditOutcome(item), 'review');
  assert.equal(auditRecommendation(item), 'valid');
});
test('recognizes backend junk flags and retains insufficient-evidence priority', () => {
  assert.equal(auditRecommendation({ isJunkOrShop: true, verdict: 'JUNK_SHOP_OR_SPAM' }), 'excluded');
  assert.equal(auditRecommendation({ isJunk: true }), 'excluded');
  assert.equal(auditRecommendation({ isJunkOrShop: true, decision: 'SKIP_INSUFFICIENT' }), 'review');
  assert.equal(auditRecommendation({ creatorType: 'KOC', verdict: 'NEEDS_REVIEW' }), 'review');
  assert.equal(auditRecommendation({}), 'review');
});
test('preview never claims to apply actions; staging quarantine does not claim search removal', () => {
  assert.equal(auditActionLabel({ actionTaken: 'UPDATED_JAVA_BACKEND' }, true), 'Chưa thay đổi dữ liệu');
  assert.equal(auditActionLabel({ actionTaken: 'QUARANTINED_IN_STAGING' }), 'Đã cách ly ở kho chờ duyệt');
  assert.equal(auditActionLabel({ actionTaken: 'PROPOSED_RECLASSIFICATION' }), 'Chỉ đề xuất, chưa áp dụng');
  assert.equal(auditActionLabel({ actionTaken: 'UNRECOGNIZED' }), 'Chưa ghi nhận thay đổi');
});
