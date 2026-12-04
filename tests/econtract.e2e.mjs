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
  let role = 'brand';
  let state = {
    revision: 1, state: 'WAITING_DETAILS', attemptId: null, editable: true, prepareReady: true,
    brandSigned: false, finalReady: false, released: false, email: 'demo@example.test',
  };
  const brand = {
    client_name: 'Brand', client_address: 'Đà Nẵng', client_tax_code: '123', client_rep: 'Brand test',
    client_rep_title: 'Giám đốc', sign_place: 'Đà Nẵng',
  };
  const creator = {
    contractor_name: 'Creator test', contractor_birth_date: '2000-01-01', contractor_id_no: '12345',
    contractor_id_issue: 'Đà Nẵng', contractor_address: 'Hà Nội',
    contractor_bank_account: '1234 test', contractor_tax_code: '234',
  };
  await page.route('**/api/v1/**', async route => {
    const relative = new URL(route.request().url()).pathname.split('/econtract')[1];
    if (relative.endsWith('/file') || relative === '/document')
      return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' });
    if (relative === '/party') {
      const form = route.request().postDataJSON();
      assert.equal(form.fields.contractor_address, 'Đà Nẵng');
      assert.ok(!('client_name' in form.fields));
      creator.contractor_address = form.fields.contractor_address;
    }
    if (relative === '/draft') state = { ...state, state: 'DRAFT', attemptId: 'draft-one' };
    if (relative === '/submit') {
      assert.deepEqual(route.request().postDataJSON(), { revision: 1, attemptId: 'draft-one' });
      state = { ...state, state: 'SIGNING', editable: false };
    }
    if (relative === '/signing-link')
      return route.fulfill({ json: { success: true, data: { url: 'https://econtract.online/sign/test' } } });
    return route.fulfill({ json: { success: true, data: { ...state, fields: role === 'brand' ? brand : creator } } });
  });
  await page.context().route('https://econtract.online/sign/test', route => route.fulfill({ body: 'Fixture signing page' }));

  const url = `http://127.0.0.1:${server.httpServer.address().port}/__econtract_ui`;
  await page.goto(url + '?brand');
  await page.locator('iframe[title="Nội dung hợp đồng PDF"]').waitFor();
  const [signingPage] = await Promise.all([
    page.context().waitForEvent('page'),
    page.getByRole('button', { name: 'Ký hợp đồng', exact: true }).click(),
  ]);
  await signingPage.waitForURL('https://econtract.online/sign/test');
  state = { ...state, brandSigned: true, released: true };
  await signingPage.close();
  await page.getByText('Bạn đã ký. Hợp đồng đã được gửi cho Creator', { exact: true }).waitFor();

  role = 'creator';
  await page.goto(url + '?creator');
  await page.getByRole('button', { name: 'Chỉnh sửa thông tin' }).click();
  const editor = page.getByRole('dialog', { name: 'Chỉnh sửa thông tin của tôi' });
  assert.equal(await editor.getByLabel('Tên doanh nghiệp').count(), 0);
  await editor.getByLabel('Địa chỉ', { exact: true }).fill('Đà Nẵng');
  await editor.getByRole('button', { name: 'Lưu thông tin' }).click();
  await editor.waitFor({ state: 'hidden' });
  await page.getByText('Đã lưu thông tin cho hợp đồng sau. Bản hiện tại giữ nguyên.').waitFor();

  const [creatorSigning] = await Promise.all([
    page.context().waitForEvent('page'),
    page.getByRole('button', { name: 'Ký hợp đồng', exact: true }).click(),
  ]);
  await creatorSigning.waitForURL('https://econtract.online/sign/test');
  state = { ...state, creatorSigned: true, state: 'COMPLETED', finalReady: true };
  await creatorSigning.close();
  await page.getByText('Hợp đồng đã được ký', { exact: true }).waitFor();
  console.log('eContract popup and sequential signing passed in Edge');
} finally {
  await browser?.close();
  await server.close();
}
