import KpiProgress from '../collaboration/KpiProgress';
import { Alert, Button, Card, Empty, Select, Space, Spin, Table, Tag, Typography } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { campaignService } from '../../services/api/campaignService';
import { rememberCampaign } from '../../services/campaignContext';
import { invalidateBrandKey, peekBrandCache, runBrandCached } from '../../services/brandCache';
import { useRealtimePageSync } from '../../hooks/useRealtimePageSync';
import type { CampaignResponse } from '../../types/api/campaign.types';
import { campaignHistoryService } from '../../services/api/campaignHistoryService';
import type { CampaignLearningSummary } from '../../types/api/campaignHistory.types';
import { collaborationService } from '../../services/api/collaborationService';
import type { CollaborationSummary, ExecutionSnapshot } from '../../types/api/collaboration.types';
import { StatusTag, RetryAlert, collaborationReadError } from '../collaboration/CollaborationExecutionPanel';
import { channelLabel, formatMoney } from '../collaboration/ExecutionForms';
import { FeesOverview } from '../collaboration/OperationsTables';
import { acceptanceReadiness } from '../collaboration/collaborationProgress';
import { useCollaborationPermissions } from '../collaboration/useCollaborationPermissions';
import CampaignOutcomeReport from '../history/CampaignOutcomeReport';
import { CampaignBriefContexts } from '../history/CampaignHistoryDetail';
import DuplicateBriefModal from '../history/DuplicateBriefModal';
import { HistoryReadState, historyMoney, historyNumber, historyPercent, historyRatio, useHistoryRead } from '../history/historyView';
import AllCampaignsReport from './AllCampaignsReport';
import { PerformanceOverviewSection } from './PerformanceCharts';
import {
  CampaignLearningRecordCard,
  CreatorInvestmentMatrixCard,
  DataReliabilityCard,
  GoalAwareKpiStrip,
} from './PerformanceIntelligencePanels';
import { WinningInsightCard } from './WinningInsightCard';
import { buildCampaignSelectOptions, filterCampaignOption } from '../../utils/campaignSelect';
import { useRegisterCopilotContext } from '../../features/copilot';
import './PerformancePage.css';

function CollaborationResults({ id }: { id: string }) {
  const load = useCallback((signal: AbortSignal) => collaborationService.execution(id, signal), [id]);
  const { result, retry } = useHistoryRead(load);
  const permissions = useCollaborationPermissions();
  if (result.status === 'loading') return <Spin />;
  if (result.status === 'error') {
    const error = collaborationReadError(result.error);
    return error.retryable ? <RetryAlert error={error.message} retry={retry} />
      : <Alert showIcon type="warning" title={error.message} />;
  }

  const snapshot = result.data;
  const latest = snapshot.outcomeRevisions[snapshot.outcomeRevisions.length - 1];
  const activeAcceptance = snapshot.acceptances.find(entry => !entry.reopenedAt);
  const canReview = snapshot.status === 'AWAITING_REVIEW' && !snapshot.review
    && !!activeAcceptance && snapshot.outcomeRevisions.some(entry => entry.revision === activeAcceptance.outcomeRevision)
    && permissions.has('RECORD_OWN_CREATOR_REVIEW');
  const canAccept = snapshot.status === 'IN_PROGRESS' && snapshot.campaignStatus === 'ACTIVE'
    && permissions.has('RECORD_OWN_OUTCOME') && acceptanceReadiness(snapshot, latest).issues.length === 0;

  return <Space orientation="vertical" style={{ width: '100%' }}>
    <FeesOverview snapshot={snapshot} latest={latest} />
    <KpiProgress data={snapshot} />
    {snapshot.status === 'IN_PROGRESS' && !latest && <Typography.Text type="secondary">
      Chờ Creator ghi nhận bài đăng và kết quả cho ấn phẩm đã duyệt.
    </Typography.Text>}
    {(canAccept || canReview) && <Link to="/collaboration/detail?tab=kpi" state={{ collaborationId: id }}>
      {canReview ? 'Đánh giá cuối' : 'Nghiệm thu'}
    </Link>}
  </Space>;
}

