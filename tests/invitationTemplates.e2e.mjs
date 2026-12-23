import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { invitationTemplates, invitationTemplateValues, proposalPayload } from '../src/pages/crm/proposalForm.ts';

const channels = [
  { creatorId: 'creator-a', username: 'creator_a', platform: 'TIKTOK' },
  { creatorId: 'creator-b', username: 'creator_b', platform: 'INSTAGRAM' },
];
for (const id of Object.keys(invitationTemplates)) {
  for (const selected of [channels.slice(0, 1), channels]) {
    const values = invitationTemplateValues(id, selected, Date.parse('2026-12-06T18:00:00Z'));
    const result = proposalPayload(values, { channels: selected, revision: 2 });
    assert.equal(result.fee, invitationTemplates[id].fee);
    assert.equal(result.kpiType, 'VIEWS');
    assert.equal(result.kpiTarget, invitationTemplates[id].views);
    assert.deepEqual(result.deliverables.map(item => item.creatorId), selected.map(item => item.creatorId));
    const day = id === 'unboxing' ? 12 : 14;
    assert.equal(result.deliverables[0].dueAt, `2026-12-${day}T11:00:00.000Z`);
    assert.deepEqual(result.deliverables[0].acceptanceChecklist, invitationTemplates[id].checklist);
  }
}

