import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/pages/collaboration/videoFeedbackUtils.ts', import.meta.url), 'utf8')
  .replace(/^import .*;\r?\n/gm, '')
  .replace(/export /g, '');
const context = vm.createContext({});
vm.runInContext(
  stripTypeScriptTypes(source)
  + '\nglobalThis.api = { formatVideoTimestamp, sortSubmissionComments, mergeSubmissionComments, formatTimestampFeedbackReason };',
  context,
);
const {
  formatVideoTimestamp,
  sortSubmissionComments,
  mergeSubmissionComments,
  formatTimestampFeedbackReason,
} = context.api;

test('formatVideoTimestamp formats seconds into MM:SS and HH:MM:SS cleanly', () => {
  assert.equal(formatVideoTimestamp(0), '00:00');
  assert.equal(formatVideoTimestamp(15), '00:15');
  assert.equal(formatVideoTimestamp(15.9), '00:15');
  assert.equal(formatVideoTimestamp(75), '01:15');
  assert.equal(formatVideoTimestamp(3665), '01:01:05');
  assert.equal(formatVideoTimestamp(-5), '00:00');
});

test('sortSubmissionComments orders comments chronologically by timestampSeconds then createdAt', () => {
  const unsorted = [
    { id: 'c3', submissionId: 's1', timestampSeconds: 42, content: 'CTA cuối', actorRole: 'BRAND', createdAt: '2026-12-04T01:00:00Z' },
    { id: 'c2', submissionId: 's1', timestampSeconds: 15, content: 'Em đã chỉnh lại', actorRole: 'CREATOR', createdAt: '2026-12-04T01:02:00Z' },
    { id: 'c1', submissionId: 's1', timestampSeconds: 15, content: 'Cảnh 00:15 hơi tối', actorRole: 'BRAND', createdAt: '2026-12-04T01:01:00Z' },
  ];
  const sorted = sortSubmissionComments(unsorted);
  assert.deepEqual(Array.from(sorted, item => item.id), ['c1', 'c2', 'c3']);
});

test('mergeSubmissionComments deduplicates by id and preserves sorted order', () => {
  const initial = [
    { id: 'c1', submissionId: 's1', timestampSeconds: 30, content: 'Âm lượng nhạc nền', actorRole: 'BRAND', createdAt: '2026-12-04T01:00:00Z' },
  ];
  const incoming = [
    { id: 'c1', submissionId: 's1', timestampSeconds: 30, content: 'Âm lượng nhạc nền', actorRole: 'BRAND', createdAt: '2026-12-04T01:00:00Z' },
    { id: 'c2', submissionId: 's1', timestampSeconds: 15, content: 'Góc máy mở hộp', actorRole: 'BRAND', createdAt: '2026-12-04T01:01:00Z' },
  ];
  const merged = mergeSubmissionComments(initial, incoming);
  assert.equal(merged.length, 2);
  assert.deepEqual(Array.from(merged, item => item.timestampSeconds), [15, 30]);
});

test('formatTimestampFeedbackReason builds multi-line revision summary with [MM:SS] prefixes', () => {
  const comments = [
    { id: 'c2', submissionId: 's1', timestampSeconds: 42, content: 'Bổ sung mã giảm giá trên màn hình', actorRole: 'BRAND', createdAt: '2026-12-04T01:01:00Z' },
    { id: 'c1', submissionId: 's1', timestampSeconds: 15, content: 'Tăng sáng cảnh cận sản phẩm', actorRole: 'BRAND', createdAt: '2026-12-04T01:00:00Z' },
  ];
  assert.equal(
    formatTimestampFeedbackReason(comments, ''),
    '[00:15] Tăng sáng cảnh cận sản phẩm\n[00:42] Bổ sung mã giảm giá trên màn hình',
  );
  assert.equal(
    formatTimestampFeedbackReason(comments, 'Nhờ bạn chỉnh 2 điểm sau:'),
    'Nhờ bạn chỉnh 2 điểm sau:\n[00:15] Tăng sáng cảnh cận sản phẩm\n[00:42] Bổ sung mã giảm giá trên màn hình',
  );
});
