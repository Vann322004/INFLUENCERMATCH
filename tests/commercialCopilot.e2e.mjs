import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const campaignId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const server = await createServer({
  server: {host:'127.0.0.1',port:0},
  plugins:[{name:'commercial-copilot-fixture',configureServer(vite){
    vite.middlewares.use(async(req,res,next)=>{
      const creatorPage=req.url.startsWith('/creator/rate-card') || req.url.startsWith('/creator/dashboard');
      if(!creatorPage && !req.url.startsWith('/cooperation-invitations') && !req.url.startsWith('/creator/social-accounts') && !req.url.startsWith('/crm')) return next();
      res.setHeader('Content-Type','text/html; charset=utf-8');
      res.end(await vite.transformIndexHtml(req.url,`<!doctype html><meta charset="utf-8">
        <main id="root"></main><script type="module">
          import React from 'react';
          import {createRoot} from 'react-dom/client';
          import {App,ConfigProvider} from 'antd';
          import {BrowserRouter,useNavigate,useLocation} from 'react-router-dom';
          import {CopilotWorkspace} from '/src/features/copilot';
          import Offers from '/src/pages/creator/portal/CreatorCooperationPage.tsx';
          import Invite from '/src/pages/crm/CooperationInvitationPage.tsx';
          import Verification from '/src/pages/creator/portal/ChannelVerification.tsx';
          import '/src/pages/creator/portal/CreatorPortalPage.css';
          import Page from '/src/pages/${creatorPage ? 'creator/portal/CreatorPortalPage' : 'crm/CampaignOutreachPage'}.tsx';
          import {LanguageContext} from '/src/contexts/languageHooks.ts';
          import {createEditorialTheme} from '/src/theme/themeConfig.ts';
          import '/src/styles/tokens.css';
          import '/src/i18n/index.ts';
          function Fixture() {
            const navigate=useNavigate();
            React.useEffect(()=>{window.switchCampaign=id=>navigate('/crm',{replace:true,state:{campaignId:id}});},[navigate]);
            const location=useLocation();
            const [linked,setLinked]=React.useState([]);
            const reloadLinked=React.useCallback(async()=>{const items=window.channels??[];setLinked(items);return items},[]);
            if(location.pathname==='/cooperation-invitations')return h(Invite);
            if(location.pathname==='/creator/social-accounts')return h(Verification,{canVerify:true,canViewClaims:false,linked,reloadLinked});
            if(location.pathname==='/creator/bookings')return h('div',{id:'opened'},location.state?.cooperationDealId);
            if(location.pathname==='/crm/creator-kpi')return h(Offers);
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
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(60000);
    page.on('pageerror',e=>console.error(e.message));
    await page.addInitScript(()=>localStorage.setItem('im_browser_auth_session',JSON.stringify({
      id:'brand-qa',accessToken:'local-test',refreshToken:null,user:{id:'brand',role:'BRAND',permissions:['MANAGE_OWN_RELATIONSHIP','MANAGE_OWN_SHORTLIST','VIEW_OWN_RECOMMENDATION','MANAGE_OWN_COLLABORATION']},
    })));
    if (process.env.RATE_ONLY) await page.addInitScript(() =>
      localStorage.setItem('im_language', navigator.language.startsWith('en') ? 'en' : 'vi'));
    if(process.env.INVITE_ONLY){
      await page.addInitScript(()=>{
        localStorage.setItem('im_language',navigator.language.startsWith('en')?'en':'vi');
        localStorage.setItem('im_browser_auth_session',JSON.stringify({id:'creator-qa',accessToken:'local-test',
          user:{id:'creator',role:'CREATOR',status:'ACTIVE',permissions:['CLAIM_CREATOR_PROFILE']}}));
      });
      const platform=width===1920?'FACEBOOK':locale==='en-US'?'INSTAGRAM':'TIKTOK';
      const target={creatorId:id,platform,username:'qa_creator'};
      let ready=false, continued=0, override='';
      await page.route('**/api/v1/**',route=>{
        const path=new URL(route.request().url()).pathname;
        let data=[];
        if(path.endsWith('/preview'))data={campaignName:'Quảng bá kem chống nắng sinh viên',brandName:'LumiSkin Beauty',expiresAt:'2030-12-30T05:26:00Z'};
        if(path.endsWith('/context')){
          if(override==='expired')return route.fulfill({status:410,json:{code:'INVITATION_EXPIRED'}});
          data={status:override || (ready?'READY':'NEEDS_CHANNEL_VERIFICATION'),channels:[target]};
        }
        if(path.endsWith('/continue')){continued++;data={dealId:id};}
        if(path.endsWith('/connection-options'))data=[{platform,supported:true,available:true,oauthFlow:platform+'_LOGIN'}];
        if(path.endsWith('/sessions/qa'))data={sessionId:'qa',platform,oauthFlow:platform+'_LOGIN',status:'COMPLETED',accounts:[],creatorId:id};
        return route.fulfill({json:{success:true,data}});
      });
      const origin='http://127.0.0.1:'+server.httpServer.address().port;
      await page.goto(origin+'/cooperation-invitations?token='+'a'.repeat(64));
      await page.locator('.invite-channel .ant-btn-primary').waitFor();
      assert.match(await page.locator('.invite-deadline').innerText(),/12:26/);
      assert.equal(await page.locator('.brand-logo img').getAttribute('src'),'/logo.png');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.locator('.invite-channel .ant-btn-default').click();
      await page.locator('.manual-claim-modal').waitFor();
      await page.keyboard.press('Escape');
      await page.locator('.manual-claim-modal').waitFor({state:'hidden'});
      await page.goto(origin+'/cooperation-invitations?token='+'a'.repeat(64));
      await page.locator('.invite-channel .ant-btn-primary').click();
      await page.locator('.cv-invite-banner .ant-btn-primary').waitFor();
      const card=await page.locator('.cv-linked-placeholder').boundingBox();
      for (const selector of ['.ant-empty-image svg','.ant-empty-description']) {
        const box=await page.locator('.cv-linked-placeholder '+selector).boundingBox();
        assert.ok(Math.abs(box.x+box.width/2-card.x-card.width/2)<2,selector+' should be centered');
      }
      await page.evaluate(platform=>{
        sessionStorage.setItem('creator.channel-oauth',JSON.stringify({flow:platform+'_LOGIN',id:'qa',
          expiresAt:'2030-12-30T05:26:00Z',authSessionId:'creator-qa'}));
      },platform);
      await page.addInitScript(({id,platform})=>{window.channels=[{id,platform,userName:'qa_creator',verifiedByInfluencerMatch:true}]},{id,platform});
      await page.goto(origin+'/creator/social-accounts?oauth=return');
      await page.locator('.cv-linked-card.is-new-link').waitFor();
      assert.equal(await page.locator('.cv-invite-banner.is-ready').count(),0);
      assert.equal(continued,0);
      override='ACCOUNT_MISMATCH';
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
      await page.locator('.cv-invite-banner .ant-btn-primary').waitFor({state:'hidden'});
      assert.equal(continued,0);
      override='';
      ready=true;
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
      const open=page.locator('.cv-invite-banner.is-ready .ant-btn-primary');
      await open.waitFor();
      assert.equal(new URL(page.url()).pathname,'/creator/social-accounts');
      assert.equal(continued,0);
      await open.click();
      assert.equal(await page.locator('#opened').textContent(),id);
      assert.equal(continued,1);
      override='expired';
      await page.evaluate(({target})=>{
        sessionStorage.setItem('im.pendingCooperationInvitation','a'.repeat(64));
        sessionStorage.setItem('im.pendingCooperationTarget',JSON.stringify(target));
      },{target});
      await page.goto(origin+'/creator/social-accounts');
      await page.locator('.cv-page > .ant-alert-warning').waitFor();
      assert.equal(await page.locator('.cv-invite-banner.is-ready').count(),0);
      assert.equal(continued,1);
      console.log('Invitation passed',platform,width,locale);
      await page.close();
      continue;
    }
    if (process.env.AVATAR_ONLY) {
      await page.addInitScript(()=>localStorage.setItem('im_browser_auth_session',JSON.stringify({
        id:'avatar-qa',accessToken:'local-test',user:{id:'creator',fullName:'Võ Khải',role:'CREATOR',status:'ACTIVE',permissions:['VIEW_OWN_PROFILE','MANAGE_OWN_CREATOR_PROFILE']},
      })));
      const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
      let url=null;
      await page.route('**/photo.png',route=>route.fulfill({contentType:'image/png',body:png}));
      await page.route('**/api/v1/**',route=>{
        const req=route.request();
        if(req.method()==='POST'){
          assert.ok(req.url().endsWith('/creators/portal/avatar'));
          assert.ok(req.postDataBuffer().includes('name="file"'));
          url='/photo.png';
        }
        return route.fulfill({json:{success:true,data:{url,profileRevision:0,profile:{rateCards:[]}}}});
      });
      await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/creator/dashboard');
      const banner=page.locator('.creator-avatar-ring-wrap');
      await banner.getByText('VK',{exact:true}).waitFor();
      const picker=page.waitForEvent('filechooser');
      await banner.locator('button').click();
      await (await picker).setFiles({name:'avatar.png',mimeType:'image/png',buffer:png});
      await banner.locator('img[src*="photo.png"]').waitFor();
      await page.reload();
      await banner.locator('img[src*="photo.png"]').waitFor();
      await page.close();
      console.log('Avatar passed',width,locale);
      continue;
    }
    if (process.env.PUBLISH_ONLY) {
      await page.addInitScript(() => {
        localStorage.setItem('im_browser_auth_session', JSON.stringify({
          id:'creator-qa',accessToken:'local-test',user:{id:'creator',role:'CREATOR',status:'ACTIVE',permissions:[]},
        }));
        localStorage.setItem('im_creator_portal_rate_cards', JSON.stringify([{id:'private'}]));
      });
      let cards=[],revision=0,conflict=true;
      const tag=()=>'"creator-profile:creator:r'+revision+'"';
      await page.route('**/api/v1/**',async route=>{
        const req=route.request();
        if(!req.url().endsWith('/creators/portal/profile')) return route.fulfill({json:{success:true,data:[]}});
        if(req.method()==='PATCH'){
          assert.equal(req.headers()['if-match'],tag());
          if(revision && conflict) {
            conflict=false;
            revision++;
            return route.fulfill({status:409,json:{success:false}});
          }
          cards=req.postDataJSON().rateCards;
          revision++;
        }
        await route.fulfill({headers:width===390?{}:{etag:'W/'+tag()},json:{success:true,data:{profileRevision:revision,profile:{rateCards:cards}}}});
      });
      await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/creator/rate-card');
      const tabs=page.locator('.creator-admin-rate-table [role=tab]');
      const rows=page.locator('.creator-admin-rate-table tr[data-row-key]');
      await tabs.first().getByText(/\(0\)/).waitFor();
      await tabs.last().click();
      await rows.nth(4).waitFor();
      for(const i of [0,1]) await rows.nth(i).locator('input[type=checkbox]').check();
      const publish=page.locator('.creator-admin-rate-table button.ant-btn-primary');
      await publish.click();
      assert.equal(cards.length,0);
      await page.locator('.ant-modal-footer .ant-btn-primary').click();
      await tabs.first().getByText(/\(2\)/).waitFor();
      assert.equal(cards.length,2);
      await page.reload();
      await rows.nth(1).waitFor();
      assert.equal(await rows.count(),2);
      await tabs.last().click();
      await rows.nth(2).locator('input[type=checkbox]').check();
      await publish.click();
      await page.locator('.ant-modal-footer .ant-btn-primary').click();
      await page.locator('.creator-admin-rate-page .ant-alert-error').waitFor();
      assert.equal(cards.length,2);
      await page.locator('.creator-admin-rate-page .ant-alert-error button').click();
      await publish.click();
      await page.locator('.ant-modal-footer .ant-btn-primary').click();
      await tabs.first().getByText(/\(3\)/).waitFor();
      assert.equal(cards.length,3);
      await page.close();
      console.log('Publish passed',width,locale);
      continue;
    }
    let control = '';
    let rateRequests=0, changedOwner=false;
    const requests=[];
    const outreach=[];
    const candidates=Array.from({length:47},(_,i)=>({
      id:'12345678-aaaa-4aaa-8aaa-'+String(i).padStart(12,'0'),
      creatorId:'12345678-bbbb-4bbb-8bbb-'+String(i).padStart(12,'0'),
      creatorName:i===1?'Đặng Khải':'Creator '+i,userName:'channel_'+i,
      platform:i%2?'INSTAGRAM':'TIKTOK',campaignId,status:'CONTACTED',priority:'HIGH'
    }));
    const deal={id,campaignId,status:'CONTACTED',revision:1,proposal:null,acceptedRevision:null,collaborationId:null,
      availableDeliveryMethods:['PORTAL_ONLY'],channels:[{creatorId:id,platform:'TIKTOK',username:'qa_match'}]};
    const counter={displayVersion:2,revision:4,fee:1500000,terms:'QA terms',currency:'VND',kind:'COUNTEROFFER',
      kpis:[{type:'VIEWS',target:10000},{type:'LIKES',target:800}],deliverables:[{creatorId:'y',contentType:'Review',quantity:1,
        dueAt:'2030-12-25T10:00:00Z',acceptanceChecklist:['Review'],maxRevisionRounds:1}]};
    const second={...deal,id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      channels:[{creatorId:'y',platform:'TIKTOK',username:'second_creator'}],status:'NEGOTIATING',
      revision:4,proposal:counter,lastSentProposal:counter,previousSentProposal:{...counter,
        kind:'OFFER',displayVersion:1,revision:2,fee:1000000,kpis:[{type:'LIKES',target:1000},{type:'VIEWS',target:8000}]},econtractAvailable:true,econtractInvitation:true};
    const third={...second,id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      channels:[{creatorId:'z',platform:'TIKTOK',username:'third_creator'}]};
    if (process.env.KPI_ONLY) {
      const proposal={...counter,kind:'OFFER',deliverables:counter.deliverables.map(unit=>({...unit,creatorId:id}))};
      const offer={...deal,brandName:'Test',campaignName:'Multi KPI',revision:4,proposal,lastSentProposal:proposal,econtractInvitation:true};
      await page.addInitScript(id=>{
        localStorage.setItem('im_language',navigator.language.startsWith('en')?'en':'vi');
        localStorage.setItem('im_browser_auth_session',JSON.stringify({id:'creator-test',accessToken:'test',user:{
          id:'qa',role:'CREATOR',status:'ACTIVE',permissions:['RESPOND_OWN_COOPERATION']}}));
        history.replaceState({usr:{cooperationDealId:id},key:'qa'},'');
      },id);
      await page.route('**/api/v1/**',route=>{
        const path=new URL(route.request().url()).pathname;
        const data=path.endsWith('/cooperation-deals')?[offer]:path.endsWith('/history')?{events:[],proposals:[proposal]}:offer;
        return route.fulfill({json:{success:true,data}});
      });
      await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/crm/creator-kpi');
      await page.getByRole('button',{name:/Đồng ý đề xuất|Accept proposal/i}).first().click();
      const confirmOffer = page.locator('.ant-modal').filter({hasText:'Multi KPI'}).last();
      await confirmOffer.waitFor();
      assert.match(await confirmOffer.innerText(), /10[.,]000/);
      assert.match(await confirmOffer.innerText(), /800/);
      assert.ok(await confirmOffer.evaluate(el=>el.scrollWidth<=el.clientWidth));
      await confirmOffer.locator('.ant-modal-close').click();
      await page.getByRole('button',{name:/Chỉnh sửa đề xuất|Edit proposal/i}).first().click();
      const add=page.getByRole('button',{name:/Thêm KPI|Add KPI/i});
      for(let i=0;i<3;i++) {
        await add.click();
        await page.locator('input[id$="_target"]').last().fill(String(10000+i));
      }
      assert.ok(await add.isDisabled());
      assert.equal(await page.locator('input[id$="_target"]').count(),5);
      await page.getByRole('button',{name:/Xóa KPI 5|Remove KPI 5/}).click();
      const sent=page.waitForRequest(r=>r.url().endsWith('/counteroffers'));
      await page.getByRole('button',{name:/Gửi đề xuất mới|Send revised proposal/i}).click();
      const body=(await sent).postDataJSON();
      assert.equal(body.kpis.length,4);
      assert.equal(new Set(body.kpis.map(k=>k.type)).size,4);
      console.log('Creator KPI passed',width,locale);
      await page.close();
      continue;
    }
    await page.route('**/avatar-test.svg',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="16"/></svg>'}));
    const otherCampaign='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    await page.route('**/api/v1/**',async route=>{
      const req=route.request(),path=new URL(req.url()).pathname;
      let data=path.includes(second.id)?second:deal;
      if(path.endsWith('/accept-counteroffer')) {
        if(req.postDataJSON().expectedRevision!==4) throw Error('Incorrect technical revision');
        if(control==='reject-confirmation'){
          control='';
          return route.fulfill({status:409,json:{code:'DEAL_REVISION_CONFLICT',message:'Deal revision changed'}});
        }
        Object.assign(second,{status:'CONFIRMED',collaborationId:otherCampaign,revision:5});
        data=second;
      } else if(path.endsWith('/ownership')) {
        data={recipientVersion:changedOwner?'new':'initial',linked:!changedOwner,changed:changedOwner,
          blocked:false,availableDeliveryMethods:changedOwner?['EMAIL_ONLY']:['PORTAL_ONLY']};
      } else if(path.endsWith('/rate-cards')){
        rateRequests++;
        const rate={id:'review',name:'Review QA',platform:'TIKTOK',format:'REVIEW',
          priceVnd:6000000,turnaroundDays:7,usageRightsDays:30,deliverables:['QA checklist']};
        data=[rate,{...rate,id:'bundle',format:'COMBO',name:'Bundle QA'},
          {...rate,id:'story',platform:'INSTAGRAM',format:'STORY',name:'Story QA'}];
      } else if(path.endsWith('/copilot/chat')){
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
      else if(process.env.PICK_ONLY && path.endsWith('/shortlist')) data={page:0,totalPages:1,size:100,totalElements:47,items:candidates};
      else if(path.endsWith('/ai-recommendations/runs')) data=!process.env.PICK_ONLY ? [] : [{
        campaignId,id,status:'COMPLETED',createdAt:'2026-01-01T12:00:00Z',
        scoringSnapshot:candidates.map(({creatorId},i)=>({creatorId,isProvisional:i%2===1,finalScore:80}))
      }];
      else if(path.endsWith('/contact-readiness')){
        const {itemIds}=req.postDataJSON();
        assert.equal(itemIds.length,1);
        data={items:itemIds.map(shortlistItemId=>({shortlistItemId,creatorId:candidates.find(c=>c.id===shortlistItemId).creatorId,canProceed:true,contactChannel:'IN_APP_PORTAL'}))};
      } else if(path.endsWith('/outreach')){
        const {shortlistItemIds}=req.postDataJSON();
        outreach.push(shortlistItemIds);
        data={campaignId,items:shortlistItemIds.map(shortlistItemId=>({shortlistItemId,dealId:id}))};
      }
      else if(path.endsWith('/shortlist')) data={page:0,totalPages:1,size:100,totalElements:1,items:[{
        ...deal.channels[0],id,campaignId:path.includes(otherCampaign)?otherCampaign:campaignId,
        avatarUrl:'/avatar-test.svg',priority:'HIGH',status:'CONTACTED',creatorName:'QA Match',
      }]};
      else if(path.endsWith('/deals')) data=path.includes(otherCampaign)
        ? [{...second,id:'ffffffff-ffff-4fff-8fff-ffffffffffff',campaignId:otherCampaign}]
        : [deal,second,third,{...deal,id:'cancelled',status:'CANCELLED',channels:[{creatorId:'other',platform:'TIKTOK',username:'qa_cancelled'}]},{...third,id:'confirmed',status:'CONFIRMED',channels:deal.channels}];
      else if(path.endsWith('/history')) data={events:[],proposals:[]};
      else if(path.includes('budget')) data={status:'AVAILABLE',currency:'VND',totalBudget:11000000,remainingBudget:11000000,availableToInvite:11000000};
      await route.fulfill({json:{success:true,data}});
    });
    await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/crm?campaignId='+campaignId);
    const steps=page.locator('.contact-pipe-step');
    if(process.env.PICK_ONLY){
      await steps.first().waitFor();
      assert.match(await steps.first().getAttribute('class'), /is-active/);
      const presets = await page.evaluate(async () => {
        const { invitationTemplates, invitationTemplateValues } = await import('/src/pages/crm/proposalForm.ts');
        return Object.keys(invitationTemplates).map(key =>
          invitationTemplateValues(key,[{creatorId:'sample'}]).kpis.map(k=>k.type));
      });
      assert.deepEqual(presets,[['VIEWS','LIKES','COMMENTS'],['VIEWS','LIKES','SHARES'],['VIEWS','LIKES','CLICKS']]);
      const cards=page.locator('.crm-picker article');
      const create=page.locator('.contact-bottom-buttons .ant-btn-primary');
      await cards.nth(9).waitFor();
      assert.equal(await cards.count(),10);
      assert.ok(await create.isDisabled());
      await cards.first().locator('.ant-radio-wrapper').click();
      await page.locator('.contact-bottom-buttons button').first().click();
      assert.ok(await create.isDisabled());
      await cards.first().locator('strong').click();
      await cards.nth(1).locator('strong').click();
      assert.equal(await page.locator('.crm-picker input:checked').count(),1);
      const search=page.locator('.crm-filters input').first();
      await search.fill('@channel_15');
      assert.equal(await cards.count(),1);
      await search.fill('dang khai');
      assert.equal(await cards.count(),1);
      await search.fill('');
      await page.locator('.crm-paging .ant-pagination-next').click();
      assert.equal(await page.locator('.crm-picker input:checked').count(),0);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await create.click();
      await page.locator('.contact-compose-body').waitFor();
      assert.deepEqual(outreach,[[candidates[1].id]]);
      console.log('Single invitation passed',width,locale);
      await page.close();
      continue;
    }
    await steps.nth(1).click();
    const invitations=page.locator('.contact-deal-list > *');
    await invitations.nth(3).waitFor();
    const avatar=page.locator('.contact-deal-list img[src*="avatar-test.svg"]');
    await avatar.waitFor();
    assert.equal(await invitations.filter({hasText:'qa_cancelled'}).count(),1);
    assert.equal(await steps.nth(1).locator('.contact-pipe-count').textContent(),'4');
    await steps.nth(2).click();
    assert.equal(await invitations.count(),1);
    assert.equal(await invitations.locator('.contact-inv-steps .is-done').count(),3);
    assert.equal(await invitations.locator('.contact-inv-step-line.is-complete').count(),2);
    await avatar.waitFor();
    await steps.nth(1).click();
    assert.equal(await invitations.count(),4);
    if(process.env.BRAND_KPI){
      await invitations.filter({hasText:'second_creator'}).locator('.contact-invitation-buttons button').first().click();
      await page.getByRole('button',{name:/Chỉnh sửa đề xuất|Edit Proposal/i}).first().click();
      const add=page.getByRole('button',{name:/Thêm KPI|Add KPI/i});
      await add.click();
      await page.locator('input[id$="_target"]').last().fill('12345');
      await page.locator('.contact-summary-meta').filter({hasText:/12[.,]345/}).first().waitFor();
      await page.getByRole('button',{name:/Xóa KPI 3|Remove KPI 3/}).click();
      assert.equal(await page.locator('input[id$="_target"]').count(),2);
      console.log('Brand KPI passed',width,locale);
      await page.close();
      continue;
    }
    if(process.env.CONFIRM_ONLY){
      await invitations.filter({hasText:'second_creator'}).locator('.contact-invitation-buttons button').first().click();
      await page.getByText(/\+25%/).first().waitFor();
      await page.getByText(/[-−]20%/).first().waitFor();
      await page.getByText(/Bản 1 → Bản 2|Version 1 → Version 2/i).first().waitFor();
      const accept=page.getByRole('button',{name:/Chấp nhận đề xuất|Accept Proposal/i});
      control='reject-confirmation';
      await accept.click();
      await page.locator('.ant-modal .ant-alert-error').first().waitFor();
      assert.match(await steps.nth(1).getAttribute('class'),/is-active/);
      assert.equal(await page.locator('.is-just-confirmed').count(),0);
      await accept.click();
      await page.locator('#crm-deal-'+second.id+'.is-just-confirmed').waitFor();
      assert.match(await steps.nth(2).getAttribute('class'),/is-active/);
      await page.locator('#crm-deal-'+second.id+'.is-just-confirmed').waitFor({state:'detached',timeout:5500});
      assert.equal(await page.locator('#crm-deal-'+second.id).count(),1);
      await page.close();
      console.log('Confirmation passed',width,locale);
      continue;
    }
    if(process.env.OWNERSHIP_ONLY){
      await invitations.filter({hasText:'qa_match'}).first().locator('.contact-invitation-buttons button').first().click();
      const input=page.locator('.ant-modal-content textarea:visible, .ant-modal-container textarea:visible').first();
      await input.fill('QA unsaved note');
      changedOwner=true;
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
      const confirm=page.getByRole('button',{name:/Xác nhận cập nhật|Confirm update/});
      await confirm.click();
      assert.equal(await input.inputValue(),'QA unsaved note');
      await confirm.waitFor({state:'hidden'});
      await page.close();
      console.log('Ownership passed',width,locale);
      continue;
    }
    if(process.env.RATE_ONLY){
      const row=page.locator('.contact-deal-list > *').filter({hasText:'second_creator'});
      await row.locator('.contact-invitation-buttons button').first().click();
      await page.getByText(/\+50%/).first().waitFor();
      assert.equal(await page.locator('.rc-analysis').count(),0);
      await page.getByRole('button',{name:locale==='en-US'? /edit proposal/i : /Chỉnh sửa đề xuất/i}).click();
      const fee=page.locator('#fee');
      await fee.fill('15000000');
      await page.locator('.contact-proposal-left [role=alert]').first().waitFor();
      assert.equal(await page.locator('.rc-panel,.rc-note,.rc-catalog').count(),0);
      assert.equal(rateRequests,0);
      await page.close();
      console.log('No Rate Card in proposal OK', width, locale,colorScheme);
      await page.close();
      continue;
    }
    const sendStarter=async()=>{
      const followup=drawer.locator('.im-copilot-suggestions button').first();
      if(await followup.isVisible()) return followup.click();
      await drawer.locator('.im-copilot-starter-list button').first().click();
      await drawer.locator('.im-copilot-tools button.ant-btn-primary').click();
    };
    const drawer=page.locator('.im-copilot-drawer:visible');
    await page.locator('.contact-invitation-buttons button').first().waitFor();
    await page.locator('.im-copilot-launch, .im-copilot-reopen-tab').click();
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
    const floating=page.locator('.im-copilot-launch, .im-copilot-reopen-tab');
    assert.equal(await page.locator('.contact-compose-title button').count(),0);
    const input=drawer.locator('.im-copilot-composer-box textarea');
    const focused = async locator => page.waitForFunction(el=>document.activeElement===el,await locator.elementHandle());
    assert.ok(await floating.isVisible());
    for(const useButton of [false,true]){
      await floating.click();
      await focused(input);
      const send=drawer.locator('.im-copilot-tools button.ant-btn-primary');
      assert.ok(await send.isDisabled());
      const before=requests.length;
      await page.keyboard.insertText('Tôi còn');
      await page.keyboard.press('Shift+Enter');
      await page.keyboard.insertText('bao nhiêu ngân sách?');
      assert.equal(requests.length,before);
      assert.ok(await send.isEnabled());
      if(useButton) await send.click();
      else await page.keyboard.press('Enter');
      await drawer.getByText('CRM QA',{exact:true}).waitFor();
      assert.equal(await details.evaluate(el=>el.open),true);
      assert.equal(requests.length,before+1);
      assert.equal(requests.at(-1).question,'Tôi còn\nbao nhiêu ngân sách?');
      assert.equal(requests.at(-1).context.entityId,id);
      await drawer.getByRole('button',{name:locale==='en-US'?'New conversation':'Cuộc trò chuyện mới'}).click();
      await page.keyboard.press('Escape');
      await drawer.waitFor({state:'hidden'});
      await focused(floating).catch(async error => {
        console.error(width,useButton?'send':'enter',await page.evaluate(()=>document.activeElement.className));
        throw error;
      });
      assert.equal(await field.inputValue(),'QA unsent');
    }
    await floating.click();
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
    await floating.click();
    control = 'delay';
    await sendStarter();
    await drawer.getByRole('button',{name:locale==='en-US'?'Close':'Đóng',exact:true}).click();
    await field.fill('');
    await page.locator('.contact-compose-modal .ant-modal-close').click();
    await page.locator('.im-copilot-launch, .im-copilot-reopen-tab').click();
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
        if(editing) await page.getByRole('spinbutton',{name:'Mục tiêu KPI'}).first().fill('12345');
        await page.getByLabel('Điều khoản hợp tác').fill('QA private edits');
        await page.keyboard.press('Tab');
        const snapshot=await fields();
        await floating.click();
        await focused(input);
        await sendStarter();
        await drawer.getByText('CRM QA',{exact:true}).waitFor();
        assert.equal(requests.at(-1).context.entityId,current.id);
        assert.equal(requests.at(-1).context.selectedDealIds,undefined);
        assert.ok(!JSON.stringify(requests).includes('QA private edits'));
        await page.keyboard.press('Escape');
        await focused(floating);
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
      await page.locator('.im-copilot-launch, .im-copilot-reopen-tab').click();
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