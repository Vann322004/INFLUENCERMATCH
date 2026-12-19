import { ProposalGuard, useProposalClose } from './proposalEditing';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, App, Button, Checkbox, Empty, Input, Modal, Select, Skeleton, Tag } from 'antd';
import { ArrowLeftOutlined, MailOutlined, ReloadOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { useRegisterCopilotContext } from '../../features/copilot';
import CampaignImage from '../../components/common/CampaignImage';
import { useAsyncResource } from '../../hooks/useAsyncResource';
import { useRealtimePageSync } from '../../hooks/useRealtimePageSync';
import { getAuthSessionId, getStoredUser, subscribeAuthSession } from '../../services/authSession';
import { createBrandQuery, invalidateBrandKey } from '../../services/brandCache';
import { activeCampaignId, rememberCampaign } from '../../services/campaignContext';
import { assessmentItems } from '../../services/contactContext';
import { completedRuns, coveringRun, evaluatedCreatorIds, getIneligibleCreatorIds } from '../../services/recommendationHistory';
import type { ContactAssessment } from '../../services/contactContext';
import { campaignService } from '../../services/api/campaignService';
import { aiRecommendationService } from '../../services/api/aiRecommendationService';
import { shortlistService } from '../../services/api/shortlistService';
import { dealService } from '../../services/api/dealService';
import type { Deal } from '../../services/api/dealService';
import type { ContactReadiness, OutreachResult } from '../../types/api/shortlist.types';
import { getErrorMessage } from '../../services/apiClient';
import { readinessReason, outreachLabel } from '../creator/components/shortlistDisplay';
import CreatorAvatar from '../creator/components/discovery/CreatorAvatar';
import ShortlistQuickPicker from '../../components/campaign/ShortlistQuickPicker';
import EContractPanel from '../collaboration/EContractPanel';
import DealProposalDrawer from './DealProposalDrawer';
import { buildCampaignSelectOptions, filterCampaignOption } from '../../utils/campaignSelect';
import InvitationListItem from './InvitationListItem';
import { outreachExclusionMessage } from './cooperationDisplay';
import './CampaignOutreachPage.css';

const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const formatBudget = (value?: number | null) => value == null ? '—' : `${value.toLocaleString('vi-VN')} ₫`;

export default function CampaignOutreachPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const sessionId = useSyncExternalStore(subscribeAuthSession, getAuthSessionId);
  const context = location.state?.contactContext?.sessionId === sessionId ? location.state.contactContext : null;
  const legacyId = new URLSearchParams(location.search).get('campaignId');
  const campaignId = context?.campaignId || legacyId || location.state?.campaignId || activeCampaignId();
  useRegisterCopilotContext(
    {
      domain: 'COMMERCIAL',
      workflow: 'WF-02',
      pageKey: '/crm',
      campaignId: uuid.test(campaignId) ? campaignId : undefined,
      label: 'Outreach & Commercial Budget (WF-02)',
    },
    location.pathname + location.search,
  );
  const permissions = getStoredUser()?.permissions ?? [];
  const campaignQuery = useMemo(
    () => createBrandQuery(
      'outreach:campaigns',
      async () => {
        if (!sessionId) return [];
        const list = (await campaignService.getAllCampaigns()).filter(item => ['READY_FOR_DISCOVERY', 'ACTIVE'].includes(item.status));
        const checked = await Promise.all(list.map(async campaign => ({ campaign, runs: await aiRecommendationService.getRecommendationRuns(campaign.id) })));
        return checked.filter(item => completedRuns(item.runs, item.campaign.id).length > 0).map(item => item.campaign);
      },
      { ttl: 120_000, tags: ['brand-campaigns'] },
    ),
    [sessionId],
  );
  const campaigns = useAsyncResource(campaignQuery, permissions.includes('MANAGE_OWN_RELATIONSHIP') && permissions.includes('VIEW_OWN_RECOMMENDATION'), 'Chưa tải được danh sách chiến dịch. Hãy thử lại.');
  useEffect(() => {
    if (!legacyId) return;
    rememberCampaign(legacyId);
    const params = new URLSearchParams(location.search); params.delete('campaignId');
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true, state: { ...location.state, campaignId: legacyId } });
  }, [legacyId, location.pathname, location.search, location.state, navigate]);
  const selector = (current?: { id: string; name: string }) => {
    const baseList = campaigns.data ?? [];
    const mergedList = current && !baseList.some(item => item.id === current.id)
      ? [current, ...baseList]
      : baseList;
    const options = buildCampaignSelectOptions(mergedList);
    return (
      <div className="contact-campaign-selector">
        <label htmlFor="outreach-campaign">Chiến dịch</label>
        <Select
          id="outreach-campaign"
          showSearch
          optionFilterProp="label"
          filterOption={filterCampaignOption}
          placeholder="Chọn chiến dịch đã có kết quả AI"
          loading={campaigns.status === 'loading'}
          value={options.some(item => item.value === campaignId) ? campaignId : undefined}
          options={options}
          onChange={id => { rememberCampaign(id); navigate(location.pathname, { replace: true, state: { campaignId: id } }); }}
        />
        {campaigns.status === 'error' && <Alert type="error" title="Không tải được danh sách chiến dịch" description={campaigns.error} action={<Button onClick={() => void campaigns.reload()}>Thử lại</Button>} />}
        {campaigns.status === 'success' && !options.length && <p>Chưa có chiến dịch đang hoạt động đã hoàn tất đánh giá AI.</p>}
      </div>
    );
  };
  if (!uuid.test(campaignId)) return <div className="contact-workspace contact-brand-workspace"><header className="contact-heading"><h1>Lời mời & thỏa thuận</h1></header>{selector()}<Empty description="Chọn chiến dịch để xem các kênh và lời mời đã lưu" /></div>;
  return <OutreachWorkspace key={sessionId + ':' + campaignId} campaignId={campaignId} campaignSelector={selector}
    initialIds={Array.isArray(context?.creatorIds) && context.creatorIds.length <= 100 && context.creatorIds.every((id: unknown) => typeof id === 'string' && uuid.test(id)) ? context.creatorIds : []}
    assessment={context?.assessment} />;
}

