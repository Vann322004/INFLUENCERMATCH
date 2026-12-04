import { createServer } from 'vite';
import { chromium } from 'playwright';
import { writeFile, unlink } from 'node:fs/promises';
import assert from 'node:assert/strict';

const harness=new URL('../.audit-evidence-media.html',import.meta.url);
let server,browser;
try {
  await writeFile(harness,`<!doctype html><div id="root"></div><script type="module">
    import React from 'react';
    import { createRoot } from 'react-dom/client';
    import { App } from 'antd';
    import Modal from '/src/pages/data-manager/quality/components/AuditEvidenceModal.tsx';
    const root=createRoot(document.getElementById('root'));
    const item={creatorId:'creator',platform:'TIKTOK',username:'channel',displayName:'Channel',
      followers:1000,postsChecked:3,reasonCodes:[],verdict:'NEEDS_REVIEW',
      contentSummary:'CAPTION SUMMARY MUST NOT BE BIO',posts:[
        {platformPostId:'one',caption:'First post caption',coverUrl:'https://example.test/cover.png',
         views:1000,likes:10,comments:2,shares:1,postUrl:'https://example.test/post/one',postedAt:'2026-12-01'},
        {platformPostId:'two',caption:'Second post caption',thumbnailUrl:'https://example.test/cover.png',
         views:2000,likes:20,comments:3,shares:2,postUrl:'https://example.test/post/two'},
        {platformPostId:'three',caption:'Third post caption',views:3000,likes:30,comments:4,shares:3,
         coverUrl:'javascript:alert(1)',postUrl:'javascript:alert(1)'}]};
    window.showBio=value=>root.render(React.createElement(App,null,React.createElement(Modal,
      {item:{...item,bio:value},runId:'run',onClose(){}})));
    window.showBio('');
  </script>`);
  server=await createServer({configFile:false,envDir:false,
    cacheDir:'node_modules/.vite_cache/audit-evidence-media',server:{host:'127.0.0.1',port:0}});
  await server.listen();
  browser=await chromium.launch({headless:true,channel:'msedge'});
  const page=await browser.newPage();
  await page.route('https://example.test/cover.png',route=>route.fulfill({contentType:'image/png',
    body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jGZkAAAAASUVORK5CYII=','base64')}));
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/.audit-evidence-media.html`);
  const dialog=page.getByRole('dialog');
  await dialog.getByText('First post caption',{exact:true}).waitFor();
  const bio=dialog.locator('.ant-card').filter({has:page.getByText('Tiểu sử kênh',{exact:true})});
  assert.ok((await bio.textContent()).includes('Chưa có tiểu sử kênh trong dữ liệu đã lưu.'));
  assert.ok(!(await bio.textContent()).includes('CAPTION SUMMARY'));
  assert.equal(await dialog.locator('.ant-card-hoverable').count(),3);
  assert.equal(await dialog.locator('img[referrerpolicy="no-referrer"]').count(),2);
  assert.equal(await dialog.getByRole('link',{name:/Xem bài đăng/}).count(),2);
  assert.equal(await dialog.getByText('Không có ảnh bìa',{exact:true}).count(),1);
  await page.evaluate(()=>window.showBio('Actual channel biography'));
  await bio.getByText('Actual channel biography',{exact:true}).waitFor();
  assert.ok(!(await bio.textContent()).includes('First post caption'));
  await page.setViewportSize({width:390,height:844});
  const box=await dialog.boundingBox();
  assert.ok(box.width<=390,'Media grid must fit mobile viewport');
  console.log('PASS: audit shows image cards, post metrics and safe original links; biography never falls back to captions.');
} finally {
  await browser?.close();await server?.close();await unlink(harness).catch(()=>{});
}
