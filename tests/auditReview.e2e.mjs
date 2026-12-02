import { createServer } from 'vite';
import { chromium } from 'playwright';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

if (!process.env.AUDIT_E2E_FIXTURE) throw new Error('Run through AuditReviewEndToEndTest with its isolated PostgreSQL and Python services.');
const fixture = JSON.parse(await readFile(process.env.AUDIT_E2E_FIXTURE, 'utf8'));
const harness = new URL('../.audit-review-e2e.html', import.meta.url);
let server, browser;
try {
  await writeFile(harness, `<!doctype html><html lang="vi"><meta charset="UTF-8"><div id="root"></div><script type="module">
    import React from 'react';
    import { createRoot } from 'react-dom/client';
    import { MemoryRouter } from 'react-router-dom';
    import { App, ConfigProvider } from 'antd';
    import DataQualityPage from '/src/pages/data-manager/quality/DataQualityPage.tsx';
    import { setAuthSession } from '/src/services/authSession.ts';
    const fixture = await (await fetch('/__audit_e2e_fixture')).json();
    setAuthSession(fixture.managerToken, undefined, { id: fixture.managerId, role: 'DATA_MANAGER' });
    createRoot(document.getElementById('root')).render(React.createElement(MemoryRouter, null,
      React.createElement(ConfigProvider, null, React.createElement(App, null, React.createElement(DataQualityPage)))));
  </script></html>`);
  server = await createServer({ configFile: false, envDir: false, cacheDir: 'node_modules/.vite_cache/audit-review-e2e',
    server: { host: '127.0.0.1', port: 0, proxy: { '/api/v1': { target: fixture.api, changeOrigin: true,
      configure(proxy) { proxy.on('proxyReq', request => request.removeHeader('Origin')); },
    } } },
    plugins: [{ name: 'isolated-audit-fixture', configureServer(vite) {
      vite.middlewares.use('/__audit_e2e_fixture', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ managerId: fixture.managerId, managerToken: fixture.managerToken }));
      });
    } }],
  });
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1500, height: 1050 } });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  // All /api requests are sent to real Spring HTTP; no route interception or fake responses.
  const discover = async route => {
    const response = await page.request.get(`${origin}/api/v1/campaigns/${fixture.campaignId}/${route}?niche=FOOD&size=50`,
      { headers: { Authorization: `Bearer ${fixture.brandToken}` } });
    assert.equal(response.status(), 200, `Brand ${route} HTTP status: ${await response.text()}`);
    const data = (await response.json()).data;
    return (data.content || data.items || []).map(row => row.creatorId);
  };
  for (const route of ['discover', 'discovery']) {
    const before = await discover(route);
    assert.ok(before.includes(fixture.excludeId), `Store visible in ${route} before audit`);
    assert.ok(!before.includes(fixture.keepId), `Low-confidence unreviewed creator absent in ${route}`);
  }
  await page.goto(`${origin}/.audit-review-e2e.html`);
  await page.getByRole('tab', { name: 'Thanh lọc dữ liệu', exact: true }).click();
  await page.getByRole('button', { name: 'Quét dữ liệu' }).click();
  await page.getByRole('heading', { name: 'Kết quả quét gần nhất' }).waitFor({ timeout: 90000 });
  const stats = page.locator('.audit-result-stats .ant-statistic-content-value');
  assert.deepEqual(await stats.allTextContents(), ['3', '1', '1', '1']);
  const row = name => page.locator('.quality-batch-audit .ant-table-tbody > tr').filter({ hasText: `@${name}` });
  assert.ok((await row('audit_food_store').textContent()).includes('Đề xuất loại'));
  assert.ok((await row('audit_food_review').textContent()).includes('Đề xuất giữ lại'));
  const impact = page.getByTestId('audit-impact-summary');
  await impact.waitFor();
  await page.screenshot({ path: join(fixture.artifacts, '01-audit-before.png'), fullPage: true });
  await row('audit_food_store').getByRole('button', { name: 'Xem & xử lý' }).click();
  let dialog = page.getByRole('dialog');
  assert.ok((await dialog.textContent()).includes('đặt hàng inbox'));
  await dialog.getByRole('button', { name: 'Xử lý hồ sơ', exact: true }).click();
  await dialog.getByPlaceholder('Nội dung đã đối chiếu và lý do giữ hoặc loại hồ sơ').fill('Đối chiếu 3 bài đăng: gian hàng bán sỉ đồ ăn, không phải nội dung trải nghiệm.');
  await dialog.getByRole('button', { name: 'Lưu quyết định loại hồ sơ', exact: true }).click();
  await dialog.getByText('Đã lưu quyết định loại hồ sơ', { exact: true }).waitFor();
  await dialog.getByText('Đủ điều kiện tìm kiếm → Không thuộc nguồn tìm kiếm', { exact: true }).waitFor();
  await page.screenshot({ path: join(fixture.artifacts, '02-store-excluded.png'), fullPage: true });
  await dialog.getByRole('button', { name: 'Đóng', exact: true }).click();
  for (const route of ['discover', 'discovery']) assert.ok(!(await discover(route)).includes(fixture.excludeId), `Store removed from real ${route}`);
  await row('audit_food_review').getByRole('button', { name: 'Xem & xử lý' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Xử lý hồ sơ', exact: true }).click();
  await dialog.getByLabel('Ngành hàng đã xác minh', { exact: true }).click();
  await page.getByText(fixture.niche, { exact: true }).last().click();
  await page.keyboard.press('Escape');
  await dialog.getByPlaceholder('Nội dung đã đối chiếu và lý do giữ hoặc loại hồ sơ').fill('Đối chiếu nội dung trải nghiệm món ăn gốc, xác nhận ngành ẩm thực.');
  await dialog.getByRole('button', { name: 'Lưu quyết định giữ lại', exact: true }).click();
  await dialog.getByText('Đã lưu quyết định giữ lại hồ sơ', { exact: true }).waitFor();
  await dialog.getByText('Không thuộc nguồn tìm kiếm → Đủ điều kiện tìm kiếm', { exact: true }).waitFor();
  await dialog.getByRole('button', { name: 'Đóng', exact: true }).click();
  for (const route of ['discover', 'discovery']) {
    const after = await discover(route);
    assert.ok(after.includes(fixture.keepId), `Verified creator appears in ${route}`);
    assert.ok(!after.includes(fixture.excludeId), `Store remains excluded in ${route}`);
  }
  await page.getByRole('tab', { name: 'Hồ sơ chờ duyệt ngành', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('.quality-workspace')?.textContent.includes('@audit_food_review'));
  await page.getByRole('tab', { name: 'Thanh lọc dữ liệu', exact: true }).click();
  await page.reload();
  await page.getByRole('tab', { name: 'Thanh lọc dữ liệu', exact: true }).click();
  await row('audit_food_store').getByText('Đã loại hồ sơ', { exact: true }).waitFor();
  await row('audit_food_review').getByText('Đã giữ lại', { exact: true }).waitFor();
  const impactValues = page.getByTestId('audit-impact-summary').locator('.ant-statistic-content-value');
  assert.deepEqual(await impactValues.allTextContents(), ['1', '1', '1']);
  await page.screenshot({ path: join(fixture.artifacts, '03-persisted-effect.png'), fullPage: true });
  await row('audit_food_unknown').getByRole('button', { name: 'Xem & xử lý' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Xử lý hồ sơ', exact: true }).click();
  const link = dialog.getByRole('link', { name: 'Thu thập bổ sung' });
  await link.waitFor();
  assert.ok((await link.getAttribute('href')).includes('username=audit_food_unknown&platform=TIKTOK'));
  await dialog.getByRole('button', { name: 'Đóng', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.documentElement.scrollWidth <= window.innerWidth);
  assert.deepEqual(pageErrors, []);
  console.log('PASS browser -> real Python scan -> real PostgreSQL human decisions -> both real Brand discovery APIs -> reload and persisted impact.');
} finally {
  await browser?.close(); await server?.close(); await unlink(harness).catch(() => {});
}
