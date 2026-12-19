import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/pages/campaign/campaignEdit.ts', import.meta.url), 'utf8')
  .replace(/^import type .*;\r?\n/gm, '').replace(/export /g, '');
const context = vm.createContext({});
vm.runInContext(stripTypeScriptTypes(source) + '\nglobalThis.helpers = { campaignEditPayload, campaignStatusOptions, hasCampaignContentChanges };', context);
const helpers = context.helpers;
const campaign = {
  id: 'campaign', name: 'Shampoo launch', productService: 'Organic shampoo',
  status: 'DRAFT', objective: 'AWARENESS', totalBudget: 30_000_000, currency: 'VND',
  platforms: ['INSTAGRAM', 'FACEBOOK'], campaignRevision: 3,
  brief: 'Original brief', startDate: '2026-12-21', endDate: '2027-01-20',
  creatorMode: 'MULTI', targetCreatorCount: 4, creatorFeeMin: 1_000_000,
  creatorFeeMax: 5_000_000, targetAudiences: ['Gen Z'], locations: ['VN'],
  deliverables: [{ platform: 'FACEBOOK', contentType: 'VIDEO', quantity: 1 }],
};
const form = { name: campaign.name, objective: campaign.objective, platforms: campaign.platforms,
  budget: campaign.totalBudget, status: campaign.status };
const plain = value => JSON.parse(JSON.stringify(value));

test('quick edit retains product, brief, schedule, deliverables and creator configuration', () => {
  const payload = helpers.campaignEditPayload(campaign, { ...form, name: 'New name', budget: 40_000_000 });
  assert.equal(payload.name, 'New name');
  assert.equal(payload.totalBudget, 40_000_000);
  for (const field of ['productService', 'brief', 'startDate', 'endDate', 'creatorMode',
    'targetCreatorCount', 'creatorFeeMin', 'creatorFeeMax', 'targetAudiences', 'locations', 'deliverables', 'platforms']) {
    assert.deepEqual(plain(payload[field]), plain(campaign[field]));
  }
  assert.equal('budgetMin' in payload, false);
  assert.equal('campaignRevision' in payload, false);
});

test('status-only changes and reordering platforms do not require a content PUT', () => {
  assert.equal(helpers.hasCampaignContentChanges(campaign, { ...form, status: 'READY_FOR_DISCOVERY' }), false);
  assert.equal(helpers.hasCampaignContentChanges(campaign, { ...form, platforms: ['FACEBOOK', 'INSTAGRAM'] }), false);
  assert.equal(helpers.hasCampaignContentChanges(campaign, { ...form, budget: 40_000_000 }), true);
});

test('status choices follow backend workflow without PENDING or backwards transitions', () => {
  assert.deepEqual(plain(helpers.campaignStatusOptions('DRAFT')), ['DRAFT', 'READY_FOR_DISCOVERY']);
  assert.deepEqual(plain(helpers.campaignStatusOptions('READY_FOR_DISCOVERY')), ['READY_FOR_DISCOVERY', 'ACTIVE']);
  assert.deepEqual(plain(helpers.campaignStatusOptions('ACTIVE')), ['ACTIVE', 'COMPLETED']);
  assert.deepEqual(plain(helpers.campaignStatusOptions('COMPLETED')), ['COMPLETED']);
});

const pageSource = readFileSync(new URL('../src/pages/campaign/CampaignPage.tsx', import.meta.url), 'utf8');
const saveHandler = pageSource.slice(pageSource.indexOf('  const handleSaveEdit = async'), pageSource.indexOf('  const handleDeleteCampaign ='));
async function save(current, values, serviceOverrides = {}) {
  const calls = [];
  const state = { editingItem: current, editForm: values, editEtag: '"campaign:campaign:r3"', savingEdit: false, isEn: false,
    ...helpers,
    campaignService: {
      updateCampaign: async (_id, payload, etag) => {
        calls.push({ method: 'put', payload, etag });
        return { ...current, ...payload, campaignRevision: 4 };
      },
      updateStatus: async (_id, status, etag) => { calls.push({ method: 'patch', status, etag }); },
      formatCampaignRevisionTag: (id, revision) => `"campaign:${id}:r${revision}"`,
      ...serviceOverrides,
    },
    message: { warning() {}, loading() {}, success() {}, error(value) { calls.push({ error: value.content }); } },
    getErrorMessage: error => error.message,
    setSavingEdit() {}, setEditingItem(value) { state.editingItem = value; },
    setEditEtag(value) { state.editEtag = value; }, setEditModalVisible() {}, setEditForm() {},
    fetchCampaigns: async () => {},
  };
  const ctx = vm.createContext(state);
  vm.runInContext(stripTypeScriptTypes(saveHandler) + '\nglobalThis.save = handleSaveEdit;', ctx);
  await ctx.save();
  return { calls, state };
}

test('ready campaign advances status without calling draft-only content endpoint', async () => {
  const { calls } = await save({ ...campaign, status: 'READY_FOR_DISCOVERY' }, { ...form, status: 'ACTIVE' });
  assert.deepEqual(calls, [{ method: 'patch', status: 'ACTIVE', etag: '"campaign:campaign:r3"' }]);
});

test('draft save passes the new revision to the subsequent status change', async () => {
  const { calls } = await save(campaign, { ...form, name: 'Updated', status: 'READY_FOR_DISCOVERY' });
  assert.equal(calls[0].method, 'put');
  assert.equal(calls[0].etag, '"campaign:campaign:r3"');
  assert.deepEqual(calls[1], { method: 'patch', status: 'READY_FOR_DISCOVERY', etag: '"campaign:campaign:r4"' });
});

test('failed status change retains successful content and revision for retry', async () => {
  const { calls, state } = await save(campaign, { ...form, name: 'Updated', status: 'READY_FOR_DISCOVERY' }, {
    updateStatus: async () => { throw new Error('Status failed'); },
  });
  assert.equal(state.editingItem.name, 'Updated');
  assert.equal(state.editEtag, '"campaign:campaign:r4"');
  assert.equal(calls.at(-1).error, 'Status failed');
});

test('content editing after Draft is rejected before any write', async () => {
  const { calls } = await save({ ...campaign, status: 'READY_FOR_DISCOVERY' }, { ...form, name: 'Updated' });
  assert.equal(calls.length, 1);
  assert.match(calls[0].error, /Bản nháp/);
});
