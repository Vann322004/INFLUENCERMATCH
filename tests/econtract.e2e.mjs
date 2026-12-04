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
              id: 'test-collaboration', brand: location.search.includes('brand'),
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
  let role = 'creator';
  let state = {
    revision: 1, state: 'DRAFT', attemptId: 'draft-one', editable: true, prepareReady: true,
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
    if (relative.endsWith('/file')) return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' });
    if (relative === '/party') {
      const form = route.request().postDataJSON();
      assert.equal(form.revision, 1);
      assert.equal(form.fields.contractor_address, 'Đà Nẵng');
      assert.ok(!('client_name' in form.fields));
      creator.contractor_address = form.fields.contractor_address;
      state = { ...state, revision: 2, state: 'WAITING_DETAILS', attemptId: null };
    }
    if (relative === '/draft') state = { ...state, state: 'DRAFT', attemptId: 'draft-two' };
    if (relative === '/submit') {
      assert.deepEqual(route.request().postDataJSON(), { revision: 2, attemptId: 'draft-two' });
      state = { ...state, state: 'SIGNING', editable: false };
    }
    if (relative === '/release') state = { ...state, released: true };
    return route.fulfill({ json: { success: true, data: { ...state, fields: role === 'brand' ? brand : creator } } });
  });

  const url = `http://127.0.0.1:${server.httpServer.address().port}/__econtract_ui`;
  await page.goto(url + '?creator');
  await page.getByRole('button', { name: 'Sửa thông tin của tôi' }).click();
  const editor = page.getByRole('dialog');
  assert.equal(await editor.getByLabel('Tên doanh nghiệp').count(), 0);
  await editor.getByLabel('Địa chỉ', { exact: true }).fill('Đà Nẵng');
  await editor.getByRole('button', { name: 'Lưu thông tin' }).click();
  await editor.waitFor({ state: 'hidden', timeout: 10000 }).catch(async failure => {
    console.error(await editor.innerText());
    throw failure;
  });

  role = 'brand';
  await page.goto(url + '?brand');
  await page.getByRole('button', { name: 'Tạo hợp đồng' }).click();
  const submit = page.getByRole('button', { name: 'Gửi ký điện tử' });
  await submit.waitFor();
  assert.equal(await submit.isDisabled(), true);
  await page.getByRole('button', { name: 'Xem hợp đồng', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await submit.click();
  await page.getByRole('button', { name: 'Lấy link ký hợp đồng' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Sửa thông tin của tôi' }).count(), 0);

  state = { ...state, brandSigned: true };
  await page.getByRole('button', { name: 'Cập nhật trạng thái' }).click();
  await page.getByRole('button', { name: 'Gửi hợp đồng cho Creator' }).click();
  await page.getByText('Chờ Creator ký', { exact: true }).waitFor();
  role = 'creator';
  await page.goto(url + '?creator');
  await page.getByRole('button', { name: 'Lấy link ký hợp đồng' }).waitFor();
  console.log('eContract party editing, preview and sequential signing controls passed in Edge');
} finally {
  await browser?.close();
  await server.close();
}
