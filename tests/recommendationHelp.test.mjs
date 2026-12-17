import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';
const source = readFileSync(new URL('../src/components/campaign/recommendationHelp.ts', import.meta.url), 'utf8')
  .replace(/^import type .*;\r?\n/gm, '').replace('export function', 'function');
const ctx = vm.createContext({});
vm.runInContext(stripTypeScriptTypes(source) + '\nglobalThis.help = recommendationHelp;', ctx);
test('missing scores remain unknown', () => {
  const h = ctx.help({});
  assert.match(h.M1.join(' '), /chưa có kết quả M1/);
  assert.match(h.M2.join(' '), /Chưa đủ dữ liệu/);
  assert.match(h.M3.join(' '), /Chưa có điểm/);
  assert.match(h.M4.join(' '), /chưa có điểm M4/);
});
test('zero is a valid score', () => {
  const h = ctx.help({ scoreBreakdown: { m2Score: 0, m3Score: 0, m4EffectiveScore: 0 } });
  assert.doesNotMatch(h.M2.join(' '), /Chưa đủ dữ liệu/);
  assert.doesNotMatch(h.M3.join(' '), /Chưa có điểm/);
  assert.doesNotMatch(h.M4.join(' '), /chưa có điểm M4/);
});
test('M1 separates missing history from missing timing evidence and compacts coverage', () => {
  const h = ctx.help({ scoreBreakdown: { m1Availability: 'UNAVAILABLE', eligibleEvaluatedCollaborations: 7,
    distinctBrandCount: 2, tAvailability: 'UNAVAILABLE', m1EvidenceWarnings: ['T_COVERAGE: 1/7 raw technical policy', 'K_COVERAGE: 7/7 raw technical policy'] } });
  assert.match(h.M1.join(' '), /thời điểm nộp bài/);
  assert.match(h.M1.join(' '), /thời hạn 1\/7/);
  assert.doesNotMatch(h.M1.join(' '), /raw|T_COVERAGE|Cần ít nhất 3 hợp tác/);
  assert.match(ctx.help({scoreBreakdown: {m1Availability: 'UNAVAILABLE', eligibleEvaluatedCollaborations: 2, distinctBrandCount: 1}}).M1.join(' '), /Cần ít nhất 3 hợp tác/);
});
test('M4 handles each source and read failures with concise explanations', () => {
  for (const source of ['DIRECT_BRAND_CREATOR', 'COHORT_PLATFORM_NICHE', 'COHORT_PLATFORM_ONLY', 'EXPLICIT_FALLBACK']) {
    const h=ctx.help({scoreBreakdown:{m4Source:source,m4Score:50}});
    assert.doesNotMatch(h.M4.join(' '), /Chưa có thông tin nguồn/);
    assert.ok(h.M4.join(' ').length < 500);
  }
  assert.match(ctx.help({}, {m4HistoryReadStatus:'READ_FAILED'}).M4.join(' '), /không đọc được lịch sử/);
  assert.match(ctx.help({}, {m4HistoryReadStatus:'EMPTY'}).M4.join(' '), /Chưa có đánh giá lịch sử/);
});
