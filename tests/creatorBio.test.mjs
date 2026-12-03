import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/pages/creator/components/discovery/discoveryUtils.ts', import.meta.url), 'utf8')
  .replace(/^import .*;\r?\n/gm, '').replace(/export /g, '');
const context = vm.createContext({ URL, window: { location: { origin: 'http://localhost' } } });
vm.runInContext(stripTypeScriptTypes(source) + '\nglobalThis.api = {mapApiCreatorToUi, getDisplayBio};', context);
const { mapApiCreatorToUi, getDisplayBio } = context.api;

test('profile bio remains separate from captions and content summary', () => {
  const creator = mapApiCreatorToUi({ bio: '  Liên hệ hợp tác\nQua email  ', contentSummary: 'Máy cạo râu mini #review' });
  assert.equal(creator.bio, 'Liên hệ hợp tác\nQua email');
});

test('missing bio never uses captions or generated category descriptions', () => {
  const creator = mapApiCreatorToUi({ contentSummary: 'Máy cạo râu mini #review', niche: 'Mỹ phẩm' });
  assert.equal(creator.bio, '');
  assert.equal(getDisplayBio(creator), 'Chưa có tiểu sử');
});

test('short bios are preserved rather than replaced with invented prose', () => {
  assert.equal(getDisplayBio(mapApiCreatorToUi({ bio: 'Hi' })), 'Hi');
  assert.equal(getDisplayBio(mapApiCreatorToUi({ bio: '  ' })), 'Chưa có tiểu sử');
});
