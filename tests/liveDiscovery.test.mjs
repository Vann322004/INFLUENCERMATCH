import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/services/liveDiscovery.ts', import.meta.url), 'utf8')
  .replace(/^import .*;\r?\n/gm, '').replace(/export /g, '');

function harness(states) {
  const calls = [];
  const apiClient = {
    post: async (...args) => { calls.push(['post', ...args]); return { data: { data: states.shift() } }; },
    get: async (...args) => { calls.push(['get', ...args]); return { data: { data: states.shift() } }; },
  };
  const context = vm.createContext({ apiClient, crypto, DOMException, Date,
    setTimeout: (fn) => { queueMicrotask(fn); return 1; }, clearTimeout: () => {},
    assertContextFilteredDiscovery: (page) => {
      if (!Array.isArray(page?.content)) throw new Error('Invalid discovery result');
    },
  });
  vm.runInContext(stripTypeScriptTypes(source) + '\nglobalThis.run = runLiveDiscovery;', context);
  return { run: context.run, calls };
}

test('waits through queued progress and exposes only the completed fresh result', async () => {
  const { run, calls } = harness([
    { jobId: 'job', status: 'RUNNING', processed: 0, total: 2 },
    { jobId: 'job', status: 'RUNNING', processed: 1, total: 2 },
    { jobId: 'job', status: 'COMPLETED', hidden: 1, unverified: 0, total: 2, inactiveDays: 90,
      result: { content: [{ creatorId: 'fresh', followers: 45678 }] } },
  ]);
  const progress = [];
  const page = await run('campaign', { keyword: 'review' }, { onProgress: (text) => progress.push(text) });
  assert.equal(calls.filter(c => c[0] === 'post').length, 1);
  assert.equal(calls.filter(c => c[0] === 'get').length, 2);
  assert.equal(calls[0][1], '/campaigns/campaign/discovery/jobs');
  assert.ok(calls[0][3].headers['Idempotency-Key']);
  assert.equal(page.content[0].followers, 45678);
  assert.equal(page.liveVerification.hidden, 1);
  assert.ok(progress.some(text => text.includes('1/2')));
});

test('failed verification never falls back to the old discovery list', async () => {
  const { run, calls } = harness([{ jobId: 'job', status: 'FAILED' }]);
  await assert.rejects(run('campaign'), /Chưa xác minh/);
  assert.equal(calls.length, 1);
});

test('empty verified result completes without extra polling', async () => {
  const { run, calls } = harness([{ jobId: 'job', status: 'COMPLETED', result: { content: [] } }]);
  assert.equal((await run('campaign')).content.length, 0);
  assert.equal(calls.length, 1);
});

test('leaving the screen stops polling instead of displaying a stale response', async () => {
  const { run, calls } = harness([{ jobId: 'job', status: 'RUNNING' }]);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(run('campaign', {}, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(calls.filter(c => c[0] === 'get').length, 0);
});

test('malformed completed payload is rejected', async () => {
  const { run } = harness([{ jobId: 'job', status: 'COMPLETED', result: {} }]);
  await assert.rejects(run('campaign'), /Invalid discovery result/);
});
