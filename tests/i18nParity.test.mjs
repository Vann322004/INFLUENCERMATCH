import test from 'node:test';
import assert from 'node:assert/strict';
import { viResources } from '../src/i18n/resources/vi.ts';
import { enResources } from '../src/i18n/resources/en.ts';
import { I18N_NAMESPACES } from '../src/i18n/types.ts';

function flattenKeys(obj, prefix = '') {
  const keys = [];
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => {
      keys.push(...flattenKeys(item, `${prefix}[${idx}]`));
    });
    return keys.sort();
  }
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') {
      keys.push(...flattenKeys(v, path));
    } else {
      assert.equal(typeof v, 'string', `Expected string at key ${path}`);
      assert.ok(v.trim().length > 0, `Empty translation string at key ${path}`);
      keys.push(path);
    }
  }
  return keys.sort();
}

test('viResources and enResources cover every declared namespace with 1:1 key parity', () => {
  for (const ns of I18N_NAMESPACES) {
    assert.ok(viResources[ns], `Missing namespace ${ns} in viResources`);
    assert.ok(enResources[ns], `Missing namespace ${ns} in enResources`);
    const viKeys = flattenKeys(viResources[ns], ns);
    const enKeys = flattenKeys(enResources[ns], ns);
    assert.deepEqual(viKeys, enKeys, `Key mismatch in namespace ${ns}`);
  }
});
