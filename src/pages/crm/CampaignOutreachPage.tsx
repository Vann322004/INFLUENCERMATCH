import { useLanguage } from '../../contexts/languageHooks';
import { wf, workflowLocale, workflowMoney } from '../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import { ProposalGuard, useProposalClose } from './proposalEditing';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, App, Button, Checkbox, Empty, Input, Modal, Pagination, Radio, Select, Skeleton, Tag } from 'antd';
import { ArrowLeftOutlined, FacebookFilled, InstagramOutlined, SearchOutlined, TikTokFilled, MailOutlined, RobotOutlined, ReloadOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { useCopilotContext, useRegisterCopilotContext } from '../../features/copilot';
import CampaignImage from '../../components/common/CampaignImage';
import { useWorkflowResource } from '../../hooks/useWorkflowResource';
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
import { getErrorMessage } from '../../i18n/workflowErrors';
import { readinessReason, outreachLabel } from '../creator/components/shortlistDisplay';
import CreatorAvatar from '../creator/components/discovery/CreatorAvatar';
import ShortlistQuickPicker from '../../components/campaign/ShortlistQuickPicker';
import EContractPanel from '../collaboration/EContractPanel';
import DealProposalDrawer from './DealProposalDrawer';
import CampaignSelect from '../../components/common/CampaignSelect';
import { buildCampaignSelectOptions } from '../../utils/campaignSelect';
import InvitationListItem from './InvitationListItem';
import { outreachExclusionMessage } from './cooperationDisplay';
import './CampaignOutreachPage.css';

const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const formatBudget = (value?: number | null) => value == null ? '—' : `${workflowMoney(value)}`;

export default function CampaignOutreachPage() {
  useTranslation('outreach');
  const location = useLocation();
  const navigate = useNavigate();
  const sessionId = useSyncExternalStore(subscribeAuthSession, getAuthSessionId);
  const context = location.state?.contactContext?.sessionId === sessionId ? location.state.contactContext : null;
  const legacyId = new URLSearchParams(location.search).get('campaignId');
  const campaignId = context?.campaignId || legacyId || location.state?.campaignId || activeCampaignId();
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
  const campaigns = useWorkflowResource(campaignQuery, permissions.includes('MANAGE_OWN_RELATIONSHIP') && permissions.includes('VIEW_OWN_RECOMMENDATION'), wf('couldNotLoadCampaignsTryAgain'));
  useEffect(() => {
    if (!legacyId) return;
    rememberCampaign(legacyId);
    const params = new URLSearchParams(location.search); params.delete('campaignId');
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true, state: { ...location.state, campaignId: legacyId } });
  }, [legacyId, location.pathname, location.search, location.state, navigate]);
  const selector = (current?: { id: string; name: string; imageUrl?: string | null; status?: string | null; platforms?: readonly string[] | null }) => {
    const baseList = campaigns.data ?? [];
    const mergedList = current && !baseList.some(item => item.id === current.id)
      ? [current, ...baseList]
      : baseList;
    const options = buildCampaignSelectOptions(mergedList);
    return (
      <div className="contact-campaign-selector">
        <label htmlFor="outreach-campaign">{wf('campaign')}</label>
        <CampaignSelect
          id="outreach-campaign"
          placeholder={wf('selectACampaignWithAIResults')}
          loading={campaigns.status === 'loading'}
          value={options.some(item => item.value === campaignId) ? campaignId : undefined}
          options={options}
          onChange={id => { rememberCampaign(id); navigate(location.pathname, { replace: true, state: { campaignId: id } }); }}
        />
        {campaigns.status === 'error' && <Alert type="error" title={wf('couldNotLoadCampaigns')} description={campaigns.error} action={<Button onClick={() => void campaigns.reload()}>{wf('retry')}</Button>} />}
        {campaigns.status === 'success' && !options.length && <p>{wf('noActiveCampaignsHaveCompletedAIScoring')}</p>}
      </div>
    );
  };
  if (!uuid.test(campaignId)) return <div className="contact-workspace contact-brand-workspace"><header className="contact-heading"><h1>{wf('invitationsDeals')}</h1></header>{selector()}<Empty description={wf('selectACampaignToViewSavedChannels')} /></div>;
  return <OutreachWorkspace key={sessionId + ':' + campaignId} campaignId={campaignId} campaignSelector={selector}
    initialIds={Array.isArray(context?.creatorIds) && context.creatorIds.length <= 100 && context.creatorIds.every((id: unknown) => typeof id === 'string' && uuid.test(id)) ? context.creatorIds : []}
    assessment={context?.assessment} />;
}

