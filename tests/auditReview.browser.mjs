import { createServer } from 'vite';
import { chromium } from 'playwright';
import { writeFile, unlink } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const harness = new URL('../.audit-review-browser.html', import.meta.url);
let server, browser;
let failure = false;
let reviewConflict = false;
const savedReviews = new Map();
const currentMetric = id => savedReviews.get(id) || { creatorId: id, metricId: `metric-${id}`, collectedAt: '2026-12-01T08:00:00.123456',
  platform: 'TIKTOK', userName: id.replace('creator-', 'channel'), creatorType: 'KOC', niche: 'Beauty', qualityReviewedAt: null };
const item = (n) => ({ creatorId: `creator-${n}`, username: `channel${n}`, displayName: `Kênh ${n}`, platform: 'TIKTOK',
  followers: 10000, status: 'PROPOSED_RECLASSIFICATION', requiresHumanReview: true,
  verdict: ['KOC', 'JUNK_SHOP_OR_SPAM', 'NEEDS_REVIEW'][n % 3], isJunkOrShop: n % 3 === 1,
  decision: n % 3 === 2 ? 'SKIP_INSUFFICIENT' : 'AUTO_ACCEPT_KOC',
  reasonCodes: [n % 3 === 2 ? 'BR08_INSUFFICIENT_DATA' : n % 3 === 1 ? 'BR01_REJECT_COMMERCIAL_STORE' : 'TIER0_AUTO_ACCEPT_KOC'],
  postsChecked: n % 3 === 2 ? 0 : 3,
  bio: 'Nội dung kênh đã thu thập để đối chiếu. '.repeat(30),
  posts: n % 3 === 2 ? [] : Array.from({ length: 3 }, (_, index) => ({ platformPostId: `post-${n}-${index}`, caption: 'Bài đăng có nội dung dài để kiểm tra vùng cuộn. '.repeat(15), views: 1000 })),
  actionTaken: 'PROPOSED_RECLASSIFICATION' });
const report = (items, offset = 0) => ({ runId: 'audit-fixture', executedAt: '2026-12-01T08:00:00Z', dryRun: true,
  totalAudited: items.length, validCreators: 0, junkOrShopCount: 0, needsReviewCount: items.length,
  filter: { limit: 50, offset, platform: 'ALL', category: 'ALL' }, items });
