import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

function loadTsModule(relPath, mocks = {}, exportNames = []) {
  const raw = readFileSync(new URL(relPath, import.meta.url), 'utf8')
    .replace(/^import\s+type\s+[\s\S]*?from\s+['"][^'"]+['"];\r?\n/gm, '')
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];\r?\n/gm, '')
    .replace(/^export\s+type\s+\{[\s\S]*?\};?\r?\n/gm, '')
    .replace(/export\s+(?=(const|function|async\s+function|class)\b)/g, '');
  const js = stripTypeScriptTypes(raw);
  const context = vm.createContext({
    URL,
    URLSearchParams,
    Map,
    Set,
    Error,
    DOMException,
    Number,
    Array,
    crypto: globalThis.crypto,
    setTimeout,
    clearTimeout,
    ...mocks,
  });
  const suffix = `\nglobalThis.__exports = { ${exportNames.join(', ')} };`;
  vm.runInContext(js + suffix, context);
  return context.__exports;
}

const CID = '11111111-1111-1111-1111-111111111111';
const CR1 = '22222222-2222-2222-2222-222222222222';
const CR2 = '33333333-3333-3333-3333-333333333333';
const CR3 = '44444444-4444-4444-4444-444444444444';
const CR4 = '55555555-5555-5555-5555-555555555555';
const CR5 = '66666666-6666-6666-6666-666666666666';
const ITEM1 = '77777777-7777-7777-7777-777777777777';

// ============================================================================
// CampaignService Harness (WF-01)
// ============================================================================
function createCampaignServiceHarness({ getImpl, postImpl, putImpl, brandImpl } = {}) {
  const calls = [];
  const apiClient = {
    get: async (url, config) => {
      calls.push({ method: 'get', url, config });
      return getImpl ? getImpl(url, config) : { data: {} };
    },
    post: async (url, body, config) => {
      calls.push({ method: 'post', url, body, config });
      return postImpl ? postImpl(url, body, config) : { data: {} };
    },
    put: async (url, body, config) => {
      calls.push({ method: 'put', url, body, config });
      return putImpl ? putImpl(url, body, config) : { data: {} };
    },
    patch: async () => ({ data: {} }),
    delete: async () => ({ data: {} }),
  };
  const brandService = {
    getMyBrand: brandImpl || (async () => ({ id: 'brand-1' })),
    clearBrandCache: () => {},
  };
  const mod = loadTsModule(
    '../src/services/api/campaignService.ts',
    {
      apiClient,
      brandService,
      aiRecommendationService: {},
      runDiscovery: async () => ({ content: [] }),
      uploadImage: async () => ({}),
      validateImageFile: () => {},
      readPage: (payload) => ({
        items: payload?.data?.content ?? [],
        page: 0,
        size: 50,
        totalElements: (payload?.data?.content ?? []).length,
        totalPages: 1,
      }),
    },
    ['campaignService']
  );
  return { campaignService: mod.campaignService, calls };
}

test('formatCampaignRevisionTag formats valid revisions, zero boundary, and rejects invalid', () => {
  const { campaignService } = createCampaignServiceHarness();
  assert.equal(campaignService.formatCampaignRevisionTag(CID, 3), `"campaign:${CID}:r3"`);
  assert.equal(campaignService.formatCampaignRevisionTag(CID, 0), `"campaign:${CID}:r0"`);
  assert.throws(() => campaignService.formatCampaignRevisionTag(CID, -1), /Thiếu phiên bản chiến dịch/);
  assert.throws(() => campaignService.formatCampaignRevisionTag(CID, null), /Thiếu phiên bản chiến dịch/);
});

