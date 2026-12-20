import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { outreachExclusionMessage } from '../src/pages/crm/cooperationDisplay.ts';
import { consentUrl } from '../src/services/channelOAuthContract.ts';

assert.equal(outreachExclusionMessage({
  creatorId: 'channel',
  reasons: ['MISSING_VIEW_METRICS: Crawler failed to collect views', 'PLATFORM_MISMATCH: TIKTOK'],
}), 'Chưa thu thập được lượt xem của video. Nền tảng của kênh không khớp với chiến dịch.');
assert.match(outreachExclusionMessage({
  creatorId: 'channel', message: 'SHORT_WINDOW_INSUFFICIENT_POSTS: Not enough posts',
}), /chưa có đủ bài đăng/i);
assert.match(outreachExclusionMessage({
  creatorId: 'channel', message: 'UNKNOWN_DIAGNOSTIC', exclusionType: 'INELIGIBLE',
}), /chưa đáp ứng tiêu chí/i);
assert.throws(
  () => consentUrl('https://www.tiktok.com/v2/auth/authorize/?redirect_uri=invalid', 'TIKTOK_LOGIN', 'https://influencermatch.test'),
  { message: 'Địa chỉ chuyển hướng xác minh chưa được cấu hình đúng. Hãy liên hệ bộ phận hỗ trợ hoặc chọn xác minh thủ công.' },
);

