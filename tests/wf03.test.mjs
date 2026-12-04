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
  const ctx = vm.createContext({ URL, Math, Number, String, Boolean, Date, Intl, Map, Set, Object, Array, Promise, ...globals });
  vm.runInContext(`${js}\nglobalThis.__exports = { ${exportNames.join(', ')} };`, ctx);
  return ctx.__exports;
}

const feedbackUtils = loadTsModule(
  '../src/pages/collaboration/videoFeedbackUtils.ts',
  ['formatVideoTimestamp', 'sortSubmissionComments', 'mergeSubmissionComments', 'formatTimestampFeedbackReason'],
);

const metricsList = ['views', 'clicks', 'likes', 'comments', 'shares'];
const currentPublication = unit =>
  unit.publications.find(pub => pub.submissionRevision === unit.submissionRevision);
const measurementFor = (outcome, unit) =>
  outcome?.posts.find(post => post.deliverableId === unit.id && post.submissionRevision === unit.submissionRevision);

const progressUtils = loadTsModule(
  '../src/pages/collaboration/collaborationProgress.ts',
  ['sortDeliverables', 'acceptanceReadiness'],
  { currentPublication, measurementFor, metrics: metricsList },
);

// Extract pure payload builders from ExecutionForms.tsx without JSX components
const execFormsRaw = readFileSync(new URL('../src/pages/collaboration/ExecutionForms.tsx', import.meta.url), 'utf8');
const execFormsPureSlice = execFormsRaw.slice(0, execFormsRaw.indexOf('function EditReason()'))
  .replace(/^import[\s\S]*?from\s+['"][^'"]+['"];\r?\n/gm, '')
  .replace(/export\s+(function|const|interface|type)\s+/g, '$1 ');
const execFormsCtx = vm.createContext({
  URL, Number, String, Boolean, Intl, Object, Array, Promise,
  dayjs: v => ({ isValid: () => !Number.isNaN(Date.parse(v)), format: () => v, toISOString: () => new Date(v).toISOString() }),
});
vm.runInContext(
  `${stripTypeScriptTypes(execFormsPureSlice)}\nglobalThis.__exports = { outcomePayload, financePayload };`,
  execFormsCtx,
);
const { outcomePayload, financePayload } = execFormsCtx.__exports;

// Load collaborationService with mocked apiClient
function createServiceWithMock(postImpl) {
  const raw = readFileSync(new URL('../src/services/api/collaborationService.ts', import.meta.url), 'utf8')
    .replace(/^import[\s\S]*?from\s+['"][^'"]+['"];\r?\n/gm, '')
    .replace(/import\(['"][^'"]+['"]\)\./g, '')
    .replace(/export\s+(async\s+function|function|const|interface|type)\s+/g, '$1 ');
  const ctx = vm.createContext({
    URL, Math, Number, String, Boolean, Object, Array, Promise, XMLHttpRequest: function XMLHttpRequest() {}, DOMException,
    uploadImage: async () => ({}),
    campaignService: { getAllCampaigns: async () => [] },
    apiClient: { get: async () => ({ data: { data: [] } }), post: postImpl },
  });
  vm.runInContext(`${stripTypeScriptTypes(raw)}\nglobalThis.__service = collaborationService;`, ctx);
  return ctx.__service;
}

// 1. FE-WF03-01: formatVideoTimestamp
test('FE-WF03-01: formatVideoTimestamp handles normal, boundary (0s, >=3600s), and negative/NaN inputs', () => {
  assert.equal(feedbackUtils.formatVideoTimestamp(15.8), '00:15');
  assert.equal(feedbackUtils.formatVideoTimestamp(0), '00:00');
  assert.equal(feedbackUtils.formatVideoTimestamp(3665), '01:01:05');
  assert.equal(feedbackUtils.formatVideoTimestamp(-10), '00:00');
  assert.equal(feedbackUtils.formatVideoTimestamp(Number.NaN), '00:00');
});