function CampaignCollaborations({ campaignId }: { campaignId: string }) {
  const load = useCallback((signal: AbortSignal) => collaborationService.listBrand(campaignId, signal), [campaignId]);
  const { result, retry } = useHistoryRead(load);
  return <Card className="perf-table-card" title="Hợp tác của chiến dịch">
    {result.status === 'loading' ? <Spin description="Đang tải hợp tác" />
      : result.status === 'error' ? (() => {
        const error = collaborationReadError(result.error);
        return error.retryable ? <RetryAlert error={error.message} retry={retry} />
          : <Alert showIcon type="warning" title={error.message} />;
      })()
      : <Table<CollaborationSummary> rowKey="id" dataSource={result.data} size="middle"
        pagination={result.data.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
        locale={{ emptyText: 'Chiến dịch chưa có hợp tác.' }}
        expandable={{ expandedRowRender: row => <CollaborationResults id={row.id} /> }}
        columns={[
          {
            title: 'Nhà sáng tạo',
            render: (_, row) => (
              <div className="perf-creator-cell">
                <strong>{row.creatorName || row.channels?.map(channel => channel.creatorName || channel.username).filter(Boolean).join(', ') || '—'}</strong>
                {row.channelName && <span className="perf-cell-sub">{row.channelName}</span>}
              </div>
            ),
          },
          {
            title: 'Kênh',
            render: (_, row) => row.channels?.length
              ? row.channels.map(channelLabel).join(', ')
              : (row.platform || '—'),
          },
          {
            title: 'Phí đã chốt',
            render: (_, row) => <strong>{formatMoney(row.agreedFee, row.currency).replace(/\s*VND$/, ' đ')}</strong>,
          },
          {
            title: 'Kết quả',
            render: (_, row) => (
              <Tag color={row.hasOutcome ? 'green' : 'default'} style={{ margin: 0 }}>
                {row.hasOutcome ? 'Đã ghi nhận' : 'Chưa có'}
              </Tag>
            ),
          },
          {
            title: 'Đánh giá cuối',
            render: (_, row) => (
              <Tag color={row.hasReview ? 'purple' : 'default'} style={{ margin: 0 }}>
                {row.hasReview ? 'Đã đánh giá' : 'Chưa đánh giá'}
              </Tag>
            ),
          },
          { title: 'Trạng thái', render: (_, row) => <StatusTag status={row.status} /> },
          {
            title: 'Thao tác',
            render: (_, row) => (
              <Link className="perf-action-link" to="/collaboration/detail?tab=kpi" state={{ collaborationId: row.id }}>
                {row.status === 'AWAITING_REVIEW' ? 'Nghiệm thu & đánh giá' : 'Xem kết quả'}
              </Link>
            ),
          },
        ]} />}
  </Card>;
}

function compactMoney(value: number | null | undefined): string {
  if (value == null) return '—';
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value / 1_000_000_000)} tỷ đ`;
  }
  if (abs >= 1_000_000) {
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value / 1_000_000)} tr đ`;
  }
  return historyMoney(value, 'VND');
}

function compactCount(value: number | null | undefined): string {
  if (value == null) return '—';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value / 1_000_000)} triệu`;
  }
  if (abs >= 1_000) {
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value / 1_000)}k`;
  }
  return historyNumber(value, 0);
}

