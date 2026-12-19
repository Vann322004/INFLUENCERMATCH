import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { jsPDF } from 'jspdf';

const fixture = new jsPDF();
fixture.text('Agreement preview', 20, 20);
fixture.addPage();
fixture.text('Signature page', 20, 20);
const documentBytes = Buffer.from(fixture.output('arraybuffer'));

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
            import '/src/styles/tokens.css';
            import i18n from '/src/i18n/index.ts'; window.testLanguage = lang => i18n.changeLanguage(lang);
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
  browser = await chromium.launch({
    ...(process.env.ECONTRACT_TEST_BROWSER ? { executablePath: process.env.ECONTRACT_TEST_BROWSER } : { channel: 'msedge' }),
    headless: true,
  });
  const page = await browser.newPage();
  let state = {
    revision: 1, state: 'WAITING_DETAILS', attemptId: null, editable: true, prepareReady: false,
    missingParties: ['BRAND', 'CREATOR'], brandSigned: false, finalReady: false, released: false,
  };
  let draftCount = 0;
  let finalPdfLoads = 0;
  let failNextPdf = false;
  await page.route('**/api/v1/**', async route => {
    const relative = new URL(route.request().url()).pathname.split('/econtract')[1];
    if (relative.endsWith('/file') || relative === '/document') {
      if (failNextPdf) {
        failNextPdf = false;
        return route.fulfill({ status: 503, contentType: 'application/problem+json',
          json: { code: 'ECONTRACT_UNAVAILABLE', detail: 'eContract chưa trả PDF đã ký.' } });
      }
      if (state.finalReady) finalPdfLoads++;
      return route.fulfill({ contentType: 'application/pdf', body: documentBytes });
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
  const pdf = page.locator('canvas[aria-label="Trang 1"]');
  await page.goto(url + '?brand');
  await page.getByText('Cả hai bên chưa đủ thông tin hợp đồng').waitFor();
  await page.getByRole('button', { name: 'Đi đến hồ sơ' }).waitFor();
  state = { ...state, missingParties: ['BRAND'] };
  await page.getByText('Nhãn hàng chưa bổ sung đủ thông tin hợp đồng', { exact: true }).waitFor();
  state = { ...state, missingParties: ['CREATOR'] };
  await page.getByText('Nhà sáng tạo chưa bổ sung đủ thông tin hợp đồng', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Đi đến hồ sơ' }).count(), 0);
  state = { ...state, prepareReady: true, missingParties: [] };
  await pdf.waitFor();
  assert.equal(await page.locator('iframe').count(), 0);
  await page.getByRole('button', { name: 'Phóng to tài liệu' }).click();
  await page.getByRole('button', { name: 'Vừa chiều rộng' }).click();
  await page.getByRole('region', { name: 'Các trang tài liệu' }).evaluate(node => node.scrollTop = node.scrollHeight);
  await page.locator('canvas[aria-label="Trang 2"]').waitFor();
  const renewedDraft = page.waitForResponse(response => response.url().endsWith('/draft/draft-2/file') && response.ok());
  state = { ...state, draftNeedsRefresh: true };
  await renewedDraft;
  await pdf.waitFor();
  assert.equal(draftCount, 2);
  assert.equal(await page.getByRole('button', { name: 'Chỉnh sửa thông tin' }).count(), 0);
  const [signingPage] = await Promise.all([
    page.context().waitForEvent('page'),
    page.getByRole('button', { name: 'Ký hợp đồng', exact: true }).click(),
  ]);
  await signingPage.waitForURL('https://econtract.online/sign/test');
  state = { ...state, brandSigned: true, released: true };
  await signingPage.close();
  await page.getByText('Nhãn hàng đã ký · Chờ nhà sáng tạo ký', { exact: true }).waitFor();
  await pdf.waitFor();
  const delivery = page.getByRole('button', { name: /Quản lý bàn giao|Bắt đầu bàn giao/ });
  assert.equal(await page.locator('.reader-steps > i').count(), 2);
  assert.equal(await page.locator('.reader-steps > i.connected').count(), 0);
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
  state = { ...state, state: 'COMPLETED', finalReady: true };
  await page.getByText('Hợp đồng đã ký', { exact: true }).waitFor();
  assert.equal(await page.locator('.reader-steps > i.connected').count(), 2);
  await page.getByRole('link', { name: 'Tải PDF' }).waitFor();
  assert.equal(await page.locator('a[download]').count(), 1);
  await page.getByRole('button', { name: 'Toàn màn hình' }).click();
  await page.getByRole('button', { name: 'Thu gọn', exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Toàn màn hình' }).waitFor();
  await pdf.waitFor();
  await delivery.click();
  assert.equal(await page.locator('body').getAttribute('data-delivery'), 'opened');
  await page.goto(url + '?brand');
  await page.getByText('Hợp đồng đã ký', { exact: true }).waitFor();
  assert.equal(await page.locator('.reader-steps > i.connected').count(), 2);
  await pdf.waitFor();
  assert.equal(finalPdfLoads, 2);
  await page.evaluate(() => window.testLanguage('en'));
  await page.getByText('Signed contract', {exact:true}).waitFor();
  for (const [width, height] of [[1366, 768], [1920, 1080], [390, 844]]) {
    await page.setViewportSize({ width, height });
    for (const theme of ['light', 'dark']) {
      await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
      await page.waitForTimeout(250);
      const sizes = await page.evaluate(() => {
        const modal = document.querySelector('.contract-reader .ant-modal-container');
        const region = modal.querySelector('.document-pages-scroll');
        const rect = modal.getBoundingClientRect();
        return [rect.top >= 0, rect.bottom <= innerHeight + 1, modal.scrollHeight <= modal.clientHeight + 1,
          region.clientHeight > 100, region.scrollHeight > region.clientHeight, getComputedStyle(document.body).overflowY === 'hidden'];
      });
      assert.ok(sizes.every(Boolean), JSON.stringify({ width, height, theme, sizes }));
    }
  }
  failNextPdf = true;
  await page.reload();
  await page.getByText('Bản hợp đồng đã ký chưa được đồng bộ. Hãy tải lại sau ít phút.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await pdf.waitFor();
  assert.ok(await pdf.evaluate(node => node.getBoundingClientRect().right <= window.innerWidth));
  console.log('eContract signing, document pages and mobile retry passed');
} finally {
  await browser?.close();
  await server.close();
}