const server = await createServer({
  configFile: false, envDir: false, cacheDir: 'node_modules/.vite_cache/invitation-templates-e2e',
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'invitation-templates-fixture',
    configureServer(vite) {
      vite.middlewares.use('/__invitation_templates', async (req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(await vite.transformIndexHtml(req.url, `<!doctype html><meta charset="UTF-8">
          <main id="root"></main><script type="module">
            import React from 'react';
            import { createRoot } from 'react-dom/client';
            import { App, ConfigProvider, Modal } from 'antd';
            import viVN from 'antd/locale/vi_VN';
            import { BrowserRouter } from 'react-router-dom';
            import { MailOutlined } from '@ant-design/icons';
            import i18n from '/src/i18n/index.ts'; window.testLanguage = lang => i18n.changeLanguage(lang);
            import DealProposalDrawer from '/src/pages/crm/DealProposalDrawer.tsx';
            import { createEditorialTheme } from '/src/theme/themeConfig.ts';
            import '/src/styles/tokens.css';
            import '/src/pages/crm/CampaignOutreachPage.css';
            import InvitationPage from '/src/pages/crm/CooperationInvitationPage.tsx';
            import { ProposalGuard, useProposalClose } from '/src/pages/crm/proposalEditing.ts';
            function Composer() {
              const guard = useProposalClose();
              const [budget, setBudget] = React.useState(2000000); window.setBudget = setBudget;
              const [open, setOpen] = React.useState(true);
              return React.createElement(ProposalGuard.Provider, {value:guard.pending}, React.createElement(Modal, {
              onCancel: () => guard.close(() => setOpen(false)),
              title: React.createElement('span', { className: 'contact-compose-title' },
                React.createElement('span', { 'aria-hidden': true }, React.createElement(MailOutlined)),
                'Soạn lời mời hợp tác'),
              className: 'contact-compose-modal',
              classNames: { container: 'contact-compose-shell', header: 'contact-compose-header', body: 'contact-compose-body' },
              centered: true, open, width: 1080, footer: null,
            }, React.createElement(DealProposalDrawer, { campaignId: 'campaign', dealId: 'deal', readOnly: false,
              availableToInvite: budget, budgetLoading: false, onBudgetRefresh() {}, onSaved() {}, onSent() { setOpen(false); } })));
            }
            const compose = React.createElement(location.search ? InvitationPage : Composer);
            createRoot(document.getElementById('root')).render(
              React.createElement(ConfigProvider, { locale: viVN, theme: createEditorialTheme('light') },
                React.createElement(BrowserRouter, null, React.createElement(App, null, compose))));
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
  page.setDefaultTimeout(10000);
  let connectAttempts = 0;
  await page.addInitScript(() => !location.search && localStorage.setItem('im_browser_auth_session', JSON.stringify({
    id:'brand-qa',accessToken:null, refreshToken:null,user:{id:'brand',role:'BRAND',permissions:['MANAGE_OWN_COLLABORATION']},
  })));
  const proposals = [];
  const invitations = [];
  let deal = { id: 'deal', campaignId: 'campaign', status: 'CONTACTED', revision: 1, proposal: null,
    acceptedRevision: null, channels, collaborationId: null, availableDeliveryMethods: ['PORTAL_ONLY'], econtractAvailable: true };
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let data = deal;
    if (path.endsWith('/preview')) data = {
      brandName: 'LumiSkin Beauty Demo', campaignName: 'Launch organic shampoo for Gen Z', expiresAt: '2030-12-20T10:00:00Z',
    };
    if (path.endsWith('/connect-request')) {
      if (++connectAttempts === 1) return route.fulfill({status: 500, json: {success: false}});
      data = {invitationId: 'connect', dealId: deal.id, portalNotificationCreated: true, emailStatus: 'NOT_REQUESTED'};
    }
    if (path.endsWith('/history')) data = { events: [], proposals: [] };
    if (path.endsWith('/rate-cards')) data = [];
    if (path.endsWith('/proposals/send')) {
      const {proposal, deliveryMethod} = request.postDataJSON();
      proposals.push(proposal);
      invitations.push({deliveryMethod, expectedRevision: proposal.expectedRevision});
      const revision = deal.revision + 1;
      deal = { ...deal, revision, proposal: { ...proposal, revision, kind: 'OFFER' }, proposalDraft: false };
      deal = {...deal, lastSentProposal:deal.proposal};
      data = {deal, delivery: {invitationId: 'invitation', dealId: deal.id}};
    }
    if (path.endsWith('/proposals')) {
      const body = request.postDataJSON();
      proposals.push(body);
      const revision = deal.revision + 1;
      deal = { ...deal, status: 'NEGOTIATING', proposalDraft: true, revision, proposal: { ...body, revision, kind: 'OFFER' } };
      data = deal;
    }
    if (path.endsWith('/invitations')) {
      invitations.push(request.postDataJSON());
      data = { invitationId: 'invitation', dealId: deal.id, emailStatus: 'NOT_REQUESTED' };
    }
    await route.fulfill({ json: { data } });
  });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__invitation_templates`);
  const selector = page.getByRole('combobox', { name: 'Mẫu lời mời', exact: true });
  const terms = page.getByLabel('Điều khoản hợp tác');
  const deliveryMethod = page.getByRole('combobox', { name: 'Cách gửi lời mời', exact: true });
  const send = page.getByRole('button', { name: 'Gửi lời mời', exact: true });
  const modalBody = page.locator('.contact-compose-body');
  const connect = modalBody.locator('.contact-proposal-footer .ant-btn-primary');
  await page.getByLabel('Lời nhắn kết nối').fill('Xin chào');
  for (const [width, height] of [[1366,768], [1920,1080], [390,844]]) {
    await page.setViewportSize({width, height});
    await modalBody.evaluate(async body => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(resolve));
      await Promise.all(body.closest('.ant-modal').getAnimations().map(a => a.finished.catch(() => {})));
    });
    assert.ok(await modalBody.evaluate(body => body.scrollWidth === body.clientWidth));
    const message = modalBody.locator('.contact-message-field textarea');
    const rect = await message.boundingBox();
    assert.ok(rect.height >= 5 * await message.evaluate(el => parseFloat(getComputedStyle(el).lineHeight)));
    if (width > 960) {
      const left = await modalBody.locator('.contact-proposal-left').boundingBox();
      const right = await modalBody.locator('.contact-proposal-right').boundingBox();
      assert.ok(Math.abs(left.y + left.height - right.y - right.height) < 2, JSON.stringify({width,left,right}));
      assert.ok(left.y + left.height - rect.y - rect.height < 60);
    }
    assert.ok((await connect.boundingBox()).y > (await page.locator('.contact-message-count').boundingBox()).y);
  }
  await connect.click();
  await modalBody.locator('.ant-alert-error').getByText(/Chưa xác nhận được kết quả gửi/).waitFor();
  assert.equal(await page.getByLabel('Lời nhắn kết nối').inputValue(), 'Xin chào');
  await connect.click();
  await modalBody.waitFor({state:'hidden'});
  assert.equal(connectAttempts, 2);
  await page.setViewportSize({width:1366, height:768});
  await page.reload();
  await page.getByText('Gửi đề xuất hợp tác chính thức', {exact:true}).click();
  await selector.waitFor();
  assert.ok((await selector.boundingBox()).x < (await deliveryMethod.boundingBox()).x);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await modalBody.evaluate(body => body.scrollWidth === body.clientWidth), true);
  assert.ok((await selector.boundingBox()).y < (await deliveryMethod.boundingBox()).y);
  const footerIsVisible = () => page.locator('.contact-proposal-footer').evaluate(footer => {
    const body = footer.closest('.contact-compose-body').getBoundingClientRect();
    const bounds = footer.getBoundingClientRect();
    return bounds.bottom <= Math.min(body.bottom, window.innerHeight) + 1 && bounds.top >= body.top;
  });
  assert.equal(await footerIsVisible(), true);
  await modalBody.evaluate(body => { body.scrollTop = body.scrollHeight; });
  assert.equal(await footerIsVisible(), true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await modalBody.evaluate(body => { body.scrollTop = 0; });
  const names = Object.values(invitationTemplates).map(template => template.label);
  const openTemplates = async () => {
    await selector.click();
    for (const name of names) await page.getByRole('option', { name, exact: true }).waitFor();
  };
  await openTemplates();
  await page.getByRole('option', { name: 'Video đánh giá', exact: true }).click();
  assert.equal(await terms.inputValue(), invitationTemplates.review.terms);
  const units = page.locator('.contact-proposal-unit');
  await page.getByRole('button', { name: /Thêm hạng mục/ }).click();
  await units.nth(2).waitFor();
  await units.last().getByRole('button', { name: 'Bỏ hạng mục', exact: true }).click();
  await units.nth(2).waitFor({ state: 'detached' });
  assert.equal(await units.count(), 2);
  await terms.fill('Điều khoản Brand đã chỉnh');
  await openTemplates();
  await page.getByRole('option', { name: 'Video mở hộp', exact: true }).click();
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  assert.equal(await terms.inputValue(), 'Điều khoản Brand đã chỉnh');
  await openTemplates();
  await page.getByRole('option', { name: 'Video hướng dẫn', exact: true }).click();
  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  assert.equal(await terms.inputValue(), invitationTemplates.tutorial.terms);
  assert.equal(proposals.length, 0);
  const feeItem = page.locator('.ant-form-item').filter({has:page.locator('input[id="fee"]')}).last();
  const warning = feeItem.getByRole('alert');
  await warning.filter({hasText:'Vượt ngân sách 500.000 ₫. Phí tối đa là 2.000.000 ₫.'}).waitFor();
  await page.evaluate(() => window.testLanguage('en'));
  await page.getByText('The fee exceeds the budget by ₫500,000. Maximum fee: ₫2,000,000.').waitFor();
  assert.equal(await page.getByLabel('Collaboration Terms').inputValue(), invitationTemplates.tutorial.terms);
  for (const [width,height] of [[390,844],[1366,768],[1920,1080]]) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(250);
    assert.ok(await feeItem.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Fee warning overflow at '+width);
  }
  await page.setViewportSize({width:1280,height:800});
  await page.evaluate(() => window.testLanguage('vi'));
  const checkFee = feeItem.getByRole('spinbutton');
  await page.evaluate(() => window.setBudget(11000000));
  for (const value of ['10000000','11000000']) {
    await checkFee.fill(value);
    await warning.waitFor({state:'hidden'});
  }
  await checkFee.fill('15000000');
  await warning.filter({hasText:'Vượt ngân sách 4.000.000 ₫. Phí tối đa là 11.000.000 ₫.'}).waitFor();
  await checkFee.fill('9000000');
  await warning.waitFor({state:'hidden'});
  await checkFee.fill('11000001');
  await warning.filter({hasText:'Vượt ngân sách 1 ₫.'}).waitFor();
  await page.evaluate(() => window.setBudget(2000000));
  await checkFee.fill('2000001');
  await warning.filter({hasText:'Vượt ngân sách 1 ₫.'}).waitFor();
  await checkFee.fill('2000000');
  await warning.waitFor({state:'hidden'});
  await checkFee.fill('2500000');
  await warning.waitFor();
  assert.equal(await send.isDisabled(), true);

  await terms.fill('Điều khoản khi lưu');
  const saved = page.waitForResponse(response => response.url().endsWith('/proposals') && response.ok());
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await saved;
  await page.getByText('Bản 2 · Bản nháp', { exact: false }).first().waitFor();
  assert.equal(proposals[0].terms, 'Điều khoản khi lưu');

  const feeField = page.getByRole('spinbutton', { name: 'Tổng phí (VNĐ)' });
  await feeField.fill('0');
  await feeField.blur();
  await page.getByText('Phí phải lớn hơn 0.', {exact:true}).first().waitFor();
  await feeField.fill('');
  await feeField.blur();
  assert.equal(await feeField.inputValue(), '');
  await send.click();
  await page.getByText('Vui lòng nhập tổng phí thỏa thuận.', { exact: true }).first().waitFor();
  assert.equal(invitations.length, 0);
  await feeField.fill('2000000');
  await terms.fill('Điều khoản khi gửi');
  await send.click();
  const sent = page.waitForResponse(response => response.url().endsWith('/proposals/send') && response.ok());
  await page.getByRole('button', { name: 'Xác nhận gửi', exact: true }).click();
  await sent;
  await send.waitFor({ state: 'hidden' });

  assert.equal(proposals[1].terms, 'Điều khoản khi gửi');
  assert.equal(proposals[1].fee, 2_000_000);
  assert.equal(proposals[1].deliverables.length, 2);
  assert.equal(invitations[0].deliveryMethod, 'PORTAL_ONLY');
  assert.equal(invitations[0].expectedRevision, 2);
  const counter = {...deal.proposal, revision:4, fee:1500000, kind:'COUNTEROFFER'};
  deal = {...deal, revision:4, proposal:counter, lastSentProposal:counter, previousSentProposal:deal.proposal, econtractInvitation:true};
  await page.reload();
  const action = name => page.getByRole('button',{name,exact:true});
  await action('Chỉnh sửa đề xuất').waitFor();
  assert.ok(await feeField.isDisabled());
  assert.equal(await action('Lưu bản nháp').count(),0);
  assert.equal(await send.count(),0);
  assert.ok(await action('Chấp nhận đề xuất').isVisible());
  for (const colorScheme of ['dark','light']) {
    await page.emulateMedia({colorScheme});
    await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, colorScheme);
    for (const [width,height] of [[390,844],[1366,768],[1920,1080]]) {
      await page.setViewportSize({width,height});
      assert.ok(await footerIsVisible());
      assert.ok(await modalBody.evaluate(body => body.scrollWidth === body.clientWidth));
    }
  }
  await action('Chỉnh sửa đề xuất').click();
  const update = action('Gửi đề xuất mới');
  assert.equal(await action('Chấp nhận đề xuất').count(),0);
  assert.ok(await update.isDisabled());
  await feeField.fill('');
  let typed = '';
  for (const digit of '1000000000') {
    typed += digit;
    await feeField.pressSequentially(digit);
    assert.equal(await feeField.inputValue(), Number(typed).toLocaleString('vi-VN'));
  }
  await feeField.evaluate(el => el.setSelectionRange(4, 4));
  await feeField.press('5');
  assert.equal(await feeField.inputValue(),'10.050.000.000');
  await feeField.press('Backspace');
  assert.equal(await feeField.inputValue(),'1.000.000.000');
  await feeField.fill('1,000,000,000');
  assert.equal(await feeField.inputValue(),'1.000.000.000');
  await feeField.blur();
  assert.equal(await feeField.inputValue(),'1.000.000.000');
  assert.ok(await update.isDisabled());
  await action('Hủy chỉnh sửa').click();
  assert.equal(await feeField.inputValue(),'1.500.000');
  await action('Chỉnh sửa đề xuất').click();
  await feeField.fill('1600000');
  await page.locator('.contact-compose-modal .ant-modal-close').click();
  await action('Tiếp tục chỉnh sửa').click();
  await action('Tiếp tục chỉnh sửa').waitFor({ state: 'hidden' });
  assert.equal(await feeField.inputValue(),'1.600.000');
  const kpi = page.getByRole('spinbutton', {name:'Mục tiêu KPI'});
  await kpi.fill('');
  for (const digit of '20000') {
    await page.keyboard.press(digit);
    assert.ok(await kpi.evaluate(el => el === document.activeElement), 'KPI lost focus');
  }
  assert.equal(await kpi.inputValue(),'20.000');
  await kpi.evaluate(el => el.setSelectionRange(3, 3));
  await kpi.press('Backspace');
  assert.equal(await kpi.inputValue(),'2.000');
  await kpi.fill('20.000');
  await kpi.blur();
  assert.equal(await kpi.inputValue(),'20.000');
  await update.click();
  await action('Xác nhận gửi').click();
  await action('Chỉnh sửa đề xuất').waitFor();
  assert.ok(await feeField.isDisabled());
  assert.equal(proposals[2].fee,1600000);
  assert.equal(proposals[2].kpiTarget,20000);
  assert.equal(proposals[2].expectedRevision,4);
  await page.evaluate(() => localStorage.clear());
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__invitation_templates?token=${'a'.repeat(64)}`);
  await page.getByText('Launch organic shampoo for Gen Z').waitFor({ timeout: 10000 });
  assert.ok(!page.url().includes('token='));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 850 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.ok(await page.getByText('Đăng nhập để xem lời mời').isVisible());
  }
  await page.getByText('Tạo tài khoản nhà sáng tạo', { exact: true }).click();
  await page.getByLabel('Email nhận lời mời').waitFor();
  console.log('Invitation templates, confirmation, draft save and send passed');
} finally {
  await browser?.close();
  await server.close();
}