function OutreachWorkspace({ campaignId, initialIds, assessment, campaignSelector }: { campaignId: string; initialIds: string[]; assessment?: ContactAssessment; campaignSelector: (current?: { id: string; name: string; imageUrl?: string | null; status?: string | null; platforms?: readonly string[] | null }) => import('react').ReactNode }) {
  useTranslation('outreach');
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const permissions = getStoredUser()?.permissions ?? [];
  const canManage = permissions.includes('MANAGE_OWN_RELATIONSHIP');
  const canSelect = permissions.includes('MANAGE_OWN_SHORTLIST');
  const canViewAI = permissions.includes('VIEW_OWN_RECOMMENDATION');
  const [selectedId, setSelectedId] = useState<string | null>(initialIds.length === 1 ? initialIds[0] : null);
  const ids = useMemo(() => selectedId ? [selectedId] : [], [selectedId]);
  const [platform, setPlatform] = useState('');
  const [tier, setTier] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [addedChannelIds, setChannelIds] = useState<string[]>(initialIds);
  const [manualAddedIds, setManualAddedIds] = useState<string[]>([]);
  const [quick, setQuick] = useState(false);
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('all');
  const [workspaceTab, setWorkspaceTab] = useState('channels');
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
  const [contract, setContract] = useState<{ id: string; readOnly: boolean; inspectOnly?: boolean }>();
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
  const resource = useWorkflowResource(load, uuid.test(campaignId) && canManage, wf('couldNotLoadCampaignChannelsAndInvitations'));
  const loadBudget = useMemo(
    () => createBrandQuery(
      `outreach:budget:${campaignId}`,
      () => dealService.budget(campaignId),
      { ttl: 120_000, tags: ['brand-deals', 'brand-campaigns'] },
    ),
    [campaignId],
  );
  const budget = useWorkflowResource(loadBudget, canManage, wf('couldNotCheckTheAvailableBudgetRefresh'));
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
  const { language } = useLanguage();
  const en = language === 'en';
  const focusDeal = contract ? resource.data?.deals.find(d => d.collaborationId === contract.id) : editedOffer;
  const channel = focusDeal?.channels.map(c => c.platform + ' · @' + (c.username ?? '').replace(/^@/, '')).join(', ');
  const copilot = useCopilotContext();
  const [analysisIds, setAnalysisIds] = useState<string[]>([]);
  const canAnalyze = (deal: Deal) => canManage && !!deal.lastSentProposal && !deal.invitationExpirationReason &&
    (['CONTACTED', 'NEGOTIATING'].includes(deal.status) ||
      (deal.status === 'CONFIRMED' && permissions.includes('MANAGE_OWN_COLLABORATION') &&
        !['COMPLETED', 'CANCELLED', 'TERMINATED'].includes(deal.collaborationStatus ?? '')));
  const grouped = (deal: Deal) => ['CONFIRMED', 'ACTIVE', 'COMPLETED'].includes(deal.status) ? 'confirmed'
    : deal.invitationExpirationReason || ['DECLINED', 'CANCELLED'].includes(deal.status) ? 'closed'
      : deal.proposal ? 'discussion' : 'draft';
  const analysisGroup = (resource.data?.deals ?? []).filter(deal => (grouped(deal) === 'confirmed') === (group === 'confirmed') && canAnalyze(deal) && analysisIds.includes(deal.id));
  const selectedDealIds = !edit && !contract && workspaceTab === 'invitations'
    ? analysisGroup.map(deal => deal.id).sort() : [];
  const selectedLabel = selectedDealIds.length
    ? (en ? 'Selected deals' : 'Lời mời đã chọn') + ' · ' + selectedDealIds.length : '';
  const questions = contract
    ? ['Điều gì đang cản trở việc bàn giao?', 'Hợp đồng đang chờ ai ký?', 'Tôi cần làm gì tiếp theo?']
    : focusDeal?.lastSentProposal
      ? ['Đề xuất mới có lợi hơn không?', 'Những thay đổi nào đáng cân nhắc nhất?', 'Chi phí trên mỗi KPI thay đổi thế nào?', 'So sánh với bảng giá Creator']
      : edit ? ['Ngân sách tối đa để gửi lời mời là bao nhiêu?', 'Nếu gửi lời mời 8 triệu thì còn bao nhiêu?', 'Tôi cần làm gì tiếp theo?']
      : selectedDealIds.length
        ? ['Nếu chốt tất cả thì ngân sách còn bao nhiêu?', 'Nếu ký với nhóm đã chọn thì ảnh hưởng đến ai?', 'Có phương án nào cho nhóm đã chọn?']
        : ['Hôm nay tôi cần ưu tiên việc gì?', 'Chiến dịch đang có rủi ro nào?', 'Tôi có thể chốt những Creator nào trong ngân sách?'];
  const english = contract
    ? ['Who needs to sign next?', 'Why is delivery unavailable?', 'What should I do next?']
    : focusDeal?.lastSentProposal
      ? ['Is this offer better?', 'Which are the most important changes?', 'How has cost per KPI changed?', 'Compare with the creator rate card']
      : edit ? ['What is the available budget to invite?', 'Can I invite for 8 million?', 'What should I do next?']
      : selectedDealIds.length
        ? ['What remains if I confirm all selected deals?', 'Which invitations would be affected if I sign with these creators?', 'Compare combinations of selected deals']
        : ['What should I prioritize today?', 'What are the campaign risks?', 'Which creators can I afford?'];
  useRegisterCopilotContext({
    domain: 'COMMERCIAL', workflow: 'WF-02', pageKey: '/crm', campaignId,
    entityType: contract ? 'COLLABORATION' : edit ? 'DEAL' : 'CAMPAIGN',
    entityId: contract?.id ?? edit?.id ?? campaignId,
    selectedDealIds,
    contextTitle: [resource.data?.campaign.name, channel, selectedLabel].filter(Boolean).join(' · '),
    label: en ? 'Outreach & negotiation' : 'Tiếp cận & thỏa thuận',
    welcome: en ? 'Ask about this campaign, published offers or next steps.' : 'Bạn muốn kiểm tra ngân sách, đề xuất đã gửi hay bước tiếp theo?',
    suggestedQuestions: en ? english : questions,
    limitations: [en ? 'Read only. Unsent edits are excluded.' : 'Chỉ đọc dữ liệu. Các chỉnh sửa chưa gửi không được tính.'],
  });
  useEffect(() => {
    function inspect(event: Event) {
      const q = (event as CustomEvent<URLSearchParams>).detail;
      if (q.get('campaignId') !== campaignId) return;
      const view = q.get('view');
      if (contract) return;
      if (edit) {
        if (q.get('dealId') !== edit.id) return;
        if (view === 'contract' && focusDeal?.collaborationId && focusDeal.status === 'CONFIRMED' &&
            focusDeal.econtractInvitation && focusDeal.contractStatus !== 'DECLINED') {
          const id = focusDeal.collaborationId;
          proposalClose.close(() => {
            setEdit(null);
            setContract({ id, readOnly: true, inspectOnly: true });
          });
        }
        if (view === 'history') window.dispatchEvent(new Event('crm:show-history'));
        if (view === 'deal') document.querySelector('.contact-compose-body')?.scrollTo({ top: 0 });
        return;
      }
      if (view === 'channels' && canSelect) setWorkspaceTab('channels');
      else if (view === 'invitations') { setGroup('all'); setWorkspaceTab('invitations'); }
      else document.querySelector('.contact-campaign-budget')?.scrollIntoView({ block: 'nearest' });
    }
    window.addEventListener('crm:inspect', inspect);
    return () => window.removeEventListener('crm:inspect', inspect);
  }, [campaignId, canSelect, contract, edit, focusDeal, proposalClose]);
  const budgetExpiredRevision = editedOffer?.invitationExpirationReason === 'BUDGET_EXCEEDED'
    ? editedOffer.proposal?.revision : undefined;
  useEffect(() => {
    if (resource.data?.campaign.id === campaignId) rememberCampaign(campaignId);
  }, [resource.data?.campaign.id, campaignId]);
  const loadAssessment = useCallback(async (): Promise<ContactAssessment | null> => {
    const runs = resource.data?.runs ?? [];
    const requested = ids;
    const preferred = assessment?.runId ? completedRuns(runs, campaignId).find(item => item.id === assessment.runId)
      : undefined;
    const run = (preferred && (!requested.length || coveringRun([preferred], campaignId, requested)))
      ? preferred : coveringRun(runs, campaignId, requested) ?? completedRuns(runs, campaignId)[0];
    if (!run || !Array.isArray(run.scoringSnapshot)) return null;
    const rows = run.scoringSnapshot;
    const reference = rows.filter(item => item.isProvisional === true || ['LIMITED_HISTORY', 'LIMITED_STABILITY'].includes(item.recommendationTier ?? ''));
    return { runId: run.id, evaluatedCreatorIds: run.runMetadata?.evaluatedCreatorIds, items: assessmentItems(rows.filter(item => !reference.includes(item)), reference) };
  }, [assessment, campaignId, ids, resource.data?.runs]);
  const ai = useWorkflowResource(loadAssessment, canViewAI && resource.status === 'success' && uuid.test(campaignId));
  const records = resource.data?.records ?? [];
  const deals = resource.data?.deals ?? [];
  const confirmed = group === 'confirmed';
  const stepDeals = deals.filter(deal => (grouped(deal) === 'confirmed') === confirmed);
  const visibleDeals = stepDeals.filter(deal => group === 'all' || grouped(deal) === group);
  const [recentConfirmation, setRecentConfirmation] = useState<string>();
  const reveal = workspaceTab === 'invitations' && confirmed && resource.status === 'success'
    && visibleDeals.some(deal => deal.id === recentConfirmation) ? recentConfirmation : undefined;
  useEffect(() => {
    if (!reveal) return;
    const row = document.getElementById('crm-deal-' + reveal);
    if (!row) return;
    row.classList.add('is-just-confirmed');
    const frame = requestAnimationFrame(() => row.scrollIntoView({ block: 'center', behavior: 'auto' }));
    const timer = window.setTimeout(() => {
      row.classList.remove('is-just-confirmed');
      setRecentConfirmation(undefined);
    }, 3000);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      row.classList.remove('is-just-confirmed');
    };
  }, [reveal]);
  const avatars = new Map(records.map(item => [item.creatorId, item.avatarUrl]));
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
        reasons: [wf('insufficientMetricsOrCampaignCriteriaNotMet')],
        message: wf('insufficientMetricsOrCampaignCriteriaNotMet'),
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
  const terminal = ['COMPLETED', 'ARCHIVED', 'CLOSED'].includes(resource.data?.campaign.status ?? '');
  const chosen = !terminal && canSelect && canViewAI && evaluatedIds.includes(selectedId ?? '')
    ? channels.find(item => item.creatorId === selectedId) : undefined;
  const selected = chosen ? [chosen] : [];
  const stale = ids.some(id => channelIds.includes(id) && !records.some(item => item.creatorId === id));
  const selectionKey = JSON.stringify(selected.map(item => item.id).sort());
  const uncachedKey = JSON.stringify(
    selected.filter(item => !readinessCacheRef.current.map.has(item.creatorId)).map(item => item.id).sort()
  );
  const readinessQuery = useCallback(() => shortlistService.readiness(campaignId, JSON.parse(uncachedKey)), [campaignId, uncachedKey]);
  const contactRoutes = useWorkflowResource(readinessQuery, canSelect && uncachedKey !== '[]' && resource.status === 'success');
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
  const uncovered = selected.filter(item => !ai.data?.items.some(result => result.creatorId === item.creatorId) && !ai.data?.evaluatedCreatorIds?.includes(item.creatorId));
  const evaluated = canViewAI && ai.status === 'success' && !!ai.data?.runId && selected.length > 0 && uncovered.length === 0;
  const ranks = new Map<string, ContactAssessment['items'][number]>();
  if (canViewAI) {
    for (const run of completed) {
      const rows = run.scoringSnapshot ?? [];
      const reference = rows.filter(row => row.isProvisional || ['LIMITED_HISTORY', 'LIMITED_STABILITY'].includes(row.recommendationTier ?? ''));
      for (const row of assessmentItems(rows.filter(item => !reference.includes(item)), reference)) {
        if (!ranks.has(row.creatorId)) ranks.set(row.creatorId, row);
      }
    }
    for (const row of ai.data?.items ?? []) ranks.set(row.creatorId, row);
  }
  const fold = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
  const query = fold(search.trim().replace(/^@/, ''));
  const filtered = channels.filter(item => {
    const group = ranks.get(item.creatorId)?.group;
    const scored = canViewAI && evaluatedIds.includes(item.creatorId);
    return (!platform || item.platform === platform)
      && (!tier || (tier === 'none' ? !scored : scored && (tier === 'main' ? group === 'main' : !!group && group !== 'main')))
      && fold([item.creatorName, item.userName].join(' ')).includes(query);
  });
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const changeSelection = (next: string | null) => { setSelectedId(next); setReadiness(null); setPrepared(null); };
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
    if (!chosen) { message.info(wf('selectAtLeastOneChannelToCreate')); return; }
    if (!evaluated) { message.warning(wf('runAIScoringForSelectedChannelsFirst')); return; }
    lock.current = true; setChecking(true); setQuick(false);
    try {
      const data = await shortlistService.readiness(campaignId, [chosen.id]);
      if (!live.current) return;
      setReadiness({ ids: selectionKey, data });
      const itemIds = data.items.filter(item => item.canProceed || ['ALREADY_CONTACTED', 'MANUAL_CONTACT'].includes(item.readinessStatus)).map(item => item.shortlistItemId);
      if (!itemIds.length) { message.warning(wf('noContactMethodAvailableCheckEachChannel')); return; }
      const result = await shortlistService.prepareOutreach(campaignId, [chosen.id], ai.data!.runId);
      if (!live.current) return;
      setPrepared(result);
      await resource.reload();
      const dealIds = [...new Set(result.items.map(item => item.dealId).filter((id): id is string => !!id))];
      if (dealIds.length) { setSelectedId(null); setWorkspaceTab('invitations'); setGroup('all'); }
      if (dealIds.length === 1) { const deal = await dealService.detail(campaignId, dealIds[0]); if (live.current) setEdit(deal); }
    } catch (error) { if (live.current) message.error(getErrorMessage(error)); }
    finally { lock.current = false; if (live.current) setChecking(false); }
  };

  if (!uuid.test(campaignId)) return <Empty description={wf('selectACampaignToContinue')}><Button onClick={() => navigate('/campaigns')}>{wf('campaignList')}</Button></Empty>;
  if (!canManage) return <Alert type="warning" title={wf('youDoNotHavePermissionToManage')} />;
  return <div className="contact-workspace contact-brand-workspace" ref={ref}>
    <header className="contact-heading"><div className="contact-heading-copy"><h1>{wf('invitationsDeals')}</h1></div></header>
    {resource.data?.campaign && (
      <section className="contact-campaign-banner">
        <div className="contact-campaign-banner-main">
          <CampaignImage src={resource.data.campaign.imageUrl} className="contact-campaign-thumb" />
          <div>
            <span>{wf('currentCAMPAIGN')}</span>
            <h2>{resource.data.campaign.name}</h2>
          </div>
        </div>
        {campaignSelector(resource.data.campaign)}
        <div className="contact-campaign-budget" aria-label={wf('campaignBudget')} aria-live="polite">
          {budget.status === 'loading' ? <span>{wf('loadingBudget')}</span>
            : budget.status === 'error' || availableToInvite == null
              ? <><span>{budget.status === 'error' ? budget.error : wf('noVNDBudgetAvailableForThisCampaign')}</span>
                {budget.status === 'error' && <Button size="small" onClick={() => void budget.reload()}>{wf('retry')}</Button>}</>
              : <dl>
                <div><dt>{wf('totalBudget')}</dt><dd>{formatBudget(budget.data?.totalBudget)}</dd></div>
                <div><dt>{wf('committedIncludingPendingSignatures')}</dt><dd>{formatBudget(budget.data?.committedBudget)}</dd></div>
                <div><dt>{wf('availableToConfirm')}</dt><dd>{formatBudget(Math.max(0, budget.data?.remainingBudget ?? 0))}</dd></div>
                <div><dt>{wf('availableForInvitations')}</dt><dd className="contact-budget-available">{formatBudget(Math.max(0, availableToInvite))}</dd></div>
              </dl>}
        </div>
      </section>
    )}
    {!resource.data?.campaign && campaignSelector()}
    {resource.status === 'loading' ? <Skeleton active /> : resource.status === 'error' ? <Alert type="error" title={wf('couldNotLoadOutreachData')} description={resource.error} action={<Button onClick={() => void resource.reload()}>{wf('retry')}</Button>} /> : <>
      {terminal && <Alert type="info" title={wf('campaignEndedOrArchivedViewOnly')} />}
      {(() => {
        const discussionCount = deals.filter(deal => grouped(deal) !== 'confirmed').length;
        const waitingBrandConfirmCount = deals.filter(
          deal => !['CONFIRMED', 'ACTIVE', 'COMPLETED', 'DECLINED', 'CANCELLED'].includes(deal.status)
            && !deal.invitationExpirationReason && !!deal.proposal && deal.acceptedRevision === deal.proposal.revision
        ).length;
        const confirmedCount = deals.filter(deal => grouped(deal) === 'confirmed').length;
        return (
          <div className="contact-pipeline-grid" role="region" aria-label={wf('outreachAndConfirmationProgress')}>
            <button type="button" className={'contact-pipe-step' + (workspaceTab === 'channels' ? ' is-active' : '')}
              onClick={() => setWorkspaceTab('channels')}>
              <span className="contact-pipe-num">1</span>
              <div className="contact-pipe-copy">
                <strong>{wf('selectChannelsCompose')}</strong>
                <small>{en ? 'Choose one AI-scored channel' : 'Chọn một kênh đã được AI đánh giá'}</small>
              </div>
              <span className="contact-pipe-count">{channels.length} {wf('channels')}</span>
            </button>
            <button type="button" className={'contact-pipe-step' + (workspaceTab === 'invitations' && !confirmed ? ' is-active' : '') + (waitingBrandConfirmCount > 0 ? ' is-attention' : '')}
              onClick={() => { setWorkspaceTab('invitations'); setGroup('all'); }}>
              <span className="contact-pipe-num">2</span>
              <div className="contact-pipe-copy">
                <strong>{wf('negotiation')}</strong>
                <small>{waitingBrandConfirmCount > 0 ? wf('invitationsAwaitingYourConfirmation', { v0: waitingBrandConfirmCount }) : wf('trackResponsesAndRevisions')}</small>
              </div>
              <span className="contact-pipe-count">{discussionCount}</span>
            </button>
            <button type="button" className={'contact-pipe-step' + (workspaceTab === 'invitations' && group === 'confirmed' ? ' is-active' : '')}
              onClick={() => { setWorkspaceTab('invitations'); setGroup('confirmed'); }}>
              <span className="contact-pipe-num">3</span>
              <div className="contact-pipe-copy">
                <strong>{wf('confirmDeal')}</strong>
                <small>{wf('confirmTermsToStartCollaboration')}</small>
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
                title={wf('skippedChannelsIneligibleForAIScoring', { v0: excludedInSelection.length })}
                description={excludedInSelection.map(c => `${c.creatorName || c.userName || wf('channel')} · ${outreachExclusionMessage(excludedMap.get(c.creatorId))}`).join(' ')}
              />
            )}
            {unevaluatedInSelection.length > 0 && (
              <Alert
                type="info"
                showIcon
                title={wf('channelsAwaitingAIRecommendations', { v0: unevaluatedInSelection.length })}
                description={wf('onlyAIScoredChannelsCanReceiveInvitations')}
                action={
                  <Button
                    type="primary"
                    icon={<ThunderboltOutlined />}
                    disabled={terminal || !permissions.includes('RUN_RECOMMENDATION')}
                    onClick={() => evaluateSelection(unevaluatedInSelection.map(u => u.creatorId))}
                  >
                    {wf('runAIRecommendations')}
                  </Button>
                }
              />
            )}
            {ai.status === 'error' && ids.length > 0 && <Alert type="warning" title={wf('unableToCheckResults')} action={<Button onClick={() => void ai.reload()}>{wf('retry')}</Button>} />}
            {canViewAI && ai.status === 'success' && uncovered.length > 0 && <Alert type="info" title={wf('channelsNotScoredInThisRun', { v0: uncovered.length })} description={wf('scoreTheseChannelsBeforeCreatingInvitations')} action={<Button type="primary" icon={<ThunderboltOutlined />} disabled={terminal || !permissions.includes('RUN_RECOMMENDATION')} onClick={() => evaluateSelection(uncovered.map(u => u.creatorId))}>{wf('runAIRecommendations')}</Button>} />}
            <section className="contact-panel"><div className="contact-section-heading"><h2>{wf('outreachChannels')} {channels.length}</h2><div className="contact-channel-tools">{!terminal && (remainingShortlistCount > 0 || excludedRemainingCount > 0) && <Button disabled={!canSelect || busy || checking || terminal} onClick={() => { if (remainingShortlistCount === 0 && excludedRemainingCount > 0) { message.warning(wf('shortlistedChannelsLackDataOrDoNot', { v0: excludedRemainingCount })); return; } setQuick(value => !value); }}>{wf('addChannels')}</Button>}</div></div>
              {quick && excludedRemainingCount > 0 && (
                <Alert
                  type="info"
                  showIcon
                  title={wf('hiddenIneligibleChannels', { v0: excludedRemainingCount })}
                  description={wf('onlyEligibleOrUnscoredChannelsCanBe')}
                />
              )}
              <ShortlistQuickPicker inline addOnly title={wf('addFromShortlist')} emptyDescription={wf('allEligibleShortlistedChannelsAreAlreadyIncluded')} excludedIds={[...channelIds, ...excludedMap.keys()]} maxSelection={100} confirmLabel={wf('addChannels')} open={quick} campaignId={campaignId} selectedIds={[]} onClose={() => setQuick(false)} onApply={next => { const nextIds = next.filter(id => !channelIds.includes(id)); const nextEvaluated = nextIds.filter(id => evaluatedIds.includes(id) && !excludedMap.has(id)); const nextUnevaluatedCount = nextIds.length - nextEvaluated.length; setManualAddedIds(previous => [...new Set([...previous, ...nextIds])]); setChannelIds(previous => [...new Set([...previous, ...nextIds])]); if (nextUnevaluatedCount > 0) { message.info(wf('addedChannelsRunAIRecommendationsForUnscored', { v0: nextIds.length, v1: nextUnevaluatedCount })); } else if (nextEvaluated.length > 0) { message.success(en ? 'Channels added' : 'Đã thêm kênh'); } setQuick(false); }} />
              {stale && <Alert type="warning" title={wf('someChannelsAreNoLongerShortlistedSelect')} />}
              {!channels.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={wf('addAIScoredChannelsToStartOutreach')} /> : <>
                <div className="crm-filters">
                  <Input allowClear prefix={<SearchOutlined />} aria-label={wf('searchChannels')} placeholder={en ? 'Search name or username' : 'Tìm tên hoặc username'} value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
                  <Select aria-label={en ? 'Platform' : 'Nền tảng'} value={platform} onChange={value => { setPlatform(value); setPage(1); }}
                    options={[{ value: '', label: en ? 'All platforms' : 'Tất cả nền tảng' }, ...['TikTok','Instagram','Facebook'].map(label => ({ value: label.toUpperCase(), label }))]} />
                  <Select aria-label={en ? 'Group' : 'Phân nhóm'} value={tier} onChange={value => { setTier(value); setPage(1); }}
                    options={[{ value: '', label: en ? 'All groups' : 'Tất cả nhóm' }, { value: 'main', label: wf('recommended') }, { value: 'reference', label: wf('reference') }, { value: 'none', label: wf('notScored') }]} />
                </div>
                <Radio.Group className="contact-channel-list crm-picker" aria-label={wf('outreachChannels')} value={chosen?.id ?? null}
                  onChange={event => changeSelection(channels.find(item => item.id === event.target.value)?.creatorId ?? null)}>{visible.map(item => {
                  const isEvaluatedItem = canViewAI && evaluatedIds.includes(item.creatorId);
                  const result = isEvaluatedItem ? ranks.get(item.creatorId) : undefined;
                  const network = item.platform?.toUpperCase();
                  const ready = eligible?.items.find(row => row.creatorId === item.creatorId);
                  const isChecked = chosen?.id === item.id;
                  const rankPillText = result
                    ? `${result.group === 'main' ? wf('recommended') : wf('reference')} #${result.position}${result.score != null ? ` · ${result.score.toLocaleString(workflowLocale(), { maximumFractionDigits: 1 })}` : ''}`
                    : canViewAI && ai.status === 'loading'
                      ? wf('loading')
                      : isEvaluatedItem
                        ? wf('scored')
                        : wf('notScored');
                  return (
                    <article className={`contact-channel${isChecked ? ' is-selected' : ''}`} key={item.id}
                      onClick={event => {
                        if (!busy && !terminal && canSelect && isEvaluatedItem && !(event.target as HTMLElement).closest('label, input, a, button')) {
                          changeSelection(item.creatorId);
                        }
                      }}>
                      {!terminal && <Radio value={item.id} aria-label={wf('select', { v0: item.creatorName || item.userName || wf('channel') })} disabled={busy || !canSelect || !isEvaluatedItem} />}
                      <CreatorAvatar size={48} src={item.avatarUrl || undefined} name={item.creatorName || undefined} />
                      <div className="contact-channel-copy">
                        <div className="contact-channel-top">
                          <div className="contact-channel-ident">
                            <strong>{item.creatorName || item.userName || wf('unnamedChannel')}</strong>
                            <small>{item.userName && '@' + item.userName.replace(/^@+/, '')}</small>
                            <small className="crm-network">{network === 'TIKTOK' ? <><TikTokFilled /> TikTok</> : network === 'FACEBOOK' ? <><FacebookFilled /> Facebook</> : network === 'INSTAGRAM' ? <><InstagramOutlined /> Instagram</> : item.platform}</small>
                          </div>
                          <span className={`contact-channel-rank-pill${!isEvaluatedItem ? ' is-unscored' : result?.group === 'main' ? ' is-main' : ''}`}>
                            {rankPillText}
                          </span>
                        </div>
                        {!isEvaluatedItem && canViewAI && ai.status === 'success' && !terminal && permissions.includes('RUN_RECOMMENDATION') && (
                          <div><Button size="small" icon={<ThunderboltOutlined />} onClick={() => evaluateSelection([item.creatorId])}>{wf('runAIRecommendations')}</Button></div>
                        )}
                        {ready && (
                          <div className="contact-route">
                            <Tag>{ready.contactChannel === 'IN_APP_PORTAL' ? wf('inAppEmail') : ready.contactChannel === 'SYSTEM_EMAIL_OUTBOX' ? wf('contactEmail') : ready.contactChannel === 'MANUAL_SOCIAL_LINK' ? wf('shareManually') : ready.contactChannel === 'EXISTING_INVITATION' ? wf('previouslyContacted') : wf('unavailable')}</Tag>
                            <small>{ready.contactChannel === 'IN_APP_PORTAL' ? wf('theCreatorWillGetAnInApp') : ready.contactChannel === 'SYSTEM_EMAIL_OUTBOX' ? wf('anEmailWillContainTheInvitationLink') : ready.contactChannel === 'MANUAL_SOCIAL_LINK' ? wf('copyAndShareTheLinkViaThe') : readinessReason(ready.readinessStatus)}</small>
                          </div>
                        )}
                        {!ready && isChecked && <small>{contactRoutes.status === 'loading' ? wf('checkingContactOptions') : contactRoutes.status === 'error' ? wf('couldNotCheckContactOptions') : wf('contactOptionsWillBeCheckedWhenComposing')}</small>}
                        {ready?.contactChannel === 'MANUAL_SOCIAL_LINK' && /^https?:\/\//i.test(ready.contactTarget ?? '') && <a href={ready.contactTarget!} target="_blank" rel="noopener noreferrer">{wf('openProfileToContact')}</a>}
                      </div>
                    </article>
                  );
                })}</Radio.Group>
                {!visible.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={wf('noMatchingChannels')}>
                  <Button onClick={() => { setSearch(''); setTier(''); setPlatform(''); setPage(1); }}>{en ? 'Clear filters' : 'Xóa bộ lọc'}</Button>
                </Empty> : <Pagination className="crm-paging" responsive showSizeChanger pageSizeOptions={[10,20,50]}
                  current={currentPage} pageSize={pageSize} total={filtered.length}
                  showTotal={(total, range) => range.join('–') + ' / ' + total}
                  onChange={(next, size) => { setPage(size === pageSize ? next : 1); setPageSize(size); }} />}
              </>}
              {prepared && <div className="contact-batch-results">{prepared.items.map(item => <p key={item.shortlistItemId}><strong>{item.creatorName || wf('channel')}</strong> · {outreachLabel(item.contactStatus)}</p>)}</div>}
            </section>
          </>}
          {workspaceTab === 'invitations' && <section className="contact-panel"><div className="contact-section-heading"><h2>{wf('invitationsDealsLabel78')} {stepDeals.length}</h2><div className="contact-channel-tools">{!confirmed && <Select aria-label={wf('filterInvitationStatus')} value={group} onChange={setGroup} options={[['all', wf('all')], ['draft', wf('draft')], ['discussion', wf('negotiating')], ['closed', wf('stoppedDeclinedExpired')]].map(([value, label]) => ({ value, label: `${label} · ${value === 'all' ? stepDeals.length : stepDeals.filter(deal => grouped(deal) === value).length}` }))} />}<Button icon={<ReloadOutlined />} disabled={busy} onClick={refresh}>{wf('refresh')}</Button></div></div>
            {prepared && <div className="contact-batch-results">{prepared.items.map(item => <p key={item.shortlistItemId}><strong>{item.creatorName || wf('channel')}</strong> · {outreachLabel(item.contactStatus)}</p>)}</div>}
            {selectedDealIds.length > 0 && copilot && <div className="crm-match-group">
              <strong>{selectedLabel}</strong>
              <span>{analysisGroup.flatMap(deal => deal.channels.map(c => '@' + (c.username ?? '').replace(/^@/, ''))).join(', ')}</span>
              <Button onClick={() => setAnalysisIds([])}>{en ? 'Clear selection' : 'Bỏ chọn'}</Button>
              <Button type="primary" icon={<RobotOutlined />} onClick={event => copilot.launch(event.currentTarget)}>
                {en ? 'Analyze with Match' : 'Phân tích với Match'}
              </Button>
            </div>}
            {!visibleDeals.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={wf('noInvitationsInThisGroup')} /> : <div className="contact-deal-list">{visibleDeals.map(deal => <InvitationListItem key={deal.id} deal={deal} avatar={avatars.get(deal.channels[0]?.creatorId) || undefined}
              analysisControl={copilot && !terminal && canAnalyze(deal) && <Checkbox
                className="crm-match-choice"
                checked={analysisIds.includes(deal.id)}
                aria-label={(en ? 'Analyze ' : 'Phân tích ') + deal.channels.map(c => c.username).join(', ')}
                onChange={event => {
                  const checked = event.target.checked;
                  setAnalysisIds(old => checked ? [...old, deal.id] : old.filter(id => id !== deal.id));
                }}>
                {en ? 'Select for analysis' : 'Chọn để phân tích'}
              </Checkbox>}
              name={deal.channels.map(channel => records.find(item => item.creatorId === channel.creatorId)?.creatorName || channel.username || channel.platform).join(' · ')} readOnly={terminal} onOpen={() => setEdit(deal)} onOpenContract={(id, readOnly) => setContract({ id, readOnly })} />)}</div>}
          </section>}
        </div>
      </div>
    </>}
    <footer className={workspaceTab === 'channels' && selected.length > 0 ? 'contact-bottom-bar is-floating' : 'contact-bottom-bar'} aria-label={wf('outreachActions')}>
      <strong>{workspaceTab === 'channels' ? terminal ? null : chosen ? [wf('selected'), chosen.creatorName || chosen.userName, chosen.platform].join(' · ') : (en ? 'Choose one channel to continue' : 'Chọn một kênh để tiếp tục') : wf('invitationsDealsLabel90', { v0: stepDeals.length })}</strong>
      <div className="contact-bottom-buttons">
        {workspaceTab === 'channels' && chosen && <Button disabled={busy} onClick={() => changeSelection(null)}>{en ? 'Clear selection' : 'Bỏ chọn'}</Button>}
        <Button icon={<ArrowLeftOutlined />} disabled={busy} onClick={() => { rememberCampaign(campaignId); navigate('/campaign-management?tab=recommendation', { state: { recommendationContext: { sessionId: getAuthSessionId(), campaignId, creatorIds: [] }, recommendationViewRunId: ai.data?.runId } }); }}>{wf('aiResults')}</Button>
        {workspaceTab === 'channels' && !terminal && <Button type="primary" loading={checking} disabled={resource.status !== 'success' || busy || terminal || stale || !chosen || !evaluated} onClick={() => void check()}>{wf('createInvitation')}</Button>}
      </div>
    </footer>
    {contract ? <EContractPanel key={contract.id} id={contract.id} inspectOnly={contract.inspectOnly} brand readOnly={contract.readOnly}
      onClose={() => { setContract(undefined); refresh(); }}
      onChange={refresh}
      onProfile={() => navigate('/profile')}
      onDelivery={() => navigate('/collaboration/detail', { state: { collaborationId: contract.id } })} />
      : <Modal title={<span className="contact-compose-title"><span aria-hidden><MailOutlined /></span>{edit?.lastSentProposal ? wf('proposalDetails') : wf('createCollaborationInvitation')}</span>}
          className="contact-compose-modal" centered width={1080}
          modalRender={content => <>{content}<div ref={copilot?.setLauncherSlot} /></>}
          keyboard={!copilot?.open} focusable={{ trap: !copilot?.open }}
          classNames={{ container: 'contact-compose-shell', header: 'contact-compose-header', body: 'contact-compose-body' }} open={!!edit} onCancel={() => proposalClose.close(() => setEdit(null))} footer={null} destroyOnHidden mask={{ closable: false }}>
        <ProposalGuard.Provider value={proposalClose.pending}>{edit && <DealProposalDrawer remainingBudget={budget.data?.remainingBudget} onResolved={() => { setEdit(null); refresh(); }}
          onConfirmed={id => {
            setEdit(null);
            setWorkspaceTab('invitations');
            setGroup('confirmed');
            setRecentConfirmation(id);
            refresh();
          }} key={edit.id} campaignId={campaignId} dealId={edit.id} readOnly={terminal}
          availableToInvite={availableToInvite} budgetLoading={budget.status === 'loading'} budgetExpiredRevision={budgetExpiredRevision}
          onBudgetRefresh={() => void budget.reload()}
          contactChannel={eligible?.items.find(item => edit.channels.some(channel => channel.creatorId === item.creatorId))?.contactChannel ?? undefined}
          onSent={async (manualId, feedback) => {
            if (!live.current) return;
            setEdit(null);
            setGroup('all');
            setWorkspaceTab('invitations');
            refresh();
            if (!manualId) { message.success(feedback || wf('collaborationInvitationSent')); return; }
            try {
              const { link } = await dealService.manualLink(manualId);
              if (live.current) modal.info({
                title: wf('shareCollaborationInvitation'), okText: wf('close'),
                content: <>
                  <Input.TextArea readOnly autoSize aria-label={wf('invitationLink')} value={link} onFocus={event => event.target.select()} />
                  <Button style={{ marginTop: 16 }} onClick={async () => {
                    try { await navigator.clipboard.writeText(link); message.success(wf('linkCopied')); }
                    catch { message.warning(wf('selectAndCopyTheLinkAbove')); }
                  }}>{wf('copyLink')}</Button>
                </>,
              });
            } catch {
              if (live.current) message.warning(wf('invitationCreatedReopenTheDealForThe'));
            }
          }}
          onSaved={() => { refresh(); setWorkspaceTab('invitations'); }} />}</ProposalGuard.Provider>
      </Modal>}
  </div >;
}
