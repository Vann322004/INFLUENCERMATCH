import { createServer } from 'vite';
import { chromium } from 'playwright';
import { writeFile, unlink } from 'node:fs/promises';
import assert from 'node:assert/strict';

const harness = new URL('../.quality-queue-browser.html', import.meta.url);
let server, browser;
try {
  await writeFile(harness, `<!doctype html><div id="root"></div><script type="module">
    import React from 'react';
    import { createRoot } from 'react-dom/client';
    import { App } from 'antd';
    import { MemoryRouter } from 'react-router-dom';
    import Page from '/src/pages/data-manager/quality/DataQualityPage.tsx';
    import LiveCrawlTab from '/src/pages/data-manager/jobs/components/LiveCrawlTab.tsx';
    import { dataQualityService } from '/src/services/api/dataQualityService.ts';
    import { crawlerService } from '/src/services/api/crawlerService.ts';
    import { nicheService } from '/src/services/api/nicheService.ts';
    window.loads = 0;
    dataQualityService.pending = async () => {
      window.loads++;
      return { items: Array.from({ length: 58 }, (_, i) => ({ metricId: 'metric-' + i,
        creatorId: 'creator-' + i, userName: 'stored-' + i, displayName: 'Stored ' + i,
        platform: 'TIKTOK', profileUrl: '', niche: '', contentSummary: '', dataConfidence: 0,
        collectedAt: '2026-12-04T02:00:00Z' })), totalElements: 58, totalPages: 1 };
    };
    crawlerService.getReviewCandidates = async () => ({ complete: true, items: [{
      candidate_id: 'manual-review', username: 'khucanh.review', display_name: 'Hoc Cham Da',
      platform: 'TIKTOK', decision: 'NEEDS_MANAGER_REVIEW',
      reason_codes: ['MANUAL_REVIEW_REQUESTED'], collected_at: '2026-12-04T01:01:53Z' }] });
    nicheService.list = Object.assign(async () => [{ name: 'Beauty', active: true }], { invalidate() {} });
    const root = createRoot(document.getElementById('root'));
    root.render(React.createElement(App, null,
      React.createElement(MemoryRouter, null, React.createElement(Page))));
    crawlerService.submitForReview = async () => ({ candidateId: 'manual-review', status: 'NEEDS_MANAGER_REVIEW' });
    window.openCrawl = () => root.render(React.createElement(App, null,
      React.createElement(LiveCrawlTab, { initialResult: { status: 'success', platform: 'TIKTOK',
        username: 'khucanh.review', followers: 49100, decision: 'AUTO_REJECT', primary_type: 'BRAND' },
        onImportSuccess: result => { window.submitted = result; } })));
  </script>`);
  server = await createServer({ configFile: false, envDir: false,
    cacheDir: 'node_modules/.vite_cache/quality-queue-browser',
    server: { host: '127.0.0.1', port: 0 } });
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/.quality-queue-browser.html`);
  const cards = page.locator('.quality-table-area .quality-row, .quality-profile-card');
  await cards.first().waitFor();
  assert.match(await cards.first().textContent(), /khucanh.review/);
  const loads = await page.evaluate(() => window.loads);
  await page.locator('.ant-pagination-item-2').click();
  await page.waitForFunction(() => document.querySelector('.ant-pagination-item-active')?.textContent === '2');
  assert.equal(await page.evaluate(() => window.loads), loads, 'Local pagination must not reload all data');
  await page.locator('.quality-filter-search input').fill('khucanh.review');
  await page.waitForFunction(() => document.querySelector('.ant-pagination-item-active')?.textContent === '1');
  assert.equal(await cards.count(), 1);
  assert.match(await cards.first().textContent(), /khucanh.review/);
  assert.equal(await page.locator('.ant-pagination-item-2').count(), 0);
  await page.evaluate(() => window.openCrawl());
  await page.getByRole('button', { name: /Đưa vào kiểm định/ }).click();
  await page.waitForFunction(() => window.submitted?.decision === 'NEEDS_MANAGER_REVIEW');
  assert.equal(await page.evaluate(() => window.submitted.candidate_id), 'manual-review');
  assert.ok((await page.locator('body').textContent()).includes('Chờ kiểm định phân loại / ngành'));
  console.log('PASS: manual submission appears first; searching from page 2 resets pagination and counts matches.');
} finally {
  await browser?.close();
  await server?.close();
  await unlink(harness).catch(() => {});
}