try {
  await writeFile(harness, `<!doctype html><html lang="vi"><meta charset="UTF-8"><div id="root"></div><script type="module">
    import React from 'react';
    import { createRoot } from 'react-dom/client';
    import { ConfigProvider } from 'antd';
    import BatchAuditTab from '/src/pages/data-manager/quality/components/BatchAuditTab.tsx';
    import '/src/pages/data-manager/quality/DataQualityPage.css';
    import '/src/index.css';
    createRoot(document.getElementById('root')).render(React.createElement(ConfigProvider, { theme: { token: { motion: false } } }, React.createElement(BatchAuditTab)));
  </script></html>`);
  server = await createServer({ configFile: false, envDir: false, server: { host: '127.0.0.1', port: 0 } });
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const scans = [];
  await page.route(/\/(api\/v1|crawler-api)\//, async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/audit-review/statuses')) return route.fulfill({ json: { data: route.request().postDataJSON().map(currentMetric) } });
    if (path.endsWith('/crawl-fields')) return route.fulfill({ json: { data: [{ name: 'Beauty', active: true, id: 'beauty' }] } });
    if (path.endsWith('/audit-review')) {
      if (reviewConflict) return route.fulfill({ status: 409, json: { message: 'New observation' } });
      const id = path.split('/').at(-2);
      const payload = route.request().postDataJSON();
      assert.equal(payload.expectedMetricId, `metric-${id}`);
      assert.equal(payload.expectedCollectedAt, '2026-12-01T08:00:00.123456');
      assert.ok(payload.reason.trim());
      const value = { ...currentMetric(id), creatorType: payload.creatorType, niche: payload.niche || 'Beauty', qualityReviewedAt: '2026-12-01T09:00:00' };
      savedReviews.set(id, value);
      return route.fulfill({ json: { data: value } });
    }
    if (route.request().method() === 'POST') {
      const payload = route.request().postDataJSON(); scans.push(payload);
      assert.equal(payload.dry_run, true); assert.equal(payload.auto_quarantine, false);
      if (failure) return route.fulfill({ status: 503, json: { message: 'Không thể kết nối dữ liệu kiểm tra.' } });
      await route.fulfill({ json: report(payload.offset === 0 ? Array.from({ length: 50 }, (_, n) => item(n)) : [], payload.offset) });
    } else await route.fulfill({ json: report([item(0), item(1), item(2)]) });
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/.audit-review-browser.html`);
  await page.getByRole('heading', { name: 'Kết quả quét gần nhất' }).waitFor();
  const stats = page.locator('.audit-result-stats .ant-statistic-content-value');
  assert.deepEqual(await stats.allTextContents(), ['3', '1', '1', '1']);
  assert.equal(await page.getByRole('checkbox').count(), 0);
  assert.equal(await page.getByText('Hồ sơ thứ 1 đến 3', { exact: false }).count(), 1);
  await page.getByRole('button', { name: /Xem & (?:xử lý|đánh giá lại)/ }).nth(1).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  const checkModalFrame = async () => {
    await page.waitForFunction(() => {
      const element = document.querySelector('.audit-evidence-dialog .ant-modal');
      return element && element.getBoundingClientRect().width >= element.offsetWidth * 0.99 && getComputedStyle(element).transform === 'none';
    });
    const header = await dialog.locator('.ant-modal-header').boundingBox();
    const footer = await dialog.locator('.ant-modal-footer').boundingBox();
    const viewport = page.viewportSize();
    assert.ok(header.y >= 0 && footer.y + footer.height <= viewport.height, 'header and actions stay inside viewport');
    return { header, footer };
  };
  const evidenceFrame = await checkModalFrame();
  const scrollArea = dialog.locator('.audit-modal-scroll');
  await scrollArea.evaluate(element => { element.scrollTop = element.scrollHeight; });
  const scrolledFrame = await checkModalFrame();
  assert.ok(Math.abs(evidenceFrame.header.y - scrolledFrame.header.y) < 1);
  assert.ok(Math.abs(evidenceFrame.footer.y - scrolledFrame.footer.y) < 1);
  assert.ok((await dialog.textContent()).includes('Đề xuất loại hồ sơ'));
  assert.ok((await dialog.textContent()).includes('Chưa thay đổi dữ liệu'));
  assert.ok(!(await dialog.textContent()).includes('sẽ được cách ly'));
  await dialog.getByRole('button', { name: 'Xử lý hồ sơ', exact: true }).click();
  const decisionFrame = await checkModalFrame();
  assert.ok(Math.abs(evidenceFrame.header.y - decisionFrame.header.y) < 1, 'switching to decisions keeps modal position');
  assert.ok(Math.abs(evidenceFrame.footer.y - decisionFrame.footer.y) < 1);
  assert.equal(await scrollArea.evaluate(element => element.scrollTop), 0);
  await page.setViewportSize({ width: 1280, height: 600 });
  await checkModalFrame();
  await page.setViewportSize({ width: 390, height: 844 });
  await checkModalFrame();
  await page.screenshot({ path: join(tmpdir(), 'audit-modal-mobile.png') });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await dialog.getByPlaceholder('Nội dung đã đối chiếu và lý do giữ hoặc loại hồ sơ').fill('Đã đối chiếu nội dung gian hàng');
  await page.screenshot({ path: join(tmpdir(), 'audit-decision-preview.png'), fullPage: true });
  await dialog.getByRole('button', { name: 'Lưu quyết định loại hồ sơ', exact: true }).click();
  await dialog.getByText('Đã lưu quyết định loại hồ sơ', { exact: true }).waitFor();
  await dialog.getByRole('button', { name: 'Đóng', exact: true }).click();
  await page.getByText('Đã loại hồ sơ', { exact: true }).waitFor();
  await page.reload();
  await page.getByText('Đã loại hồ sơ', { exact: true }).waitFor();
  assert.equal(savedReviews.get('creator-1').creatorType, 'BRAND');
  await page.getByRole('button', { name: /Xem & (?:xử lý|đánh giá lại)/ }).first().click();
  await dialog.getByRole('button', { name: 'Xử lý hồ sơ', exact: true }).click();
  await dialog.getByPlaceholder('Nội dung đã đối chiếu và lý do giữ hoặc loại hồ sơ').fill('Đã xác minh nội dung sáng tạo');
  await dialog.getByRole('button', { name: 'Lưu quyết định giữ lại', exact: true }).click();
  await dialog.getByText('Đã lưu quyết định giữ lại hồ sơ', { exact: true }).waitFor();
  await dialog.getByRole('button', { name: 'Đóng', exact: true }).click();
  await page.getByText('Đã giữ lại', { exact: true }).waitFor();
  reviewConflict = true;
  await page.getByRole('button', { name: /Xem & (?:xử lý|đánh giá lại)/ }).nth(2).click();
  await dialog.getByRole('button', { name: 'Xử lý hồ sơ', exact: true }).click();
  await dialog.getByPlaceholder('Nội dung đã đối chiếu và lý do giữ hoặc loại hồ sơ').fill('Cần xác minh thêm');
  await dialog.getByRole('button', { name: 'Lưu quyết định giữ lại', exact: true }).click();
  await dialog.getByText('Hồ sơ đã có dữ liệu mới hoặc đã được người khác xử lý.', { exact: false }).waitFor();
  assert.ok((await dialog.getByRole('link', { name: 'Thu thập bổ sung' }).getAttribute('href')).includes('username=channel2&platform=TIKTOK'));
  assert.equal(savedReviews.has('creator-2'), false);
  await dialog.getByRole('button', { name: 'Đóng', exact: true }).click();
  reviewConflict = false;
  await page.getByRole('button', { name: 'Quét dữ liệu' }).click();
  await page.getByRole('button', { name: 'Kiểm tra 50 hồ sơ tiếp theo' }).waitFor();
  assert.deepEqual(await stats.allTextContents(), ['50', '17', '17', '16']);
  // Filtering uses the same recommendation as the cards, including proposals.
  await page.getByRole('combobox', { name: 'Lọc kết quả quét' }).click();
  await page.getByText('Đề xuất loại (17)', { exact: true }).last().click();
  assert.ok((await page.locator('.ant-pagination-total-text').textContent()).includes('17 hồ sơ'));
  await page.keyboard.press('Escape');
  await page.screenshot({ path: join(tmpdir(), 'audit-review-preview.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.documentElement.scrollWidth <= window.innerWidth);
  await page.getByRole('button', { name: 'Kiểm tra 50 hồ sơ tiếp theo' }).click();
  await page.getByText('Không có hồ sơ trong phạm vi này', { exact: false }).waitFor();
  assert.deepEqual(scans.map(scan => scan.offset), [0, 50]);
  assert.deepEqual(await stats.allTextContents(), ['0', '0', '0', '0']);
  assert.equal(await page.getByRole('button', { name: 'Kiểm tra 50 hồ sơ tiếp theo' }).count(), 0);
  failure = true;
  await page.getByRole('button', { name: 'Quét dữ liệu' }).click();
  await page.getByText('Kết quả bên dưới vẫn là báo cáo trước đó.', { exact: true }).waitFor();
  assert.deepEqual(await stats.allTextContents(), ['0', '0', '0', '0']);
  assert.deepEqual(errors, []);
  console.log('PASS: proposal counts, keep/exclude decisions, persisted statuses, stale-data conflict, collection link, pagination, API errors and mobile layout.');
} finally {
  await browser?.close(); await server?.close(); await unlink(harness).catch(() => {});
}