test('getCampaignWithETag uses DTO revision, falls back to ETag header, and rejects missing version', async () => {
  const dtoCase = createCampaignServiceHarness({
    getImpl: async () => ({ data: { success: true, data: { id: CID, status: 'DRAFT', campaignRevision: 5 } } }),
  });
  assert.equal((await dtoCase.campaignService.getCampaignWithETag(CID)).etag, `"campaign:${CID}:r5"`);

  const headerCase = createCampaignServiceHarness({
    getImpl: async () => ({
      data: { success: true, data: { id: CID, status: 'DRAFT', campaignRevision: null } },
      headers: { etag: `"campaign:${CID}:r0"` },
    }),
  });
  assert.equal((await headerCase.campaignService.getCampaignWithETag(CID)).etag, `"campaign:${CID}:r0"`);

  const missingCase = createCampaignServiceHarness({
    getImpl: async () => ({
      data: { success: true, data: { id: CID, status: 'DRAFT', campaignRevision: null } },
      headers: {},
    }),
  });
  await assert.rejects(missingCase.campaignService.getCampaignWithETag(CID), /Thiếu phiên bản chiến dịch/);
});

test('createCampaign normalizes payload, resolves brand fallback, and guards missing brand profile', async () => {
  const explicitBrand = createCampaignServiceHarness({
    postImpl: async (_url, body) => ({
      data: { success: true, data: { id: CID, status: 'DRAFT', totalBudget: body.totalBudget, brief: body.brief } },
    }),
  });
  const created = await explicitBrand.campaignService.createCampaign(
    { name: 'Tet', budgetMin: 1_000_000, budgetMax: 5_000_000, description: 'Brief text' },
    'brand-explicit'
  );
  assert.equal(created.totalBudget, 5_000_000);
  assert.equal(created.brief, 'Brief text');

  const resolvedBrand = createCampaignServiceHarness({
    postImpl: async (_url, body) => ({
      data: { success: true, data: { id: CID, status: 'DRAFT', totalBudget: body.totalBudget } },
    }),
  });
  const zeroBudget = await resolvedBrand.campaignService.createCampaign({ name: 'Zero', totalBudget: 0 });
  assert.equal(zeroBudget.totalBudget, 0);
  assert.equal(resolvedBrand.calls[0].url, '/brands/brand-1/campaigns');

  const noBrand = createCampaignServiceHarness({ brandImpl: async () => null });
  await assert.rejects(noBrand.campaignService.createCampaign({ name: 'Fail' }), /hoàn thiện hồ sơ thương hiệu/);
});

test('updateCampaign sends If-Match from numeric/string revision and rejects invalid response', async () => {
  const numCase = createCampaignServiceHarness({
    putImpl: async () => ({ data: { success: true, data: { id: CID, status: 'DRAFT' } } }),
  });
  await numCase.campaignService.updateCampaign(CID, { name: 'Updated' }, 2);
  assert.equal(numCase.calls[0].config.headers['If-Match'], `"campaign:${CID}:r2"`);

  const strCase = createCampaignServiceHarness({
    putImpl: async () => ({ data: { success: true, data: { id: CID, status: 'DRAFT' } } }),
  });
  await strCase.campaignService.updateCampaign(CID, { name: 'Updated' }, `campaign:${CID}:r0`);
  assert.equal(strCase.calls[0].config.headers['If-Match'], `"campaign:${CID}:r0"`);

  const badResp = createCampaignServiceHarness({
    putImpl: async () => ({ data: { success: false, data: { id: CID, status: 'DRAFT' } } }),
  });
  await assert.rejects(badResp.campaignService.updateCampaign(CID, { name: 'Bad' }, 1), /chưa xác nhận dữ liệu/);
});

test('getCampaigns filters ARCHIVED by default, caps page size at 100, and guards missing brand', async () => {
  const h = createCampaignServiceHarness({
    getImpl: async () => ({
      data: {
        success: true,
        data: {
          content: [
            { id: 'c1', status: 'DRAFT' },
            { id: 'c2', status: 'ARCHIVED' },
            { id: 'c3', status: 'ACTIVE' },
          ],
        },
      },
    }),
  });
  const activeOnly = await h.campaignService.getCampaigns(0, 50, 'brand-1', false);
  assert.deepEqual(activeOnly.map(c => c.id), ['c1', 'c3']);

  const allCapped = await h.campaignService.getCampaigns(0, 150, undefined, true);
  assert.equal(allCapped.length, 3);
  assert.equal(h.calls[1].config.params.size, 100);

  const noBrand = createCampaignServiceHarness({ brandImpl: async () => ({}) });
  await assert.rejects(noBrand.campaignService.getCampaigns(), /hoàn thiện hồ sơ thương hiệu/);
});