// 2. FE-WF03-02: mergeSubmissionComments
test('FE-WF03-02: mergeSubmissionComments deduplicates by id and sorts chronologically', () => {
  assert.equal(feedbackUtils.mergeSubmissionComments([], []).length, 0);
  const s1 = [
    { id: 'c2', submissionId: 'sub1', timestampSeconds: 42, content: 'CTA cuối', actorRole: 'BRAND', createdAt: '2026-12-04T01:00:00Z' },
    { id: 'c1', submissionId: 'sub1', timestampSeconds: 15, content: 'Tăng sáng', actorRole: 'BRAND', createdAt: '2026-12-04T01:01:00Z' },
  ];
  const s2 = [
    { id: 'c1', submissionId: 'sub1', timestampSeconds: 15, content: 'Tăng sáng', actorRole: 'BRAND', createdAt: '2026-12-04T01:01:00Z' },
    { id: 'c3', submissionId: 'sub1', timestampSeconds: 15, content: 'Đã sửa sáng', actorRole: 'CREATOR', createdAt: '2026-12-04T01:02:00Z' },
  ];
  const merged = feedbackUtils.mergeSubmissionComments(s1, s2);
  assert.deepEqual(Array.from(merged, x => x.id), ['c1', 'c3', 'c2']);
});

// 3. FE-WF03-03: formatTimestampFeedbackReason
test('FE-WF03-03: formatTimestampFeedbackReason formats lines, preserves existing text, and caps at 2000 chars', () => {
  assert.equal(feedbackUtils.formatTimestampFeedbackReason([], '  Ghi chú chung  '), 'Ghi chú chung');
  const comments = [
    { id: '2', submissionId: 's', timestampSeconds: 42, content: 'Thêm CTA', actorRole: 'BRAND', createdAt: '2026-12-04T01:01:00Z' },
    { id: '1', submissionId: 's', timestampSeconds: 15, content: 'Chỉnh sáng', actorRole: 'BRAND', createdAt: '2026-12-04T01:00:00Z' },
  ];
  assert.equal(feedbackUtils.formatTimestampFeedbackReason(comments, ''), '[00:15] Chỉnh sáng\n[00:42] Thêm CTA');
  const longComment = [{ id: '9', submissionId: 's', timestampSeconds: 5, content: 'A'.repeat(2100), actorRole: 'BRAND', createdAt: '2026-12-04T01:00:00Z' }];
  assert.equal(feedbackUtils.formatTimestampFeedbackReason(longComment, 'Header').length, 2000);
});

// 4. FE-WF03-04: sortDeliverables
test('FE-WF03-04: sortDeliverables sorts by dueAt ascending, ties by id, and places invalid dates last', () => {
  const list = [
    { id: 'b-unit', dueAt: 'not-a-date' },
    { id: 'c-unit', dueAt: '2026-12-10T00:00:00Z' },
    { id: 'a-unit', dueAt: '2026-12-10T00:00:00Z' },
    { id: 'd-unit', dueAt: '2026-12-05T00:00:00Z' },
  ];
  const sorted = progressUtils.sortDeliverables(list);
  assert.deepEqual(Array.from(sorted, x => x.id), ['d-unit', 'a-unit', 'c-unit', 'b-unit']);
});

// 5. FE-WF03-05: acceptanceReadiness
test('FE-WF03-05: acceptanceReadiness validates plan, exit requests, deliverable status, KPIs, and VND cost confirmation', () => {
  const readyUnit = {
    id: 'u1',
    dueAt: '2026-12-20T00:00:00Z',
    status: 'APPROVED',
    submissionRevision: 2,
    publications: [{ id: 'p1', submissionRevision: 2, url: 'https://www.tiktok.com/@koc/video/1', earlyPublication: false, exceptionAcknowledged: false }],
  };
  const validLatest = {
    id: 'o1',
    revision: 1,
    payload: {
      currency: 'VND',
      financialConfirmed: true,
      posts: [{
        deliverableId: 'u1',
        submissionRevision: 2,
        periodStart: '2026-12-01T00:00:00Z',
        periodEnd: '2026-12-03T00:00:00Z',
        views: 1500,
        likes: 200,
        comments: 30,
        shares: 10,
        unavailableMetrics: ['clicks'],
      }],
    },
    calculation: { actualCost: 5000000 },
  };

  const ok = progressUtils.acceptanceReadiness({ deliverables: [readyUnit], exitRequests: [] }, validLatest);
  assert.equal(ok.issues.length, 0);
  assert.equal(ok.costConfirmed, true);

  // Open exit request + unconfirmed cost + unacknowledged early publication
  const blocked = progressUtils.acceptanceReadiness(
    {
      deliverables: [{
        ...readyUnit,
        status: 'SUBMITTED',
        publications: [{ id: 'p1', submissionRevision: 2, url: 'https://www.tiktok.com/@koc/video/1', earlyPublication: true, exceptionAcknowledged: false }],
      }],
      exitRequests: [{ id: 'ex1', resolvedAt: undefined }],
    },
    { ...validLatest, payload: { ...validLatest.payload, financialConfirmed: false } },
  );
  assert.equal(blocked.costConfirmed, false);
  assert.equal(blocked.issues.length, 3);
});