const server = await createServer({
  configFile: false, envDir: false, cacheDir: 'node_modules/.vite_cache/workflow-feedback-e2e',
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'workflow-feedback-fixture',
    configureServer(vite) {
      vite.middlewares.use('/__workflow_feedback', async (req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(await vite.transformIndexHtml(req.url, `<!doctype html><meta charset="UTF-8">
          <main id="root"></main><script type="module">
            import React from 'react';
            import { createRoot } from 'react-dom/client';
            import { App } from 'antd';
            import { AxiosError } from 'axios';
            import { BrowserRouter } from 'react-router-dom';
            import i18n from '/src/i18n/index.ts'; window.testLanguage = lang => i18n.changeLanguage(lang);
            import { getErrorMessage } from '/src/i18n/workflowErrors.ts';
            import DealProposalDrawer from '/src/pages/crm/DealProposalDrawer.tsx';
            import ChannelVerification from '/src/pages/creator/portal/ChannelVerification.tsx';
            import CreatorCooperationPage from '/src/pages/creator/portal/CreatorCooperationPage.tsx';
            import CreatorClaimReviewPage from '/src/pages/data-manager/claims/CreatorClaimReviewPage.tsx';
            const pages = {
              brand: React.createElement(DealProposalDrawer, {
                campaignId: 'campaign', dealId: 'deal', readOnly: false, availableToInvite: 1000000,
                budgetLoading: false, onBudgetRefresh() {}, onSaved() {},
              }),
              creator: React.createElement(CreatorCooperationPage),
              channels: React.createElement(ChannelVerification, {
                canVerify: true, canViewClaims: false, linked: [], linkedError: '', reloadLinked: async () => [],
              }),
              manager: React.createElement(CreatorClaimReviewPage),
            };
            const role = new URLSearchParams(location.search).get('role');
            window.formatWorkflowError = data => getErrorMessage(new AxiosError(
              'API error', AxiosError.ERR_BAD_REQUEST, undefined, undefined, { status: data.status, data },
            ));
            createRoot(document.getElementById('root')).render(
              React.createElement(BrowserRouter, null, React.createElement(App, null, pages[role])),
            );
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
  const url = `http://127.0.0.1:${server.httpServer.address().port}/__workflow_feedback`;
  const page = await browser.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('im_browser_auth_session', JSON.stringify({
      id: 'workflow-qa', accessToken: null, refreshToken: null,
      user: { id: 'creator', role: 'CREATOR', permissions: ['RESPOND_OWN_COOPERATION'] },
    }));
  });

  let failure;
  await page.route('**/api/v1/**', route => failure ? route.fulfill({
    status: failure.status, json: failure,
  }) : route.abort('internetdisconnected'));

  await page.goto(url + '?role=brand');
  await page.getByText('Không thể kết nối đến máy chủ. Hãy kiểm tra kết nối mạng rồi thử lại.', { exact: true }).waitFor();

  failure = { status: 401, code: 'UNAUTHENTICATED', detail: 'Unauthorized' };
  await page.goto(url + '?role=creator');
  await page.getByText('Phiên đăng nhập đã hết hạn hoặc chưa được xác thực. Vui lòng đăng nhập lại.', { exact: true }).waitFor();

  failure = { status: 500, code: 'INTERNAL_ERROR', message: 'Internal Server Error' };
  await page.goto(url + '?role=manager');
  await page.getByText('Không tải được danh sách yêu cầu xác minh kênh', { exact: true }).waitFor();
  await page.getByText('Hệ thống đang gặp sự cố. Vui lòng thử lại sau.', { exact: true }).waitFor();

  // Run the application formatter with actual Axios errors for the business cases.
  const errors = await page.evaluate(() => [
      { status: 409, code: 'DEAL_REVISION_CONFLICT', detail: 'Deal revision changed' },
      { status: 409, code: 'DEAL_BUDGET_EXCEEDED', detail: 'Phí đề xuất vượt ngân sách còn lại của chiến dịch.' },
      { status: 409, code: 'DEAL_BUDGET_EXCEEDED', detail: 'Một hồ sơ đang chờ ký dùng phần ngân sách này. Vui lòng thử lại sau.' },
      { status: 409, code: 'INVITATION_BUDGET_EXPIRED', detail: 'Lời mời hết hạn do ngân sách chiến dịch không còn đủ.' },
      { status: 409, code: 'CREATOR_CLAIM_CONFLICT', detail: 'You already have a pending claim for this channel' },
      { status: 409, code: 'CREATOR_CLAIM_CONFLICT', detail: 'Only a PENDING claim can be reviewed' },
      { status: 409, code: 'IDENTITY_MISMATCH', detail: 'Conflict' },
      { status: 400, code: 'VALIDATION_ERROR', detail: 'Approval requires valid evidence' },
      { status: 400, code: 'TIKTOK_SESSION_EXPIRED' },
      { status: 409, code: 'CHANNEL_UNLINK_BLOCKED' },
  ].map(data => window.formatWorkflowError(data)));
  assert.deepEqual(errors, [
    'Đề xuất đã có phiên bản mới. Hãy tải lại để xem và phản hồi bản mới nhất.',
    'Phí đề xuất vượt ngân sách còn lại. Hãy kiểm tra ngân sách hoặc trao đổi lại về mức phí.',
    'Phần ngân sách này đang được giữ cho một hợp tác chờ ký. Hãy tải lại để kiểm tra ngân sách trước khi xác nhận.',
    'Lời mời đã hết hạn vì ngân sách còn lại của chiến dịch không đủ. Hãy mở lại hồ sơ để kiểm tra lời mời mới nhất.',
    'Kênh này đã có yêu cầu đang chờ duyệt. Bạn có thể theo dõi kết quả trong mục Yêu cầu nhận kênh.',
    'Yêu cầu xác minh này đã được xử lý. Hãy tải lại danh sách để xem kết quả.',
    'Tài khoản đã cấp quyền quản lý một kênh khác. Hãy chọn đúng tài khoản quản lý kênh bạn muốn xác minh.',
    'Chưa thể duyệt vì bằng chứng chưa hợp lệ. Hãy đối chiếu bằng chứng trước khi ghi nhận quyết định.',
    'Phiên xác minh TikTok đã hết hạn. Hãy bắt đầu xác minh lại.',
    'Kênh đang có lời mời hoặc hợp tác còn hiệu lực. Hãy xử lý hồ sơ liên quan trước khi gỡ liên kết.',
  ]);
  await page.evaluate(() => window.testLanguage('en'));
  const translated = await page.evaluate(() => ['DEAL_REVISION_CONFLICT', 'DEAL_BUDGET_EXCEEDED', 'IDENTITY_MISMATCH', 'TIKTOK_SESSION_EXPIRED'].map(code => window.formatWorkflowError({status:409,code})));
  assert.match(translated[0], /newer proposal/);
  assert.match(translated[1], /budget/);
  assert.match(translated[2], /channel/);
  assert.match(translated[3], /TikTok/);
  await page.evaluate(() => window.testLanguage('vi'));
  const offer = {
    id: 'offer', brandName: 'QA', campaignId: 'campaign', status: 'NEGOTIATING', revision: 1,
    econtractInvitation: true, channels: [{ creatorId: 'channel', username: 'qa', platform: 'TIKTOK' }],
    proposal: { kind: 'OFFER', revision: 1, terms: 'QA', fee: 1000000, deliverables: [{
      creatorId: 'channel', contentType: 'Video', quantity: 1, maxRevisionRounds: 1,
      dueAt: '2030-01-01T10:00:00Z', acceptanceChecklist: ['QA'],
    }] },
  };
  let current = offer;
  let layoutDeals;
  let reject = false;
  await page.route('**/creators/portal/cooperation-deals**', route => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === 'POST') {
      if (reject) return route.fulfill({ status: 409, json: { code: 'DEAL_REVISION_CONFLICT' } });
      if (path.endsWith('/accept')) current = { ...offer, status: 'CONFIRMED', acceptedRevision: 1 };
      if (path.endsWith('/decline')) current = { ...offer, status: 'DECLINED' };
      if (path.endsWith('/counteroffers')) current = { ...offer, revision: 2, proposal: { ...offer.proposal, revision: 2, kind: 'COUNTEROFFER' } };
    }
    return route.fulfill({ json: { data: path.endsWith('/cooperation-deals') ? (layoutDeals ?? [current]) : current } });
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const drawer = page.getByText('Chi tiết lời mời', { exact: true });
  page.setDefaultTimeout(8000);
  for (const action of ['accept', 'decline', 'counteroffers']) {
    current = offer;
    await page.goto(url + '?role=creator');
    await button('Phản hồi ngay').click();
    await drawer.waitFor();
    if (action === 'counteroffers') {
      await button('Chỉnh sửa đề xuất').click();
      await page.locator('.ant-drawer input[role="spinbutton"]').first().fill('1200000');
      reject = true;
      await page.getByRole('button', { name: /Gửi đề xuất mới/ }).click();
      await page.getByText(/Đề xuất đã có phiên bản mới/).first().waitFor();
      assert.ok(await drawer.isVisible());
      reject = false;
      await page.getByRole('button', { name: /Gửi đề xuất mới/ }).click();
      await page.getByText('Bản đề xuất 2', { exact: true }).first().waitFor();
      assert.ok(await drawer.isVisible());
    } else {
      await button(action === 'accept' ? 'Đồng ý đề xuất' : 'Từ chối').click();
      await page.locator('.ant-modal-confirm').getByRole('button', { name: action === 'accept' ? 'Đồng ý đề xuất' : 'Từ chối' }).click();
      await drawer.waitFor({ state: 'hidden' });
      assert.equal(current.status, action === 'accept' ? 'CONFIRMED' : 'DECLINED');
    }
  }
  current = { ...offer, brandResponseCount: 1, creatorResponseCount: 2 };
  await page.goto(url + '?role=creator');
  await button('Phản hồi ngay').click();
  await drawer.waitFor();
  await page.locator('.ant-drawer').getByText('Thương hiệu · 1', { exact: true }).waitFor();
  await page.locator('.ant-drawer').getByText('Nhà sáng tạo · 2', { exact: true }).waitFor();
  await button('Chỉnh sửa đề xuất').click();
  const edit = page.locator('.ant-drawer input[role="spinbutton"]').first();
  await edit.fill('1300000');
  current = { ...offer, revision: 3, proposal: { ...offer.proposal, revision: 3, fee: 1400000 } };
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.getByText(/Nội dung bạn đang nhập vẫn được giữ lại/).waitFor();
  assert.equal(await edit.inputValue(), '1.300.000');
  await button('Bỏ chỉnh sửa và tải bản mới').click();
  await page.getByText('Bản đề xuất 3', {exact:true}).first().waitFor();
  current = { ...offer, status: 'CONFIRMED', collaborationStatus: 'COMPLETED', hasFinalContract: true,
    collaborationId: 'finished', contractStatus: 'SIGNED' };
  layoutDeals = [
    current,
    { ...current, id: 'active', collaborationId: 'active', collaborationStatus: 'IN_PROGRESS',
      proposal: { ...offer.proposal, fee: 1_000_000_000 } },
    { ...offer, id: 'new' },
  ];
  await page.goto(url + '?role=creator');
  await button('Chi tiết hợp tác').nth(1).waitFor();
  for (const lang of ['en', 'vi']) {
    await page.evaluate(lang => window.testLanguage(lang), lang);
    await button(lang === 'en' ? 'View Collaboration' : 'Chi tiết hợp tác').nth(1).waitFor();
    assert.equal(await button(lang === 'en' ? 'Manage Delivery' : 'Quản lý bàn giao').count(), 0);
    for (const theme of ['light', 'dark']) {
      await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
      for (const [w,h] of [[1920,1080],[1366,768],[768,1024],[390,844]]) {
        for (const zoom of [1,1.25,1.5]) {
          // Browser zoom reduces the CSS viewport for a fixed screen resolution.
          await page.setViewportSize({width: Math.floor(w/zoom), height: Math.floor(h/zoom)});
          const errors = await page.evaluate(async () => {
            await document.fonts.ready;
            const problems = [];
            const rows = document.querySelectorAll('.bk-row:not(.bk-columns)');
            if (rows.length !== 3) problems.push('missing rows');
            for (const row of rows) {
              const area = row.getBoundingClientRect();
              const boxes = [];
              for (const el of row.querySelectorAll('.bk-fee, button')) {
                const r = el.getBoundingClientRect();
                if (r.left < area.left || r.right > area.right + 1 || el.scrollWidth > el.clientWidth + 1)
                  problems.push(el.textContent + ' overflows');
                for (const prev of boxes) {
                  if (r.top < prev.bottom && r.bottom > prev.top && r.left < prev.right + (prev.fee ? 15 : 0))
                    problems.push(el.textContent + ' overlaps');
                }
                boxes.push({right:r.right, top:r.top, bottom:r.bottom, fee:el.classList.contains('bk-fee')});
              }
            }
            const input = document.querySelector('.bk-tools input');
            const ctx = document.createElement('canvas').getContext('2d');
            ctx.font = getComputedStyle(input).font;
            if (ctx.measureText(input.placeholder).width > input.clientWidth + 1) problems.push('placeholder clipped');
            return problems;
          });
          assert.deepEqual(errors, [], JSON.stringify({lang,theme,w,zoom,errors}));
        }
      }
    }
  }
  await button('Chi tiết hợp tác').first().click();
  await page.waitForURL('**/creator/bookings/detail');
  assert.equal(await page.evaluate(() => history.state.usr.collaborationId), 'finished');
  await page.route('**/reach', route => route.fulfill({ json: { data: {} } }));
  await page.route('**/connection-options', route => route.fulfill({json:{data:[]}}));
  await page.goto(url + '?role=channels');
  await page.locator('.cv-platform-tile').first().waitFor();
  for (const lang of ['vi','en']) {
    await page.evaluate(lang => window.testLanguage(lang), lang);
    for (const width of [1920,1366,1100,768,390,320]) {
      await page.setViewportSize({width,height:850});
      const clipped = await page.evaluate(async () => {
        await document.fonts.ready;
        const tiles = [...document.querySelectorAll('.cv-platform-tile')];
        return tiles.length !== 3 || tiles.some(tile => {
          const btn = tile.querySelector('button');
          const name = tile.querySelector('.cv-platform-name');
          return name.scrollWidth > name.clientWidth + 1 || btn.scrollWidth > btn.clientWidth + 1 || tile.scrollWidth > tile.clientWidth + 1 ||
            btn.getBoundingClientRect().right > tile.getBoundingClientRect().right + 1;
        });
      });
      assert.equal(clipped,false,lang+' channel layout at '+width);
    }
  }
  console.log('Workflow feedback, invitation rows and channel buttons passed');
} finally {
  await browser?.close();
  await server.close();
}
