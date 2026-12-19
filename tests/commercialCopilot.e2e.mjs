import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const campaignId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const server = await createServer({
  server: {host:'127.0.0.1',port:0},
  plugins:[{name:'commercial-copilot-fixture',configureServer(vite){
    vite.middlewares.use('/crm',async(req,res)=>{
      res.setHeader('Content-Type','text/html; charset=utf-8');
      res.end(await vite.transformIndexHtml(req.url,`<!doctype html><meta charset="utf-8">
        <main id="root"></main><script type="module">
          import React from 'react';
          import {createRoot} from 'react-dom/client';
          import {App,ConfigProvider} from 'antd';
          import {BrowserRouter} from 'react-router-dom';
          import {CopilotWorkspace} from '/src/features/copilot';
          import Page from '/src/pages/crm/CampaignOutreachPage.tsx';
          import {LanguageContext} from '/src/contexts/languageHooks.ts';
          import {createEditorialTheme} from '/src/theme/themeConfig.ts';
          import '/src/styles/tokens.css';
          import '/src/i18n/index.ts';
          const h=React.createElement;
          const lang=navigator.language.startsWith('en')?'en':'vi';
          const mode=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
          document.documentElement.dataset.theme=mode;
          createRoot(document.getElementById('root')).render(
            h(ConfigProvider,{theme:createEditorialTheme(mode)},h(BrowserRouter,null,
              h(LanguageContext.Provider,{value:{language:lang}},h(App,null,h(CopilotWorkspace,null,h(Page)))))));
        </script>`));
    });
  }}],
});
let browser;
try {
  await server.listen();
  browser=await chromium.launch(process.env.ECONTRACT_TEST_BROWSER ? {executablePath:process.env.ECONTRACT_TEST_BROWSER} : {channel:'msedge'});
  for(const [width,height,locale,colorScheme] of [[1366,768,'vi-VN','light'],[1920,1080,'en-US','dark'],[390,844,'vi-VN','dark']]){
    const page=await browser.newPage({viewport:{width,height},locale,colorScheme});
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>console.error(e.message));
    await page.addInitScript(()=>localStorage.setItem('im_browser_auth_session',JSON.stringify({
      id:'brand-qa',accessToken:'local-test',refreshToken:null,user:{id:'brand',role:'BRAND',permissions:['MANAGE_OWN_RELATIONSHIP']},
    })));
    let control = '';
    const requests=[];
    const deal={id,campaignId,status:'CONTACTED',revision:1,proposal:null,acceptedRevision:null,collaborationId:null,
      availableDeliveryMethods:['PORTAL_ONLY'],channels:[{creatorId:'x',platform:'TIKTOK',username:'qa_match'}]};
    await page.route('**/api/v1/**',async route=>{
      const req=route.request(),path=new URL(req.url()).pathname;
      let data=deal;
      if(path.endsWith('/copilot/chat')){
        const body=req.postDataJSON();
        requests.push(body);
        if (control === 'fail') {
          control = '';
          return route.fulfill({status:503,json:{error:'Unavailable'}});
        }
        if (control === 'delay') {
          control = '';
          await new Promise(resolve=>setTimeout(resolve,800));
          if (page.isClosed()) return;
        }
        data={domain:'COMMERCIAL',requestId:body.requestId,contextKey:'qa',mode:'DETERMINISTIC',status:'SUCCESS',
          answer:'CRM QA',sections:[{type:'TABLE',columns:['Creator','Fee','Status'],rows:[['A'.repeat(90),'7.000.000 ₫','Pending']]}],
          facts:[{id:'total_budget',label:'Budget',unit:'VND',sourceRef:'crm',value:'6500000'},{id:'missing',label:'Unknown',sourceRef:'crm'}],
          limitations:[],suggestedQuestions:[],actions:[],asOf:'2026-12-21T12:00:00Z'};
      } else if(path.endsWith('/'+campaignId)) data={id:campaignId,status:'ACTIVE',name:'QA campaign'};
      else if(path.endsWith('/deals')) data=[deal];
      else if(path.endsWith('/history')) data={events:[],proposals:[]};
      else if(path.includes('budget')) data={status:'AVAILABLE',currency:'VND',totalBudget:11000000,remainingBudget:11000000,availableToInvite:11000000};
      await route.fulfill({json:{success:true,data}});
    });
    await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/crm?campaignId='+campaignId);
    const drawer=page.locator('.im-copilot-drawer:visible');
    await page.locator('.contact-invitation-buttons button').first().waitFor();
    await page.locator('.im-copilot-launch').click();
    await drawer.getByText('QA campaign',{exact:true}).waitFor();
    await drawer.locator('.im-copilot-suggestions button').first().click();
    await drawer.getByText(locale==='en-US'?'₫6,500,000':'6.500.000 ₫',{exact:true}).waitFor();
    assert.equal(requests[0].context.entityType,'CAMPAIGN');
    assert.equal(requests[0].locale,locale.slice(0,2));
    assert.ok(await drawer.locator('.im-copilot-table').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await drawer.locator('.ant-drawer-close').click();
    await page.locator('.contact-invitation-buttons button').first().click();
    const field=page.locator('.contact-compose-body textarea').first();
    await field.fill('QA unsent');
    await page.locator('.contact-compose-title button').click();
    await drawer.locator('.im-copilot-record').filter({hasText:'qa_match'}).waitFor();
    assert.equal(await drawer.getByText('CRM QA').count(),0);
    await drawer.locator('.im-copilot-suggestions button').first().click();
    await drawer.getByText('CRM QA',{exact:true}).waitFor();
    assert.equal(requests.at(-1).context.entityId,id);
    assert.equal(requests.at(-1).context.entityType,'DEAL');
    assert.ok(!JSON.stringify(requests).includes('QA unsent'));
    const newChat=drawer.getByRole('button',{name:locale==='en-US'?'New conversation':'Cuộc trò chuyện mới'});
    await newChat.click();
    assert.equal(await drawer.getByText('CRM QA').count(),0);
    control='fail';
    await drawer.locator('.im-copilot-suggestions button').first().click();
    await drawer.getByRole('button',{name:locale==='en-US'?'Retry':'Thử lại'}).click();
    await drawer.getByText('CRM QA',{exact:true}).waitFor();
    await newChat.click();
    control='delay';
    await drawer.locator('.im-copilot-suggestions button').first().click();
    await drawer.getByRole('button',{name:locale==='en-US'?'Stop':'Dừng'}).click();
    await page.waitForTimeout(900);
    assert.equal(await drawer.getByText('CRM QA').count(),0);
    await drawer.locator('.ant-drawer-close').click();
    assert.equal(await field.inputValue(),'QA unsent');
    await page.locator('.contact-compose-title button').click();
    control = 'delay';
    await drawer.locator('.im-copilot-suggestions button').first().click();
    await drawer.locator('.ant-drawer-close').click();
    await field.fill('');
    await page.locator('.contact-compose-modal .ant-modal-close').click();
    await page.locator('.im-copilot-launch').click();
    await drawer.getByText('QA campaign',{exact:true}).waitFor();
    await page.waitForTimeout(900);
    assert.equal(await drawer.getByText('CRM QA').count(),0);
    await page.close();
    console.log('CRM Copilot passed',width,locale,colorScheme);
  }
} finally { await browser?.close(); await server.close(); }