function CampaignReport({
  campaignId,
  campaigns,
  onSelectCampaign,
}: {
  campaignId: string;
  campaigns: CampaignResponse[];
  onSelectCampaign: (id?: string) => void;
}) {
  const load = useCallback((signal: AbortSignal) => campaignHistoryService.detail(campaignId, signal), [campaignId]);
  const { result, retry } = useHistoryRead(load);
  useRealtimePageSync(retry, true, { syncOnFocus: false });
  const permissions = useCollaborationPermissions();
  const [activeTab, setActiveTab] = useState<'overview' | 'metrics' | 'collaborations' | 'brief'>('overview');
  const [copy, setCopy] = useState<{ contextId?: string; version?: number | null }>();
  const canDuplicate = permissions.has('CREATE_CAMPAIGN');
  const canManageCollaborations = permissions.has('MANAGE_OWN_COLLABORATION');
  const [collaborations, setCollaborations] = useState<CollaborationSummary[]>([]);
  const [snapshots, setSnapshots] = useState<Record<string, ExecutionSnapshot>>({});
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [learningSummary, setLearningSummary] = useState<CampaignLearningSummary | null>(() =>
    peekBrandCache<CampaignLearningSummary>(`history:learning:${campaignId}`)?.value ?? null,
  );
  const [learningLoading, setLearningLoading] = useState(false);
  const [learningError, setLearningError] = useState<string | undefined>();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLearningLoading(true);
    setLearningError(undefined);
    runBrandCached(
      `history:learning:${campaignId}`,
      () => campaignHistoryService.learningSummary(campaignId, signal),
      { tags: ['history', `campaign:${campaignId}`, 'collaboration'] },
    )
      .then(data => {
        if (!signal.aborted) setLearningSummary(data);
      })
      .catch(() => {
        if (!signal.aborted) setLearningError('Không thể tải hồ sơ học hỏi M1 cho chiến dịch.');
      })
      .finally(() => {
        if (!signal.aborted) setLearningLoading(false);
      });
    return () => controller.abort();
  }, [campaignId]);

  useEffect(() => {
    if (!canManageCollaborations) return;
    const controller = new AbortController();
    const { signal } = controller;
    setCollaborations([]);
    setSnapshots({});
    setInsightsLoading(true);

    async function loadInsights() {
      try {
        const list = await collaborationService.listBrand(campaignId, signal);
        if (signal.aborted) return;
        setCollaborations(list);
        const targets = list.filter(row => row.hasOutcome || ['COMPLETED', 'AWAITING_REVIEW'].includes(row.status));
        const loaded: Record<string, ExecutionSnapshot> = {};
        for (let i = 0; i < targets.length && !signal.aborted; i += 5) {
          const batch = await Promise.allSettled(
            targets.slice(i, i + 5).map(row => collaborationService.execution(row.id, signal)),
          );
          for (const res of batch) {
            if (res.status === 'fulfilled') loaded[res.value.id] = res.value;
          }
        }
        if (!signal.aborted) setSnapshots(loaded);
      } catch {
        // Non-blocking: overview charts still render from HistoryDetail.
      } finally {
        if (!signal.aborted) setInsightsLoading(false);
      }
    }

    void loadInsights();
    return () => controller.abort();
  }, [campaignId, canManageCollaborations]);

  const tabs = [
    { key: 'overview' as const, label: 'Tổng quan & Chỉ số' },
    { key: 'metrics' as const, label: 'Bảng chỉ số & Xuất Excel' },
    ...(permissions.has('MANAGE_OWN_COLLABORATION')
      ? [{ key: 'collaborations' as const, label: 'Hợp tác theo đối tác' }]
      : []),
    { key: 'brief' as const, label: 'Brief & Phiên bản' },
  ];

  const report = result.status === 'ready' ? result.data.report : undefined;
  const currentCampaign = result.status === 'ready' ? result.data.currentCampaign : undefined;
  const m = report?.metrics;
  const valOf = (metric?: { availability?: string; value?: number | null }) =>
    metric && metric.availability === 'AVAILABLE' && metric.value != null ? metric.value : null;
  const actualCost = valOf(m?.actualCost);
  const committedFee = valOf(m?.committedFee);
  const primarySpend = actualCost ?? committedFee;
  const totalBudget = currentCampaign?.totalBudget ?? null;
  const budgetRatio = totalBudget && totalBudget > 0 && primarySpend != null ? historyPercent(primarySpend / totalBudget, 1) : null;
  const views = valOf(m?.views);
  const engagements = valOf(m?.engagements);
  const er = views && views > 0 && engagements != null ? historyPercent(engagements / views, 2) : '—';
  const gmv = valOf(m?.gmv);
  const revenue = valOf(m?.revenue);
  const roas = valOf(m?.roas);
  const roi = valOf(m?.roi);
  const cpm = valOf(m?.cpm);
  const netGain = revenue != null && actualCost != null ? revenue - actualCost : null;

  return <div className="history-stack perf-report-stack">
    <section className="perf-portfolio-hero" aria-label="Tổng quan báo cáo chiến dịch">
      <div className="perf-hero-top">
        <div className="perf-hero-title-block">
          <div className="perf-hero-title-line">
            <h1 className="perf-main-title">Báo cáo &amp; Hiệu suất chiến dịch</h1>
            {report && (
              <span className="perf-reconciled-pill is-green">
                <span><strong>{report.eligibleCount}/{report.completedCount} hợp tác</strong> đủ điều kiện</span>
              </span>
            )}
          </div>
        </div>

        <div className="perf-hero-actions">
          {canDuplicate && result.status === 'ready' && (
            <Button
              className="perf-reuse-btn"
              icon={<Copy size={13} />}
              onClick={() => setCopy({})}
            >
              Dùng lại brief
            </Button>
          )}
          <Link
            className="perf-history-btn"
            to={{ pathname: '/campaign-history', search: `?campaign=${encodeURIComponent(campaignId)}` }}
          >
            Lịch sử chiến dịch
          </Link>
        </div>
      </div>

      <div className="perf-hero-filters">
        <Select
          showSearch
          allowClear
          optionFilterProp="label"
          filterOption={filterCampaignOption}
          placeholder="Chọn chiến dịch"
          value={campaignId}
          className="perf-hero-filter-campaign"
          options={buildCampaignSelectOptions(campaigns, {
            label: `Toàn bộ chiến dịch (${campaigns.length})`,
            value: ALL_CAMPAIGNS_KEY,
          })}
          onChange={value => onSelectCampaign(value)}
        />
      </div>

      {report && (
        <div className="perf-hero-kpis">
          <div className="perf-hero-kpi">
            <span className="perf-hero-kpi-label">{actualCost != null || committedFee == null ? 'Chi phí thực tế' : 'Phí cam kết'}</span>
            <strong className="perf-hero-kpi-value">{compactMoney(primarySpend)}</strong>
            <span className="perf-hero-kpi-sub">
              {budgetRatio != null && totalBudget != null ? `Đã dùng ${budgetRatio} / ${compactMoney(totalBudget)}` : `Ngân sách ${compactMoney(totalBudget)}`}
            </span>
          </div>
          <div className="perf-hero-kpi">
            <span className="perf-hero-kpi-label">Tổng lượt xem</span>
            <strong className="perf-hero-kpi-value">{compactCount(views)}</strong>
            <span className="perf-hero-kpi-sub">
              {engagements != null ? `${historyNumber(engagements, 0)} tương tác · ER ${er}` : `ER ${er}`}
            </span>
          </div>
          <div className="perf-hero-kpi">
            <span className="perf-hero-kpi-label">{gmv != null || revenue == null ? 'Giá trị đơn hàng (GMV)' : 'Doanh thu thuần'}</span>
            <strong className="perf-hero-kpi-value is-purple">{compactMoney(gmv != null || revenue == null ? gmv : revenue)}</strong>
            <span className={`perf-hero-kpi-sub ${netGain != null && netGain >= 0 ? 'is-green' : ''}`}>
              {revenue != null
                ? `Thuần ${compactMoney(revenue)}${netGain != null ? ` (${netGain >= 0 ? '+' : ''}${compactMoney(netGain)})` : ''}`
                : 'Chưa ghi nhận doanh thu thuần'}
            </span>
          </div>
          <div className="perf-hero-kpi">
            <span className="perf-hero-kpi-label">Hiệu quả (ROAS)</span>
            <strong className="perf-hero-kpi-value is-green">{roas != null ? `${historyRatio(roas, 1)}×` : '—'}</strong>
            <span className="perf-hero-kpi-sub">
              {`ROI ${historyPercent(roi, 1, true)} · CPM ${cpm != null ? compactMoney(cpm) : '—'}`}
            </span>
          </div>
        </div>
      )}
    </section>

    <div className="perf-underline-tabs" role="tablist" aria-label="Mục báo cáo hiệu suất">
      {tabs.map(item => (
        <button
          key={item.key}
          type="button"
          role="tab"
          aria-selected={activeTab === item.key}
          className={`perf-underline-tab ${activeTab === item.key ? 'is-active' : ''}`}
          onClick={() => setActiveTab(item.key)}
        >
          {item.label}
        </button>
      ))}
    </div>

    {activeTab === 'overview' && (
      result.status === 'ready' ? (
        <div className="history-stack perf-report-stack">
          <GoalAwareKpiStrip detail={result.data} />
          <PerformanceOverviewSection
            detail={result.data}
            collaborations={collaborations}
            snapshots={snapshots}
            insightsLoading={insightsLoading}
            onViewMetrics={() => setActiveTab('metrics')}
          />
          <WinningInsightCard
            detail={result.data}
            collaborations={collaborations}
            snapshots={snapshots}
            loading={insightsLoading}
          />
          <CreatorInvestmentMatrixCard
            detail={result.data}
            collaborations={collaborations}
            snapshots={snapshots}
            loading={insightsLoading}
          />
          <div className="perf-intelligence-two-col">
            <DataReliabilityCard detail={result.data} snapshots={snapshots} />
            <CampaignLearningRecordCard
              summary={learningSummary}
              detail={result.data}
              loading={learningLoading}
            />
          </div>
          {(Boolean(result.data.campaignFinancialSummaries?.length) || (gmv == null && revenue == null)) && (
            <CampaignOutcomeReport
              detail={result.data}
              mode="financial"
              canRecordCampaignSummary={permissions.has('RECORD_OWN_OUTCOME')}
            />
          )}
        </div>
      ) : (
        <HistoryReadState result={result} retry={retry} missing="Không tìm thấy báo cáo của chiến dịch." />
      )
    )}

    {activeTab === 'collaborations' && permissions.has('MANAGE_OWN_COLLABORATION') && (
      <CampaignCollaborations campaignId={campaignId} />
    )}

    {activeTab === 'metrics' && (
      result.status === 'ready' ? (
        <CampaignOutcomeReport detail={result.data} mode="metrics" />
      ) : (
        <HistoryReadState result={result} retry={retry} missing="Không tìm thấy báo cáo của chiến dịch." />
      )
    )}

    {activeTab === 'brief' && (
      result.status === 'ready' ? (
        <CampaignBriefContexts
          detail={result.data}
          duplicate={canDuplicate ? context => setCopy({ contextId: context.id, version: context.version }) : undefined}
        />
      ) : (
        <HistoryReadState result={result} retry={retry} missing="Không tìm thấy brief của chiến dịch." />
      )
    )}

    {copy && canDuplicate && result.status === 'ready' && (
      <DuplicateBriefModal
        campaignId={result.data.currentCampaign.id}
        contextId={copy.contextId}
        contextVersion={copy.version}
        onClose={() => setCopy(undefined)}
      />
    )}
  </div>;
}

