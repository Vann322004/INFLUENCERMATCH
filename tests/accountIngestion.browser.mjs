import { createServer } from 'vite';
import { chromium } from 'playwright';
import { writeFile, unlink } from 'node:fs/promises';
import assert from 'node:assert/strict';

const harness = new URL('../.account-ingestion-browser.html', import.meta.url);
let server, browser;
try {
  await writeFile(harness, `<!doctype html><div id="root"></div><script type="module">
    import React from 'react';
    import { createRoot } from 'react-dom/client';
    import { App } from 'antd';
    import { MemoryRouter } from 'react-router-dom';
    import Page from '/src/pages/data-manager/jobs/components/discovery/AutoHunterTab.tsx';
    import { crawlerService } from '/src/services/api/crawlerService.ts';
    import { dataQualityService } from '/src/services/api/dataQualityService.ts';
    window.receipt = { database_synced: false, sync_error: 'JAVA_INGEST_FAILED' };
    window.enqueued = 0;
    crawlerService.enqueueCandidate = async () => { window.enqueued++; return { status: 'success', task_id: 'task' }; };
    crawlerService.collectAccounts = async (platform, usernames) => {
      window.input = { platform, usernames };
      return { status: 'success', platform: 'TIKTOK', summary: {
        total_requested: 1, success_count: 1, failed_count: 0, avg_latency_ms: 10 },
        results: [{ status: 'success', platform: 'TIKTOK', username: 'skincarecungquin',
          author_id: '6578074642215862273', display_name: 'Quin', followers: 77100,
          primary_type: 'KOC', decision: 'NEEDS_MANAGER_REVIEW',
          crawl_run_id: 'CR-TC05', recent_posts: [], ...window.receipt }] };
    };
    dataQualityService.pending = async () => ({ totalElements: 1, items: [] });
    createRoot(document.getElementById('root')).render(React.createElement(App, null,
      React.createElement(MemoryRouter, null, React.createElement(Page, { mode: 'custom' }))));
  </script>`);
  server = await createServer({ configFile: false, envDir: false,
    cacheDir: 'node_modules/.vite_cache/account-ingestion', server: { host: '127.0.0.1', port: 0 } });
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/.account-ingestion-browser.html`);
  await page.getByRole('textbox', { name: 'Danh sách tài khoản' }).fill('@skincarecungquin');
  const start = page.getByRole('button', { name: 'Bắt đầu thu thập', exact: true });
  await start.click();
  await page.getByText('Lưu dữ liệu thất bại', { exact: true }).first().waitFor();
  assert.equal((await page.evaluate(() => window.input)).platform, 'TIKTOK');
  assert.ok((await page.locator('body').textContent()).includes('Đã thu thập xong'));
  assert.ok((await page.locator('body').textContent()).includes('Chờ kiểm định'));
  assert.equal(await page.getByText('Đã vào hàng đợi', { exact: false }).count(), 0);
  assert.equal(await page.getByText('Đã lưu vào DB', { exact: true }).count(), 0);
  assert.equal(await page.evaluate(() => window.enqueued), 0);
  await page.evaluate(() => { window.receipt = { database_synced: true, ingestion_status: 'SAVED', sync_error: null }; });
  await start.click();
  await page.getByText('Đã lưu vào DB', { exact: true }).first().waitFor();
  assert.ok((await page.locator('body').textContent()).includes('Chờ kiểm định'));
  await page.evaluate(() => { window.receipt = { database_synced: false, ingestion_status: 'UNCONFIRMED', sync_error: 'JAVA_INGEST_CONFIRMATION_PENDING' }; });
  await start.click();
  await page.getByText('Chưa xác nhận lưu dữ liệu', { exact: true }).first().waitFor();
  assert.equal(await page.getByText('Đã lưu vào DB', { exact: true }).count(), 0);
  assert.equal(await page.evaluate(() => window.enqueued), 0);
  console.log('PASS CRAWL_TC05 local: collected/review/failed, saved/review, and unconfirmed states remain distinct; no fabricated enqueue.');
} finally {
  await browser?.close();
  await server?.close();
  await unlink(harness).catch(() => {});
}
