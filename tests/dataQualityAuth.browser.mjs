import { createServer } from 'vite';
import { chromium } from 'playwright';
import { writeFile, unlink } from 'node:fs/promises';
import assert from 'node:assert/strict';

const harness = new URL('../.data-quality-auth-browser.html', import.meta.url);
let server, browser;
try {
  await writeFile(harness, `<!doctype html><script type="module">
    import { crawlerService } from '/src/services/api/crawlerService.ts';
    import { setAuthSession } from '/src/services/authSession.ts';
    setAuthSession('fixture-dm-token', undefined, { id: 'dm', role: 'DATA_MANAGER' });
    window.report = () => crawlerService.getAuditReport();
    window.scan = () => crawlerService.batchReclassify({ limit: 20, offset: 0 });
  </script>`);
  server = await createServer({ configFile: false, envDir: false,
    optimizeDeps: { noDiscovery: true, include: [] }, server: { host: '127.0.0.1', port: 0 } });
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage();
  const requests = [];
  let failure = false;
  await page.route(/\/(api\/v1|crawler-api)\//, async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    requests.push(path);
    assert.equal(request.headers().authorization, 'Bearer fixture-dm-token');
    assert.equal(request.headers()['x-service-key'], undefined);
    assert.ok(path.startsWith('/api/v1/data/crawler/db-normalization/'), path);
    await route.fulfill({ status: failure ? 403 : 200, contentType: 'application/json',
      body: JSON.stringify(failure ? { detail: 'Data Manager permission required' }
        : { status: 'COMPLETED', runId: 'fixture-run', totalAudited: 20, items: [] }) });
  });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/.data-quality-auth-browser.html`);
  await page.waitForFunction(() => typeof window.report === 'function');
  assert.equal((await page.evaluate(() => window.report())).runId, 'fixture-run');
  assert.equal((await page.evaluate(() => window.scan())).totalAudited, 20);
  assert.deepEqual(requests, ['/api/v1/data/crawler/db-normalization/content-report',
    '/api/v1/data/crawler/db-normalization/reclassify']);
  failure = true;
  const error = await page.evaluate(async () => { try { await window.scan(); } catch (error) { return error.message; } });
  assert.equal(error, 'Data Manager permission required');
  console.log('PASS: reports and scans use the authenticated backend, expose no service key, and preserve permission errors.');
} finally {
  await browser?.close();
  await server?.close();
  await unlink(harness).catch(() => {});
}
