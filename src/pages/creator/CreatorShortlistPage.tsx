import ShortlistCreatorCard from './components/ShortlistCreatorCard';
import CampaignImage from '../../components/common/CampaignImage';
import CampaignSelect from '../../components/common/CampaignSelect';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, Button, Checkbox, ConfigProvider, Empty, Form, Input, Modal, Pagination, Select, Skeleton, message } from 'antd';
import viVN from 'antd/locale/vi_VN';
import enUS from 'antd/locale/en_US';
import { ArrowLeftOutlined, ArrowRightOutlined, SearchOutlined } from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { activeCampaignId, rememberCampaign } from '../../services/campaignContext';
import { shortlistService } from '../../services/api/shortlistService';
import { campaignService } from '../../services/api/campaignService';
import { getErrorMessage } from '../../services/apiClient';
import { getStoredUser, getAuthSessionId, subscribeAuthSession } from '../../services/authSession';
import type { ShortlistRecord, ShortlistStatus } from '../../types/api/shortlist.types';
import type { ShortlistPriority } from '../../types/api/creator.types';
import type { RecommendationPreflightDto } from '../../types/api/aiRecommendation.types';
import { useAsyncResource } from '../../hooks/useAsyncResource';
import { useShortlistRealtime } from '../../hooks/useShortlistRealtime';
import ShortlistComparison from './components/ShortlistComparison';
import AiPreflightModal from './components/AiPreflightModal';
import ShortlistQuickPickPopover from './components/ShortlistQuickPickPopover';
import { aiRecommendationService } from '../../services/api/aiRecommendationService';
import { subscriptionService } from '../../services/api/subscriptionService';
import { coveringRun } from '../../services/recommendationHistory';
import './CreatorDiscoveryPage.css';
import './CreatorShortlistPage.css';

const authScope = () => { const user = getStoredUser(); return JSON.stringify([getAuthSessionId(), user?.id, user?.role, user?.authVersion, user?.permissions]); };
const errorText = (error: unknown, isEn = false) => {
  const err = error as { response?: { status?: number }; message?: string };
  if (isEn) {
    return err.response?.status === 403 ? 'You do not have permission for this action.' : err.response?.status === 404 ? 'Resource not found for current account.' : err.response?.status === 409 ? 'Data has changed. Please reload and try again.' : 'Unable to complete request. Please try again.';
  }
  return err.response?.status === 403 ? 'Bạn không có quyền thực hiện thao tác này.' : err.response?.status === 404 ? 'Không tìm thấy dữ liệu thuộc tài khoản hiện tại.' : err.response?.status === 409 ? 'Dữ liệu đã thay đổi. Vui lòng tải lại và thử lại.' : 'Không thể thực hiện yêu cầu. Vui lòng thử lại.';
};
const getPriorities = (isEn: boolean) => [{ value: 'HIGH', label: isEn ? 'High' : 'Cao' }, { value: 'MEDIUM', label: isEn ? 'Medium' : 'Trung bình' }, { value: 'LOW', label: isEn ? 'Low' : 'Thấp' }];
const getStatuses = (isEn: boolean): Record<ShortlistStatus, string> => isEn
  ? { SAVED: 'Saved', READY_TO_CONTACT: 'Ready to invite', CONTACTED: 'Invited', REMOVED: 'Removed' }
  : { SAVED: 'Mới lưu', READY_TO_CONTACT: 'Chờ gửi lời mời', CONTACTED: 'Đã gửi lời mời', REMOVED: 'Đã bỏ khỏi danh sách' };

const SHORTLIST_PAGE_CACHE_TTL_MS = 5 * 60 * 1000;
type ShortlistCampaignsData = Awaited<ReturnType<typeof shortlistService.campaigns>>;
type ShortlistListData = Awaited<ReturnType<typeof shortlistService.list>>;
const shortlistCampaignsCache = new Map<string, { value: ShortlistCampaignsData; ts: number }>();
const shortlistListCache = new Map<string, { value: ShortlistListData; ts: number }>();

