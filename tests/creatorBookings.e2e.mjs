import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const server = await createServer({
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'creator-bookings-ui', configureServer(vite) {
    vite.middlewares.use('/creator/bookings', async (req, res) => {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(await vite.transformIndexHtml(req.url, `<!doctype html><meta charset="utf-8">
        <style>body { margin:0; padding:20px; font-family:Arial; background:#f8f7fc }
          @media(min-width:1000px){body {padding-left:260px}}
          @media(prefers-color-scheme:dark){body{background:#181623}}</style>
        <main class="creator-studio-page" id="root"></main><script type="module">
          import React from 'react';
          import {createRoot} from 'react-dom/client';
          import {App,ConfigProvider} from 'antd';
          import {BrowserRouter} from 'react-router-dom';
          import {CopilotWorkspace} from '/src/features/copilot';
          import {LanguageContext} from '/src/contexts/languageHooks.ts';
          import ChannelVerification from '/src/pages/creator/portal/ChannelVerification.tsx';
          import Page from '/src/pages/creator/portal/CreatorCooperationPage.tsx';
          import {createEditorialTheme} from '/src/theme/themeConfig.ts';
          import '/src/styles/tokens.css';
          import '/src/i18n/index.ts';
          import i18n from 'i18next';
          const h=React.createElement;
          const mode=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
          document.documentElement.dataset.theme=mode;
          await i18n.changeLanguage(navigator.language.startsWith('en')?'en':'vi');
          createRoot(document.getElementById('root')).render(
            h(ConfigProvider,{theme:createEditorialTheme(mode)},h(BrowserRouter,null,h(App,null,h(LanguageContext.Provider,{value:{language:i18n.language.startsWith('en')?'en':'vi'}},h(CopilotWorkspace,null,
              location.search==='?claims' ? h(ChannelVerification,{canVerify:false,canViewClaims:true,linked:[],linkedError:'',reloadLinked:async()=>[]}) : h(Page)))))));
        </script>`));
    });
  }}],
});
const user={id:'creator-qa',role:'CREATOR',permissions:['RESPOND_OWN_COOPERATION']};
const deals=Array.from({length:15},(_,i)=>({
  id:'offer-'+i,campaignId:'campaign-'+i,brandName:i%2?'LumiSkin Beauty':'Ocean',
  campaignName:i===1?'Test '+ 'LongCampaignTitle'.repeat(12):'Summer collection '+i,
  revision:2,acceptedRevision:null,channels:[{platform:'TIKTOK',username:'qa_creator',creatorId:'qa'}],
  status:i===4?'DECLINED':i===2||i===3?'NEGOTIATING':'CONFIRMED',
  collaborationId:i===2||i===3||i===4?null:'work-'+i,
  contractStatus:i===1?'WAITING_CREATOR':i===2||i===3||i===4?undefined:'SIGNED',
  hasFinalContract:i!==1,collaborationStatus:i===5?'COMPLETED':'IN_PROGRESS',
  proposal:{kind:i===3?'COUNTEROFFER':'OFFER',revision:2,fee:i===0?1000000000:1000*i,
    deliverables:[{creatorId:'qa',contentType:'VIDEO',maxRevisionRounds:1,acceptanceChecklist:['Test'],quantity:1,dueAt:'2030-12-21T10:00:00Z'}]},
}));
const work=deals.map((d,i)=>({...d,id:'work-'+i,agreedFee:d.proposal.fee,currency:'VND',
  status:i===2?'COMPLETED':'IN_PROGRESS'}));
