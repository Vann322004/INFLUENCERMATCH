import { createServer } from 'vite';
import { chromium } from 'playwright';
import { writeFile, unlink } from 'node:fs/promises';
import assert from 'node:assert/strict';

const harness = new URL('../.audit-rereview-browser.html', import.meta.url);
let server, browser;
try {
  await writeFile(harness, `<!doctype html><div id="root"></div><script type="module">
    import React from 'react';
    import { createRoot } from 'react-dom/client';
    import { App } from 'antd';
    import Panel from '/src/pages/data-manager/quality/components/AuditDecisionPanel.tsx';
    import { dataQualityService } from '/src/services/api/dataQualityService.ts';
    import { nicheService } from '/src/services/api/nicheService.ts';
    const current={creatorId:'creator',metricId:'metric',collectedAt:'2026-12-03T10:00:00',
      creatorType:'KOC',niche:'Beauty',qualityReviewedAt:'2026-12-04T01:00:00.123456'};
    dataQualityService.auditStatuses=async()=>[current];
    nicheService.list=Object.assign(async()=>[{name:'Beauty',active:true}],{invalidate(){}});
    dataQualityService.reviewAuditedCreator=async(id,request)=>{
      window.request=request;
      return {...current,creatorType:request.creatorType,qualityReviewedAt:'2026-12-04T01:01:00.123456'};
    };
    createRoot(document.getElementById('root')).render(React.createElement(App,null,
      React.createElement(Panel,{item:{creatorId:'creator',platform:'TIKTOK',username:'khucanh.review'},
        onReviewed:value=>{window.saved=value;}})));
  </script>`);
  server=await createServer({configFile:false,envDir:false,
    cacheDir:'node_modules/.vite_cache/audit-rereview-browser',server:{host:'127.0.0.1',port:0}});
  await server.listen();
  browser=await chromium.launch({headless:true,channel:'msedge'});
  const page=await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/.audit-rereview-browser.html`);
  await page.getByRole('button',{name:'Đánh giá lại hồ sơ',exact:true}).click();
  await page.getByText('Loại hồ sơ',{exact:true}).click();
  const save=page.getByRole('button',{name:'Lưu quyết định loại hồ sơ',exact:true});
  await save.click();
  assert.equal(await page.evaluate(()=>window.request),undefined,'Reason remains required on rereview');
  await page.getByPlaceholder('Nội dung đã đối chiếu và lý do giữ hoặc loại hồ sơ').fill('Hai hồ sơ cùng kênh; loại bản ghi sai ID');
  await save.click();
  await page.waitForFunction(()=>window.saved?.creatorType==='BRAND');
  const request=await page.evaluate(()=>window.request);
  assert.equal(request.expectedQualityReviewedAt,'2026-12-04T01:00:00.123456');
  assert.equal(request.expectedMetricId,'metric');
  assert.equal(request.action,'EXCLUDE');
  await page.getByRole('button',{name:'Đánh giá lại hồ sơ',exact:true}).waitFor();
  console.log('PASS: explicit rereview requires a reason, sends previous decision version and supports another review.');
} finally {
  await browser?.close();await server?.close();await unlink(harness).catch(()=>{});
}
