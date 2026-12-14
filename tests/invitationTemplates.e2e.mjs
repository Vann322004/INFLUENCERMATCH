import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { invitationTemplates, invitationTemplateValues, proposalPayload } from '../src/pages/crm/proposalForm.ts';

const channels = [
  { creatorId: 'creator-a', username: 'creator_a', platform: 'TIKTOK' },
  { creatorId: 'creator-b', username: 'creator_b', platform: 'INSTAGRAM' },
];
for (const id of Object.keys(invitationTemplates)) {
  for (const selected of [channels.slice(0, 1), channels]) {
    const values = invitationTemplateValues(id, selected, Date.parse('2026-12-06T18:00:00Z'));
    const result = proposalPayload(values, { channels: selected, revision: 2 });
    assert.equal(result.fee, invitationTemplates[id].fee);
    assert.equal(result.kpiType, 'VIEWS');
    assert.equal(result.kpiTarget, invitationTemplates[id].views);
    assert.deepEqual(result.deliverables.map(item => item.creatorId), selected.map(item => item.creatorId));
    const day = id === 'unboxing' ? 12 : 14;
    assert.equal(result.deliverables[0].dueAt, `2026-12-${day}T11:00:00.000Z`);
    assert.deepEqual(result.deliverables[0].acceptanceChecklist, invitationTemplates[id].checklist);
  }
}

const server = await createServer({
  configFile: false, envDir: false, cacheDir: 'node_modules/.vite_cache/invitation-templates-e2e',
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'invitation-templates-fixture',
    configureServer(vite) {
      vite.middlewares.use('/__invitation_templates', async (req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(await vite.transformIndexHtml(req.url, `<!doctype html><meta charset="UTF-8">
          <main id="root"></main><script type="module">
            import React from 'react';
            import { createRoot } from 'react-dom/client';
            import { App } from 'antd';
            import { BrowserRouter } from 'react-router-dom';
            import DealProposalDrawer from '/src/pages/crm/DealProposalDrawer.tsx';
            createRoot(document.getElementById('root')).render(
              React.createElement(BrowserRouter, null, React.createElement(App, null,
                React.createElement(DealProposalDrawer, { campaignId: 'campaign', dealId: 'deal', readOnly: false,
                  availableToInvite: 2_000_000, budgetLoading: false, onBudgetRefresh() {}, onSaved() {} }))));
          </script>`));
      });
    },
  }],
});

let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    ...(process.env.ECONTRACT_TEST_BROWSER ? { executablePath: process.env.ECONTRACT_TEST_BROWSER } : { channel: 'msedge' }),
    headless: true,
  });
  const page = await browser.newPage();
  const proposals = [];
  const invitations = [];
  let deal = { id: 'deal', campaignId: 'campaign', status: 'CONTACTED', revision: 1, proposal: null,
    acceptedRevision: null, channels, collaborationId: null, availableDeliveryMethods: ['PORTAL_ONLY'], econtractAvailable: true };
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let data = deal;
    if (path.endsWith('/history')) data = { events: [], proposals: [] };
    if (path.endsWith('/rate-cards')) data = [];
    if (path.endsWith('/proposals')) {
      const body = request.postDataJSON();
      proposals.push(body);
      const revision = deal.revision + 1;
      deal = { ...deal, status: 'NEGOTIATING', revision, proposal: { ...body, revision, kind: 'OFFER' } };
      data = deal;
    }
    if (path.endsWith('/invitations')) {
      invitations.push(request.postDataJSON());
      data = { invitationId: 'invitation', dealId: deal.id, emailStatus: 'NOT_REQUESTED' };
    }
    await route.fulfill({ json: { data } });
  });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__invitation_templates`);
  const selector = page.getByRole('combobox', { name: 'Mẫu lời mời', exact: true });
  const terms = page.getByLabel('Điều khoản hợp tác');
  const names = Object.values(invitationTemplates).map(template => template.label);
  const openTemplates = async () => {
    await selector.click();
    for (const name of names) await page.getByRole('option', { name, exact: true }).waitFor();
  };
  await openTemplates();
  await page.getByRole('option', { name: 'Video đánh giá', exact: true }).click();
  assert.equal(await terms.inputValue(), invitationTemplates.review.terms);
  await terms.fill('Điều khoản Brand đã chỉnh');
  await openTemplates();
  await page.getByRole('option', { name: 'Video mở hộp', exact: true }).click();
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  assert.equal(await terms.inputValue(), 'Điều khoản Brand đã chỉnh');
  await openTemplates();
  await page.getByRole('option', { name: 'Video hướng dẫn', exact: true }).click();
  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  assert.equal(await terms.inputValue(), invitationTemplates.tutorial.terms);
  assert.equal(proposals.length, 0);
  const send = page.getByRole('button', { name: 'Gửi lời mời', exact: true });
  await page.getByText('Phí đề xuất vượt ngân sách còn lại.', { exact: false }).waitFor();
  assert.equal(await send.isDisabled(), true);

  await terms.fill('Điều khoản khi lưu');
  const saved = page.waitForResponse(response => response.url().endsWith('/proposals') && response.ok());
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await saved;
  await page.getByText('Bản đề xuất 2', { exact: false }).first().waitFor();
  assert.equal(proposals[0].terms, 'Điều khoản khi lưu');

  await page.getByRole('spinbutton', { name: 'Tổng phí thỏa thuận (VNĐ)' }).fill('2000000');
  await terms.fill('Điều khoản khi gửi');
  await send.click();
  const sent = page.waitForResponse(response => response.url().endsWith('/invitations') && response.ok());
  await page.getByRole('button', { name: 'Xác nhận gửi', exact: true }).click();
  await sent;
  assert.equal(proposals[1].terms, 'Điều khoản khi gửi');
  assert.equal(proposals[1].fee, 2_000_000);
  assert.equal(proposals[1].deliverables.length, 2);
  assert.equal(invitations[0].deliveryMethod, 'PORTAL_ONLY');
  assert.equal(invitations[0].expectedRevision, 3);
  console.log('Invitation templates, confirmation, draft save and send passed');
} finally {
  await browser?.close();
  await server.close();
}
