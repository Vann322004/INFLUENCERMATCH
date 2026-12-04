import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer, preview } from 'vite';

const app = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const harness = await createServer({
  configFile: false, envDir: false,
  cacheDir: 'node_modules/.vite_cache/hand-signed-contract-e2e',
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'contract-ui-fixture',
    configureServer(server) {
      server.middlewares.use('/__contract_ui', async (request, response) => {
        response.setHeader('Content-Type', 'text/html; charset=utf-8');
        response.end(await server.transformIndexHtml(request.url, `<!doctype html><meta charset="UTF-8">
          <main id="root"></main><output id="result"></output>
          <script type="module">
            import React from 'react';
            import { createRoot } from 'react-dom/client';
            import HandSignedContract from '/src/pages/crm/HandSignedContract.tsx';
            const brand = new URLSearchParams(location.search).get('role') === 'brand';
            const result = document.getElementById('result');
            createRoot(document.getElementById('root')).render(React.createElement(HandSignedContract, {
              deal: { id: 'deal', campaignId: 'campaign', revision: 2 },
              brand, canSend: true,
              send: async id => { result.textContent = 'Sent ' + id; },
              onConfirmed: () => { result.textContent = 'Collaboration confirmed'; },
            }));
          </script>`));
      });
    },
  }],
});

let browser;
try {
  await harness.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();
  let status = { draftId: null, brandSignedId: null, bothSignedId: null, wordAvailable: false, extraTerms: '', sent: false, history: [] };
  const requests = [];
  let confirmationAttempts = 0;
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    requests.push(path);
    if (path.includes('/files/')) return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' });
    if (request.method() === 'POST') {
      if (path.endsWith('/draft')) status = { ...status, draftId: 'draft', wordAvailable: true };
      if (path.endsWith('/signed')) {
        assert.ok(request.postDataBuffer()?.includes(Buffer.from('%PDF-1.4')));
        if (path.includes('/campaigns/')) status = { ...status, brandSignedId: 'brand-scan' };
        else status = { ...status, bothSignedId: 'two-scans' };
      }
      if (path.endsWith('/confirm')) {
        assert.deepEqual(request.postDataJSON(), { revision: 2, documentId: 'two-scans' });
        assert.ok(request.headers()['idempotency-key']);
        if (++confirmationAttempts === 1) return route.fulfill({
          status: 409,
          json: { code: 'DEAL_BUDGET_EXCEEDED', detail: 'Confirmation would exceed Campaign budget' },
        });
      }
    }
    return route.fulfill({ json: { success: true, data: status } });
  });

  await page.goto(app.resolvedUrls.local[0] + 'contracts/sign#token=archived');
  await page.getByText('Link ký bằng OTP đã đóng.', { exact: false }).waitFor();
  assert.ok(requests.every(path => !path.includes('/contracts/guest/')));

  const ui = `http://127.0.0.1:${harness.httpServer.address().port}/__contract_ui`;
  const scan = { name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') };
  await page.goto(ui + '?role=brand');
  await page.getByRole('button', { name: 'Tạo và xem hợp đồng' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  const brandFile = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Tải lên bản Brand đã ký' }).click();
  await (await brandFile).setFiles(scan);
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  const send = page.getByRole('button', { name: 'Gửi lời mời kèm hợp đồng' });
  assert.equal(await send.isDisabled(), true);
  await page.getByRole('checkbox', { name: 'Tôi đã kiểm tra bản ký khớp với lời mời.' }).check();
  await send.click();
  await page.getByText('Sent brand-scan').waitFor();

  status = { ...status, sent: true, draftId: null, wordAvailable: false };
  await page.goto(ui + '?role=creator');
  await page.getByRole('button', { name: 'Tải hợp đồng để ký tay' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Xác nhận hợp tác' }).count(), 0);
  const creatorFile = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Tải lên hợp đồng đã ký hai bên' }).click();
  await (await creatorFile).setFiles(scan);
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  const confirm = page.getByRole('button', { name: 'Xác nhận hợp tác' });
  assert.equal(await confirm.isDisabled(), true);
  await page.getByRole('checkbox', { name: 'Tôi đã kiểm tra bản tải lên có đủ hai chữ ký.' }).check();
  await confirm.click();
  await page.getByText('Ngân sách còn lại không đủ để xác nhận hợp tác.', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Tải bản ký hai bên' }).waitFor();
  await confirm.click();
  await page.getByText('Collaboration confirmed').waitFor();
  console.log('Hand-signed contract controls passed in Edge');
} finally {
  await browser?.close();
  await harness.close();
  await app.close();
}
