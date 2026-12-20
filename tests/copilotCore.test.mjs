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
  const context = vm.createContext({
    ...globals,
    URL,
    Intl,
  });
  vm.runInContext(`${js}\nglobalThis.__exports = { ${exportNames.join(', ')} };`, context);
  return context.__exports;
}

const {
  contextIdentity,
  safeActionPath,
  parseCopilotResponse,
  isValidRows,
} = loadTsModule('../src/features/copilot/types/contracts.ts', [
  'contextIdentity',
  'safeActionPath',
  'parseCopilotResponse',
  'isValidRows',
]);

const {
  COPILOT_DOMAIN_METADATA,
  inferDomainFromRoute,
  resolveFallbackPageContext,
} = loadTsModule('../src/features/copilot/domains/domainMetadata.ts', [
  'COPILOT_DOMAIN_METADATA',
  'inferDomainFromRoute',
  'resolveFallbackPageContext',
]);

test('Copilot contracts: contextIdentity isolates campaign, entity, session, locale, and route', () => {
  const base = { domain: 'COMMERCIAL', workflow: 'WF-02', pageKey: '/crm', campaignId: 'c1' };
  const k1 = contextIdentity(base, 's1', 'vi', '/crm');
  const k2 = contextIdentity({ ...base, campaignId: 'c2' }, 's1', 'vi', '/crm');
  const k3 = contextIdentity(base, 's2', 'vi', '/crm');
  const k4 = contextIdentity(base, 's1', 'en', '/crm');
  assert.notEqual(k1, k2);
  assert.notEqual(k1, k3);
  assert.notEqual(k1, k4);
});

test('Copilot contracts: safeActionPath blocks external URLs, javascript:, hashes, and control chars', () => {
  assert.equal(safeActionPath('/crm?campaignId=123'), true);
  assert.equal(safeActionPath('/campaigns/detail?campaignId=123'), true);
  assert.equal(safeActionPath('https://evil.com'), false);
  assert.equal(safeActionPath('//evil.com'), false);
  assert.equal(safeActionPath('javascript:alert(1)'), false);
  assert.equal(safeActionPath('/crm#hash'), false);
  assert.equal(safeActionPath('/crm\n'), false);
});

test('Copilot contracts: parseCopilotResponse validates strict response contract and rejects mismatches', () => {
  const valid = {
    requestId: 'req-1',
    contextKey: 'COMMERCIAL:CAMPAIGN:c1:BRAND:u1',
    domain: 'COMMERCIAL',
    mode: 'AI',
    status: 'SUCCESS',
    answer: 'Remaining budget is 15,000,000 VND.',
    facts: [
      {
        id: 'remaining_budget',
        label: 'Remaining Budget',
        value: '15000000',
        unit: 'VND',
        sourceRef: 'cooperation.budget_summary',
        observedAt: '2026-12-18T12:00:00Z',
      },
    ],
    sections: [
      { type: 'FACTS', title: 'Budget', factIds: ['remaining_budget'] },
      { type: 'TABLE', title: 'Compare', columns: ['Metric', 'Value'], rows: [['Remaining', '15M']] },
    ],
    limitations: ['Read-only'],
    suggestedQuestions: ['What is pending signature?'],
    actions: [{ code: 'OPEN_CRM', label: 'Open CRM', path: '/crm?campaignId=c1' }],
    asOf: '2026-12-18T12:00:00Z',
  };

  const parseFact = fact => parseCopilotResponse({ ...valid, facts: [fact] }, 'req-1', 'COMMERCIAL').facts[0].value;
  const base = { id: 'total_budget', label: 'Total', sourceRef: 'budget' };
  assert.equal(parseFact(base), null);
  assert.equal(parseFact({ ...base, value: null }), null);
  assert.equal(parseFact({ ...base, value: '0' }), '0');
  assert.throws(() => parseFact({ ...base, value: 123 }), /INVALID_COPILOT_RESPONSE/);
  const parsed = parseCopilotResponse(valid, 'req-1', 'COMMERCIAL');
  assert.equal(parsed.mode, 'AI');
  assert.equal(isValidRows([['a', 'b']]), true);

  assert.throws(() => parseCopilotResponse(valid, 'req-other', 'COMMERCIAL'), /INVALID_COPILOT_RESPONSE/);
  assert.throws(() => parseCopilotResponse(valid, 'req-1', 'MARKETING_RECOMMENDATION'), /INVALID_COPILOT_RESPONSE/);
  assert.throws(
    () => parseCopilotResponse({ ...valid, actions: [{ code: 'BAD', label: 'Bad', path: '//evil.com' }] }, 'req-1', 'COMMERCIAL'),
    /INVALID_COPILOT_RESPONSE/,
  );
});

