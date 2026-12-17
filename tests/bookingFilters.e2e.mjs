import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';
const server = await createServer({
  configFile: false, envDir: false,
  cacheDir: 'node_modules/.vite_cache/booking-filters',
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'booking-filters',
    configureServer(vite) {
      vite.middlewares.use('/__booking', async (req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(await vite.transformIndexHtml(req.url, `<!doctype html><meta charset="UTF-8">
          <main id="root"></main>
          <script type="module">
            import React from 'react';
            import { createRoot } from 'react-dom/client';
            import '/src/styles/tokens.css';
            import { BrowserRouter } from 'react-router-dom';
            import { useBookingFilters } from '/src/pages/collaboration/BookingFilters.tsx';
            const h = React.createElement;
            function List({tab}) {
              const rows = Array.from({ length: 13 }, (_, i) => ({
                text: (i === 0 ? 'Nắng' : 'Mưa') + i, fee: i, status: 'CONFIRMED', contract: 'SIGNED',
                platforms: [i % 2 ? 'TIKTOK' : 'INSTAGRAM']
              }));
              const list = useBookingFilters(tab, rows, item => item);
              return h('section', {id:tab}, list.toolbar, ...list.rows.map(item =>
                h('button', {key:item.text, onClick:()=>list.open(item.text)},item.text)), list.pagination);
            }
            createRoot(document.getElementById('root')).render(h(BrowserRouter, null, h(List,{tab:'offers'}), h(List,{tab:'work'})));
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
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/__booking');
  const offers = page.locator('#offers');
  const work = page.locator('#work');
  await offers.getByText('Nắng0').waitFor();
  await offers.locator('.ant-pagination-item-2').click();
  await offers.getByText('Mưa12').waitFor();
  await offers.getByRole('textbox').fill('nang');
  await offers.getByText('1 kết quả', { exact:true }).waitFor();
  await work.getByRole('textbox').fill('Mưa');
  await work.getByText('12 kết quả').waitFor();
  await offers.getByText('Xóa bộ lọc').click();
  for (const [label, option] of [['Nền tảng','TikTok'], ['Trạng thái','Đã xác nhận'], ['Hợp đồng','Đã ký'], ['Sắp xếp','Phí cao nhất']]) {
    await offers.getByRole('combobox', {name:label}).click();
    await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option-content').filter({hasText:option}).last().click();
    await offers.locator('.ant-select').filter({hasText:option}).first().waitFor({timeout:3000});
  }
  await offers.getByText('6 kết quả').waitFor();
  assert.equal(await work.getByRole('textbox').inputValue(), 'Mưa');
  assert.equal(await offers.locator(':scope > button').first().innerText(), 'Mưa11');
  await offers.getByText('Mưa11').click();
  assert.equal(await page.evaluate(() => history.state.usr.collaborationId), 'Mưa11');
  await page.goBack();
  await offers.getByText('6 kết quả').waitFor();
  console.log('Booking filters, independent tabs, pagination, details and back passed');
} finally {
  await browser?.close();
  await server.close();
}
