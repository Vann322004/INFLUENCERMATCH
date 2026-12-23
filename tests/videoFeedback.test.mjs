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
  + '\nglobalThis.api = { formatVideoTimestamp, sortSubmissionComments, mergeSubmissionComments, formatTimestampFeedbackReason, resolveSubmissionVideos, resolveSubmissionUrls };',
  context,
);
const {
  formatVideoTimestamp,
  sortSubmissionComments,
  mergeSubmissionComments,
  formatTimestampFeedbackReason,
  resolveSubmissionVideos,
  resolveSubmissionUrls,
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

test('multi-video helpers resolve ordered videos/urls and format [Video N - MM:SS] feedback lines', () => {
  const videos = resolveSubmissionVideos({
    videoFileName: 'hook.mp4',
    videoSizeBytes: 1200000,
    videos: [
      { index: 1, fileName: 'main-review.mp4', sizeBytes: 3400000 },
      { index: 0, fileName: 'hook.mp4', sizeBytes: 1200000 },
    ],
  });
  assert.deepEqual(JSON.parse(JSON.stringify(videos.map(v => v.fileName))), ['hook.mp4', 'main-review.mp4']);

  const legacySingle = resolveSubmissionVideos({
    videoFileName: 'single.mp4',
    videoSizeBytes: 900000,
  });
  assert.equal(legacySingle.length, 1);
  assert.equal(legacySingle[0].fileName, 'single.mp4');

  const urls = resolveSubmissionUrls({
    url: 'https://drive.google.com/file/d/1',
    urls: ['https://drive.google.com/file/d/1', 'https://drive.google.com/file/d/2'],
  });
  assert.equal(urls.length, 2);

  const multiComments = [
    { id: 'm2', submissionId: 's1', videoIndex: 1, timestampSeconds: 10, content: 'Chỉnh màu cảnh thử serum', actorRole: 'BRAND', createdAt: '2026-12-04T01:01:00Z' },
    { id: 'm1', submissionId: 's1', videoIndex: 0, timestampSeconds: 5, content: 'Tăng âm lượng lời chào đầu', actorRole: 'BRAND', createdAt: '2026-12-04T01:00:00Z' },
  ];
  assert.equal(
    formatTimestampFeedbackReason(multiComments, '', 2),
    '[Video 1 - 00:05] Tăng âm lượng lời chào đầu\n[Video 2 - 00:10] Chỉnh màu cảnh thử serum',
  );
});
