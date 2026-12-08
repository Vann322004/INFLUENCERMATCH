import { createServer } from 'vite';
import { chromium } from 'playwright';
import { writeFile, unlink } from 'node:fs/promises';
import assert from 'node:assert/strict';

const harness = new URL('../.quality-classification-browser.html', import.meta.url);
let server, browser;
try {
  await writeFile(harness, `<!doctype html><div id="root"></div><script type="module">
    import React from 'react';
    import { createRoot } from 'react-dom/client';
    import { App } from 'antd';
    import { MemoryRouter } from 'react-router-dom';
    import Page from '/src/pages/data-manager/quality/DataQualityPage.tsx';
    import { dataQualityService } from '/src/services/api/dataQualityService.ts';
    import { crawlerService } from '/src/services/api/crawlerService.ts';
    import { nicheService } from '/src/services/api/nicheService.ts';
    window.saved = [];
    window.staging = [];
    let approved = false;
    dataQualityService.pending = async () => ({ items: approved ? [] : [{ metricId: 'metric-1',
      creatorId: 'creator-1', userName: 'new-creator', displayName: 'New creator', creatorType: 'KOC',
      platform: 'TIKTOK', profileUrl: '', niche: 'Beauty', contentSummary: 'Creator evidence',
      dataConfidence: 0.65, collectedAt: '2026-12-04T02:00:00Z' }], totalPages: 1 });
    crawlerService.getReviewCandidates = async () => ({ complete: true, items: [{
      candidate_id: 'candidate-1', username: 'staging-creator', platform: 'TIKTOK',
      primary_type: 'KOC', decision: 'NEEDS_MANAGER_REVIEW', collected_at: '2026-12-03T02:00:00Z' }] });
    nicheService.list = Object.assign(async () => [{ name: 'Beauty', active: true }], { invalidate() {} });
    dataQualityService.approve = async (...args) => { window.saved.push(args); approved = true; };
    crawlerService.reviewCandidate = async (...args) => { window.staging.push(args); };
    createRoot(document.getElementById('root')).render(React.createElement(App, null,
      React.createElement(MemoryRouter, null, React.createElement(Page))));
  </script>`);
  server = await createServer({ configFile: false, envDir: false,
    cacheDir: 'node_modules/.vite_cache/quality-classification-browser',
    server: { host: '127.0.0.1', port: 0 } });
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/.quality-classification-browser.html`);
  const sidebar = page.locator('.quality-config-sidebar');
  await sidebar.getByText('@new-creator', { exact: true }).waitFor();
  const type = sidebar.getByRole('combobox', { name: 'Phân loại đã đối chiếu' });
  await type.click();
  await page.getByText('KOL', { exact: true }).last().click();
  await sidebar.getByRole('checkbox').check();
  await sidebar.getByRole('button', { name: 'Xác nhận duyệt hồ sơ' }).click();
  await sidebar.getByText('Ghi rõ lý do sửa KOL/KOC.', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.saved.length), 0, 'No approval without correction reason');
  await sidebar.getByRole('textbox', { name: 'Lý do sửa phân loại' }).fill('Đối chiếu nội dung chuyên môn trên kênh');
  await sidebar.getByRole('button', { name: 'Xác nhận duyệt hồ sơ' }).click();
  await page.waitForFunction(() => window.saved.length === 1);
  assert.deepEqual(await page.evaluate(() => window.saved[0]),
    ['metric-1', 'Beauty', 'KOL', 'Đối chiếu nội dung chuyên môn trên kênh']);
  await sidebar.getByText('@staging-creator', { exact: true }).waitFor();
  await type.click();
  await page.getByText('KOL', { exact: true }).last().click();
  const niche = sidebar.getByRole('combobox', { name: 'Ngành hàng đã đối chiếu' });
  await niche.click();
  await page.locator('.ant-select-dropdown:visible .ant-select-item-option-content').getByText('Beauty', { exact: true }).click();
  await niche.press('Escape');
  await sidebar.getByRole('checkbox').check();
  await sidebar.getByRole('button', { name: 'Xác nhận duyệt hồ sơ' }).click();
  await page.waitForFunction(() => window.staging.length === 1);
  assert.deepEqual(await page.evaluate(() => window.staging[0]), ['candidate-1', 'APPROVE_KOL', 'Beauty']);
  console.log('PASS: new crawl review corrects KOC to KOL with a required reason; staging sends APPROVE_KOL.');
} finally {
  await browser?.close();
  server?.httpServer?.closeAllConnections();
  await server?.close();
  await unlink(harness).catch(() => {});
}