const ALL_CAMPAIGNS_KEY = 'all';

export default function PerformancePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const load = useCallback(
    () => runBrandCached('perf:campaigns', () => campaignService.getAllCampaigns(), { ttl: 60_000, tags: ['campaigns', 'performance'] }),
    [],
  );
  const { result, retry } = useHistoryRead(load);
  const syncCampaigns = useCallback(() => {
    invalidateBrandKey('perf:campaigns');
    retry();
  }, [retry]);
  useRealtimePageSync(syncCampaigns, true, { syncOnFocus: false });
  const cachedCampaigns = peekBrandCache<CampaignResponse[]>('perf:campaigns')?.value;
  const campaigns = result.status === 'ready' ? result.data : (cachedCampaigns ?? []);
  const locationState = location.state && typeof location.state === 'object'
    ? location.state as { campaignId?: string }
    : undefined;
  const searchParams = new URLSearchParams(location.search);
  const queryCampaign = searchParams.get('campaign') || searchParams.get('campaignId');
  const rawId = locationState?.campaignId || (queryCampaign && queryCampaign !== ALL_CAMPAIGNS_KEY ? queryCampaign : undefined);
  const isAllMode = !rawId || rawId === ALL_CAMPAIGNS_KEY;
  const campaign = !isAllMode ? campaigns.find(item => item.id === rawId) : undefined;
  const fallbackCampaignId = campaign?.id ?? campaigns[0]?.id;

  useRegisterCopilotContext({
    domain: 'COLLABORATION_PERFORMANCE',
    workflow: 'WF-03',
    pageKey: '/performance',
    campaignId: fallbackCampaignId,
    entityType: fallbackCampaignId ? 'CAMPAIGN_REPORT' : undefined,
    entityId: fallbackCampaignId,
    label: campaign ? `Báo cáo Hiệu quả · ${campaign.name}` : 'Báo cáo Hiệu quả & ROI',
  });

  useEffect(() => {
    if (!queryCampaign) return;
    navigate(location.pathname, {
      replace: true,
      state: queryCampaign !== ALL_CAMPAIGNS_KEY ? { campaignId: queryCampaign } : {},
    });
  }, [queryCampaign, location.pathname, navigate]);

  const selectCampaign = useCallback((id?: string) => {
    if (id && id !== ALL_CAMPAIGNS_KEY) rememberCampaign(id);
    navigate('/performance', {
      replace: true,
      state: id && id !== ALL_CAMPAIGNS_KEY ? { campaignId: id } : {},
    });
  }, [navigate]);

  return <main className="performance-report history-stack">
    {result.status === 'loading' && !cachedCampaigns?.length ? <div className="perf-loading-box"><Spin description="Đang tải chiến dịch" /></div>
      : result.status === 'error' && !cachedCampaigns?.length ? <RetryAlert error="Không tải được danh sách chiến dịch." retry={retry} />
      : !campaigns.length ? <Empty description="Chưa có chiến dịch." /> : <>
        {isAllMode ? (
          <AllCampaignsReport
            campaigns={campaigns}
            onSelectCampaign={selectCampaign}
          />
        ) : campaign ? (
          <CampaignReport
            key={campaign.id}
            campaignId={campaign.id}
            campaigns={campaigns}
            onSelectCampaign={selectCampaign}
          />
        ) : (
          <Alert
            showIcon
            type="warning"
            title="Chiến dịch trong đường dẫn không còn khả dụng. Hãy chọn một chiến dịch khác hoặc xem toàn bộ chiến dịch."
            action={
              <Button size="small" onClick={() => selectCampaign(ALL_CAMPAIGNS_KEY)}>
                Xem toàn bộ chiến dịch
              </Button>
            }
          />
        )}
      </>}
  </main>;
}