test('Copilot domainMetadata: routes map to expected domains and unimplemented domains are explicit', () => {
  assert.equal(inferDomainFromRoute('/crm'), 'COMMERCIAL');
  assert.equal(inferDomainFromRoute('/campaigns'), 'MARKETING_RECOMMENDATION');
  assert.equal(inferDomainFromRoute('/collaboration'), 'COLLABORATION_PERFORMANCE');
  assert.equal(inferDomainFromRoute('/creator/bookings'), 'COLLABORATION_PERFORMANCE');
  assert.equal(inferDomainFromRoute('/creator/bookings/detail'), 'COLLABORATION_PERFORMANCE');
  assert.equal(inferDomainFromRoute('/creator/dashboard'), 'ACCOUNT_SUBSCRIPTION');
  assert.equal(inferDomainFromRoute('/data-manager/dashboard'), 'DATA_OPERATIONS');
  assert.equal(inferDomainFromRoute('/subscription'), 'ACCOUNT_SUBSCRIPTION');
  assert.equal(inferDomainFromRoute('/unknown-page'), 'UNSUPPORTED');

  const ctx = resolveFallbackPageContext('/crm', 'c1');
  assert.equal(ctx.domain, 'COMMERCIAL');
  assert.equal(ctx.workflow, 'WF-02');
  assert.equal(ctx.campaignId, 'c1');

  assert.equal(COPILOT_DOMAIN_METADATA.COMMERCIAL.implemented, true);
  assert.equal(COPILOT_DOMAIN_METADATA.MARKETING_RECOMMENDATION.implemented, true);
  assert.equal(COPILOT_DOMAIN_METADATA.COLLABORATION_PERFORMANCE.implemented, true);
  assert.equal(COPILOT_DOMAIN_METADATA.DATA_OPERATIONS.implemented, false);
  assert.equal(COPILOT_DOMAIN_METADATA.ACCOUNT_SUBSCRIPTION.implemented, false);
});

const {
  presentCopilotText,
  presentFactSource,
  presentFactValue,
} = loadTsModule('../src/features/copilot/renderers/copilotPresentation.ts', [
  'presentCopilotText',
  'presentFactSource',
  'presentFactValue',
]);

test('Copilot presentation: strips NULL_UNAVAILABLE, enum codes, and raw sourceRef identifiers for end users', () => {
  const rawAiText =
    'Nguồn số liệu kết quả hiện tại chưa có dữ liệu (NULL_UNAVAILABLE). Trạng thái IN_PROGRESS với nguồn PUBLIC_POST_CRAWL và SELF_REPORTED.';
  const cleanedVi = presentCopilotText(rawAiText, false);
  assert.equal(cleanedVi.includes('NULL_UNAVAILABLE'), false);
  assert.equal(cleanedVi.includes('IN_PROGRESS'), false);
  assert.equal(cleanedVi.includes('PUBLIC_POST_CRAWL'), false);
  assert.equal(cleanedVi.includes('SELF_REPORTED'), false);
  assert.equal(cleanedVi.includes('đang thực hiện'), true);

  assert.equal(presentFactSource('cooperation.collaboration_execution', false), 'Thông tin hợp tác');
  assert.equal(presentFactSource('cooperation.collaboration_execution', true), 'Collaboration progress');
  assert.equal(presentFactSource('cooperation.post_metric_collections', false), 'Số liệu từ bài đăng');
  assert.equal(
    presentFactValue(
      { id: 'outcome_metric_source', label: 'Nguồn', value: 'MIXED', sourceRef: 'cooperation.collaboration_execution' },
      false,
    ),
    'Kết hợp lấy tự động & nhập bổ sung',
  );
});