// ============================================================================
// AiRecommendationService Harness (WF-01)
// ============================================================================
function createAiRecHarness({ getImpl, postImpl }) {
  const postCalls = [];
  const apiClient = {
    get: async (url, config) => getImpl(url, config),
    post: async (url, body, config) => {
      postCalls.push({ url, body, config });
      return postImpl(url, body, config);
    },
  };
  const mod = loadTsModule(
    '../src/services/api/aiRecommendationService.ts',
    { apiClient },
    ['aiRecommendationService']
  );
  return { aiRecommendationService: mod.aiRecommendationService, postCalls };
}

test('aiRecommendationService.runRecommendation handles valid, boundary revision=0, negative revision, and out-of-scope creatorIds', async () => {
  const h = createAiRecHarness({
    getImpl: async () => ({}),
    postImpl: async () => ({
      data: {
        success: true,
        data: {
          campaignId: CID,
          recommendations: [{ creatorId: CR1 }],
          provisionalRecommendations: [],
        },
      },
    }),
  });

  const res = await h.aiRecommendationService.runRecommendation(CID, 30, {
    revision: 2,
    idempotencyKey: 'idem-1',
    creatorIds: [CR1],
  });
  assert.equal(res.recommendations.length, 1);
  assert.equal(h.postCalls[0].config.headers['If-Match'], `"campaign:${CID}:r2"`);

  // Boundary: revision = 0 and empty creatorIds
  await h.aiRecommendationService.runRecommendation(CID, 30, { revision: 0, creatorIds: [] });
  assert.equal(h.postCalls[1].config.headers['If-Match'], `"campaign:${CID}:r0"`);
  assert.equal(h.postCalls[1].config.params.creatorIds, undefined);

  // Abnormal 1: negative revision
  await assert.rejects(
    h.aiRecommendationService.runRecommendation(CID, 30, { revision: -1 }),
    /Phiên bản chiến dịch không hợp lệ/
  );

  // Abnormal 2: out-of-scope creatorId
  await assert.rejects(
    h.aiRecommendationService.runRecommendation(CID, 30, { creatorIds: [CR2] }),
    /ngoài lựa chọn/
  );
});

