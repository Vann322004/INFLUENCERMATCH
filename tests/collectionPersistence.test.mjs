import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/services/collectionDecision.ts', import.meta.url), 'utf8').replace(/export /g, '');
const context = vm.createContext({});
vm.runInContext(stripTypeScriptTypes(source) + '\nglobalThis.api = { collectionDatabaseStatus, collectionDatabaseLabel, collectionOutcome, collectionWriteReceipt };', context);
const { collectionDatabaseStatus: state, collectionDatabaseLabel: label, collectionOutcome: outcome } = context.api;
const reviewed = { status: 'success', decision: 'NEEDS_MANAGER_REVIEW', primary_type: 'KOC' };

test('CRAWL_TC05: collected data with failed ingest remains a review proposal, never queued or saved', () => {
  const result = { ...reviewed, database_synced: false, sync_error: 'JAVA_INGEST_FAILED' };
  assert.equal(outcome(result.decision, result.primary_type), 'review');
  assert.equal(state(result), 'FAILED');
  assert.equal(label(state(result)), 'Lưu dữ liệu thất bại');
});
test('a review classification alone proves neither queueing nor a database write', () => {
  assert.equal(state(reviewed), 'DISCOVERED');
  assert.equal(state({ ...reviewed, database_synced: true }), 'INGESTED');
});
test('a lost acknowledgment is distinct from a rejected write', () => {
  assert.equal(state({ ...reviewed, ingestion_status: 'UNCONFIRMED', sync_error: 'JAVA_INGEST_CONFIRMATION_PENDING' }), 'UNCONFIRMED');
  assert.equal(state({ ...reviewed, ingestion_status: 'FAILED', sync_error: 'CREATOR_IDENTITY_CONFLICT' }), 'FAILED');
});
test('confirmed persistence does not approve or revive an excluded profile', () => {
  const result = { ...reviewed, database_synced: true, decision: 'AUTO_REJECT' };
  assert.equal(state(result), 'INGESTED');
  assert.equal(outcome(result.decision, result.primary_type), 'rejected');
});
test('collection errors are not reported as database or review success', () => {
  assert.equal(state({ status: 'error' }), 'COLLECTION_FAILED');
});


test('duplicate feedback requires a confirmed backend write and preserves backend identity', () => {
  const receipt = { status: 'SAVED', creator_id: 'existing-id', metric_id: 'same-metric', operation: 'UPDATED', freshness_status: 'FRESH' };
  const feedback = context.api.collectionWriteReceipt({ status: 'success', ingestion: receipt });
  assert.equal(feedback.operation, 'UPDATED');
  assert.equal(feedback.creatorId, 'existing-id');
  assert.equal(feedback.fresh, true);
  for (const status of ['FAILED', 'UNCONFIRMED'])
    assert.equal(context.api.collectionWriteReceipt({ status: 'success', ingestion: { ...receipt, status } }), null);
  assert.equal(context.api.collectionWriteReceipt({ status: 'success', ingestion: { ...receipt, operation: undefined } }), null);
  assert.equal(context.api.collectionWriteReceipt({ status: 'error', ingestion: receipt }), null);
  assert.equal(context.api.collectionWriteReceipt({ status: 'success', ingestion: { ...receipt, freshness_status: 'STALE' } }).fresh, false);
  assert.equal(context.api.collectionWriteReceipt({ status: 'success', ingestion: { ...receipt, operation: 'CREATED' } }).operation, 'CREATED');
  assert.equal(context.api.collectionWriteReceipt({ status: 'success', ingestion: { ...receipt, operation: 'UNCHANGED' } }).operation, 'UNCHANGED');
});
