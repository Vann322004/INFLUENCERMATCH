import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false, envDir: false,
  cacheDir: 'node_modules/.vite_cache/econtract-e2e',
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'econtract-fixture',
    configureServer(vite) {
      vite.middlewares.use('/__econtract_ui', async (req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(await vite.transformIndexHtml(req.url, `<!doctype html><meta charset="UTF-8">
          <main id="root"></main>
          <script type="module">
            import React from 'react';
            import { createRoot } from 'react-dom/client';
            import EContractPanel from '/src/pages/collaboration/EContractPanel.tsx';
            createRoot(document.getElementById('root')).render(React.createElement(EContractPanel, {
              id: 'test-collaboration', brand: location.search.includes('brand'), onClose: () => {},
              onProfile: () => {}, onDelivery: () => { document.body.dataset.delivery = 'opened'; },
            }));
          </script>`));
      });
    },
  }],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();
  let state = {
    revision: 1, state: 'WAITING_DETAILS', attemptId: null, editable: true, prepareReady: false,
    missingParties: ['BRAND', 'CREATOR'], brandSigned: false, finalReady: false, released: false,
  };
  let draftCount = 0;
  let finalPdfLoads = 0;
  await page.route('**/api/v1/**', async route => {
    const relative = new URL(route.request().url()).pathname.split('/econtract')[1];
    if (relative.endsWith('/file') || relative === '/document') {
      if (state.finalReady) finalPdfLoads++;
      return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' });
    }
    assert.notEqual(relative, '/party');
    if (relative === '/draft')
      state = { ...state, state: 'DRAFT', attemptId: 'draft-' + ++draftCount, draftNeedsRefresh: false };
    if (relative === '/submit') {
      assert.deepEqual(route.request().postDataJSON(), { revision: 1, attemptId: 'draft-2' });
      state = { ...state, state: 'SIGNING', editable: false };
    }
    if (relative === '/signing-link')
      return route.fulfill({ json: { success: true, data: { url: 'https://econtract.online/sign/test' } } });
    return route.fulfill({ json: { success: true, data: state } });
  });
  await page.context().route('https://econtract.online/sign/test', route => route.fulfill({ body: 'Fixture signing page' }));

  const url = `http://127.0.0.1:${server.httpServer.address().port}/__econtract_ui`;
  const pdf = page.locator('iframe[title="Nội dung hợp đồng PDF"]');
  await page.goto(url + '?brand');
  await page.getByText('Cả hai bên chưa đủ thông tin hợp đồng').waitFor();
  await page.getByRole('button', { name: 'Đi đến hồ sơ' }).waitFor();
  state = { ...state, missingParties: ['BRAND'] };
  await page.getByText('Brand chưa đủ thông tin hợp đồng', { exact: true }).waitFor();
  state = { ...state, missingParties: ['CREATOR'] };
  await page.getByText('Creator chưa đủ thông tin hợp đồng', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Đi đến hồ sơ' }).count(), 0);
  state = { ...state, prepareReady: true, missingParties: [] };
  await pdf.waitFor();
  const originalSrc = await pdf.getAttribute('src');
  state = { ...state, draftNeedsRefresh: true };
  await page.waitForFunction(src => {
    const frame = document.querySelector('iframe[title="Nội dung hợp đồng PDF"]');
    return frame && frame.getAttribute('src') !== src;
  }, originalSrc);
  assert.equal(draftCount, 2);
  assert.equal(await page.getByRole('button', { name: 'Chỉnh sửa thông tin' }).count(), 0);
  const [signingPage] = await Promise.all([
    page.context().waitForEvent('page'),
    page.getByRole('button', { name: 'Ký hợp đồng', exact: true }).click(),
  ]);
  await signingPage.waitForURL('https://econtract.online/sign/test');
  state = { ...state, brandSigned: true, released: true };
  await signingPage.close();
  await page.getByText('Brand đã ký · Chờ Creator ký', { exact: true }).waitFor();
  await pdf.waitFor();
  const delivery = page.getByRole('button', { name: 'Quản lý bàn giao' });
  await delivery.click();
  assert.equal(await page.locator('body').getAttribute('data-delivery'), 'opened');

  await page.goto(url + '?creator');
  assert.equal(await page.getByRole('button', { name: 'Chỉnh sửa thông tin' }).count(), 0);
  await page.getByRole('button', { name: 'Hủy hợp đồng' }).click();
  await page.getByRole('button', { name: 'Từ chối hợp đồng' }).waitFor();
  assert.equal(await page.getByRole('dialog').count(), 1);
  await page.getByRole('button', { name: 'Giữ hợp đồng' }).click();

  const [creatorSigning] = await Promise.all([
    page.context().waitForEvent('page'),
    page.getByRole('button', { name: 'Ký hợp đồng', exact: true }).click(),
  ]);
  await creatorSigning.waitForURL('https://econtract.online/sign/test');
  state = { ...state, creatorSigned: true };
  await creatorSigning.close();
  await page.getByText('Đang cập nhật bản đã ký', { exact: true }).waitFor();
  assert.equal(await delivery.isDisabled(), true);
  const pendingSrc = await pdf.getAttribute('src');
  state = { ...state, state: 'COMPLETED', finalReady: true };
  await page.getByText('Hợp đồng đã ký', { exact: true }).waitFor();
  await page.waitForFunction(src => {
    const frame = document.querySelector('iframe[title="Nội dung hợp đồng PDF"]');
    return frame && frame.getAttribute('src') !== src;
  }, pendingSrc);
  await delivery.click();
  assert.equal(await page.locator('body').getAttribute('data-delivery'), 'opened');
  await page.goto(url + '?brand');
  await page.getByText('Hợp đồng đã ký', { exact: true }).waitFor();
  await pdf.waitFor();
  assert.equal(finalPdfLoads, 2);
  console.log('eContract popup and sequential signing passed in Edge');
} finally {
  await browser?.close();
  await server.close();
}
