import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/services/nicheKeywords.ts', import.meta.url), 'utf8').replace(/export /g, '');
const context = vm.createContext({});
vm.runInContext(stripTypeScriptTypes(source) + '\nglobalThis.merge = mergeNicheKeywords;', context);
const merge = (...args) => Array.from(context.merge(...args));

test('AI suggestions preserve manual keywords and remove case/hash/space duplicates', () => {
  assert.deepEqual(merge(['Skincare', 'review mỹ phẩm'], [' #skincare ', 'review   mỹ phẩm', '#chăm sóc da']),
    ['Skincare', 'review mỹ phẩm', 'chăm sóc da']);
});

test('fills remaining slots up to 30 without replacing existing keywords', () => {
  const manual = Array.from({ length: 29 }, (_, i) => `manual ${i}`);
  assert.deepEqual(merge(manual, ['first suggestion', 'second suggestion']), [...manual, 'first suggestion']);
  assert.deepEqual(merge([...manual, 'last manual'], ['AI']), [...manual, 'last manual']);
});

test('blank hashtags and overlong words never reach the form', () => {
  assert.deepEqual(merge([], [' ', '###', 'a'.repeat(101), 'review']), ['review']);
});