function OutreachWorkspace({ campaignId, initialIds, assessment, campaignSelector }: { campaignId: string; initialIds: string[]; assessment?: ContactAssessment; campaignSelector: (current?: { id: string; name: string }) => import('react').ReactNode }) {
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const permissions = getStoredUser()?.permissions ?? [];
  const canManage = permissions.includes('MANAGE_OWN_RELATIONSHIP');
  const canSelect = permissions.includes('MANAGE_OWN_SHORTLIST');
  const canViewAI = permissions.includes('VIEW_OWN_RECOMMENDATION');
  const [ids, setIds] = useState<string[]>(initialIds);
  const [addedChannelIds, setChannelIds] = useState<string[]>(initialIds);
  const [manualAddedIds, setManualAddedIds] = useState<string[]>([]);
  const [quick, setQuick] = useState(false);
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('all');
  const [workspaceTab, setWorkspaceTab] = useState(initialIds.length ? 'channels' : 'invitations');
  const lock = useRef(false);
  const proposalClose = useProposalClose();
  const live = useRef(true);
  // Ignore mutation responses after leaving this campaign/account workspace.
  const ref = useCallback((node: HTMLDivElement | null) => { live.current = !!node; }, []);
  const [readiness, setReadiness] = useState<{ ids: string; data: ContactReadiness } | null>(null);
  const [checking, setChecking] = useState(false);
  const busy = checking;
  const [prepared, setPrepared] = useState<OutreachResult | null>(null);
  const [edit, setEdit] = useState<Deal | null>(null);
  const [contract, setContract] = useState<{ id: string; readOnly: boolean }>();
  const load = useMemo(
    () => createBrandQuery(
      `outreach:workspace:${campaignId}:${canSelect}:${canViewAI}`,
      async () => {
        const [campaign, records, deals, runs] = await Promise.all([
          campaignService.getCampaignById(campaignId),
          canSelect ? shortlistService.all(campaignId) : Promise.resolve([]),
          dealService.list(campaignId),
          canViewAI ? aiRecommendationService.getRecommendationRuns(campaignId) : Promise.resolve([]),
        ]);
        return { campaign, records: records.filter(item => item.status !== 'REMOVED'), deals, runs };
      },
      { ttl: 120_000, tags: ['brand-deals', 'brand-campaigns', 'brand-shortlist'] },
    ),
    [campaignId, canSelect, canViewAI],
  );
  const resource = useAsyncResource(load, uuid.test(campaignId) && canManage, 'Chưa tải được danh sách kênh và lời mời của chiến dịch. Hãy thử lại.');
  const loadBudget = useMemo(
    () => createBrandQuery(
      `outreach:budget:${campaignId}`,
      () => dealService.budget(campaignId),
      { ttl: 120_000, tags: ['brand-deals', 'brand-campaigns'] },
    ),
    [campaignId],
  );
  const budget = useAsyncResource(loadBudget, canManage, 'Chưa kiểm tra được ngân sách khả dụng. Hãy thử tải lại ngân sách.');
  const refresh = useCallback(() => {
    invalidateBrandKey(`deals:list:${campaignId}`);
    void resource.silentReload();
    void budget.silentReload();
  }, [campaignId, resource.silentReload, budget.silentReload]);
  useRealtimePageSync(refresh, canManage, { syncOnFocus: true, pollIntervalMs: 30_000 });
  useEffect(() => {
    if (!canManage) return;
    const onVisible = () => { if (!document.hidden) refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [canManage, refresh]);
  const availableToInvite = budget.data?.availableToInvite ?? null;
  const editedOffer = resource.data?.deals.find(deal => deal.id === edit?.id) ?? edit;
  const budgetExpiredRevision = editedOffer?.invitationExpirationReason === 'BUDGET_EXCEEDED'
    ? editedOffer.proposal?.revision : undefined;
  useEffect(() => {
    if (resource.data?.campaign.id === campaignId) rememberCampaign(campaignId);
  }, [resource.data?.campaign.id, campaignId]);
  const loadAssessment = useCallback(async (): Promise<ContactAssessment | null> => {
    const runs = resource.data?.runs ?? [];
    const requested = ids;
    const run = assessment?.runId ? completedRuns(runs, campaignId).find(item => item.id === assessment.runId)
      : coveringRun(runs, campaignId, requested) ?? completedRuns(runs, campaignId)[0];
    if (!run || !Array.isArray(run.scoringSnapshot)) return null;
    const rows = run.scoringSnapshot;
    const reference = rows.filter(item => item.isProvisional === true || ['LIMITED_HISTORY', 'LIMITED_STABILITY'].includes(item.recommendationTier ?? ''));
    return { runId: run.id, evaluatedCreatorIds: run.runMetadata?.evaluatedCreatorIds, items: assessmentItems(rows.filter(item => !reference.includes(item)), reference) };
  }, [assessment, campaignId, ids, resource.data?.runs]);
  const ai = useAsyncResource(loadAssessment, canViewAI && resource.status === 'success' && uuid.test(campaignId));
  const records = resource.data?.records ?? [];
  const deals = resource.data?.deals ?? [];
  const grouped = (deal: Deal) => ['CONFIRMED', 'ACTIVE', 'COMPLETED'].includes(deal.status) ? 'confirmed'
    : deal.invitationExpirationReason || ['DECLINED', 'CANCELLED'].includes(deal.status) ? 'closed'
      : deal.proposal ? 'discussion' : 'draft';
  const visibleDeals = deals.filter(deal => group === 'all' || grouped(deal) === group);
  const savedIds = new Set(deals.flatMap(deal => deal.channels.map(channel => channel.creatorId)));
  const evaluatedIds = evaluatedCreatorIds(resource.data?.runs ?? [], campaignId);
  const completed = completedRuns(resource.data?.runs ?? [], campaignId);
  const excludedMap = new Map<string, NonNullable<typeof completed[number]['excludedCandidates']>[number]>();
  for (const run of completed) {
    for (const ex of run.excludedCandidates ?? []) {
      if (!evaluatedIds.includes(ex.creatorId) && !excludedMap.has(ex.creatorId)) {
        excludedMap.set(ex.creatorId, ex);
      }
    }
  }
  for (const ineligibleId of getIneligibleCreatorIds(campaignId)) {
    if (!evaluatedIds.includes(ineligibleId) && !excludedMap.has(ineligibleId)) {
      excludedMap.set(ineligibleId, {
        creatorId: ineligibleId,
        exclusionType: 'INELIGIBLE',
        reasons: ['Kênh không đủ điều kiện chấm điểm AI (thiếu dữ liệu chỉ số hoặc chưa đạt tiêu chí chiến dịch).'],
        message: 'Kênh không đủ điều kiện chấm điểm AI (thiếu dữ liệu chỉ số hoặc chưa đạt tiêu chí chiến dịch).',
      });
    }
  }
  // Tự động hiển thị toàn bộ kênh đã có thỏa thuận, đã chạy gợi ý AI hợp lệ, hoặc được thêm thủ công từ Danh sách chọn lọc
  const channelIds = [...new Set([...savedIds, ...evaluatedIds, ...addedChannelIds])].filter(
    id => savedIds.has(id) || manualAddedIds.includes(id) || (evaluatedIds.includes(id) && !excludedMap.has(id))
  );
  const remainingShortlistCount = records.filter(
    item => !channelIds.includes(item.creatorId) && !excludedMap.has(item.creatorId)
  ).length;
  const excludedRemainingCount = records.filter(
    item => !channelIds.includes(item.creatorId) && excludedMap.has(item.creatorId)
  ).length;
  const channels = records.filter(item => channelIds.includes(item.creatorId));
  const excludedInSelection = records.filter(
    item => addedChannelIds.includes(item.creatorId) && !savedIds.has(item.creatorId) && excludedMap.has(item.creatorId)
  );
  const unevaluatedInSelection = records.filter(
    item => addedChannelIds.includes(item.creatorId) && !savedIds.has(item.creatorId) && !excludedMap.has(item.creatorId) && !evaluatedIds.includes(item.creatorId)
  );
  const readinessCacheRef = useRef<{ campaignId: string; map: Map<string, ContactReadiness['items'][number]> }>({
    campaignId,
    map: new Map(),
  });
  if (readinessCacheRef.current.campaignId !== campaignId) {
    readinessCacheRef.current = { campaignId, map: new Map() };
  }
  const selected = records.filter(item => ids.includes(item.creatorId) && channelIds.includes(item.creatorId));
  const stale = ids.some(id => channelIds.includes(id) && !records.some(item => item.creatorId === id));
  const selectionKey = JSON.stringify(selected.map(item => item.id).sort());
  const uncachedKey = JSON.stringify(
    selected.filter(item => !readinessCacheRef.current.map.has(item.creatorId)).map(item => item.id).sort()
  );
  const readinessQuery = useCallback(() => shortlistService.readiness(campaignId, JSON.parse(uncachedKey)), [campaignId, uncachedKey]);
  const contactRoutes = useAsyncResource(readinessQuery, canSelect && uncachedKey !== '[]' && resource.status === 'success');
  if (contactRoutes.status === 'success' && contactRoutes.data?.items) {
    for (const entry of contactRoutes.data.items) {
      readinessCacheRef.current.map.set(entry.creatorId, entry);
    }
  }
  const cachedItems = selected
    .map(item => readinessCacheRef.current.map.get(item.creatorId))
    .filter((entry): entry is ContactReadiness['items'][number] => Boolean(entry));
  const eligible: ContactReadiness | null =
    readiness?.ids === selectionKey
      ? readiness.data
      : cachedItems.length > 0
        ? {
          totalSelected: cachedItems.length,
          readyCount: cachedItems.filter(r => r.canProceed && r.contactChannel !== 'MANUAL_SOCIAL_LINK').length,
          manualCount: cachedItems.filter(r => r.contactChannel === 'MANUAL_SOCIAL_LINK').length,
          unavailableCount: cachedItems.filter(r => !r.canProceed && r.contactChannel !== 'EXISTING_INVITATION').length,
          alreadyContactedCount: cachedItems.filter(r => r.contactChannel === 'EXISTING_INVITATION').length,
          items: cachedItems,
        }
        : contactRoutes.status === 'success'
          ? contactRoutes.data
          : null;
  const terminal = ['COMPLETED', 'ARCHIVED', 'CLOSED'].includes(resource.data?.campaign.status ?? '');
  const uncovered = selected.filter(item => !ai.data?.items.some(result => result.creatorId === item.creatorId) && !ai.data?.evaluatedCreatorIds?.includes(item.creatorId));
  const evaluated = canViewAI && ai.status === 'success' && !!ai.data?.runId && selected.length > 0 && uncovered.length === 0;
  const visible = channels.filter(item => `${item.creatorName ?? ''} ${item.userName ?? ''}`.toLocaleLowerCase('vi-VN').includes(search.trim().toLocaleLowerCase('vi-VN')));
  const changeSelection = (next: string[]) => { setIds(next); setReadiness(null); setPrepared(null); };
  const evaluateSelection = (targetIds: string[] = ids) => {
    if (!targetIds.length || terminal) return;
    const sessionId = getAuthSessionId();
    navigate('/campaign-management?tab=recommendation', {
      state: {
        recommendationContext: { sessionId, campaignId, creatorIds: targetIds },
        recommendationRunIntent: { token: crypto.randomUUID(), sessionId, campaignId, creatorIds: targetIds },
      }
    });
  };

  const check = async () => {
    if (lock.current || stale || terminal) return;
    if (!selected.length) { message.info('Vui lòng chọn ít nhất 1 kênh để soạn lời mời.'); return; }
    if (!evaluated) { message.warning('Các kênh đang chọn cần được đánh giá AI trước khi soạn lời mời.'); return; }
    lock.current = true; setChecking(true); setQuick(false);
    try {
      const data = await shortlistService.readiness(campaignId, selected.map(item => item.id));
      if (!live.current) return;
      setReadiness({ ids: selectionKey, data });
      const itemIds = data.items.filter(item => item.canProceed || ['ALREADY_CONTACTED', 'MANUAL_CONTACT'].includes(item.readinessStatus)).map(item => item.shortlistItemId);
      if (!itemIds.length) { message.warning('Chưa có cách liên hệ khả dụng. Kiểm tra từng kênh bên dưới.'); return; }
      const result = await shortlistService.prepareOutreach(campaignId, itemIds, ai.data!.runId);
      if (!live.current) return;
      setPrepared(result);
      await resource.reload();
      const dealIds = [...new Set(result.items.map(item => item.dealId).filter((id): id is string => !!id))];
      if (dealIds.length) { setWorkspaceTab('invitations'); setGroup('all'); }
      if (dealIds.length === 1) { const deal = await dealService.detail(campaignId, dealIds[0]); if (live.current) setEdit(deal); }
    } catch (error) { if (live.current) message.error(getErrorMessage(error)); }
    finally { lock.current = false; if (live.current) setChecking(false); }
  };

  if (!uuid.test(campaignId)) return <Empty description="Chọn một chiến dịch để tiếp tục"><Button onClick={() => navigate('/campaigns')}>Danh sách chiến dịch</Button></Empty>;
  if (!canManage) return <Alert type="warning" title="Bạn chưa có quyền quản lý tiếp cận và thỏa thuận." />;
  return <div className="contact-workspace contact-brand-workspace" ref={ref}>
    <header className="contact-heading"><div className="contact-heading-copy"><h1>Lời mời & thỏa thuận</h1></div></header>
    {resource.data?.campaign && (
      <section className="contact-campaign-banner">
        <div className="contact-campaign-banner-main">
          <CampaignImage src={resource.data.campaign.imageUrl} className="contact-campaign-thumb" />
          <div>
            <span>CHIẾN DỊCH HIỆN TẠI</span>
            <h2>{resource.data.campaign.name}</h2>
          </div>
        </div>
        {campaignSelector(resource.data.campaign)}
        <div className="contact-campaign-budget" aria-label="Ngân sách chiến dịch" aria-live="polite">
          {budget.status === 'loading' ? <span>Đang tải ngân sách…</span>
            : budget.status === 'error' || availableToInvite == null
              ? <><span>{budget.status === 'error' ? budget.error : 'Chiến dịch chưa có ngân sách VND khả dụng.'}</span>
                {budget.status === 'error' && <Button size="small" onClick={() => void budget.reload()}>Thử lại</Button>}</>
              : <dl>
                <div><dt>Tổng ngân sách</dt><dd>{formatBudget(budget.data?.totalBudget)}</dd></div>
                <div><dt>Đã cam kết (gồm chờ ký)</dt><dd>{formatBudget(budget.data?.committedBudget)}</dd></div>
                <div><dt>Còn khả dụng để chốt</dt><dd>{formatBudget(Math.max(0, budget.data?.remainingBudget ?? 0))}</dd></div>
                <div><dt>Có thể gửi lời mời</dt><dd className="contact-budget-available">{formatBudget(Math.max(0, availableToInvite))}</dd></div>
              </dl>}
        </div>
      </section>
    )}
    {!resource.data?.campaign && campaignSelector()}
    {resource.status === 'loading' ? <Skeleton active /> : resource.status === 'error' ? <Alert type="error" title="Không tải được dữ liệu tiếp cận" description={resource.error} action={<Button onClick={() => void resource.reload()}>Thử lại</Button>} /> : <>
      {terminal && <Alert type="info" title="Chiến dịch đã kết thúc hoặc lưu trữ. Chỉ xem lại hồ sơ." />}
      {(() => {
        const discussionCount = deals.filter(deal => grouped(deal) === 'discussion').length;
        const waitingBrandConfirmCount = deals.filter(
          deal => !['CONFIRMED', 'ACTIVE', 'COMPLETED', 'DECLINED', 'CANCELLED'].includes(deal.status)
            && !deal.invitationExpirationReason && !!deal.proposal && deal.acceptedRevision === deal.proposal.revision
        ).length;
        const confirmedCount = deals.filter(deal => grouped(deal) === 'confirmed').length;
        return (
          <div className="contact-pipeline-grid" role="region" aria-label="Tiến trình tiếp cận và chốt hợp tác">
            <button type="button" className={'contact-pipe-step' + (workspaceTab === 'channels' ? ' is-active' : '')}
              onClick={() => setWorkspaceTab('channels')}>
              <span className="contact-pipe-num">1</span>
              <div className="contact-pipe-copy">
                <strong>Chọn kênh &amp; soạn lời mời</strong>
                <small>Tick kênh đã đánh giá AI để gửi đề xuất</small>
              </div>
              <span className="contact-pipe-count">{channels.length} kênh</span>
            </button>
            <button type="button" className={'contact-pipe-step' + (workspaceTab === 'invitations' && group === 'discussion' ? ' is-active' : '') + (waitingBrandConfirmCount > 0 ? ' is-attention' : '')}
              onClick={() => { setWorkspaceTab('invitations'); setGroup('discussion'); }}>
              <span className="contact-pipe-num">2</span>
              <div className="contact-pipe-copy">
                <strong>Trao đổi &amp; thương lượng</strong>
                <small>{waitingBrandConfirmCount > 0 ? `${waitingBrandConfirmCount} lời mời chờ bạn xác nhận` : 'Theo dõi phản hồi & đề xuất thay đổi'}</small>
              </div>
              <span className="contact-pipe-count">{discussionCount}</span>
            </button>
            <button type="button" className={'contact-pipe-step' + (workspaceTab === 'invitations' && group === 'confirmed' ? ' is-active' : '')}
              onClick={() => { setWorkspaceTab('invitations'); setGroup('confirmed'); }}>
              <span className="contact-pipe-num">3</span>
              <div className="contact-pipe-copy">
                <strong>Chốt thỏa thuận</strong>
                <small>Xác nhận điều khoản để bắt đầu hợp tác</small>
              </div>
              <span className="contact-pipe-count">{confirmedCount}</span>
            </button>
          </div>
        );
      })()}
      <div className="contact-workspace-card">
        <div className="contact-workspace-body">
          {workspaceTab === 'channels' && <>
            {excludedInSelection.length > 0 && (
              <Alert
                type="warning"
                showIcon
                title={`Đã bỏ qua ${excludedInSelection.length} kênh không đủ điều kiện chấm điểm AI`}
                description={excludedInSelection.map(c => `${c.creatorName || c.userName || 'Kênh'} · ${outreachExclusionMessage(excludedMap.get(c.creatorId))}`).join(' ')}
              />
            )}
            {unevaluatedInSelection.length > 0 && (
              <Alert
                type="info"
                showIcon
                title={`${unevaluatedInSelection.length} kênh chưa chạy gợi ý AI`}
                description="Chỉ những kênh đã được đánh giá AI mới có thể tick chọn để gửi lời mời hợp tác. Bấm Chạy gợi ý AI để chấm điểm cho các kênh này."
                action={
                  <Button
                    type="primary"
                    icon={<ThunderboltOutlined />}
                    disabled={terminal || !permissions.includes('RUN_RECOMMENDATION')}
                    onClick={() => evaluateSelection(unevaluatedInSelection.map(u => u.creatorId))}
                  >
                    Chạy gợi ý AI
                  </Button>
                }
              />
            )}
            {ai.status === 'error' && ids.length > 0 && <Alert type="warning" title="Chưa kiểm tra được kết quả đánh giá" action={<Button onClick={() => void ai.reload()}>Thử lại</Button>} />}
            {canViewAI && ai.status === 'success' && uncovered.length > 0 && <Alert type="info" title={`${uncovered.length} kênh chưa được đánh giá AI trong lượt này`} description="Cần chạy đánh giá AI cho các kênh này trước khi soạn lời mời." action={<Button type="primary" icon={<ThunderboltOutlined />} disabled={terminal || !permissions.includes('RUN_RECOMMENDATION')} onClick={() => evaluateSelection(uncovered.map(u => u.creatorId))}>Chạy gợi ý AI</Button>} />}
            <section className="contact-panel"><div className="contact-section-heading"><h2>Kênh tiếp cận · {channels.length}</h2><div className="contact-channel-tools">{!!channels.length && <Input allowClear aria-label="Tìm kênh tiếp cận" placeholder="Tìm kênh tiếp cận" value={search} onChange={event => setSearch(event.target.value)} />}{(remainingShortlistCount > 0 || excludedRemainingCount > 0) && <Button disabled={!canSelect || busy || checking || terminal} onClick={() => { if (remainingShortlistCount === 0 && excludedRemainingCount > 0) { message.warning(`Hiện còn ${excludedRemainingCount} kênh trong Danh sách chọn lọc nhưng đang thuộc nhóm Chưa phù hợp (thiếu dữ liệu hoặc chưa đạt tiêu chí AI), nên chưa thể thêm để mời hợp tác.`); return; } setQuick(value => !value); }}>Thêm kênh</Button>}</div></div>
              {quick && excludedRemainingCount > 0 && (
                <Alert
                  type="info"
                  showIcon
                  title={`Có ${excludedRemainingCount} kênh thuộc nhóm Chưa phù hợp không hiển thị ở đây`}
                  description="Chỉ các kênh đã đạt đánh giá AI hoặc kênh mới chưa chạy AI mới có thể thêm vào danh sách tiếp cận."
                />
              )}
              <ShortlistQuickPicker inline addOnly title="Thêm kênh từ Danh sách chọn lọc" emptyDescription="Tất cả kênh hợp lệ trong Danh sách chọn lọc đã có trong danh sách tiếp cận." excludedIds={[...channelIds, ...excludedMap.keys()]} maxSelection={Math.max(0, 100 - ids.length)} confirmLabel="Thêm kênh" open={quick} campaignId={campaignId} selectedIds={[]} onClose={() => setQuick(false)} onApply={next => { const nextIds = next.filter(id => !channelIds.includes(id)); const nextEvaluated = nextIds.filter(id => evaluatedIds.includes(id) && !excludedMap.has(id)); const nextUnevaluatedCount = nextIds.length - nextEvaluated.length; setManualAddedIds(previous => [...new Set([...previous, ...nextIds])]); setChannelIds(previous => [...new Set([...previous, ...nextIds])]); if (nextEvaluated.length) changeSelection([...new Set([...ids, ...nextEvaluated])]); if (nextUnevaluatedCount > 0) { message.info(`Đã thêm ${nextIds.length} kênh. Có ${nextUnevaluatedCount} kênh chưa chạy gợi ý AI — hãy bấm "Chạy gợi ý AI" trước khi gửi lời mời.`); } else if (nextEvaluated.length > 0) { message.success(`Đã thêm và chọn sẵn ${nextEvaluated.length} kênh để soạn lời mời.`); } setQuick(false); }} />
              {stale && <Alert type="warning" title="Có kênh không còn trong Danh sách chọn lọc. Chọn lại trước khi tiếp tục." />}
              {!channels.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Thêm kênh đã đánh giá AI để bắt đầu tiếp cận." /> : <>
                {(() => {
                  const selectableChannels = channels.filter(
                    item => (canViewAI && (ai.data?.items.some(row => row.creatorId === item.creatorId) || !!ai.data?.evaluatedCreatorIds?.includes(item.creatorId) || evaluatedIds.includes(item.creatorId)))
                  );
                  return (
                    <div className="contact-selection-toolbar">
                      <Checkbox
                        checked={selectableChannels.length > 0 && selectableChannels.every(item => ids.includes(item.creatorId))}
                        indeterminate={selected.length > 0 && selected.length < selectableChannels.length}
                        disabled={busy || terminal || selectableChannels.length === 0}
                        onChange={event => changeSelection(event.target.checked ? selectableChannels.map(item => item.creatorId) : [])}
                      >
                        Chọn tất cả
                      </Checkbox>
                      <span>Đã chọn {selected.length} kênh</span>
                    </div>
                  );
                })()}
                <div className="contact-channel-list">{visible.map(item => {
                  const result = canViewAI ? ai.data?.items.find(row => row.creatorId === item.creatorId) : null;
                  const isEvaluatedItem = !!result || !!ai.data?.evaluatedCreatorIds?.includes(item.creatorId) || (canViewAI && evaluatedIds.includes(item.creatorId));
                  const ready = eligible?.items.find(row => row.creatorId === item.creatorId);
                  const isChecked = ids.includes(item.creatorId);
                  const rankPillText = result
                    ? `${result.group === 'main' ? 'Đề xuất' : 'Tham khảo'} #${result.position}${result.score != null ? ` · ${result.score.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}` : ''}`
                    : canViewAI && ai.status === 'loading'
                      ? 'Đang tải...'
                      : isEvaluatedItem
                        ? 'Đã đánh giá'
                        : 'Chưa đánh giá';
                  return (
                    <article className={`contact-channel${isChecked ? ' is-selected' : ''}`} key={item.id}>
                      <Checkbox aria-label={`Chọn ${item.creatorName || item.userName || 'kênh'}`} checked={isChecked} disabled={busy || terminal || !isEvaluatedItem} onChange={event => changeSelection(event.target.checked ? [...new Set([...ids, item.creatorId])] : ids.filter(id => id !== item.creatorId))} />
                      <CreatorAvatar size={40} src={item.avatarUrl || undefined} name={item.creatorName || undefined} />
                      <div className="contact-channel-copy">
                        <div className="contact-channel-top">
                          <div className="contact-channel-ident">
                            <strong>{item.creatorName || item.userName || 'Kênh chưa có tên'}</strong>
                            <small>{[item.userName ? '@' + item.userName.replace(/^@+/, '') : null, item.platform].filter(Boolean).join(' · ')}</small>
                          </div>
                          <span className={`contact-channel-rank-pill${result?.group === 'main' ? ' is-main' : ''}`}>
                            {rankPillText}
                          </span>
                        </div>
                        {!isEvaluatedItem && canViewAI && ai.status === 'success' && !terminal && permissions.includes('RUN_RECOMMENDATION') && (
                          <div><Button size="small" icon={<ThunderboltOutlined />} onClick={() => evaluateSelection([item.creatorId])}>Chạy gợi ý AI</Button></div>
                        )}
                        {ready && (
                          <div className="contact-route">
                            <Tag>{ready.contactChannel === 'IN_APP_PORTAL' ? 'Hệ thống & email' : ready.contactChannel === 'SYSTEM_EMAIL_OUTBOX' ? 'Email liên hệ' : ready.contactChannel === 'MANUAL_SOCIAL_LINK' ? 'Chia sẻ thủ công' : ready.contactChannel === 'EXISTING_INVITATION' ? 'Đã từng liên hệ' : 'Chưa thể liên hệ'}</Tag>
                            <small>{ready.contactChannel === 'IN_APP_PORTAL' ? 'Nhà sáng tạo nhận thông báo trong tài khoản và email khi bạn gửi.' : ready.contactChannel === 'SYSTEM_EMAIL_OUTBOX' ? 'Hệ thống gửi email chứa liên kết xem lời mời.' : ready.contactChannel === 'MANUAL_SOCIAL_LINK' ? 'Bạn lấy liên kết lời mời và tự chia sẻ qua trang cá nhân.' : readinessReason(ready.readinessStatus)}</small>
                          </div>
                        )}
                        {!ready && isChecked && <small>{contactRoutes.status === 'loading' ? 'Đang kiểm tra cách liên hệ…' : contactRoutes.status === 'error' ? 'Chưa kiểm tra được cách liên hệ' : 'Cách gửi sẽ được kiểm tra khi soạn lời mời.'}</small>}
                        {ready?.contactChannel === 'MANUAL_SOCIAL_LINK' && /^https?:\/\//i.test(ready.contactTarget ?? '') && <a href={ready.contactTarget!} target="_blank" rel="noopener noreferrer">Mở trang cá nhân để liên hệ</a>}
                      </div>
                    </article>
                  );
                })}</div>
                {!visible.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có kênh khớp tìm kiếm" />}
              </>}
              {prepared && <div className="contact-batch-results">{prepared.items.map(item => <p key={item.shortlistItemId}><strong>{item.creatorName || 'Kênh'}</strong> · {outreachLabel(item.contactStatus)}</p>)}</div>}
            </section>
          </>}
          {workspaceTab === 'invitations' && <section className="contact-panel"><div className="contact-section-heading"><h2>Lời mời & thỏa thuận · {deals.length}</h2><div className="contact-channel-tools"><Select aria-label="Lọc trạng thái lời mời" value={group} onChange={setGroup} options={[['all', 'Tất cả'], ['draft', 'Bản nháp'], ['discussion', 'Đang trao đổi'], ['confirmed', 'Đã xác nhận'], ['closed', 'Đã dừng / Từ chối / Hết hạn']].map(([value, label]) => ({ value, label: `${label} · ${value === 'all' ? deals.length : deals.filter(deal => grouped(deal) === value).length}` }))} /><Button icon={<ReloadOutlined />} disabled={busy} onClick={refresh}>Cập nhật</Button></div></div>
            {prepared && <div className="contact-batch-results">{prepared.items.map(item => <p key={item.shortlistItemId}><strong>{item.creatorName || 'Kênh'}</strong> · {outreachLabel(item.contactStatus)}</p>)}</div>}
            {!visibleDeals.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có lời mời trong nhóm này" /> : <div className="contact-deal-list">{visibleDeals.map(deal => <InvitationListItem key={deal.id} deal={deal} name={deal.channels.map(channel => records.find(item => item.creatorId === channel.creatorId)?.creatorName || channel.username || channel.platform).join(' · ')} readOnly={terminal} onOpen={() => setEdit(deal)} onOpenContract={(id, readOnly) => setContract({ id, readOnly })} />)}</div>}
          </section>}
        </div>
      </div>
    </>}
    <footer className={workspaceTab === 'channels' && selected.length > 0 ? 'contact-bottom-bar is-floating' : 'contact-bottom-bar'} aria-label="Thao tác tiếp cận">
      <strong>{workspaceTab === 'channels' ? selected.length ? `Đã chọn ${selected.length} kênh` : 'Chưa chọn kênh' : `${deals.length} lời mời & thỏa thuận`}</strong>
      <div className="contact-bottom-buttons">
        <Button icon={<ArrowLeftOutlined />} disabled={busy} onClick={() => { rememberCampaign(campaignId); navigate('/campaign-management?tab=recommendation', { state: { recommendationContext: { sessionId: getAuthSessionId(), campaignId, creatorIds: [] }, recommendationViewRunId: ai.data?.runId } }); }}>Kết quả AI</Button>
        {workspaceTab === 'channels' && <Button type="primary" loading={checking} disabled={resource.status !== 'success' || busy || terminal || stale || (selected.length > 0 && !evaluated)} onClick={() => void check()}>Soạn lời mời{selected.length ? ` · ${selected.length} kênh` : ''}</Button>}
      </div>
    </footer>
    {contract ? <EContractPanel key={contract.id} id={contract.id} brand readOnly={contract.readOnly}
      onClose={() => { setContract(undefined); refresh(); }}
      onChange={refresh}
      onProfile={() => navigate('/profile')}
      onDelivery={() => navigate('/collaboration/detail', { state: { collaborationId: contract.id } })} />
      : <Modal title={<span className="contact-compose-title"><span aria-hidden><MailOutlined /></span>{edit?.lastSentProposal ? 'Chi tiết đề xuất hợp tác' : 'Soạn lời mời hợp tác'}</span>}
          className="contact-compose-modal" centered width={1080}
          classNames={{ container: 'contact-compose-shell', header: 'contact-compose-header', body: 'contact-compose-body' }} open={!!edit} onCancel={() => proposalClose.close(() => setEdit(null))} footer={null} destroyOnHidden maskClosable={false}>
        <ProposalGuard.Provider value={proposalClose.pending}>{edit && <DealProposalDrawer remainingBudget={budget.data?.remainingBudget} onResolved={() => { setEdit(null); refresh(); }} key={edit.id} campaignId={campaignId} dealId={edit.id} readOnly={terminal}
          availableToInvite={availableToInvite} budgetLoading={budget.status === 'loading'} budgetExpiredRevision={budgetExpiredRevision}
          onBudgetRefresh={() => void budget.reload()}
          contactChannel={eligible?.items.find(item => edit.channels.some(channel => channel.creatorId === item.creatorId))?.contactChannel ?? undefined}
          onSent={async (manualId, feedback) => {
            if (!live.current) return;
            setEdit(null);
            setGroup('discussion');
            setWorkspaceTab('invitations');
            refresh();
            if (!manualId) { message.success(feedback || 'Đã gửi lời mời hợp tác thành công!'); return; }
            try {
              const { link } = await dealService.manualLink(manualId);
              if (live.current) modal.info({
                title: 'Chia sẻ lời mời hợp tác', okText: 'Đóng',
                content: <>
                  <Input.TextArea readOnly autoSize aria-label="Liên kết lời mời" value={link} onFocus={event => event.target.select()} />
                  <Button style={{ marginTop: 16 }} onClick={async () => {
                    try { await navigator.clipboard.writeText(link); message.success('Đã sao chép liên kết.'); }
                    catch { message.warning('Hãy chọn và sao chép liên kết trong ô phía trên.'); }
                  }}>Sao chép liên kết</Button>
                </>,
              });
            } catch {
              if (live.current) message.warning('Đã tạo lời mời. Hãy mở lại thỏa thuận để lấy liên kết chia sẻ.');
            }
          }}
          onSaved={() => { refresh(); setWorkspaceTab('invitations'); }} />}</ProposalGuard.Provider>
      </Modal>}
  </div >;
}
