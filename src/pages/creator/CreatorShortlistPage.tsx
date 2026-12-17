import ShortlistCreatorCard from './components/ShortlistCreatorCard';
import CampaignImage from '../../components/common/CampaignImage';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, Button, Checkbox, ConfigProvider, Empty, Form, Input, Modal, Pagination, Select, Skeleton, message } from 'antd';
import viVN from 'antd/locale/vi_VN';
import { ArrowLeftOutlined, ArrowRightOutlined, SearchOutlined } from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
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
const errorText = (error: unknown) => {
  const err = error as { response?: { status?: number }; message?: string };
  return err.response?.status === 403 ? 'Bạn không có quyền thực hiện thao tác này.' : err.response?.status === 404 ? 'Không tìm thấy dữ liệu thuộc tài khoản hiện tại.' : err.response?.status === 409 ? 'Dữ liệu đã thay đổi. Vui lòng tải lại và thử lại.' : 'Không thể thực hiện yêu cầu. Vui lòng thử lại.';
};
const priorities = [{ value: 'HIGH', label: 'Cao' }, { value: 'MEDIUM', label: 'Trung bình' }, { value: 'LOW', label: 'Thấp' }];
const statuses: Record<ShortlistStatus, string> = { SAVED: 'Mới lưu', READY_TO_CONTACT: 'Chờ gửi lời mời', CONTACTED: 'Đã gửi lời mời', REMOVED: 'Đã bỏ khỏi danh sách' };

