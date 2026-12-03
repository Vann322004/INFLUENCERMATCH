import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/services/liveDiscovery.ts', import.meta.url), 'utf8')
  .replace(/^import .*;\r?\n/gm, '').replace(/export /g, '');

function harness(payload, error) {
  const calls = [];
  const apiClient = {
    get: async (...args) => {
      calls.push(['get', ...args]);
      if (error) throw error;
      return { data: payload };
    },
    post: async () => { throw new Error('Discovery must not start a crawler job'); },
  };
  const context = vm.createContext({ apiClient,
    assertContextFilteredDiscovery: (page) => {
      if (!Array.isArray(page?.content)) throw new Error('Invalid discovery result');
    },
  });
  vm.runInContext(stripTypeScriptTypes(source) + '\nglobalThis.run = runDiscovery;', context);
  return { run: context.run, calls };
}

test('returns stored campaign matches in one GET without waiting for crawling', async () => {
  const page = { content: [{ creatorId: 'stored', followers: 45678 }], totalPages: 3 };
  const { run, calls } = harness({ success: true, data: page });
  const params = { keyword: 'review', platform: 'TIKTOK', minFollowers: 1000, page: 1, size: 20 };
  const controller = new AbortController();
  const result = await run('campaign', params, { signal: controller.signal });
  assert.equal(result, page);
  assert.equal(result.liveVerification, undefined);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1], '/campaigns/campaign/discovery');
  assert.equal(calls[0][2].params, params);
  assert.equal(calls[0][2].signal, controller.signal);
});

test('empty stored result completes without polling', async () => {
  const { run, calls } = harness({ data: { content: [] } });
  assert.equal((await run('campaign')).content.length, 0);
  assert.equal(calls.length, 1);
});

test('leaving the screen cancels before a request is sent', async () => {
  const { run, calls } = harness({ data: { content: [] } });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(run('campaign', {}, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(calls.length, 0);
});

test('failed discovery is surfaced without starting a crawler or returning fake cards', async () => {
  const error = new Error('API unavailable');
  const { run, calls } = harness(null, error);
  await assert.rejects(run('campaign'), error);
  assert.equal(calls.length, 1);
});

test('malformed payload and unsuccessful envelopes are rejected', async () => {
  await assert.rejects(harness({ data: {} }).run('campaign'), /Invalid discovery result/);
  await assert.rejects(harness({ success: false, data: { content: [] } }).run('campaign'));
});