// 6. FE-WF03-06: outcomePayload
test('FE-WF03-06: outcomePayload maps declared integer metrics, unavailableMetrics, and zero boundary', () => {
  const p1 = { toISOString: () => '2026-12-01T00:00:00.000Z' };
  const p2 = { toISOString: () => '2026-12-02T00:00:00.000Z' };
  const built = outcomePayload({
    period: [p1, p2],
    views: '0',
    likes: '120',
    comments: '15',
    shares: '4',
    unavailable: { clicks: true },
    url: '  https://www.tiktok.com/@koc/video/99  ',
    reason: '  Cập nhật số liệu  ',
  }, { submissionRevision: 2 });

  assert.equal(built.submissionRevision, 2);
  assert.equal(built.views, 0);
  assert.equal(built.clicks, undefined);
  assert.deepEqual(Array.from(built.unavailableMetrics), ['clicks']);
  assert.equal(built.url, 'https://www.tiktok.com/@koc/video/99');
  assert.equal(built.reason, 'Cập nhật số liệu');
});

// 7. FE-WF03-07: financePayload
test('FE-WF03-07: financePayload filters blank cost rows, parses VND amounts, and defaults confirmation', () => {
  const p1 = { toISOString: () => '2026-12-01T00:00:00.000Z' };
  const p2 = { toISOString: () => '2026-12-02T00:00:00.000Z' };
  const built = financePayload({
    costs: [
      { description: '  Phí booking  ', amount: '5000000' },
      { description: '   ', amount: '' },
    ],
    gmv: '15000000',
    revenue: '',
    financialPeriod: [p1, p2],
    financialEvidence: '  https://drive.google.com/proof  ',
  });
  assert.equal(built.currency, 'VND');
  assert.equal(built.costs.length, 1);
  assert.equal(built.costs[0].description, 'Phí booking');
  assert.equal(built.costs[0].amount, 5000000);
  assert.equal(built.gmv, 15000000);
  assert.equal(built.revenue, undefined);
  assert.equal(built.financialConfirmed, false);
});

// 8. FE-WF03-08: collaborationService.addSubmissionComment
test('FE-WF03-08: addSubmissionComment sends Idempotency-Key header, unwraps ApiResponse, and propagates errors', async () => {
  let capturedCall = null;
  const service = createServiceWithMock(async (url, body, config) => {
    capturedCall = { url, body, config };
    return {
      data: {
        success: true,
        data: {
          id: 'cmt-1',
          submissionId: 'sub-1',
          timestampSeconds: body.timestampSeconds,
          content: body.content,
          actorRole: 'BRAND',
          createdAt: '2026-12-04T01:00:00Z',
        },
      },
    };
  });

  const saved = await service.addSubmissionComment('col-1', 'unit-1', 'sub-1', { timestampSeconds: 0, content: 'Mở đầu' }, 'idem-01');
  assert.equal(capturedCall.url, '/collaborations/col-1/deliverables/unit-1/submissions/sub-1/comments');
  assert.equal(capturedCall.config.headers['Idempotency-Key'], 'idem-01');
  assert.equal(saved.timestampSeconds, 0);

  const failingService = createServiceWithMock(async () => {
    throw new Error('Forbidden');
  });
  await assert.rejects(
    () => failingService.addSubmissionComment('col-1', 'unit-1', 'sub-1', { timestampSeconds: 15, content: 'Test' }, 'idem-02'),
    /Forbidden/,
  );
});