test('aiRecommendationService.runWhenReady covers immediate success, 409 embedding retry, ARCHIVED, and FAILED embedding', async () => {
  // Normal: ACTIVE campaign returns immediately
  const immediate = createAiRecHarness({
    getImpl: async () => ({ data: { success: true, data: { id: CID, status: 'ACTIVE', campaignRevision: 1 } } }),
    postImpl: async () => ({
      data: { success: true, data: { campaignId: CID, recommendations: [{ creatorId: CR1 }], provisionalRecommendations: [] } },
    }),
  });
  const ok = await immediate.aiRecommendationService.runWhenReady(
    CID,
    { limit: 10, displayMode: 'BALANCED', creatorIds: [CR1], idempotencyKey: 'k-ok' },
    new AbortController().signal,
    () => {}
  );
  assert.equal(ok.recommendations.length, 1);

  // Boundary: 409 CAMPAIGN_EMBEDDING_NOT_READY then READY on next poll -> resumes once with same key
  let pollCount = 0;
  let postAttempt = 0;
  const retryReady = createAiRecHarness({
    getImpl: async () => {
      pollCount += 1;
      const embStatus = pollCount <= 1 ? 'PENDING' : 'READY';
      return { data: { success: true, data: { id: CID, status: 'DRAFT', campaignRevision: 1, embeddingStatus: embStatus } } };
    },
    postImpl: async () => {
      postAttempt += 1;
      if (postAttempt === 1) {
        throw { response: { status: 409, data: { code: 'CAMPAIGN_EMBEDDING_NOT_READY', embeddingStatus: 'PENDING' } } };
      }
      return { data: { success: true, data: { campaignId: CID, recommendations: [{ creatorId: CR1 }], provisionalRecommendations: [] } } };
    },
  });
  const retried = await retryReady.aiRecommendationService.runWhenReady(
    CID,
    { limit: 10, displayMode: 'BALANCED', creatorIds: [CR1], idempotencyKey: 'k-retry' },
    new AbortController().signal,
    () => {}
  );
  assert.equal(retried.recommendations.length, 1);
  assert.equal(retryReady.postCalls.length, 2);
  assert.equal(retryReady.postCalls[1].config.headers['Idempotency-Key'], 'k-retry');

  // Abnormal 1: ARCHIVED campaign
  const archived = createAiRecHarness({
    getImpl: async () => ({ data: { success: true, data: { id: CID, status: 'ARCHIVED' } } }),
    postImpl: async () => ({}),
  });
  await assert.rejects(
    archived.aiRecommendationService.runWhenReady(
      CID,
      { limit: 10, displayMode: 'BALANCED', creatorIds: [CR1], idempotencyKey: 'k1' },
      new AbortController().signal,
      () => {}
    ),
    /đã kết thúc/
  );

  // Abnormal 2: 409 with FAILED embeddingStatus
  const failedEmb = createAiRecHarness({
    getImpl: async () => ({ data: { success: true, data: { id: CID, status: 'DRAFT', campaignRevision: 1 } } }),
    postImpl: async () => {
      throw { response: { status: 409, data: { code: 'CAMPAIGN_EMBEDDING_NOT_READY', embeddingStatus: 'FAILED' } } };
    },
  });
  await assert.rejects(
    failedEmb.aiRecommendationService.runWhenReady(
      CID,
      { limit: 10, displayMode: 'BALANCED', creatorIds: [CR1], idempotencyKey: 'k1' },
      new AbortController().signal,
      () => {}
    ),
    /Chuẩn bị dữ liệu thất bại/
  );
});

// ============================================================================
// ShortlistService Harness (SP-01)
// ============================================================================
function createShortlistHarness({ postImpl }) {
  const postCalls = [];
  const apiClient = {
    get: async () => ({ data: {} }),
    post: async (url, body, config) => {
      postCalls.push({ url, body, config });
      return postImpl(url, body, config);
    },
    patch: async () => ({ data: {} }),
    delete: async () => ({ data: {} }),
  };
  const mod = loadTsModule(
    '../src/services/api/shortlistService.ts',
    {
      apiClient,
      campaignService: { getAllCampaigns: async () => [] },
      readPage: (p) => p,
    },
    ['shortlistService']
  );
  return { shortlistService: mod.shortlistService, postCalls };
}

test('shortlistService.add handles ADDED, RESTORED with 0 followers boundary, invalid UUID, and negative metric', async () => {
  const added = createShortlistHarness({
    postImpl: async () => ({
      data: {
        success: true,
        data: { id: ITEM1, creatorId: CR1, campaignId: CID, priority: 'HIGH', status: 'SAVED', action: 'ADDED', followers: 10000 },
      },
    }),
  });
  assert.equal((await added.shortlistService.add(CID, { creatorId: CR1, priority: 'HIGH' })).action, 'ADDED');

  const restoredZero = createShortlistHarness({
    postImpl: async () => ({
      data: {
        success: true,
        data: { id: ITEM1, creatorId: CR1, campaignId: CID, priority: 'MEDIUM', status: 'SAVED', action: 'RESTORED', followers: 0 },
      },
    }),
  });
  const zeroRes = await restoredZero.shortlistService.add(CID, { creatorId: CR1, priority: 'MEDIUM' });
  assert.equal(zeroRes.action, 'RESTORED');
  assert.equal(zeroRes.followers, 0);

  await assert.rejects(
    added.shortlistService.add('not-a-uuid', { creatorId: CR1, priority: 'HIGH' }),
    /Mã chiến dịch hoặc kênh không hợp lệ/
  );

  const negMetric = createShortlistHarness({
    postImpl: async () => ({
      data: {
        success: true,
        data: { id: ITEM1, creatorId: CR1, campaignId: CID, priority: 'HIGH', status: 'SAVED', action: 'ADDED', followers: -1 },
      },
    }),
  });
  await assert.rejects(negMetric.shortlistService.add(CID, { creatorId: CR1, priority: 'HIGH' }), /Chỉ số Creator không hợp lệ/);
});

