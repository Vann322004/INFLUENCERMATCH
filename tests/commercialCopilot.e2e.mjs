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
          import {BrowserRouter,useNavigate} from 'react-router-dom';
          import {CopilotWorkspace} from '/src/features/copilot';
          import Page from '/src/pages/crm/CampaignOutreachPage.tsx';
          import {LanguageContext} from '/src/contexts/languageHooks.ts';
          import {createEditorialTheme} from '/src/theme/themeConfig.ts';
          import '/src/styles/tokens.css';
          import '/src/i18n/index.ts';
          function Fixture() {
            const navigate=useNavigate();
            React.useEffect(()=>{window.switchCampaign=id=>navigate('/crm',{replace:true,state:{campaignId:id}});},[navigate]);
            return React.createElement(Page);
          }
          const h=React.createElement;
          const lang=navigator.language.startsWith('en')?'en':'vi';
          const mode=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
          document.documentElement.dataset.theme=mode;
          createRoot(document.getElementById('root')).render(
            h(ConfigProvider,{theme:createEditorialTheme(mode)},h(BrowserRouter,null,
              h(LanguageContext.Provider,{value:{language:lang}},h(App,null,h(CopilotWorkspace,null,h(Fixture)))))));
        </script>`));
    });
  }}],
});
let browser;
try {
  await server.listen();
  browser=await chromium.launch(process.env.ECONTRACT_TEST_BROWSER ? {executablePath:process.env.ECONTRACT_TEST_BROWSER} : {channel:'msedge'});
  for(const [width,height,locale,colorScheme] of [[1366,768,'vi-VN','light'],[1920,1080,'en-US','dark'],[390,844,'vi-VN','dark'],[390,844,'en-US','light']]){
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
    const counter={revision:4,fee:1500000,terms:'QA terms',currency:'VND',kind:'COUNTEROFFER',
      kpiType:'VIEWS',kpiTarget:10000,deliverables:[{creatorId:'y',contentType:'Review',quantity:1,
        dueAt:'2030-12-25T10:00:00Z',acceptanceChecklist:['Review'],maxRevisionRounds:1}]};
    const second={...deal,id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      channels:[{creatorId:'y',platform:'TIKTOK',username:'second_creator'}],status:'NEGOTIATING',
      revision:4,proposal:counter,lastSentProposal:counter,previousSentProposal:{...counter,
        kind:'OFFER',revision:3,fee:1000000},econtractInvitation:true};
    const third={...second,id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      channels:[{creatorId:'z',platform:'TIKTOK',username:'third_creator'}]};
    const otherCampaign='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    await page.route('**/api/v1/**',async route=>{
      const req=route.request(),path=new URL(req.url()).pathname;
      let data=path.includes(second.id)?second:deal;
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
          detailDisplay:body.question==='QA none'?'NONE':body.context.entityType==='CAMPAIGN'?'COLLAPSED':'EXPANDED',
          answer:body.question==='QA none'?'No fees pending (₫0).':'CRM QA',sections:[{type:'TABLE',columns:['Creator','Fee','Status'],rows:[['A'.repeat(90),'7.000.000 ₫','Pending']]}],
          facts:[{id:'total_budget',label:'Budget',unit:'VND',sourceRef:'crm',value:'6500000'},{id:'missing',label:'Unknown',sourceRef:'crm'}],
          limitations:[],suggestedQuestions:[],actions:[],asOf:'2026-12-21T12:00:00Z'};
      } else if(path.endsWith('/'+campaignId)) data={id:campaignId,status:'ACTIVE',name:'QA campaign'};
      else if(path.endsWith('/'+otherCampaign)) data={id:otherCampaign,status:'ACTIVE',name:'Other QA campaign'};
      else if(path.endsWith('/deals')) data=path.includes(otherCampaign)
        ? [{...second,id:'ffffffff-ffff-4fff-8fff-ffffffffffff',campaignId:otherCampaign}]
        : [deal,second,third];
      else if(path.endsWith('/history')) data={events:[],proposals:[]};
      else if(path.includes('budget')) data={status:'AVAILABLE',currency:'VND',totalBudget:11000000,remainingBudget:11000000,availableToInvite:11000000};
      await route.fulfill({json:{success:true,data}});
    });
    await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/crm?campaignId='+campaignId);
    const sendStarter=async()=>{
      const followup=drawer.locator('.im-copilot-suggestions button').first();
      if(await followup.isVisible()) return followup.click();
      await drawer.locator('.im-copilot-starter-list button').first().click();
      await drawer.locator('.im-copilot-tools button.ant-btn-primary').click();
    };
    const drawer=page.locator('.im-copilot-drawer:visible');
    await page.locator('.contact-invitation-buttons button').first().waitFor();
    await page.locator('.im-copilot-launch').click();
    await drawer.getByText('QA campaign',{exact:true}).waitFor();
    await sendStarter();
    const details=drawer.locator('.im-crm-details');
    await details.waitFor();
    assert.equal(await details.evaluate(el=>el.open),false);
    await details.locator('summary').click();
    await drawer.getByText(locale==='en-US'?'₫6,500,000':'6.500.000 ₫',{exact:true}).waitFor();
    assert.equal(await details.locator('.im-copilot-mode-row').count(),1);
    assert.equal(await details.locator('dd small').count(),0);
    assert.equal(requests[0].context.entityType,'CAMPAIGN');
    assert.equal(requests[0].locale,locale.slice(0,2));
    assert.ok(await drawer.locator('.im-copilot-table').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await details.locator('summary').click();
    assert.equal(await details.evaluate(el=>el.open),false);
    const composer=drawer.locator('.im-copilot-composer-box textarea');
    await composer.fill('QA none');
    await composer.press('Enter');
    await drawer.getByText('No fees pending (₫0).',{exact:true}).waitFor();
    assert.equal(await details.count(),1);
    assert.equal(await drawer.locator('.im-copilot-message.is-assistant').last().locator('strong').first().innerText(),'₫0');
    await drawer.getByRole('button',{name:locale==='en-US'?'Close':'Đóng',exact:true}).click();
    await page.locator('.contact-invitation-buttons button').first().click();
    const field=page.locator('.contact-compose-body textarea').first();
    await field.fill('QA unsent');
    const floating=page.locator('.im-copilot-launch');
    const ask=page.locator('.contact-compose-title button');
    const input=drawer.locator('.im-copilot-composer-box textarea');
    const focused = async locator => page.waitForFunction(el=>document.activeElement===el,await locator.elementHandle());
    assert.equal(await floating.isVisible(), width>=1220);
    for(const trigger of width>=1220 ? [floating,ask] : [ask]){
      await trigger.click();
      await focused(input);
      const send=drawer.locator('.im-copilot-tools button.ant-btn-primary');
      assert.ok(await send.isDisabled());
      const before=requests.length;
      await page.keyboard.insertText('Tôi còn');
      await page.keyboard.press('Shift+Enter');
      await page.keyboard.insertText('bao nhiêu ngân sách?');
      assert.equal(requests.length,before);
      assert.ok(await send.isEnabled());
      if(trigger===ask) await send.click();
      else await page.keyboard.press('Enter');
      await drawer.getByText('CRM QA',{exact:true}).waitFor();
      assert.equal(await details.evaluate(el=>el.open),true);
      assert.equal(requests.length,before+1);
      assert.equal(requests.at(-1).question,'Tôi còn\nbao nhiêu ngân sách?');
      assert.equal(requests.at(-1).context.entityId,id);
      await drawer.getByRole('button',{name:locale==='en-US'?'New conversation':'Cuộc trò chuyện mới'}).click();
      await page.keyboard.press('Escape');
      await drawer.waitFor({state:'hidden'});
      await focused(trigger).catch(async error => {
        console.error(width,trigger===ask?'ask':'float',await page.evaluate(()=>document.activeElement.className));
        throw error;
      });
      assert.equal(await field.inputValue(),'QA unsent');
    }
    await page.locator('.contact-compose-title button').click();
    await drawer.locator('.im-copilot-record').filter({hasText:'qa_match'}).waitFor();
    assert.equal(await drawer.getByText('CRM QA').count(),0);
    await sendStarter();
    await drawer.getByText('CRM QA',{exact:true}).waitFor();
    assert.equal(requests.at(-1).context.entityId,id);
    assert.equal(requests.at(-1).context.entityType,'DEAL');
    assert.ok(!JSON.stringify(requests).includes('QA unsent'));
    const newChat=drawer.getByRole('button',{name:locale==='en-US'?'New conversation':'Cuộc trò chuyện mới'});
    await newChat.click();
    assert.equal(await drawer.getByText('CRM QA').count(),0);
    control='fail';
    await sendStarter();
    await drawer.getByRole('button',{name:locale==='en-US'?'Retry':'Thử lại'}).click();
    await drawer.getByText('CRM QA',{exact:true}).waitFor();
    await newChat.click();
    control='delay';
    await sendStarter();
    await drawer.getByRole('button',{name:locale==='en-US'?'Stop':'Dừng'}).click();
    await page.waitForTimeout(900);
    assert.equal(await drawer.getByText('CRM QA').count(),0);
    await drawer.getByRole('button',{name:locale==='en-US'?'Close':'Đóng',exact:true}).click();
    assert.equal(await field.inputValue(),'QA unsent');
    await page.locator('.contact-compose-title button').click();
    control = 'delay';
    await sendStarter();
    await drawer.getByRole('button',{name:locale==='en-US'?'Close':'Đóng',exact:true}).click();
    await field.fill('');
    await page.locator('.contact-compose-modal .ant-modal-close').click();
    await page.locator('.im-copilot-launch').click();
    await drawer.getByText('QA campaign',{exact:true}).waitFor();
    await page.waitForTimeout(900);
    assert.equal(await drawer.getByText('CRM QA').count(),0);
    await drawer.getByRole('button',{name:locale==='en-US'?'Close':'Đóng',exact:true}).click();
    const picks=page.locator('.crm-match-choice input');
    assert.equal(await picks.count(),2);
    await picks.first().check();
    await picks.last().check();
    const bar=page.locator('.crm-match-group');
    assert.ok(await bar.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await bar.locator('.ant-btn-primary').click();
    await sendStarter();
    await drawer.getByText('CRM QA',{exact:true}).waitFor();
    assert.deepEqual(requests.at(-1).context.selectedDealIds,[second.id,third.id]);
    assert.match(requests.at(-1).question,/tất cả|confirm all/);
    if(width===1366){
      await drawer.getByRole('button',{name:locale==='en-US'?'Close':'Đóng',exact:true}).click();
      const fields=()=>page.locator('.contact-compose-body input, .contact-compose-body textarea')
        .evaluateAll(nodes=>nodes.map(node=>node.value));
      for (const current of [second,deal]){
        const editing=current===second;
        await page.locator('.contact-deal-list > *').filter({hasText:current.channels[0].username})
          .locator('.contact-invitation-buttons button').first().click();
        if(editing) await page.getByRole('button',{name:'Chỉnh sửa đề xuất',exact:true}).click();
        else await page.getByText('Gửi đề xuất hợp tác chính thức',{exact:true}).click();
        await page.getByRole('spinbutton',{name:'Tổng phí (VNĐ)'}).fill('6500000');
        if(editing) await page.getByRole('spinbutton',{name:'Mục tiêu KPI'}).fill('12345');
        await page.getByLabel('Điều khoản hợp tác').fill('QA private edits');
        await page.keyboard.press('Tab');
        const snapshot=await fields();
        await ask.click();
        await focused(input);
        await sendStarter();
        await drawer.getByText('CRM QA',{exact:true}).waitFor();
        assert.equal(requests.at(-1).context.entityId,current.id);
        assert.equal(requests.at(-1).context.selectedDealIds,undefined);
        assert.ok(!JSON.stringify(requests).includes('QA private edits'));
        await page.keyboard.press('Escape');
        await focused(ask);
        assert.deepEqual(await fields(),snapshot);
        if(editing){
          await page.getByRole('button',{name:'Hủy chỉnh sửa',exact:true}).click();
          await page.locator('.contact-compose-modal .ant-modal-close').click();
        }
      }
    }
    if(width!==1366) {
      await page.keyboard.press('Escape');
      await drawer.waitFor({state:'hidden'});
      await page.evaluate(id=>window.switchCampaign(id),otherCampaign);
      await bar.waitFor({state:'detached'});
      await picks.first().waitFor({state:'attached'}).catch(async error=>{
        console.error(await page.locator('body').innerText().then(text=>text.slice(0,550)));
        throw error;
      });
      assert.equal(await bar.count(),0);
      assert.equal(await picks.first().isChecked(),false);
      await page.locator('.im-copilot-launch').click();
      await drawer.getByText('Other QA campaign',{exact:true}).waitFor();
      await sendStarter();
      await drawer.getByText('CRM QA',{exact:true}).waitFor();
      assert.equal(requests.at(-1).context.campaignId,otherCampaign);
      assert.equal(requests.at(-1).context.selectedDealIds,undefined);
    }
    await page.close();
    console.log('CRM Copilot passed',width,locale,colorScheme);
  }
} finally { await browser?.close(); await server.close(); }