import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/services/qualityQueue.ts', import.meta.url), 'utf8')
  .replace(/^import type .*;\r?\n/gm, '').replace(/export /g, '');
const context = vm.createContext({});
vm.runInContext(stripTypeScriptTypes(source) + '\nglobalThis.merge = mergeQualityQueue;', context);
const stored = username => ({ metricId: username, userName: username, platform: 'TIKTOK',
  collectedAt: '2026-12-04T02:00:00Z' });
const queued = (username, time = '2026-12-04T01:01:53Z') => ({ candidate_id: 'candidate-' + username,
  username, platform: 'TIKTOK', collected_at: time, reason_codes: ['MANUAL_REVIEW_REQUESTED'] });

test('manual submission appears on first page ahead of 58 stored profiles', () => {
  const rows = context.merge(Array.from({ length: 58 }, (_, i) => stored('stored-' + i)),
    [queued('khucanh.review')]);
  assert.equal(rows.length, 59);
  assert.equal(rows[0].userName, 'khucanh.review');
  assert.equal(rows[0].candidateId, 'candidate-khucanh.review');
  assert.equal(rows[0].staging, true);
});

test('duplicate manual submission prioritizes persisted review action without replacing its ID', () => {
  const rows = context.merge([stored('other'), stored('@KhuCanh.Review')], [queued('khucanh.review')]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].metricId, '@KhuCanh.Review');
  assert.equal(rows[0].staging, undefined);
});

test('manual submissions sort newest first and platform identities stay separate', () => {
  const rows = context.merge([stored('khucanh.review')], [
    { ...queued('khucanh.review'), platform: 'INSTAGRAM' },
    queued('new-review', '2026-12-04T01:02:00Z'),
  ]);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].userName, 'new-review');
  assert.equal(rows[1].platform, 'INSTAGRAM');
});