test('shortlistService.compare enforces 2-5 distinct creators, preserves order, and rejects invalid counts/duplicates', async () => {
  const twoCreators = createShortlistHarness({
    postImpl: async () => ({
      data: {
        success: true,
        data: {
          campaignId: CID,
          creators: [
            { creatorId: CR2, verifiedByInfluencerMatch: false, metrics: { followers: 200, avgViews: 10, avgLikes: 5, avgComments: 1, avgShares: 0, engagementRate: 2.5, dataConfidence: 0.8 } },
            { creatorId: CR1, verifiedByInfluencerMatch: true, metrics: null },
          ],
        },
      },
    }),
  });
  const cmp2 = await twoCreators.shortlistService.compare(CID, [CR1, CR2]);
  assert.deepEqual(cmp2.creators.map(c => c.creatorId), [CR1, CR2]);

  // Boundary: max 5 creators
  const fiveIds = [CR1, CR2, CR3, CR4, CR5];
  const fiveCreators = createShortlistHarness({
    postImpl: async () => ({
      data: {
        success: true,
        data: {
          campaignId: CID,
          creators: [...fiveIds].reverse().map(id => ({ creatorId: id, verifiedByInfluencerMatch: true, metrics: null })),
        },
      },
    }),
  });
  const cmp5 = await fiveCreators.shortlistService.compare(CID, fiveIds);
  assert.deepEqual(cmp5.creators.map(c => c.creatorId), fiveIds);

  // Boundary: below min (1 creator) & Abnormal: duplicate creatorIds
  await assert.rejects(twoCreators.shortlistService.compare(CID, [CR1]), /Cần chọn 2–5 kênh khác nhau/);
  await assert.rejects(twoCreators.shortlistService.compare(CID, [CR1, CR1]), /Cần chọn 2–5 kênh khác nhau/);
});

test('shortlistService.batchAdd validates normal batch, empty boundary, and missing item payload', async () => {
  const okBatch = createShortlistHarness({
    postImpl: async () => ({
      data: {
        success: true,
        data: {
          campaignId: CID,
          results: [{ creatorId: CR1, action: 'ADDED', item: { id: ITEM1, creatorId: CR1, campaignId: CID, priority: 'MEDIUM', status: 'SAVED' } }],
        },
      },
    }),
  });
  const okRes = await okBatch.shortlistService.batchAdd(CID, [CR1], 'MEDIUM');
  assert.equal(okRes.results[0].item.id, ITEM1);

  // Boundary: empty array (0 < 1)
  await assert.rejects(okBatch.shortlistService.batchAdd(CID, [], 'MEDIUM'), /Cần chọn 1–100 kênh khác nhau/);

  // Abnormal: server returns ADDED without item
  const badBatch = createShortlistHarness({
    postImpl: async () => ({
      data: { success: true, data: { campaignId: CID, results: [{ creatorId: CR1, action: 'ADDED', item: null }] } },
    }),
  });
  await assert.rejects(badBatch.shortlistService.batchAdd(CID, [CR1], 'MEDIUM'), /chưa xác nhận kênh đã được lưu/);
});