export default function CreatorShortlistPage() {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en') ?? false;
  const priorities = getPriorities(isEn);
  const statuses = getStatuses(isEn);
  const location = useLocation(), navigate = useNavigate();
  const session = useSyncExternalStore(subscribeAuthSession, authScope);
  const sessionId = getAuthSessionId();
  const canManage = !!getStoredUser()?.permissions?.includes('MANAGE_OWN_SHORTLIST');
  const campaignQuery = useMemo(() => {
    const key = session;
    const fn = async () => {
      const res = await shortlistService.campaigns();
      shortlistCampaignsCache.set(key, { value: res, ts: Date.now() });
      return res;
    };
    return Object.assign(fn, {
      peek: () => {
        const hit = shortlistCampaignsCache.get(key);
        return hit && Date.now() - hit.ts < SHORTLIST_PAGE_CACHE_TTL_MS ? { value: hit.value } : undefined;
      },
      invalidate: () => {
        shortlistCampaignsCache.delete(key);
      },
    });
  }, [session]);
  const campaigns = useAsyncResource(campaignQuery, canManage);
  const searchParams = new URLSearchParams(location.search);
  const routeContext = location.state?.shortlistContext?.sessionId === sessionId ? location.state.shortlistContext : null;
  const campaignId: string = searchParams.get('campaignId') || location.state?.campaignId || routeContext?.campaignId || activeCampaignId() || '';
  useEffect(() => {
    if (!campaignId || (!new URLSearchParams(location.search).has('campaignId') && !location.state?.campaignId && routeContext?.campaignId === campaignId)) return;
    rememberCampaign(campaignId);
    const next = new URLSearchParams(location.search); next.delete('campaignId'); next.delete('creatorIds');
    const { campaignId: _legacyId, ...state } = location.state ?? {};
    navigate({ pathname: location.pathname, search: next.toString() }, { replace: true, state: {
      ...state, shortlistContext: { sessionId, campaignId },
    } });
  }, [campaignId, sessionId, location.search, location.state, location.pathname, routeContext?.campaignId, navigate]);
  const campaign = campaigns.data?.find(item => item.id === campaignId);
  const compareSection = useRef<HTMLElement>(null);

  const context = session + ':' + campaignId, live = useRef(context); live.current = context;
  const [params, setParams] = useState<{ page: number; size: number; priority?: ShortlistPriority; status?: ShortlistStatus }>({ page: 0, size: 20 });
  const [searchTerm, setSearchTerm] = useState('');
  const [platformFilter, setPlatformFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'recent' | 'priority' | 'er' | 'fee_asc' | 'followers'>('recent');
  const query = useMemo(() => {
    const key = `${session}:${campaignId}:${JSON.stringify(params)}`;
    const fn = async () => {
      const res = await shortlistService.list(campaignId, params);
      shortlistListCache.set(key, { value: res, ts: Date.now() });
      return res;
    };
    return Object.assign(fn, {
      peek: () => {
        const hit = shortlistListCache.get(key);
        return hit && Date.now() - hit.ts < SHORTLIST_PAGE_CACHE_TTL_MS ? { value: hit.value } : undefined;
      },
      invalidate: () => {
        shortlistListCache.delete(key);
      },
    });
  }, [campaignId, params, session]);
  const list = useAsyncResource(query, canManage && !!campaignId);
  const [selection, setSelection] = useState<{ context: string; items: ShortlistRecord[] }>({ context: '', items: [] });
  const selected = selection.context === context ? selection.items : [];
  const selectedCreatorKey = JSON.stringify(selected.map(item => item.creatorId));
  const [compareOpen, setCompareOpen] = useState(false);
  const compareQuery = useCallback(() => shortlistService.compare(campaignId, JSON.parse(selectedCreatorKey)), [campaignId, selectedCreatorKey, session]);
  const comparison = useAsyncResource(compareQuery, canManage && compareOpen && selected.length >= 2 && selected.length <= 5);
  const [busy, setBusy] = useState<string | null>(null), [edit, setEdit] = useState<{ context: string; item: ShortlistRecord } | null>(null);
  const [preflightState, setPreflightState] = useState<{ data: RecommendationPreflightDto; ids: string[] } | null>(null);
  const [checkingPreflight, setCheckingPreflight] = useState(false);
  const [editForm] = Form.useForm();
  const reload = useCallback(() => { void list.silentReload(); if (compareOpen && selected.length >= 2) void comparison.silentReload(); }, [list.silentReload, compareOpen, comparison.silentReload, selected.length]);
  useShortlistRealtime(campaignId || null, reload);

  const recommendationNavigationLock = useRef(false);
  useEffect(() => { recommendationNavigationLock.current = false; }, [context]);
  const canStartRecommendations = !!campaign && !busy && !!getStoredUser()?.permissions?.includes('RUN_RECOMMENDATION')
    && !['COMPLETED', 'ARCHIVED', 'CLOSED'].includes(campaign.status);
  const canViewRecommendations = !!getStoredUser()?.permissions?.includes('VIEW_OWN_RECOMMENDATION');
  const canViewQuota = !!campaign?.brandId && !!getStoredUser()?.permissions?.includes('MANAGE_OWN_SUBSCRIPTION');
  const quotaQuery = useCallback(async () => {
    if (!campaign?.brandId) return [];
    return subscriptionService.getBrandSubscriptions(campaign.brandId, true);
  }, [campaign?.brandId]);
  const quotaRes = useAsyncResource(quotaQuery, canViewQuota);
  const activeSub = quotaRes.data?.find(item => item.status === 'ACTIVE');
  const quotaText = activeSub
    ? (isEn
      ? `${Math.max(0, activeSub.plan.recommendationQuota - activeSub.usedRecommendationQuota)} runs left until ${new Date(activeSub.expirationDate).toLocaleDateString('en-US')}`
      : `Còn ${Math.max(0, activeSub.plan.recommendationQuota - activeSub.usedRecommendationQuota)} lượt đến ${new Date(activeSub.expirationDate).toLocaleDateString('vi-VN')}`)
    : null;
  const evaluationQuery = useCallback(async () => { if (authScope() !== session) throw new Error('Phiên đăng nhập đã thay đổi.'); return { records: await shortlistService.all(campaignId), runs: await aiRecommendationService.getRecommendationRuns(campaignId) }; }, [campaignId, session]);
  const evaluation = useAsyncResource(evaluationQuery, !!campaignId && canManage && canViewRecommendations);
  const refreshEvaluation = evaluation.silentReload, evaluationListData = list.data, evaluationListStatus = list.status;
  useEffect(() => { if (evaluationListStatus === 'success') void refreshEvaluation(); }, [evaluationListData, evaluationListStatus, refreshEvaluation]);
  const scopeIds = selected.length ? selected.map(item => item.creatorId) : evaluation.data?.records.filter(item => item.status !== 'REMOVED').map(item => item.creatorId) ?? [];
  const matchingEvaluation = coveringRun(evaluation.data?.runs ?? [], campaignId, scopeIds);
  const backToDiscovery = () => {
    if (!campaignId) return;
    rememberCampaign(campaignId);
    navigate('/creators', { state: { campaignId } });
  };
  const proceedToRecommendation = (targetCampaignId: string, ids: string[], savedRunId?: string) => {
    rememberCampaign(targetCampaignId);
    const currentSessionId = getAuthSessionId();
    navigate('/campaign-management?tab=recommendation', {
      state: {
        recommendationContext: { sessionId: currentSessionId, campaignId: targetCampaignId, creatorIds: ids },
        recommendationViewRunId: savedRunId,
        recommendationRunIntent: savedRunId ? undefined : { token: crypto.randomUUID(), sessionId: currentSessionId, campaignId: targetCampaignId, creatorIds: ids, preConfirmed: true },
      },
    });
  };

  const viewMatchingEvaluation = () => {
    if (!campaign || !matchingEvaluation) return;
    proceedToRecommendation(campaign.id, scopeIds, matchingEvaluation.id);
  };

  const openRecommendations = async (ids: string[] = selected.map(item => item.creatorId)) => {
    if (!campaign || !canStartRecommendations || recommendationNavigationLock.current) return;
    recommendationNavigationLock.current = true;
    setCheckingPreflight(true);
    try {
      const records = evaluation.status === 'success' && evaluation.data
        ? evaluation.data.records
        : await shortlistService.all(campaign.id);
      if (live.current !== context) return;
      const activeIds = records.filter(item => item.status !== 'REMOVED').map(item => item.creatorId);
      const requested = ids.length ? ids : activeIds;
      if (!requested.length || requested.some(id => !activeIds.includes(id))) { message.warning(isEn ? 'Select saved channels before evaluating.' : 'Chọn kênh đang lưu trước khi đánh giá.'); return; }
      const preflight = await aiRecommendationService.preflightCheck(campaign.id, requested);
      if (live.current !== context) return;
      setPreflightState({ data: preflight, ids: requested });
    } catch (error) { message.error(getErrorMessage(error, isEn ? 'Unable to verify AI preflight conditions. No AI credit was used.' : 'Chưa kiểm tra được điều kiện chạy AI. Không có lượt AI nào được chạy.')); }
    finally {
      setCheckingPreflight(false);
      recommendationNavigationLock.current = false;
    }
  };



  const toggle = (item: ShortlistRecord, checked: boolean) => {
    if (checked && selected.length >= 100) { message.warning(isEn ? 'You can process up to 100 channels at once. Deselect one first.' : 'Mỗi lần chỉ xử lý tối đa 100 kênh. Bỏ chọn một kênh trước.'); return; }
    setSelection(previous => ({ context, items: checked ? [...(previous.context === context ? previous.items : []), item]
      : previous.items.filter(row => row.creatorId !== item.creatorId) }));
  };

  const mutate = async (key: string, work: () => Promise<unknown>, success: string) => {
    const active = context; setBusy(key);
    try { await work(); if (live.current !== active) return; message.success(success); setEdit(null); await list.reload(); if (compareOpen && selected.length >= 2) await comparison.reload(); return true; }
    catch (error) { if (live.current === active) message.error(errorText(error, isEn)); return false; }
    finally { if (live.current === active) setBusy(null); }
  };

  const restore = async (item: ShortlistRecord) => {
    const active = context; setBusy(item.id);
    try {
      const result = await shortlistService.add(campaignId, { creatorId: item.creatorId, priority: item.priority, note: item.note ?? undefined });
      if (live.current !== active) return;
      message.info(result.action === 'RESTORED' ? (isEn ? 'Channel restored to shortlist.' : 'Đã khôi phục kênh vào danh sách.') : result.action === 'ALREADY_EXISTS' ? (isEn ? 'Channel is already in shortlist.' : 'Kênh đã có trong danh sách.') : (isEn ? 'Channel added to shortlist.' : 'Đã thêm kênh vào danh sách.')); await list.reload();
    } catch (error) { if (live.current === active) message.error(errorText(error, isEn)); }
    finally { if (live.current === active) setBusy(null); }
  };

  const handleViewProfile = (item: ShortlistRecord) => {
    if (campaignId) rememberCampaign(campaignId);
    navigate('/creators/detail', {
      state: {
        creatorId: item.creatorId,
        campaignId: campaignId || undefined,
        from: 'shortlist',
        returnTo: '/creators/shortlist',
      },
    });
  };

  if (!canManage) return <div className="sl-page"><Alert type="info" title={isEn ? 'You do not have permission to manage shortlist.' : 'Bạn không có quyền quản lý danh sách đã chọn.'} /></div>;
  return (
    <ConfigProvider locale={isEn ? enUS : viVN}>
      <div className="sl-page">
            <>
        <header className="sl-heading">
          <div>
            <h1>{isEn ? 'Shortlist' : 'Danh sách đã chọn'}</h1>
          </div>
        </header>
        {campaigns.status === 'loading' ? (
          <Skeleton active />
        ) : campaigns.status === 'error' ? (
          <Alert type="error" title={isEn ? 'Could not load campaigns.' : 'Không thể tải chiến dịch.'} action={<Button onClick={() => void campaigns.reload()}>{isEn ? 'Retry' : 'Thử lại'}</Button>} />
        ) : campaigns.data?.length === 0 ? (
          <Empty description={isEn ? 'No campaigns yet' : 'Chưa có chiến dịch'} />
        ) : !campaign ? (
          <section className="sl-panel" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: '28px 20px' }}>
            <Empty description={campaignId ? (isEn ? 'Campaign not found or you do not have access.' : 'Không tìm thấy chiến dịch hiện tại hoặc bạn không có quyền truy cập.') : (isEn ? 'Select a campaign before viewing its shortlist.' : 'Chọn chiến dịch trước khi xem danh sách đã lưu.')} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              {(campaigns.data?.length ?? 0) > 0 && (
                <CampaignSelect
                  placeholder={isEn ? 'Select campaign...' : 'Chọn chiến dịch...'}
                  style={{ width: 280 }}
                  campaigns={campaigns.data ?? []}
                  onChange={nextId => {
                    rememberCampaign(nextId);
                    navigate(location.pathname, {
                      replace: true,
                      state: { ...location.state, shortlistContext: { sessionId, campaignId: nextId } },
                    });
                  }}
                />
              )}
              <Button onClick={() => navigate('/campaigns')}>{isEn ? 'Back to campaigns' : 'Về danh sách chiến dịch'}</Button>
            </div>
          </section>
        ) : (
          <>
            <section className="sl-panel sl-campaign-context">
              <div className="sl-campaign-context-main">
                <CampaignImage src={campaign.imageUrl} className="sl-campaign-thumb" />
                <div>
                  <span className="sl-campaign-label">{isEn ? 'CURRENT CAMPAIGN' : 'CHIẾN DỊCH HIỆN TẠI'}</span>
                  <h2>{campaign.name}</h2>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                {(campaigns.data?.length ?? 0) > 1 && (
                  <CampaignSelect
                    aria-label={isEn ? 'Switch campaign' : 'Đổi chiến dịch'}
                    value={campaign.id}
                    style={{ width: 256 }}
                    campaigns={campaigns.data ?? []}
                    onChange={nextId => {
                      if (!nextId || nextId === campaign.id) return;
                      rememberCampaign(nextId);
                      navigate(location.pathname, {
                        replace: true,
                        state: { ...location.state, shortlistContext: { sessionId, campaignId: nextId } },
                      });
                    }}
                  />
                )}
                <Button icon={<ArrowLeftOutlined />} onClick={backToDiscovery}>{isEn ? 'Add from Discovery' : 'Thêm từ Khám phá'}</Button>
              </div>
            </section>
            {(() => {
              const activeRecords = (evaluation.data?.records ?? list.data?.items ?? []).filter(r => r.status !== 'REMOVED');
              const savedCount = list.status === 'success' ? (list.data?.totalElements ?? activeRecords.length) : activeRecords.length;
              const targetCount = campaign.targetCreatorCount;
              const isTargetMet = typeof targetCount === 'number' && targetCount > 0 && savedCount >= targetCount;

              const erValues = activeRecords.map(r => r.engagementRate).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
              const avgErText = erValues.length > 0
                ? `${((erValues.reduce((sum, v) => sum + v, 0) / erValues.length) * 100).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
                : '—';

              const feeValues = activeRecords.map(r => r.actualFee ?? r.estimatedFeeMax ?? r.estimatedFeeMin).filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
              const totalEstimatedCost = feeValues.reduce((sum, v) => sum + v, 0);
              const campaignBudget = campaign.totalBudget ?? campaign.budgetMax ?? campaign.budgetMin;
              const isOverBudget = typeof campaignBudget === 'number' && campaignBudget > 0 && totalEstimatedCost > campaignBudget;

              const remainingToTarget = typeof targetCount === 'number' && targetCount > 0 ? Math.max(0, targetCount - savedCount) : 0;
              const isReadyForAi = savedCount > 0 && remainingToTarget === 0;
              const isCandidatePool = typeof targetCount === 'number' && targetCount > 0 && savedCount > targetCount;
              const avgFee = feeValues.length > 0 ? Math.round(totalEstimatedCost / feeValues.length) : 0;

              return (
                <section className="sl-kpi-strip" aria-label={isEn ? 'Shortlist overview' : 'Tổng quan danh sách đã chọn'}>
                  <div className={`sl-kpi-tile ${isTargetMet ? 'is-emerald' : ''}`}>
                    <span className="sl-kpi-lbl">{isEn ? 'SAVED CANDIDATES' : 'ỨNG VIÊN ĐÃ LƯU'}</span>
                    <strong className="sl-kpi-val">
                      {savedCount} {isEn ? 'channels' : 'kênh'}
                    </strong>
                    <span className="sl-kpi-sub">
                      {isTargetMet
                        ? (isEn ? `Target met (${targetCount} channels)` : `Đạt chỉ tiêu tuyển (${targetCount} kênh)`)
                        : targetCount
                          ? (isEn ? `Target: ${targetCount} · Need ${remainingToTarget} more` : `Mục tiêu: ${targetCount} kênh · Cần thêm ${remainingToTarget}`)
                          : (isEn ? 'Collecting candidates' : 'Đang thu thập ứng viên')}
                    </span>
                  </div>
                  <div className="sl-kpi-tile is-violet">
                    <span className="sl-kpi-lbl">{isEn ? 'AVERAGE ENGAGEMENT' : 'TƯƠNG TÁC TRUNG BÌNH'}</span>
                    <strong className="sl-kpi-val">{avgErText}</strong>
                    <span className="sl-kpi-sub">
                      {erValues.length > 0
                        ? (isEn ? `Across ${erValues.length} channels with data` : `Tính trên ${erValues.length} kênh có dữ liệu`)
                        : (isEn ? 'No ER data yet' : 'Chưa có dữ liệu ER')}
                    </span>
                  </div>
                  <div className={`sl-kpi-tile ${!isCandidatePool && isOverBudget ? 'is-warning' : ''}`}>
                    <span className="sl-kpi-lbl">
                      {isCandidatePool
                        ? (isEn ? 'AVG REF. COST / CHANNEL' : 'CHI PHÍ THAM KHẢO TB / KÊNH')
                        : (isEn ? 'TOTAL REF. COST' : 'TỔNG CHI PHÍ THAM KHẢO')}
                    </span>
                    <strong className={`sl-kpi-val ${feeValues.length === 0 ? 'is-muted' : ''}`}>
                      {feeValues.length === 0
                        ? (isEn ? 'No quote yet' : 'Chưa có báo giá')
                        : isCandidatePool
                          ? `~${avgFee.toLocaleString('vi-VN')} ₫`
                          : `~${totalEstimatedCost.toLocaleString('vi-VN')} ₫`}
                    </strong>
                    <span className="sl-kpi-sub">
                      {isCandidatePool
                        ? (campaignBudget
                            ? (isEn ? `Budget: ${campaignBudget.toLocaleString('vi-VN')} ₫ (target ${targetCount})` : `Ngân sách: ${campaignBudget.toLocaleString('vi-VN')} ₫ (tuyển ${targetCount} kênh)`)
                            : (isEn ? `Ref. from ${feeValues.length} channels (not final)` : `Tham khảo từ ${feeValues.length} kênh (chưa phải giá chốt)`))
                        : isOverBudget && campaignBudget
                          ? (isEn ? `Ref. exceeds budget (${campaignBudget.toLocaleString('vi-VN')} ₫)` : `Tham khảo vượt ngân sách (${campaignBudget.toLocaleString('vi-VN')} ₫)`)
                          : campaignBudget
                            ? (isEn ? `Budget: ${campaignBudget.toLocaleString('vi-VN')} ₫` : `Ngân sách: ${campaignBudget.toLocaleString('vi-VN')} ₫`)
                            : (isEn ? 'Market reference, not final quote' : 'Mức tham khảo thị trường, chưa phải báo giá chốt')}
                    </span>
                  </div>
                  <div className={`sl-kpi-tile ${isReadyForAi ? 'is-emerald' : ''}`}>
                    <span className="sl-kpi-lbl">{isEn ? 'READINESS STATUS' : 'TRẠNG THÁI SẴN SÀNG'}</span>
                    <strong className="sl-kpi-val">
                      {isReadyForAi
                        ? (isEn ? 'AI Ready' : 'Đủ điều kiện AI')
                        : savedCount > 0
                          ? (isEn ? 'AI Evaluable' : 'Có thể đánh giá AI')
                          : (isEn ? 'No channels' : 'Chưa có kênh')}
                    </strong>
                    <span className="sl-kpi-sub">
                      {isReadyForAi
                        ? (isEn ? 'Ready for AI picks & comparison' : 'Sẵn sàng chạy gợi ý & so sánh')
                        : (isEn ? 'Save more channels for better results' : 'Lưu thêm kênh để tối ưu kết quả')}
                    </span>
                  </div>
                </section>
              );
            })()}
            <div className="sl-workspace-card">
            <div className="sl-list-header">
              <div className="sl-list-header-top">
                <h2>{isEn ? 'Saved channels' : 'Kênh đã lưu'} {list.status === 'success' && <span>{list.data?.totalElements.toLocaleString(isEn ? 'en-US' : 'vi-VN')}</span>}</h2>
                {(() => {
                  const pageSelectable = (list.data?.items ?? []).filter(item => item.status !== 'REMOVED');
                  const allPageSelected = pageSelectable.length > 0 && pageSelectable.every(item => selected.some(row => row.creatorId === item.creatorId));
                  const somePageSelected = pageSelectable.some(item => selected.some(row => row.creatorId === item.creatorId)) && !allPageSelected;
                  const activeRecords = (evaluation.data?.records ?? []).filter(item => item.status !== 'REMOVED');
                  const pool = activeRecords.length ? activeRecords : pageSelectable;
                  const selectedIdSet = new Set(selected.map(row => row.creatorId));
                  const allPoolSelected = pool.length > 0 && pool.every(item => selectedIdSet.has(item.creatorId));

                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      {pageSelectable.length > 0 && (
                        <Checkbox
                          checked={allPageSelected}
                          indeterminate={somePageSelected}
                          disabled={!!busy}
                          onChange={e => {
                            setSelection(previous => {
                              if (!e.target.checked) {
                                const pageIds = new Set(pageSelectable.map(item => item.creatorId));
                                return { context, items: previous.items.filter(row => !pageIds.has(row.creatorId)) };
                              }
                              const map = new Map(previous.items.map(row => [row.creatorId, row]));
                              pageSelectable.forEach(item => map.set(item.creatorId, item));
                              return { context, items: [...map.values()] };
                            });
                          }}
                        >
                          {isEn ? `Select page (${pageSelectable.length})` : `Chọn trang này (${pageSelectable.length})`}
                        </Checkbox>
                      )}
                      {pool.length > 0 && (
                        <Button
                          size="small"
                          disabled={!!busy}
                          onClick={() => setSelection({ context, items: allPoolSelected ? [] : pool })}
                        >
                          {allPoolSelected
                            ? (isEn ? 'Deselect all' : 'Bỏ chọn tất cả')
                            : (isEn ? `Select all (${pool.length})` : `Chọn tất cả (${pool.length})`)}
                        </Button>
                      )}
                      {pool.length > 0 && (
                        <ShortlistQuickPickPopover
                          pool={pool}
                          selectedIds={selectedIdSet}
                          onSelectAll={items => setSelection({ context, items })}
                          onToggleOne={(rec, checked) => {
                            setSelection(prev => {
                              if (checked) {
                                if (prev.items.some(row => row.creatorId === rec.creatorId)) return prev;
                                return { context, items: [...prev.items, rec] };
                              }
                              return { context, items: prev.items.filter(row => row.creatorId !== rec.creatorId) };
                            });
                          }}
                          onClearAll={() => setSelection({ context, items: [] })}
                        />
                      )}
                      {selected.length > 0 && (
                        <span className="cdiscovery-selected-badge">{isEn ? `Selected ${selected.length} channels` : `Đã chọn ${selected.length} kênh`}</span>
                      )}
                    </div>
                  );
                })()}
              </div>
              <div className="sl-list-tools">
                <Input
                  allowClear
                  prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
                  placeholder={isEn ? 'Search channel, @username, notes...' : 'Tìm tên kênh, @username, ghi chú...'}
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                />
                <Select
                  aria-label={isEn ? 'Filter platform' : 'Lọc nền tảng'}
                  placement="bottomLeft"
                  getPopupContainer={trigger => trigger.parentElement || document.body}
                  value={platformFilter}
                  options={[
                    { value: 'ALL', label: isEn ? 'All platforms' : 'Mọi nền tảng' },
                    { value: 'TIKTOK', label: 'TikTok' },
                    { value: 'INSTAGRAM', label: 'Instagram' },
                    { value: 'FACEBOOK', label: 'Facebook' },
                  ]}
                  onChange={setPlatformFilter}
                />
                <Select
                  aria-label={isEn ? 'Sort by' : 'Sắp xếp'}
                  placement="bottomLeft"
                  getPopupContainer={trigger => trigger.parentElement || document.body}
                  value={sortBy}
                  options={[
                    { value: 'recent', label: isEn ? 'Newest' : 'Mới nhất' },
                    { value: 'priority', label: isEn ? 'High priority' : 'Ưu tiên cao' },
                    { value: 'er', label: isEn ? 'Top engagement' : 'Tương tác cao' },
                    { value: 'fee_asc', label: isEn ? 'Price low → high' : 'Giá thấp → cao' },
                    { value: 'followers', label: isEn ? 'Top followers' : 'Follower cao' },
                  ]}
                  onChange={setSortBy}
                />
                <Select aria-label={isEn ? 'Filter priority' : 'Lọc ưu tiên'} placement="bottomLeft" getPopupContainer={trigger => trigger.parentElement || document.body} value={params.priority ?? 'ALL'} options={[{ value: 'ALL', label: isEn ? 'All priorities' : 'Mọi ưu tiên' }, ...priorities]} onChange={value => setParams(previous => ({ ...previous, page: 0, priority: value === 'ALL' ? undefined : value as ShortlistPriority }))} />
                <Select aria-label={isEn ? 'Filter status' : 'Lọc trạng thái'} placement="bottomLeft" getPopupContainer={trigger => trigger.parentElement || document.body} value={params.status ?? 'ALL'} options={[{ value: 'ALL', label: isEn ? 'All statuses' : 'Tất cả trạng thái' }, ...Object.entries(statuses).map(([value, label]) => ({ value, label }))]} onChange={value => setParams(previous => ({ ...previous, page: 0, status: value === 'ALL' ? undefined : value as ShortlistStatus }))} />
              </div>
            </div>
            <div className="sl-workspace-body">
            {!campaignId ? (
              <Empty description={isEn ? 'Select a campaign to view shortlist' : 'Chọn chiến dịch để xem danh sách'} />
            ) : list.status === 'loading' ? (
              <Skeleton active />
            ) : list.status === 'error' ? (
              <Alert type="error" title={isEn ? 'Could not load shortlist.' : 'Không thể tải danh sách đã chọn.'} action={<Button onClick={() => void list.reload()}>{isEn ? 'Retry' : 'Thử lại'}</Button>} />
            ) : !list.data?.items.length ? (
              <Empty description={isEn ? 'No channels match this filter' : 'Chưa có kênh theo bộ lọc này'}>
                <Button onClick={backToDiscovery}>{isEn ? 'Discover creators' : 'Khám phá nhà sáng tạo'}</Button>
              </Empty>
            ) : (() => {
              const totalShortlist = list.data.totalElements ?? list.data.items.length;
              const q = searchTerm.trim().toLowerCase();
              const hasClientFilterOrSort = Boolean(q) || platformFilter !== 'ALL' || sortBy !== 'recent';
              const basePool = hasClientFilterOrSort && evaluation.data?.records?.length
                ? evaluation.data.records.filter((item) => {
                    if (params.status) {
                      if (item.status !== params.status) return false;
                    } else if (item.status === 'REMOVED') {
                      return false;
                    }
                    if (params.priority && item.priority !== params.priority) return false;
                    return true;
                  })
                : list.data.items;
              const priorityRank: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };
              const visibleItems = [...basePool]
                .filter((item) => {
                  if (platformFilter !== 'ALL' && (item.platform || '').toUpperCase() !== platformFilter) return false;
                  if (q) {
                    const hay = `${item.creatorName || ''} ${item.userName || ''} ${item.note || ''}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                  }
                  return true;
                })
                .sort((a, b) => {
                  if (sortBy === 'priority') {
                    return (priorityRank[b.priority] ?? 0) - (priorityRank[a.priority] ?? 0);
                  }
                  if (sortBy === 'er') {
                    return (b.engagementRate ?? -1) - (a.engagementRate ?? -1);
                  }
                  if (sortBy === 'fee_asc') {
                    const fa = a.actualFee ?? a.estimatedFeeMin ?? a.estimatedFeeMax ?? Number.POSITIVE_INFINITY;
                    const fb = b.actualFee ?? b.estimatedFeeMin ?? b.estimatedFeeMax ?? Number.POSITIVE_INFINITY;
                    return fa - fb;
                  }
                  if (sortBy === 'followers') {
                    return (b.followers ?? -1) - (a.followers ?? -1);
                  }
                  const ta = Date.parse(a.collectedAt || a.addedAt || '');
                  const tb = Date.parse(b.collectedAt || b.addedAt || '');
                  return (Number.isFinite(tb) ? tb : -Infinity) - (Number.isFinite(ta) ? ta : -Infinity);
                });

              if (visibleItems.length === 0) {
                return (
                  <Empty description={isEn ? 'No channels match your filters on this page' : 'Không tìm thấy kênh nào khớp điều kiện lọc trên trang này'}>
                    <Button onClick={() => { setSearchTerm(''); setPlatformFilter('ALL'); setSortBy('recent'); }}>
                      {isEn ? 'Reset filters' : 'Đặt lại bộ lọc'}
                    </Button>
                  </Empty>
                );
              }

              return (
              <>
                {totalShortlist > 50 && params.status !== 'REMOVED' && (
                  <Alert
                    type="warning"
                    showIcon
                    style={{ marginBottom: 12 }}
                    title={isEn ? `Shortlist has ${totalShortlist} channels (recommended max ~50/campaign)` : `Danh sách đang có ${totalShortlist} kênh (khuyến nghị giữ tối đa ~50 kênh/chiến dịch)`}
                    description={isEn ? 'You can trim unsuitable channels before running AI Recommendations for faster, more focused results.' : 'Bạn có thể lọc bớt các kênh chưa phù hợp trước khi chạy Gợi ý AI để kết quả tập trung và xử lý nhanh hơn.'}
                  />
                )}
                <div className="sl-channel-grid">
                {visibleItems.map(item => (
                  <ShortlistCreatorCard
                    key={item.id}
                    item={item}
                    checked={selected.some(row => row.creatorId === item.creatorId)}
                    busy={!!busy}
                    onToggle={checked => toggle(item, checked)}
                    onEdit={() => {
                      setEdit({ context, item });
                      editForm.setFieldsValue({ priority: item.priority, note: item.note ?? '' });
                    }}
                    onRemove={async () => {
                      const removed = await mutate(item.id, () => shortlistService.remove(campaignId, item.id), isEn ? 'Channel removed from shortlist.' : 'Đã bỏ kênh khỏi danh sách.');
                      if (removed && live.current === context) {
                        setSelection(previous => ({
                          ...previous,
                          items: previous.items.filter(row => row.creatorId !== item.creatorId),
                        }));
                      }
                    }}
                    onRestore={() => void restore(item)}
                    onView={() => void handleViewProfile(item)}
                  />
                ))}
              </div>
              </>
              );
            })()}
            {list.status === 'success' && list.data && (
              <Pagination
                hideOnSinglePage
                current={list.data.page + 1}
                pageSize={list.data.size}
                total={list.data.totalElements}
                showSizeChanger
                pageSizeOptions={[10, 20, 50]}
                onChange={(page, size) => setParams(previous => ({ ...previous, page: size !== previous.size ? 0 : page - 1, size }))}
              />
            )}
            </div>
            </div>
            {compareOpen && (
              <section ref={compareSection} className="sl-panel sl-comparison" aria-label={isEn ? 'Compare channels' : 'So sánh các kênh'}>
                <div className="sl-heading">
                  <h2>{isEn ? 'Compare channels · in selected order' : 'So sánh kênh · theo thứ tự đã chọn'}</h2>
                  <Button onClick={() => setCompareOpen(false)}>{isEn ? 'Close comparison' : 'Đóng so sánh'}</Button>
                </div>
                <p className="sl-muted">{isEn ? 'Metrics reflect collected public data for each channel.' : 'Các chỉ số phản ánh dữ liệu đã thu thập của từng kênh.'}</p>
                {selected.length < 2 || selected.length > 5 ? (
                  <p>{isEn ? 'Select 2 to 5 channels to compare.' : 'Chọn từ 2 đến 5 kênh để so sánh.'}</p>
                ) : comparison.status === 'loading' ? (
                  <Skeleton active />
                ) : comparison.status === 'error' ? (
                  <Alert type="error" title={isEn ? 'Unable to load comparison data.' : 'Không thể lấy dữ liệu so sánh.'} action={<Button onClick={() => void comparison.reload()}>{isEn ? 'Retry' : 'Thử lại so sánh'}</Button>} />
                ) : (
                  comparison.data && <ShortlistComparison data={comparison.data} />
                )}
              </section>
            )}
            <footer className={selected.length > 0 ? 'sl-action-bar is-floating' : 'sl-action-bar'} aria-label={isEn ? 'Shortlist actions' : 'Thao tác danh sách đã chọn'}>
              <div className="sl-action-summary">
                {(() => {
                  if (!selected.length) return <strong>{isEn ? 'No channels selected' : 'Chưa đánh dấu kênh'}</strong>;
                  const selectedCost = selected
                    .map(r => r.actualFee ?? r.estimatedFeeMax ?? r.estimatedFeeMin ?? 0)
                    .reduce((sum, v) => sum + (Number.isFinite(v) ? v : 0), 0);
                  const budget = campaign.totalBudget ?? campaign.budgetMax ?? campaign.budgetMin;
                  const over = typeof budget === 'number' && budget > 0 && selectedCost > budget;
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <strong>{isEn ? `Selected ${selected.length} channels` : `Đã chọn ${selected.length} kênh`}</strong>
                      {selectedCost > 0 && (
                        <span
                          style={{ fontSize: 13, color: over ? '#D97706' : '#059669', fontWeight: 600 }}
                          title={isEn ? 'Reference estimate based on market range; final fee will be confirmed upon invitation.' : 'Mức chi phí tham khảo theo khoảng giá thị trường; giá chính thức sẽ chốt khi gửi lời mời.'}
                        >
                          · {isEn ? 'Ref:' : 'Tham khảo:'} ~{selectedCost.toLocaleString(isEn ? 'en-US' : 'vi-VN')} ₫
                          {budget ? ` / ${budget.toLocaleString(isEn ? 'en-US' : 'vi-VN')} ₫` : ''}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>
              <div className="sl-action-buttons">
                {selected.length > 0 && (
                  <>
                    <Button
                      disabled={selected.length < 2 || selected.length > 5 || !!busy}
                      onClick={() => navigate('/creators/shortlist/compare', {
                        state: { campaignId, creatorIds: selected.map(row => row.creatorId) },
                      })}
                    >
                      {isEn ? `Compare (${selected.length}/2–5)` : `So sánh (${selected.length}/2–5 kênh)`}
                    </Button>
                    <Button disabled={!!busy} onClick={() => { setSelection({ context, items: [] }); setCompareOpen(false); }}>{isEn ? 'Clear' : 'Bỏ chọn'}</Button>
                  </>
                )}
                {((matchingEvaluation && canViewRecommendations) || canStartRecommendations) && (
                  <Button
                    type="primary"
                    loading={checkingPreflight}
                    disabled={!!busy || evaluation.status === 'loading'}
                    onClick={() => {
                      if (matchingEvaluation && canViewRecommendations) viewMatchingEvaluation();
                      else void openRecommendations();
                    }}
                  >
                    {matchingEvaluation && canViewRecommendations
                      ? (isEn ? 'View existing AI results' : 'Xem kết quả AI đã có')
                      : selected.length > 0
                        ? (isEn ? `Run AI Picks (${selected.length})` : `Chạy Gợi ý AI (${selected.length} kênh)`)
                        : (isEn ? `Run AI Picks (${scopeIds.length})` : `Chạy Gợi ý AI (${scopeIds.length} kênh)`)}
                    <ArrowRightOutlined />
                  </Button>
                )}
              </div>
            </footer>
          </>
        )}

        <AiPreflightModal
          open={!!preflightState}
          data={preflightState?.data ?? null}
          quotaText={quotaText}
          creatorNames={Object.fromEntries(
            (evaluation.data?.records ?? list.data?.items ?? []).map((r: ShortlistRecord) => [
              r.creatorId,
              r.creatorName || (r.userName ? `@${r.userName.replace(/^@+/, '')}` : ''),
            ])
          )}
          onExcludeCreator={creatorId => {
            setPreflightState(prev => {
              if (!prev) return null;
              const nextItems = prev.data.items.filter(it => it.creatorId !== creatorId);
              const nextIds = prev.ids.filter(id => id !== creatorId);
              return {
                ids: nextIds,
                data: {
                  ...prev.data,
                  totalCandidates: nextItems.length,
                  eligibleCount: nextItems.filter(it => it.status === 'ELIGIBLE').length,
                  pendingDataCount: nextItems.filter(it => it.status !== 'ELIGIBLE' && it.status !== 'INELIGIBLE').length,
                  ineligibleCount: nextItems.filter(it => it.status === 'INELIGIBLE').length,
                  items: nextItems,
                },
              };
            });
            setSelection(prev => ({
              context: prev.context,
              items: prev.items.filter(item => item.creatorId !== creatorId),
            }));
          }}
          onCancel={() => setPreflightState(null)}
          onConfirm={() => {
            if (!campaign || !preflightState) return;
            const { ids } = preflightState;
            setPreflightState(null);
            proceedToRecommendation(campaign.id, ids);
          }}
        />

        <Modal
          title={isEn ? 'Notes & priority' : 'Ghi chú và ưu tiên'}
          open={edit?.context === context}
          onCancel={() => { if (!busy) setEdit(null); }}
          footer={null}
          destroyOnHidden
        >
          <Form
            form={editForm}
            layout="vertical"
            onFinish={values => {
              if (edit?.context === context) {
                void mutate(edit.item.id, () => shortlistService.update(campaignId, edit.item.id, { priority: values.priority, note: values.note }), isEn ? 'Priority and notes saved.' : 'Đã lưu ưu tiên và ghi chú vào hệ thống.');
              }
            }}
          >
            <Form.Item name="priority" label={isEn ? 'Priority' : 'Ưu tiên'} rules={[{ required: true }]}><Select options={priorities} /></Form.Item>
            <Form.Item name="note" label={isEn ? 'Note' : 'Ghi chú'}><Input.TextArea rows={4} /></Form.Item>
            <Button type="primary" htmlType="submit" loading={!!busy}>{isEn ? 'Save changes' : 'Lưu thay đổi'}</Button>
          </Form>
        </Modal>
            </>
      </div>
    </ConfigProvider>
  );
}