export default function CreatorShortlistPage() {
  const location = useLocation(), navigate = useNavigate();
  const session = useSyncExternalStore(subscribeAuthSession, authScope);
  const sessionId = getAuthSessionId();
  const canManage = !!getStoredUser()?.permissions?.includes('MANAGE_OWN_SHORTLIST');
  const campaignQuery = useCallback(() => shortlistService.campaigns(), [session]);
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
  const query = useCallback(() => shortlistService.list(campaignId, params), [campaignId, params, session]);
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
    ? `Còn ${Math.max(0, activeSub.plan.recommendationQuota - activeSub.usedRecommendationQuota)} lượt đến ${new Date(activeSub.expirationDate).toLocaleDateString('vi-VN')}`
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
      if (!requested.length || requested.some(id => !activeIds.includes(id))) { message.warning('Chọn kênh đang lưu trước khi đánh giá.'); return; }
      const preflight = await aiRecommendationService.preflightCheck(campaign.id, requested);
      if (live.current !== context) return;
      setPreflightState({ data: preflight, ids: requested });
    } catch (error) { message.error(getErrorMessage(error, 'Chưa kiểm tra được điều kiện chạy AI. Không có lượt AI nào được chạy.')); }
    finally {
      setCheckingPreflight(false);
      recommendationNavigationLock.current = false;
    }
  };



  const toggle = (item: ShortlistRecord, checked: boolean) => {
    if (checked && selected.length >= 100) { message.warning('Mỗi lần chỉ xử lý tối đa 100 kênh. Bỏ chọn một kênh trước.'); return; }
    setSelection(previous => ({ context, items: checked ? [...(previous.context === context ? previous.items : []), item]
      : previous.items.filter(row => row.creatorId !== item.creatorId) }));
  };

  const mutate = async (key: string, work: () => Promise<unknown>, success: string) => {
    const active = context; setBusy(key);
    try { await work(); if (live.current !== active) return; message.success(success); setEdit(null); await list.reload(); if (compareOpen && selected.length >= 2) await comparison.reload(); return true; }
    catch (error) { if (live.current === active) message.error(errorText(error)); return false; }
    finally { if (live.current === active) setBusy(null); }
  };

  const restore = async (item: ShortlistRecord) => {
    const active = context; setBusy(item.id);
    try {
      const result = await shortlistService.add(campaignId, { creatorId: item.creatorId, priority: item.priority, note: item.note ?? undefined });
      if (live.current !== active) return;
      message.info(result.action === 'RESTORED' ? 'Đã khôi phục kênh vào danh sách.' : result.action === 'ALREADY_EXISTS' ? 'Kênh đã có trong danh sách.' : 'Đã thêm kênh vào danh sách.'); await list.reload();
    } catch (error) { if (live.current === active) message.error(errorText(error)); }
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

  if (!canManage) return <div className="sl-page"><Alert type="info" title="Bạn không có quyền quản lý danh sách đã chọn." /></div>;
  return (
    <ConfigProvider locale={viVN}>
      <div className="sl-page">
        <header className="sl-heading">
          <div>
            <h1>Danh sách đã chọn</h1>
          </div>
        </header>
        {campaigns.status === 'loading' ? (
          <Skeleton active />
        ) : campaigns.status === 'error' ? (
          <Alert type="error" title="Không thể tải chiến dịch." action={<Button onClick={() => void campaigns.reload()}>Thử lại</Button>} />
        ) : campaigns.data?.length === 0 ? (
          <Empty description="Chưa có chiến dịch" />
        ) : !campaign ? (
          <section className="sl-panel"><Empty description={campaignId ? 'Không tìm thấy chiến dịch hiện tại hoặc bạn không có quyền truy cập.' : 'Chọn chiến dịch trước khi xem danh sách đã lưu.'} />
            <Button onClick={() => navigate('/campaigns')}>Về danh sách chiến dịch</Button>
          </section>
        ) : (
          <>
            <section className="sl-panel sl-campaign-context">
              <div className="sl-campaign-context-main">
                <CampaignImage src={campaign.imageUrl} className="sl-campaign-thumb" />
                <div>
                  <span className="sl-campaign-label">CHIẾN DỊCH HIỆN TẠI</span>
                  <h2>{campaign.name}</h2>
                </div>
              </div>
              <Button icon={<ArrowLeftOutlined />} onClick={backToDiscovery}>Thêm từ Khám phá</Button>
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
                <section className="sl-kpi-strip" aria-label="Tổng quan danh sách đã chọn">
                  <div className={`sl-kpi-tile ${isTargetMet ? 'is-emerald' : ''}`}>
                    <span className="sl-kpi-lbl">ỨNG VIÊN ĐÃ LƯU</span>
                    <strong className="sl-kpi-val">
                      {savedCount} kênh
                    </strong>
                    <span className="sl-kpi-sub">
                      {isTargetMet
                        ? `Đạt chỉ tiêu tuyển (${targetCount} kênh)`
                        : targetCount
                          ? `Mục tiêu: ${targetCount} kênh · Cần thêm ${remainingToTarget}`
                          : 'Đang thu thập ứng viên'}
                    </span>
                  </div>
                  <div className="sl-kpi-tile is-violet">
                    <span className="sl-kpi-lbl">TƯƠNG TÁC TRUNG BÌNH</span>
                    <strong className="sl-kpi-val">{avgErText}</strong>
                    <span className="sl-kpi-sub">
                      {erValues.length > 0 ? `Tính trên ${erValues.length} kênh có dữ liệu` : 'Chưa có dữ liệu ER'}
                    </span>
                  </div>
                  <div className={`sl-kpi-tile ${!isCandidatePool && isOverBudget ? 'is-warning' : ''}`}>
                    <span className="sl-kpi-lbl">{isCandidatePool ? 'CHI PHÍ THAM KHẢO TB / KÊNH' : 'TỔNG CHI PHÍ THAM KHẢO'}</span>
                    <strong className={`sl-kpi-val ${feeValues.length === 0 ? 'is-muted' : ''}`}>
                      {feeValues.length === 0
                        ? 'Chưa có báo giá'
                        : isCandidatePool
                          ? `~${avgFee.toLocaleString('vi-VN')} ₫`
                          : `~${totalEstimatedCost.toLocaleString('vi-VN')} ₫`}
                    </strong>
                    <span className="sl-kpi-sub">
                      {isCandidatePool
                        ? (campaignBudget
                            ? `Ngân sách: ${campaignBudget.toLocaleString('vi-VN')} ₫ (tuyển ${targetCount} kênh)`
                            : `Tham khảo từ ${feeValues.length} kênh (chưa phải giá chốt)`)
                        : isOverBudget && campaignBudget
                          ? `Tham khảo vượt ngân sách (${campaignBudget.toLocaleString('vi-VN')} ₫)`
                          : campaignBudget
                            ? `Ngân sách: ${campaignBudget.toLocaleString('vi-VN')} ₫`
                            : 'Mức tham khảo thị trường, chưa phải báo giá chốt'}
                    </span>
                  </div>
                  <div className={`sl-kpi-tile ${isReadyForAi ? 'is-emerald' : ''}`}>
                    <span className="sl-kpi-lbl">TRẠNG THÁI SẴN SÀNG</span>
                    <strong className="sl-kpi-val">
                      {isReadyForAi ? 'Đủ điều kiện AI' : savedCount > 0 ? 'Có thể đánh giá AI' : 'Chưa có kênh'}
                    </strong>
                    <span className="sl-kpi-sub">
                      {isReadyForAi ? 'Sẵn sàng chạy gợi ý & so sánh' : 'Lưu thêm kênh để tối ưu kết quả'}
                    </span>
                  </div>
                </section>
              );
            })()}
            <div className="sl-workspace-card">
            <div className="sl-list-header">
              <div className="sl-list-header-top">
                <h2>Kênh đã lưu {list.status === 'success' && <span>{list.data?.totalElements.toLocaleString('vi-VN')}</span>}</h2>
                {(() => {
                  const pageSelectable = (list.data?.items ?? []).filter(item => item.status !== 'REMOVED');
                  const allPageSelected = pageSelectable.length > 0 && pageSelectable.every(item => selected.some(row => row.creatorId === item.creatorId));
                  const somePageSelected = pageSelectable.some(item => selected.some(row => row.creatorId === item.creatorId)) && !allPageSelected;
                  const activeRecords = (evaluation.data?.records ?? []).filter(item => item.status !== 'REMOVED');
                  const pool = activeRecords.length ? activeRecords : pageSelectable;
                  const selectedIdSet = new Set(selected.map(row => row.creatorId));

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
                          Chọn trang này ({pageSelectable.length})
                        </Checkbox>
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
                        <span className="cdiscovery-selected-badge">Đã chọn {selected.length} kênh</span>
                      )}
                    </div>
                  );
                })()}
              </div>
              <div className="sl-list-tools">
                <Input
                  allowClear
                  prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
                  placeholder="Tìm tên kênh, @username, ghi chú..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                />
                <Select
                  aria-label="Lọc nền tảng"
                  placement="bottomLeft"
                  getPopupContainer={trigger => trigger.parentElement || document.body}
                  value={platformFilter}
                  options={[
                    { value: 'ALL', label: 'Mọi nền tảng' },
                    { value: 'TIKTOK', label: 'TikTok' },
                    { value: 'INSTAGRAM', label: 'Instagram' },
                    { value: 'FACEBOOK', label: 'Facebook' },
                  ]}
                  onChange={setPlatformFilter}
                />
                <Select
                  aria-label="Sắp xếp"
                  placement="bottomLeft"
                  getPopupContainer={trigger => trigger.parentElement || document.body}
                  value={sortBy}
                  options={[
                    { value: 'recent', label: 'Mới nhất' },
                    { value: 'priority', label: 'Ưu tiên cao' },
                    { value: 'er', label: 'Tương tác cao' },
                    { value: 'fee_asc', label: 'Giá thấp → cao' },
                    { value: 'followers', label: 'Follower cao' },
                  ]}
                  onChange={setSortBy}
                />
                <Select aria-label="Lọc ưu tiên" placement="bottomLeft" getPopupContainer={trigger => trigger.parentElement || document.body} value={params.priority ?? 'ALL'} options={[{ value: 'ALL', label: 'Mọi ưu tiên' }, ...priorities]} onChange={value => setParams(previous => ({ ...previous, page: 0, priority: value === 'ALL' ? undefined : value as ShortlistPriority }))} />
                <Select aria-label="Lọc trạng thái" placement="bottomLeft" getPopupContainer={trigger => trigger.parentElement || document.body} value={params.status ?? 'ALL'} options={[{ value: 'ALL', label: 'Tất cả trạng thái' }, ...Object.entries(statuses).map(([value, label]) => ({ value, label }))]} onChange={value => setParams(previous => ({ ...previous, page: 0, status: value === 'ALL' ? undefined : value as ShortlistStatus }))} />
              </div>
            </div>
            <div className="sl-workspace-body">
            {!campaignId ? (
              <Empty description="Chọn chiến dịch để xem danh sách" />
            ) : list.status === 'loading' ? (
              <Skeleton active />
            ) : list.status === 'error' ? (
              <Alert type="error" title="Không thể tải danh sách đã chọn." action={<Button onClick={() => void list.reload()}>Thử lại</Button>} />
            ) : !list.data?.items.length ? (
              <Empty description="Chưa có kênh theo bộ lọc này">
                <Button onClick={backToDiscovery}>Khám phá nhà sáng tạo</Button>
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
                  <Empty description="Không tìm thấy kênh nào khớp điều kiện lọc trên trang này">
                    <Button onClick={() => { setSearchTerm(''); setPlatformFilter('ALL'); setSortBy('recent'); }}>
                      Đặt lại bộ lọc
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
                    title={`Danh sách đang có ${totalShortlist} kênh (khuyến nghị giữ tối đa ~50 kênh/chiến dịch)`}
                    description="Bạn có thể lọc bớt các kênh chưa phù hợp trước khi chạy Gợi ý AI để kết quả tập trung và xử lý nhanh hơn."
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
                      const removed = await mutate(item.id, () => shortlistService.remove(campaignId, item.id), 'Đã bỏ kênh khỏi danh sách.');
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
              <section ref={compareSection} className="sl-panel sl-comparison" aria-label="So sánh các kênh">
                <div className="sl-heading">
                  <h2>So sánh kênh · theo thứ tự đã chọn</h2>
                  <Button onClick={() => setCompareOpen(false)}>Đóng so sánh</Button>
                </div>
                <p className="sl-muted">Các chỉ số phản ánh dữ liệu đã thu thập của từng kênh.</p>
                {selected.length < 2 || selected.length > 5 ? (
                  <p>Chọn từ 2 đến 5 kênh để so sánh.</p>
                ) : comparison.status === 'loading' ? (
                  <Skeleton active />
                ) : comparison.status === 'error' ? (
                  <Alert type="error" title="Không thể lấy dữ liệu so sánh." action={<Button onClick={() => void comparison.reload()}>Thử lại so sánh</Button>} />
                ) : (
                  comparison.data && <ShortlistComparison data={comparison.data} />
                )}
              </section>
            )}
            <footer className={selected.length > 0 ? 'sl-action-bar is-floating' : 'sl-action-bar'} aria-label="Thao tác danh sách đã chọn">
              <div className="sl-action-summary">
                {(() => {
                  if (!selected.length) return <strong>Chưa đánh dấu kênh</strong>;
                  const selectedCost = selected
                    .map(r => r.actualFee ?? r.estimatedFeeMax ?? r.estimatedFeeMin ?? 0)
                    .reduce((sum, v) => sum + (Number.isFinite(v) ? v : 0), 0);
                  const budget = campaign.totalBudget ?? campaign.budgetMax ?? campaign.budgetMin;
                  const over = typeof budget === 'number' && budget > 0 && selectedCost > budget;
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <strong>Đã chọn {selected.length} kênh</strong>
                      {selectedCost > 0 && (
                        <span
                          style={{ fontSize: 13, color: over ? '#D97706' : '#059669', fontWeight: 600 }}
                          title="Mức chi phí tham khảo theo khoảng giá thị trường; giá chính thức sẽ chốt khi gửi lời mời."
                        >
                          · Tham khảo: ~{selectedCost.toLocaleString('vi-VN')} ₫
                          {budget ? ` / ${budget.toLocaleString('vi-VN')} ₫` : ''}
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
                      So sánh ({selected.length}/2–5 kênh)
                    </Button>
                    <Button disabled={!!busy} onClick={() => { setSelection({ context, items: [] }); setCompareOpen(false); }}>Bỏ chọn</Button>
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
                      ? 'Xem kết quả AI đã có'
                      : selected.length > 0
                        ? `Chạy Gợi ý AI (${selected.length} kênh)`
                        : `Chạy Gợi ý AI (${scopeIds.length} kênh)`}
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
          title="Ghi chú và ưu tiên"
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
                void mutate(edit.item.id, () => shortlistService.update(campaignId, edit.item.id, { priority: values.priority, note: values.note }), 'Đã lưu ưu tiên và ghi chú vào hệ thống.');
              }
            }}
          >
            <Form.Item name="priority" label="Ưu tiên" rules={[{ required: true }]}><Select options={priorities} /></Form.Item>
            <Form.Item name="note" label="Ghi chú"><Input.TextArea rows={4} /></Form.Item>
            <Button type="primary" htmlType="submit" loading={!!busy}>Lưu thay đổi</Button>
          </Form>
        </Modal>
      </div>
    </ConfigProvider>
  );
}