let browser;
try {
  await server.listen();
  browser=await chromium.launch(process.env.ECONTRACT_TEST_BROWSER?{executablePath:process.env.ECONTRACT_TEST_BROWSER}:{channel:'msedge'});
  for (const [width,height,locale,colorScheme] of [[1920,1080,'vi-VN','light'],[1366,768,'en-US','dark'],[1024,768,'vi-VN','dark'],[390,844,'en-US','light']]) {
    const page=await browser.newPage({viewport:{width,height},locale,colorScheme});
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>console.error(e.message));
    await page.addInitScript(u=>localStorage.setItem('im_browser_auth_session',JSON.stringify({id:'session',accessToken:'local-test',user:u})),user);
    const chats=[];
    let listRequests = 0;
    page.on('request', request => {
      if (new URL(request.url()).pathname.endsWith('/cooperation-deals')) listRequests++;
    });
    await page.route('**/api/v1/**',route=>{
      const path=new URL(route.request().url()).pathname;
      if(path.endsWith('/copilot/chat')) {
        const body=route.request().postDataJSON();
        chats.push(body);
        return route.fulfill({json:{success:true,data:{
          domain:'COMMERCIAL',requestId:body.requestId,contextKey:'qa',mode:'DETERMINISTIC',
          status:'SUCCESS',detailDisplay:'NONE',answer:'Creator QA '+body.context.entityType,
          facts:[],sections:[],limitations:[],actions:[],suggestedQuestions:[],asOf:new Date().toISOString(),
        }}});
      }
      const data=path.endsWith('/creator-claims/me')?{
        items:[{id:'claim-1',claimantId:'creator-qa',status:'PENDING',creatorHandle:'qa_creator',creatorId:'qa',creatorPlatform:'TIKTOK'}],
        totalPages:1,totalElements:1,page:0,size:10,
      }:path.endsWith('/cooperation-deals/offer-2')?deals[2]:path.endsWith('/cooperation-deals')?deals:path.endsWith('/collaborations')?work:
        path.endsWith('/pending-assignments')?[{...work[0],collaborationId:'assignment'}]:
        path.endsWith('/history')?{events:[],proposals:[]}:user;
      return route.fulfill({json:{success:true,data}});
    });
    await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/creator/bookings');
    const rows=page.locator('.bk-row:not(.bk-columns)');
    const metrics=page.locator('.bk-metric');
    const check=async name=>{
      await rows.first().waitFor();
      if (name === 'work') assert.equal(await metrics.count(),4);
      else {
        assert.equal(await page.locator('.cp-bookings-hero-grid > section').count(),2);
        assert.equal(await page.locator('.cp-spotlight-body h3').innerText(),'Summer collection 2');
        if (width >= 1366) {
          const fee = await rows.first().locator('.bk-fee').boundingBox();
          const heading = await page.locator('.bk-columns > div:nth-child(4)').boundingBox();
          assert.equal(fee.x,heading.x);
          assert.ok(await rows.first().locator('.bk-fee').evaluate(el=>parseFloat(getComputedStyle(el).paddingRight)>40));
        }
      }
      await page.screenshot({path:join(tmpdir(),'bookings-'+name+'-'+width+'.png'),fullPage:true});
      assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1),'page overflow '+width);
      const overflow=await page.locator('.bk-fee,.bk-actions button,.bk-metric strong').evaluateAll(nodes=>
        nodes.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.textContent));
      assert.deepEqual(overflow,[]);
      if(width>=1366) {
        for(const sel of ['.bk-fee','.bk-actions button:first-child'])
          assert.equal(await rows.locator(sel).evaluateAll(nodes=>new Set(nodes.map(n=>n.getBoundingClientRect().right)).size),1);
      }
    };
    const ask=async(type,id=null)=>{
      const drawer=page.locator('.im-copilot-drawer:visible');
      const input=drawer.locator('.im-copilot-composer-box textarea');
      // Ant Design moves focus after the drawer finishes opening.
      await page.waitForFunction(el => document.activeElement === el, await input.elementHandle());
      await input.fill('QA');
      assert.ok(await input.evaluate(el=>el===document.activeElement), 'Copilot input focus '+type);
      await input.press('Enter');
      await drawer.getByText('Creator QA '+type,{exact:true}).waitFor();
      assert.equal(chats.at(-1).context.campaignId,null);
      assert.equal(chats.at(-1).context.entityType,type);
      assert.equal(chats.at(-1).context.entityId,id);
      assert.deepEqual(chats.at(-1).conversation,[]);
      await page.keyboard.press('Escape');
      await drawer.waitFor({state:'hidden'});
    };
    await check('offers');
    await page.locator('.im-copilot-launch:visible').click();
    await ask('CREATOR_OFFERS');
    await rows.nth(2).locator('.bk-actions button').first().click();
    const invitation=page.locator('.contact-proposal-drawer:visible');
    await invitation.locator('.ant-drawer-extra button').click();
    await ask('CREATOR_DEAL','offer-2');
    await invitation.locator('.ant-drawer-close').click();
    await invitation.waitFor({state:'hidden'});
    assert.equal(await rows.count(),5);
    await page.locator('.bk-panel .ant-pagination-item-2').click();
    await page.waitForURL(/offers_page=2/);
    await page.locator('.bk-panel .ant-pagination-item-1').click();
    await rows.first().getByText('Summer collection 0').waitFor();
    if (width === 1920) {
      await page.locator('.bk-panel .ant-pagination-options-size-changer').click();
      await page.locator('.ant-select-item-option').filter({hasText:'10 / trang'}).click();
      await rows.nth(9).waitFor();
      assert.equal(await rows.count(),10);
    }
    const contractLabel = locale === 'vi-VN' ? 'Xem hợp đồng' : 'View Contract';
    const detailsLabel = locale === 'vi-VN' ? 'Chi tiết hợp tác' : 'View Collaboration';
    for (const index of [0, 3, 4]) {
      assert.equal(await rows.nth(index).getByRole('button', { name: detailsLabel, exact: true }).count(), 1);
    }
    assert.equal(await rows.nth(1).getByRole('button', { name: /Ký hợp đồng|Sign contract/ }).count(), 1);
    assert.equal(await rows.nth(2).getByRole('button', { name: /Phản hồi ngay|Respond Now/ }).count(), 1);
    const viewContract = rows.first().getByRole('button', { name: contractLabel, exact: true });
    await viewContract.waitFor();
    assert.equal(await rows.nth(1).getByRole('button', { name: contractLabel }).count(), 0);
    const originalRow = await rows.first().elementHandle();
    const beforeContract = listRequests;
    const loadContract = page.waitForRequest(req => req.url().endsWith('/collaborations/work-0/econtract'));
    await viewContract.click();
    await loadContract;
    await page.locator('.contract-reader .reader-title button').click();
    await ask('COLLABORATION','work-0');
    if (width === 1366) await page.keyboard.press('Escape');
    else if (width === 1024) await page.locator('.contract-reader .ant-modal-footer button').first().click();
    else await page.locator('.contract-reader .ant-modal-close').click();
    await page.locator('.contract-reader').waitFor({ state: 'hidden' });
    assert.ok(await originalRow.evaluate(row => row.isConnected), 'Closing a contract must preserve the list');
    assert.equal(listRequests, beforeContract, 'Viewing a contract must not reload invitations');
    await rows.first().locator('.ant-btn-icon-only').click();
    await page.locator('.ant-dropdown-menu-item').first().waitFor();
    assert.equal(await page.locator('.ant-dropdown-menu-item').getByText(contractLabel).count(), 0);
    await page.keyboard.press('Escape');
    await page.locator('.bk-tabs button').nth(3).click();
    await rows.nth(1).waitFor({state:'detached'});
    assert.equal(await rows.count(),1);
    await page.locator('.bk-tabs button').first().click();
    await rows.nth(1).waitFor();
    await page.locator('.bk-tools input').fill('Ocean');
    await page.waitForURL(url => url.searchParams.get('offers_query') === 'Ocean');
    await rows.filter({hasText: 'LumiSkin Beauty'}).first().waitFor({state:'detached'});
    await page.locator('.cp-view-pill').last().click();
    await page.locator('.booking-tools').waitFor();
    await check('work');
    if (width >= 1366) {
      const fee = await rows.first().locator('.bk-fee').boundingBox();
      const heading = await page.locator('.bk-columns > div:nth-child(4)').boundingBox();
      const button = await rows.locator('.bk-actions button').first().boundingBox();
      const empty = await rows.locator('.bk-unavailable').first().boundingBox();
      assert.equal(fee.x + fee.width, heading.x + heading.width);
      assert.ok(button.x - fee.x - fee.width >= 60);
      assert.equal(empty.x + empty.width / 2, button.x + button.width / 2);
    }
    await metrics.last().click();
    await rows.nth(1).waitFor({state:'detached'});
    assert.equal(await rows.count(),1);
    await page.locator('.cp-view-pill').first().click();
    assert.equal(await page.locator('.bk-tools input').inputValue(),'Ocean');
    await rows.first().locator('.bk-actions button').first().click();
    await page.waitForURL('**/creator/bookings/detail');
    assert.equal(await page.evaluate(()=>history.state.usr.collaborationId),'work-0');
    await page.goBack();
    assert.equal(await page.locator('.bk-tools input').inputValue(),'Ocean');
    await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/creator/bookings?claims');
    await page.locator('.cv-claim-status button').click();
    await ask('CHANNEL_CLAIM','claim-1');
    assert.equal(chats.at(-1).workflow,'WF-04');
    console.log('PASS',width,locale,colorScheme);
    await page.close();
  }
} finally { await browser?.close(); await server.close(); }
