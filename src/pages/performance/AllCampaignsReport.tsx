import { Alert, App, Button, Card, Empty, Modal, Pagination, Select, Space, Spin, Table, Tag, Tooltip as AntTooltip } from 'antd';
import { DownloadOutlined, EyeOutlined } from '@ant-design/icons';
import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CircleHelp,
  Coins,
  Eye,
  Layers,
  PieChart as PieChartIcon,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link } from 'react-router-dom';
import { campaignHistoryService } from '../../services/api/campaignHistoryService';
import { invalidateBrandKey, peekBrandCache, runBrandCached } from '../../services/brandCache';
import type { CampaignPlatform, CampaignResponse, CampaignStatus } from '../../types/api/campaign.types';
import type { HistoryDetail, HistoryMetric } from '../../types/api/campaignHistory.types';
import {
  exportAllCampaignsReportXlsx,
  type AllCampaignComparisonRowExport,
  type PortfolioSummaryRowExport,
} from '../history/exportCampaignReportXlsx';
import {
  campaignStates,
  historyMoney,
  historyNumber,
  historyPercent,
  historyRatio,
  StatusTag,
} from '../history/historyView';
import { RetryAlert } from '../collaboration/CollaborationExecutionPanel';
import { useRealtimePageSync } from '../../hooks/useRealtimePageSync';
import CampaignSelect from '../../components/common/CampaignSelect';

const PLATFORM_LABELS: Record<string, string> = {
  TIKTOK: 'TikTok',
  INSTAGRAM: 'Instagram',
  FACEBOOK: 'Facebook',
};

function formatPlatform(raw?: string | null): string {
  if (!raw) return 'Khác';
  const key = raw.trim().toUpperCase();
  return PLATFORM_LABELS[key] ?? 'Khác';
}

function availableNumber(metric?: HistoryMetric): number | null {
  return metric && metric.availability === 'AVAILABLE' && metric.value != null ? metric.value : null;
}

function formatDisplayMoney(value: number | null | undefined): string {
  if (value == null) return '—';
  if (Math.abs(value) >= 1_000_000_000) {
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value / 1_000_000_000)} tỷ ₫`;
  }
  return historyMoney(value, 'VND');
}

function formatAxisVnd(val: number): string {
  if (val === 0) return '0';
  if (Math.abs(val) >= 1_000_000_000) {
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(val / 1_000_000_000)} tỷ`;
  }
  if (Math.abs(val) >= 1_000_000) {
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(val / 1_000_000)} tr`;
  }
  if (Math.abs(val) >= 1_000) {
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(val / 1_000)}k`;
  }
  return String(Math.round(val));
}

function truncateLabel(name: string, max = 22): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

interface ReconciledCampaignRow {
  id: string;
  name: string;
  status: CampaignStatus;
  platforms: string[];
  budget: number | null;
  committedFee: number | null;
  actualCost: number | null;
  gmv: number | null;
  revenue: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  clicks: number | null;
  engagements: number | null;
  erRatio: number | null;
  roas: number | null;
  roi: number | null;
  cpm: number | null;
  cpe: number | null;
  completedCount: number;
  unfinishedCount: number;
  cancelledCount: number;
  terminatedCount: number;
  eligibleCount: number;
  totalCollaborations: number;
  hasSharedFinancialSummary: boolean;
}

function reconcileCampaign(campaign: CampaignResponse, detail?: HistoryDetail): ReconciledCampaignRow {
  const platforms = detail?.currentCampaign?.platforms ?? campaign.platforms ?? [];
  const budget = detail?.currentCampaign?.totalBudget ?? campaign.totalBudget ?? null;

  if (!detail?.report?.metrics) {
    return {
      id: campaign.id,
      name: campaign.name,
      status: campaign.status,
      platforms,
      budget,
      committedFee: null,
      actualCost: null,
      gmv: null,
      revenue: null,
      views: null,
      likes: null,
      comments: null,
      shares: null,
      clicks: null,
      engagements: null,
      erRatio: null,
      roas: null,
      roi: null,
      cpm: null,
      cpe: null,
      completedCount: 0,
      unfinishedCount: 0,
      cancelledCount: 0,
      terminatedCount: 0,
      eligibleCount: 0,
      totalCollaborations: 0,
      hasSharedFinancialSummary: false,
    };
  }

  const { report, campaignFinancialSummaries } = detail;
  const m = report.metrics;
  const latestSummary = campaignFinancialSummaries?.[0];

  const committedFee = availableNumber(m.committedFee);
  const actualCost = availableNumber(m.actualCost) ?? latestSummary?.actualCost ?? null;

  // Prevent double-counting: Brand's campaign-level financial summary overrides per-creator GMV/revenue when recorded
  const gmv = latestSummary?.gmv ?? availableNumber(m.gmv);
  const revenue = latestSummary?.revenue ?? availableNumber(m.revenue);

  const views = availableNumber(m.views);
  const likes = availableNumber(m.likes);
  const comments = availableNumber(m.comments);
  const shares = availableNumber(m.shares);
  const clicks = availableNumber(m.clicks);
  const engagements = availableNumber(m.engagements);

  const erRatio = views != null && views > 0 && engagements != null ? engagements / views : null;
  const roas = latestSummary?.roas
    ?? availableNumber(m.roas)
    ?? (gmv != null && actualCost != null && actualCost > 0 ? gmv / actualCost : null);
  const roi = latestSummary?.roi
    ?? availableNumber(m.roi)
    ?? (revenue != null && actualCost != null && actualCost > 0 ? (revenue - actualCost) / actualCost : null);
  const cpm = availableNumber(m.cpm)
    ?? (actualCost != null && actualCost > 0 && views != null && views > 0 ? (actualCost / views) * 1000 : null);
  const cpe = availableNumber(m.cpe)
    ?? (actualCost != null && actualCost > 0 && engagements != null && engagements > 0 ? actualCost / engagements : null);

  const completedCount = report.completedCount;
  const unfinishedCount = report.unfinishedCount;
  const cancelledCount = report.cancelledCount;
  const terminatedCount = report.terminatedCount ?? 0;
  const totalCollaborations = completedCount + unfinishedCount + cancelledCount + terminatedCount;

  return {
    id: detail.currentCampaign.id,
    name: detail.currentCampaign.name || campaign.name,
    status: detail.currentCampaign.status || campaign.status,
    platforms,
    budget,
    committedFee,
    actualCost,
    gmv,
    revenue,
    views,
    likes,
    comments,
    shares,
    clicks,
    engagements,
    erRatio,
    roas,
    roi,
    cpm,
    cpe,
    completedCount,
    unfinishedCount,
    cancelledCount,
    terminatedCount,
    eligibleCount: report.eligibleCount,
    totalCollaborations,
    hasSharedFinancialSummary: Boolean(latestSummary),
  };
}

function formatCompactMoney(value: number | null | undefined): string {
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

function formatCompactCount(value: number | null | undefined): string {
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

export default function AllCampaignsReport({
  campaigns,
  onSelectCampaign,
}: {
  campaigns: CampaignResponse[];
  onSelectCampaign: (campaignId: string) => void;
}) {
  const { message } = App.useApp();
  const [details, setDetails] = useState<Record<string, HistoryDetail>>(
    () => peekBrandCache<Record<string, HistoryDetail>>('perf:all-details')?.value ?? {},
  );
  const [loading, setLoading] = useState(() => !peekBrandCache('perf:all-details'));
  const [loadedCount, setLoadedCount] = useState(0);
  const [failedAll, setFailedAll] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const [statusFilter, setStatusFilter] = useState<CampaignStatus | undefined>();
  const [platformFilter, setPlatformFilter] = useState<CampaignPlatform | undefined>();
  const [activeTab, setActiveTab] = useState<'overview' | 'comparison'>('overview');
  const [detailPage, setDetailPage] = useState(1);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);

  useRealtimePageSync(() => setAttempt(a => a + 1), true, { syncOnFocus: false });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function loadAll() {
      await Promise.resolve();
      if (signal.aborted) return;
      if (attempt > 0) invalidateBrandKey('perf:all-details');
      const cached = peekBrandCache<Record<string, HistoryDetail>>('perf:all-details')?.value;
      if (!cached) setLoading(true);
      setLoadedCount(cached ? campaigns.length : 0);
      setFailedAll(false);

      let okCount = 0;
      const prioritized = [...campaigns].sort((a, b) => {
        const rank = (s?: string) => (s === 'ACTIVE' ? 0 : s === 'COMPLETED' ? 1 : 2);
        return rank(a.status) - rank(b.status);
      });

      const map = await runBrandCached('perf:all-details', async () => {
        const nextMap: Record<string, HistoryDetail> = {};
        let done = 0;
        for (let i = 0; i < prioritized.length; i += 12) {
          if (signal.aborted) break;
          const chunk = prioritized.slice(i, i + 12);
          const settled = await Promise.allSettled(
            chunk.map(item => campaignHistoryService.detail(item.id, signal)),
          );
          settled.forEach((res, idx) => {
            done += 1;
            if (res.status === 'fulfilled') {
              nextMap[chunk[idx].id] = res.value;
              okCount += 1;
            }
          });
          if (!signal.aborted) {
            setLoadedCount(done);
            if (Object.keys(nextMap).length > 0) {
              setDetails({ ...nextMap });
            }
          }
        }
        return nextMap;
      }, { ttl: 120_000, tags: ['campaigns', 'performance'] });

      if (!signal.aborted) {
        setDetails(map);
        setFailedAll(campaigns.length > 0 && Object.keys(map).length === 0 && okCount === 0);
        setLoading(false);
      }
    }

    void loadAll();
    return () => controller.abort();
  }, [campaigns, attempt]);

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter(c => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (platformFilter && !(c.platforms ?? []).includes(platformFilter)) return false;
      return true;
    });
  }, [campaigns, statusFilter, platformFilter]);

  const rows = useMemo(
    () => filteredCampaigns.map(c => reconcileCampaign(c, details[c.id])),
    [filteredCampaigns, details],
  );

  const portfolio = useMemo(() => {
    let totalBudget = 0;
    let budgetCount = 0;
    let totalCommitted = 0;
    let committedCount = 0;
    let totalActualCost = 0;
    let actualCostCount = 0;

    let totalViews = 0;
    let viewsCount = 0;
    let totalLikes = 0;
    let likesCount = 0;
    let totalComments = 0;
    let commentsCount = 0;
    let totalShares = 0;
    let sharesCount = 0;
    let totalClicks = 0;
    let clicksCount = 0;
    let totalEngagements = 0;
    let engagementsCount = 0;

    let totalGmv = 0;
    let gmvCount = 0;
    let totalRevenue = 0;
    let revenueCount = 0;

    // Paired accumulators for accurate portfolio-wide weighted ratios
    let pairedGmv = 0;
    let pairedCostForRoas = 0;
    let pairedRevenue = 0;
    let pairedCostForRoi = 0;
    let pairedCostForCpm = 0;
    let pairedViewsForCpm = 0;
    let pairedCostForCpe = 0;
    let pairedEngForCpe = 0;

    let completedCount = 0;
    let unfinishedCount = 0;
    let cancelledCount = 0;
    let terminatedCount = 0;
    let eligibleCount = 0;
    let reconciledCampaigns = 0;

    const platformStats = new Map<string, { label: string; count: number; gmv: number; cost: number; views: number }>();

    for (const r of rows) {
      completedCount += r.completedCount;
      unfinishedCount += r.unfinishedCount;
      cancelledCount += r.cancelledCount;
      terminatedCount += r.terminatedCount;
      eligibleCount += r.eligibleCount;
      if (r.eligibleCount > 0 || r.hasSharedFinancialSummary) reconciledCampaigns += 1;

      if (r.budget != null) { totalBudget += r.budget; budgetCount += 1; }
      if (r.committedFee != null) { totalCommitted += r.committedFee; committedCount += 1; }
      if (r.actualCost != null && r.actualCost > 0) { totalActualCost += r.actualCost; actualCostCount += 1; }

      if (r.views != null) { totalViews += r.views; viewsCount += 1; }
      if (r.likes != null) { totalLikes += r.likes; likesCount += 1; }
      if (r.comments != null) { totalComments += r.comments; commentsCount += 1; }
      if (r.shares != null) { totalShares += r.shares; sharesCount += 1; }
      if (r.clicks != null) { totalClicks += r.clicks; clicksCount += 1; }
      if (r.engagements != null) { totalEngagements += r.engagements; engagementsCount += 1; }

      if (r.gmv != null) { totalGmv += r.gmv; gmvCount += 1; }
      if (r.revenue != null) { totalRevenue += r.revenue; revenueCount += 1; }

      if (r.gmv != null && r.actualCost != null && r.actualCost > 0) {
        pairedGmv += r.gmv;
        pairedCostForRoas += r.actualCost;
      }
      if (r.revenue != null && r.actualCost != null && r.actualCost > 0) {
        pairedRevenue += r.revenue;
        pairedCostForRoi += r.actualCost;
      }
      if (r.views != null && r.views > 0 && r.actualCost != null && r.actualCost > 0) {
        pairedCostForCpm += r.actualCost;
        pairedViewsForCpm += r.views;
      }
      if (r.engagements != null && r.engagements > 0 && r.actualCost != null && r.actualCost > 0) {
        pairedCostForCpe += r.actualCost;
        pairedEngForCpe += r.engagements;
      }

      const plats = r.platforms.length ? r.platforms : ['OTHER'];
      const share = plats.length;
      for (const raw of plats) {
        const key = raw.trim().toUpperCase();
        const cur = platformStats.get(key) ?? { label: formatPlatform(raw), count: 0, gmv: 0, cost: 0, views: 0 };
        cur.count += 1;
        if (r.views != null) cur.views += r.views / share;
        if (r.gmv != null && r.actualCost != null && r.actualCost > 0) {
          cur.gmv += r.gmv / share;
          cur.cost += r.actualCost / share;
        }
        platformStats.set(key, cur);
      }
    }

    const budgetVal = budgetCount > 0 ? totalBudget : null;
    const committedVal = committedCount > 0 ? totalCommitted : null;
    const actualCostVal = actualCostCount > 0 ? totalActualCost : null;
    const viewsVal = viewsCount > 0 ? totalViews : null;
    const engagementsVal = engagementsCount > 0 ? totalEngagements : null;
    const gmvVal = gmvCount > 0 ? totalGmv : null;
    const revenueVal = revenueCount > 0 ? totalRevenue : null;

    const roas = pairedCostForRoas > 0 ? pairedGmv / pairedCostForRoas : null;
    const roi = pairedCostForRoi > 0 ? (pairedRevenue - pairedCostForRoi) / pairedCostForRoi : null;
    const cpm = pairedViewsForCpm > 0 ? (pairedCostForCpm / pairedViewsForCpm) * 1000 : null;
    const cpe = pairedEngForCpe > 0 ? pairedCostForCpe / pairedEngForCpe : null;
    const netGain = pairedCostForRoi > 0 ? pairedRevenue - pairedCostForRoi : null;

    const topCampaign = [...rows]
      .filter(r => r.roas != null || r.roi != null || (r.views != null && r.views > 0) || (r.gmv != null && r.gmv > 0))
      .sort((a, b) => {
        if ((a.roas != null) !== (b.roas != null)) return a.roas != null ? -1 : 1;
        if (a.roas != null && b.roas != null && a.roas !== b.roas) return b.roas - a.roas;
        if ((a.gmv != null) !== (b.gmv != null)) return a.gmv != null ? -1 : 1;
        if (a.gmv != null && b.gmv != null && a.gmv !== b.gmv) return b.gmv - a.gmv;
        return (b.views ?? 0) - (a.views ?? 0);
      })[0];

    const bestPlatform = [...platformStats.values()]
      .sort((a, b) => {
        const roasA = a.cost > 0 ? a.gmv / a.cost : -1;
        const roasB = b.cost > 0 ? b.gmv / b.cost : -1;
        if (roasA !== roasB) return roasB - roasA;
        return b.views - a.views;
      })[0];

    return {
      budgetVal,
      budgetCount,
      committedVal,
      committedCount,
      actualCostVal,
      actualCostCount,
      viewsVal,
      viewsCount,
      likesVal: likesCount > 0 ? totalLikes : null,
      commentsVal: commentsCount > 0 ? totalComments : null,
      sharesVal: sharesCount > 0 ? totalShares : null,
      clicksVal: clicksCount > 0 ? totalClicks : null,
      engagementsVal,
      engagementsCount,
      gmvVal,
      gmvCount,
      revenueVal,
      revenueCount,
      roas,
      roi,
      cpm,
      cpe,
      netGain,
      completedCount,
      unfinishedCount,
      cancelledCount,
      terminatedCount,
      eligibleCount,
      reconciledCampaigns,
      topCampaign,
      bestPlatform,
    };
  }, [rows]);

  const primarySpend = portfolio.actualCostVal ?? portfolio.committedVal;
  const budgetRatio = portfolio.budgetVal != null && portfolio.budgetVal > 0 && primarySpend != null
    ? historyPercent(primarySpend / portfolio.budgetVal, 1)
    : null;
  const engagementRate = portfolio.viewsVal && portfolio.viewsVal > 0 && portfolio.engagementsVal != null
    ? historyPercent(portfolio.engagementsVal / portfolio.viewsVal, 2)
    : '—';
  const showingGmvPrimary = portfolio.gmvVal != null || portfolio.revenueVal == null;

  const campaignFinanceBars = useMemo(() => {
    return [...rows]
      .filter(r => (r.actualCost ?? 0) > 0 || (r.committedFee ?? 0) > 0 || (r.gmv ?? 0) > 0 || (r.revenue ?? 0) > 0)
      .sort((a, b) => Math.max(b.gmv ?? 0, b.revenue ?? 0, b.actualCost ?? 0, b.committedFee ?? 0)
        - Math.max(a.gmv ?? 0, a.revenue ?? 0, a.actualCost ?? 0, a.committedFee ?? 0))
      .slice(0, 8)
      .map(r => ({
        id: r.id,
        fullName: r.name,
        shortName: truncateLabel(r.name, 14),
        chiPhi: r.actualCost ?? r.committedFee ?? 0,
        gmv: r.gmv ?? 0,
        doanhThu: r.revenue ?? 0,
      }));
  }, [rows]);

  const campaignReachBars = useMemo(() => {
    return [...rows]
      .filter(r => (r.views ?? 0) > 0 || (r.engagements ?? 0) > 0)
      .sort((a, b) => (b.views ?? 0) - (a.views ?? 0))
      .slice(0, 8)
      .map(r => ({
        id: r.id,
        fullName: r.name,
        shortName: truncateLabel(r.name, 16),
        views: r.views ?? 0,
        engagements: r.engagements ?? 0,
      }));
  }, [rows]);

  const engagementChartData = [
    { name: 'Lượt thích', value: portfolio.likesVal ?? 0, available: portfolio.likesVal != null, color: '#7C3AED' },
    { name: 'Bình luận', value: portfolio.commentsVal ?? 0, available: portfolio.commentsVal != null, color: '#2563EB' },
    { name: 'Chia sẻ', value: portfolio.sharesVal ?? 0, available: portfolio.sharesVal != null, color: '#0EA5E9' },
    { name: 'Lượt nhấp', value: portfolio.clicksVal ?? 0, available: portfolio.clicksVal != null, color: '#10B981' },
  ];
  const hasEngagementChart = engagementChartData.some(item => item.available && item.value > 0);

  const statusData = [
    { name: 'Hoàn tất', value: portfolio.completedCount, color: '#10B981' },
    { name: 'Đang thực hiện', value: portfolio.unfinishedCount, color: '#7C3AED' },
    { name: 'Đã hủy', value: portfolio.cancelledCount, color: '#EF4444' },
    { name: 'Dừng giữa chừng', value: portfolio.terminatedCount, color: '#F59E0B' },
  ].filter(item => item.value > 0);

  const totalCollaborations = portfolio.completedCount
    + portfolio.unfinishedCount
    + portfolio.cancelledCount
    + portfolio.terminatedCount;

  const summaryExportRows: PortfolioSummaryRowExport[] = useMemo(() => [
    {
      group: 'Quy mô',
      label: 'Tổng số chiến dịch trong phạm vi',
      formattedValue: `${rows.length} chiến dịch (${portfolio.reconciledCampaigns} chiến dịch đã có kết quả đối soát)`,
      coverageText: `${rows.length}/${campaigns.length} chiến dịch`,
    },
    {
      group: 'Quy mô',
      label: 'Tổng số hợp tác với nhà sáng tạo',
      formattedValue: `${totalCollaborations} hợp tác (Hoàn tất: ${portfolio.completedCount}, Đủ ĐK: ${portfolio.eligibleCount})`,
      coverageText: `${portfolio.eligibleCount}/${portfolio.completedCount} hợp tác hoàn tất`,
    },
    {
      group: 'Tài chính',
      label: 'Tổng ngân sách dự kiến',
      formattedValue: historyMoney(portfolio.budgetVal, 'VND'),
      coverageText: `${portfolio.budgetCount}/${rows.length} chiến dịch có ngân sách`,
    },
    {
      group: 'Tài chính',
      label: 'Tổng phí cam kết hợp đồng',
      formattedValue: historyMoney(portfolio.committedVal, 'VND'),
      coverageText: `${portfolio.committedCount}/${rows.length} chiến dịch`,
    },
    {
      group: 'Tài chính',
      label: 'Tổng chi phí thực tế thanh toán',
      formattedValue: historyMoney(portfolio.actualCostVal, 'VND'),
      coverageText: `${portfolio.actualCostCount}/${rows.length} chiến dịch đã xác nhận chi phí`,
    },
    {
      group: 'Tài chính',
      label: 'Tổng giá trị đơn hàng (GMV)',
      formattedValue: historyMoney(portfolio.gmvVal, 'VND'),
      coverageText: `${portfolio.gmvCount}/${rows.length} chiến dịch có GMV đối soát`,
    },
    {
      group: 'Tài chính',
      label: 'Tổng doanh thu thuần ghi nhận',
      formattedValue: historyMoney(portfolio.revenueVal, 'VND'),
      coverageText: `${portfolio.revenueCount}/${rows.length} chiến dịch có doanh thu đối soát`,
    },
    {
      group: 'Truyền thông',
      label: 'Tổng lượt xem (Views)',
      formattedValue: portfolio.viewsVal != null ? historyNumber(portfolio.viewsVal, 0) : '—',
      coverageText: `${portfolio.viewsCount}/${rows.length} chiến dịch có bài đăng nghiệm thu`,
    },
    {
      group: 'Truyền thông',
      label: 'Tổng lượt tương tác (Engagements) & ER',
      formattedValue: portfolio.engagementsVal != null ? `${historyNumber(portfolio.engagementsVal, 0)} (ER: ${engagementRate})` : '—',
      coverageText: `${portfolio.engagementsCount}/${rows.length} chiến dịch`,
    },
    {
      group: 'Hiệu quả',
      label: 'ROAS tổng hợp danh mục',
      formattedValue: portfolio.roas != null ? `${historyRatio(portfolio.roas, 2)}×` : '—',
      coverageText: 'Tính trên các chiến dịch có đủ cặp GMV & Chi phí thực tế',
    },
    {
      group: 'Hiệu quả',
      label: 'ROI tổng hợp danh mục',
      formattedValue: historyPercent(portfolio.roi, 1, true),
      coverageText: 'Tính trên các chiến dịch có đủ cặp Doanh thu & Chi phí thực tế',
    },
    {
      group: 'Hiệu quả',
      label: 'CPM trung bình (mỗi 1.000 view)',
      formattedValue: historyMoney(portfolio.cpm, 'VND'),
      coverageText: 'Tính theo trọng số Chi phí thực tế / Tổng lượt xem',
    },
    {
      group: 'Hiệu quả',
      label: 'CPE trung bình (mỗi tương tác)',
      formattedValue: historyMoney(portfolio.cpe, 'VND'),
      coverageText: 'Tính theo trọng số Chi phí thực tế / Tổng tương tác',
    },
  ], [rows.length, campaigns.length, portfolio, totalCollaborations, engagementRate]);

  const campaignExportRows: AllCampaignComparisonRowExport[] = useMemo(() => rows.map(r => ({
    name: r.name,
    statusLabel: campaignStates[r.status]?.[0] ?? r.status,
    platformsText: r.platforms.length ? r.platforms.map(formatPlatform).join(', ') : '—',
    collaborationProgress: `${r.eligibleCount} / ${r.completedCount} / ${r.totalCollaborations}`,
    budget: r.budget != null ? Math.round(r.budget) : '—',
    committedFee: r.committedFee != null ? Math.round(r.committedFee) : '—',
    actualCost: r.actualCost != null ? Math.round(r.actualCost) : '—',
    views: r.views != null ? Math.round(r.views) : '—',
    engagements: r.engagements != null ? Math.round(r.engagements) : '—',
    erPercent: r.erRatio != null ? historyPercent(r.erRatio, 2) : '—',
    gmv: r.gmv != null ? Math.round(r.gmv) : '—',
    revenue: r.revenue != null ? Math.round(r.revenue) : '—',
    roasText: r.roas != null ? `${historyRatio(r.roas, 2)}×` : '—',
    roiText: historyPercent(r.roi, 1, true),
  })), [rows]);

  const handleExportAll = async () => {
    setExportingXlsx(true);
    try {
      await exportAllCampaignsReportXlsx(summaryExportRows, campaignExportRows, rows.length);
    } catch {
      message.error('Không thể xuất báo cáo Excel. Vui lòng thử lại.');
      return;
    } finally {
      setExportingXlsx(false);
    }
    setPreviewOpen(false);
    message.success('Đã xuất báo cáo tổng hợp toàn bộ chiến dịch (.xlsx)');
  };

  const topCampaignRows = useMemo(() => {
    return [...rows]
      .filter(r => r.views != null || r.actualCost != null || r.committedFee != null || r.gmv != null || r.roas != null)
      .sort((a, b) => {
        if ((a.roas != null) !== (b.roas != null)) return a.roas != null ? -1 : 1;
        if (a.roas != null && b.roas != null && a.roas !== b.roas) return b.roas - a.roas;
        if ((a.gmv != null) !== (b.gmv != null)) return a.gmv != null ? -1 : 1;
        if (a.gmv != null && b.gmv != null && a.gmv !== b.gmv) return b.gmv - a.gmv;
        return (b.views ?? 0) - (a.views ?? 0);
      });
  }, [rows]);

  const engagementTotalForBars = (portfolio.likesVal ?? 0) + (portfolio.sharesVal ?? 0) + (portfolio.clicksVal ?? 0) + (portfolio.commentsVal ?? 0);
  const engagementBars = useMemo(() => {
    if (engagementTotalForBars <= 0) return [];
    const likes = portfolio.likesVal ?? 0;
    const shares = portfolio.sharesVal ?? 0;
    const clicksAndComments = (portfolio.clicksVal ?? 0) + (portfolio.commentsVal ?? 0);
    return [
      { label: 'Lượt thích', value: likes, pct: Math.round((likes / engagementTotalForBars) * 100), primary: true },
      { label: 'Chia sẻ', value: shares, pct: Math.round((shares / engagementTotalForBars) * 100), primary: false },
      { label: 'Lượt nhấp & Bình luận', value: clicksAndComments, pct: Math.max(0, 100 - Math.round((likes / engagementTotalForBars) * 100) - Math.round((shares / engagementTotalForBars) * 100)), primary: false },
    ];
  }, [portfolio.likesVal, portfolio.sharesVal, portfolio.clicksVal, portfolio.commentsVal, engagementTotalForBars]);

  if (failedAll) {
    return (
      <RetryAlert
        error="Không tải được dữ liệu báo cáo tổng hợp của các chiến dịch."
        retry={() => setAttempt(v => v + 1)}
      />
    );
  }

  if (loading && Object.keys(details).length === 0) {
    return (
      <div className="perf-loading-box">
        <Spin description={`Đang tổng hợp số liệu ${loadedCount}/${campaigns.length} chiến dịch…`} />
      </div>
    );
  }

  return (
    <div className="history-stack perf-report-stack">
      {/* Hero Portfolio Header */}
      <section className="perf-portfolio-hero" aria-label="Tổng quan báo cáo chiến dịch">
        <div className="perf-hero-top">
          <div className="perf-hero-title-block">
            <div className="perf-hero-title-line">
              <h1 className="perf-main-title">Báo cáo &amp; Hiệu suất chiến dịch</h1>
              {loading ? (
                <span className="perf-reconciled-pill">
                  <Spin size="small" /> Đang tổng hợp {loadedCount}/{campaigns.length} chiến dịch…
                </span>
              ) : (
                <AntTooltip title="Chỉ cộng gộp số liệu từ các hợp tác đã nghiệm thu & đánh giá cuối hoặc số tổng tài chính Campaign do Brand đối soát.">
                  <span className="perf-reconciled-pill">
                    Đã đối soát: <strong>{portfolio.reconciledCampaigns}/{rows.length} chiến dịch</strong>
                  </span>
                </AntTooltip>
              )}
            </div>
            <p className="perf-description">
              Tổng hợp chi phí, lượt xem, GMV và hiệu suất đối soát toàn bộ chiến dịch.
            </p>
          </div>
          <div className="perf-hero-right-controls">
            <div className="perf-hero-actions">
              <Link className="perf-history-btn" to="/campaign-history">Lịch sử chiến dịch</Link>
              <Button
                type="primary"
                icon={<DownloadOutlined />}
                className="perf-export-top-btn"
                onClick={() => setPreviewOpen(true)}
                disabled={loading && rows.length === 0}
              >
                Xuất Excel
              </Button>
            </div>
          </div>
        </div>

        <div className="perf-hero-filters">
          <CampaignSelect
            value="all"
            className="perf-hero-filter-campaign"
            campaigns={campaigns}
            extraFirstOption={{
              label: `Toàn bộ chiến dịch (${campaigns.length})`,
              value: 'all',
              isAggregate: true,
            }}
            onChange={value => { if (value && value !== 'all') onSelectCampaign(value); }}
          />
          <Select
            allowClear
            placeholder="Tất cả nền tảng"
            value={platformFilter}
            onChange={val => setPlatformFilter(val)}
            className="perf-hero-filter-platform"
            options={(['TIKTOK', 'INSTAGRAM', 'FACEBOOK'] as CampaignPlatform[]).map(p => ({
              value: p,
              label: formatPlatform(p),
            }))}
          />
        </div>

        {/* 4 Inline KPIs */}
        <div className="perf-hero-kpis">
          <div className="perf-hero-kpi">
            <span className="perf-hero-kpi-label">
              {portfolio.actualCostVal != null || portfolio.committedVal == null ? 'Chi phí thực tế' : 'Phí cam kết'}
            </span>
            <strong className="perf-hero-kpi-value">{formatCompactMoney(primarySpend)}</strong>
            <span className="perf-hero-kpi-sub">
              {budgetRatio != null ? `Đã giải ngân ${budgetRatio} ngân sách` : `Ngân sách ${formatCompactMoney(portfolio.budgetVal)}`}
            </span>
          </div>
          <div className="perf-hero-kpi">
            <span className="perf-hero-kpi-label">Tổng lượt xem</span>
            <strong className="perf-hero-kpi-value">{formatCompactCount(portfolio.viewsVal)}</strong>
            <span className="perf-hero-kpi-sub">Tỷ lệ tương tác: {engagementRate}</span>
          </div>
          <div className="perf-hero-kpi">
            <span className="perf-hero-kpi-label">{showingGmvPrimary ? 'Tổng GMV mang về' : 'Tổng doanh thu thuần'}</span>
            <strong className="perf-hero-kpi-value is-purple">
              {formatCompactMoney(showingGmvPrimary ? portfolio.gmvVal : portfolio.revenueVal)}
            </strong>
            <span className={`perf-hero-kpi-sub ${portfolio.netGain != null && portfolio.netGain >= 0 ? 'is-green' : ''}`}>
              {portfolio.netGain != null
                ? `Lợi nhuận ròng ${portfolio.netGain >= 0 ? '+' : ''}${formatCompactMoney(portfolio.netGain)}`
                : `${portfolio.gmvCount} chiến dịch có GMV`}
            </span>
          </div>
          <div className="perf-hero-kpi">
            <span className="perf-hero-kpi-label">Hiệu quả (ROAS)</span>
            <strong className="perf-hero-kpi-value is-green">
              {portfolio.roas != null ? `${historyRatio(portfolio.roas, 1)}×` : '—'}
            </strong>
            <span className="perf-hero-kpi-sub">
              {portfolio.roas != null
                ? (portfolio.roas >= 3 ? 'Hiệu suất sinh lời tốt' : `ROI ${historyPercent(portfolio.roi, 1, true)}`)
                : 'Chưa đủ dữ liệu ROAS'}
            </span>
          </div>
        </div>
      </section>

      {/* Tabs + Contextual Filter */}
      <div className="perf-tabs-legend-row">
        <div className="perf-pill-tabs" role="tablist" aria-label="Mục báo cáo toàn bộ chiến dịch">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'overview'}
            className={`perf-pill-tab ${activeTab === 'overview' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            Tổng quan &amp; Biểu đồ so sánh
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'comparison'}
            className={`perf-pill-tab ${activeTab === 'comparison' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('comparison')}
          >
            Bảng so sánh chiến dịch ({rows.length})
          </button>
        </div>

        {activeTab === 'comparison' && (
          <Space wrap size={8}>
            <Select
              allowClear
              placeholder="Tất cả trạng thái"
              value={statusFilter}
              onChange={val => setStatusFilter(val)}
              style={{ minWidth: 165 }}
              options={Object.entries(campaignStates).map(([value, [label]]) => ({ value, label }))}
            />
          </Space>
        )}
      </div>

      {!rows.length ? (
        <Card>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Không có chiến dịch nào khớp với bộ lọc hiện tại."
          >
            <Button size="small" onClick={() => { setStatusFilter(undefined); setPlatformFilter(undefined); }}>
              Xóa bộ lọc
            </Button>
          </Empty>
        </Card>
      ) : activeTab === 'overview' ? (
        <div className="perf-analytics-stack">
          {/* Asymmetrical 2-column chart layout */}
          <div className="perf-mockup-grid">
            <div className="perf-panel-card">
              <div className="perf-panel-head">
                <div>
                  <h2 className="perf-panel-title">So sánh Chi phí, GMV &amp; Doanh thu (Top 5)</h2>
                  <p className="perf-panel-sub">Các chiến dịch đã có dữ liệu đối soát tài chính đầy đủ</p>
                </div>
                <span className="perf-unit-pill">Đơn vị: Triệu đ</span>
              </div>
              {campaignFinanceBars.length > 0 ? (
                <>
                  <div className="perf-chart-box">
                    <ResponsiveContainer width="100%" height={270}>
                      <BarChart data={campaignFinanceBars.slice(0, 5)} margin={{ top: 10, right: 10, left: 0, bottom: 8 }} barGap={6}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F6" vertical={false} />
                        <XAxis
                          dataKey="shortName"
                          interval={0}
                          tick={{ fontSize: 10.5, fill: '#475569' }}
                          axisLine={{ stroke: '#E2E8F0' }}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 11.5, fill: '#64748B' }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={val => formatAxisVnd(Number(val))}
                        />
                        <Tooltip
                          labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                          formatter={(val: unknown, name: unknown) => [historyMoney(Number(val), 'VND'), String(name)]}
                          contentStyle={{ borderRadius: 10, borderColor: '#E1E7F0' }}
                        />
                        <Bar dataKey="chiPhi" name="Chi phí" fill="#64748B" radius={[6, 6, 0, 0]} maxBarSize={18} />
                        <Bar dataKey="gmv" name="GMV" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={18} />
                        <Bar dataKey="doanhThu" name="Doanh thu thuần" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={18} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="perf-chart-footer-legend" role="list" aria-label="Chú thích biểu đồ tài chính">
                    <span role="listitem">
                      <i className="perf-legend-dot" style={{ backgroundColor: '#64748B' }} aria-hidden="true" />
                      Chi phí
                    </span>
                    <span role="listitem">
                      <i className="perf-legend-dot" style={{ backgroundColor: '#7C3AED' }} aria-hidden="true" />
                      GMV
                    </span>
                    <span role="listitem">
                      <i className="perf-legend-dot" style={{ backgroundColor: '#059669' }} aria-hidden="true" />
                      Doanh thu thuần
                    </span>
                  </div>
                </>
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có chiến dịch nào ghi nhận chi phí hoặc doanh thu đối soát." />
              )}
            </div>

            <div className="perf-right-stack">
              {/* Donut Card */}
              <div className="perf-panel-card">
                <div className="perf-panel-head">
                  <h2 className="perf-panel-title">Cơ cấu hợp tác</h2>
                  <span className="perf-panel-total">Tổng: <strong>{totalCollaborations}</strong></span>
                </div>
                {statusData.length ? (
                  <div className="perf-donut-wrap">
                    <div className="perf-chart-box perf-donut-chart" style={{ position: 'relative' }}>
                      <ResponsiveContainer width="100%" height={136}>
                        <PieChart>
                          <Pie
                            data={statusData}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={38}
                            outerRadius={56}
                            paddingAngle={2}
                          >
                            {statusData.map(entry => (
                              <Cell key={entry.name} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#E1E7F0' }} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="perf-donut-center" aria-hidden>{totalCollaborations}</div>
                    </div>
                    <div className="perf-donut-legend">
                      {statusData.map(item => (
                        <div key={item.name} className="perf-legend-item">
                          <span className="perf-legend-dot" style={{ backgroundColor: item.color }} />
                          <span className="perf-legend-label">{item.name}</span>
                          <strong className="perf-legend-value">{item.value}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Các chiến dịch chưa phát sinh hợp tác." />
                )}
              </div>

              {/* Engagement Bars Card */}
              <div className="perf-panel-card">
                <div className="perf-panel-head">
                  <h2 className="perf-panel-title">Phân bổ tương tác</h2>
                  <span className="perf-eng-total">
                    {engagementTotalForBars > 0 ? `${formatCompactCount(engagementTotalForBars)} Lượt` : '0 Lượt'}
                  </span>
                </div>
                {engagementBars.length > 0 ? (
                  <div className="perf-eng-bars">
                    {engagementBars.map(item => (
                      <div key={item.label} className="perf-eng-bar-row">
                        <div className="perf-eng-bar-meta">
                          <span>{item.label}</span>
                          <strong>{item.pct}%</strong>
                        </div>
                        <div className="perf-eng-bar-track" aria-hidden>
                          <div
                            className={`perf-eng-bar-fill ${item.primary ? 'is-primary' : ''}`}
                            style={{ width: `${Math.max(4, item.pct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa đủ dữ liệu tương tác được nghiệm thu." />
                )}
              </div>
            </div>
          </div>

          {/* Bottom Summary Table */}
          <div className="perf-panel-card perf-detail-table-card">
            <div className="perf-panel-head" style={{ padding: '16px 20px 10px' }}>
              <h2 className="perf-panel-title">Hiệu suất chi tiết theo chiến dịch</h2>
              <span className="perf-panel-sub">Sắp xếp theo ROAS giảm dần</span>
            </div>
            <div className="perf-detail-table-wrap">
              <table className="perf-detail-table" aria-label="Hiệu suất chi tiết theo chiến dịch">
                <thead>
                  <tr>
                    <th>CHIẾN DỊCH</th>
                    <th>TRẠNG THÁI</th>
                    <th className="is-num">LƯỢT XEM</th>
                    <th className="is-num">CHI PHÍ</th>
                    <th className="is-num">GMV</th>
                    <th className="is-num">ROAS</th>
                  </tr>
                </thead>
                <tbody>
                  {topCampaignRows.slice((Math.min(detailPage, Math.max(1, Math.ceil(topCampaignRows.length / 6))) - 1) * 6, Math.min(detailPage, Math.max(1, Math.ceil(topCampaignRows.length / 6))) * 6).map(row => {
                    const [stateLabel, stateTone] = campaignStates[row.status] ?? [row.status, 'default'];
                    return (
                      <tr key={row.id} onClick={() => onSelectCampaign(row.id)}>
                        <td>
                          <button type="button" className="perf-campaign-row-btn" onClick={() => onSelectCampaign(row.id)}>
                            {row.name}
                          </button>
                        </td>
                        <td>
                          <span className={`perf-state-pill is-${stateTone}`}>{stateLabel}</span>
                        </td>
                        <td className="is-num">{row.views != null ? formatCompactCount(row.views) : '—'}</td>
                        <td className="is-num">{formatCompactMoney(row.actualCost ?? row.committedFee)}</td>
                        <td className="is-num is-purple">{formatCompactMoney(row.gmv)}</td>
                        <td className="is-num is-green">{row.roas != null ? `${historyRatio(row.roas, 1)}×` : '—'}</td>
                      </tr>
                    );
                  })}
                  {topCampaignRows.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', color: '#64748B', padding: 24 }}>
                        Chưa có chiến dịch nào có dữ liệu hiệu suất.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {topCampaignRows.length > 6 && (
              <div className="perf-detail-pagination">
                <span className="perf-panel-sub">
                  Hiển thị {Math.min(6, topCampaignRows.length - (Math.min(detailPage, Math.max(1, Math.ceil(topCampaignRows.length / 6))) - 1) * 6)}/{topCampaignRows.length} chiến dịch
                </span>
                <Pagination
                  size="small"
                  current={Math.min(detailPage, Math.max(1, Math.ceil(topCampaignRows.length / 6)))}
                  pageSize={6}
                  total={topCampaignRows.length}
                  showSizeChanger={false}
                  onChange={next => setDetailPage(next)}
                />
              </div>
            )}
          </div>
        </div>
      ) : (
        <Card
          className="perf-table-card"
          title={`Bảng so sánh hiệu suất từng chiến dịch (${rows.length} chiến dịch)`}
        >
          <div className="perf-comparison-desktop">
            <Table<ReconciledCampaignRow>
              rowKey="id"
              loading={loading && Object.keys(details).length === 0}
              dataSource={rows}
              pagination={rows.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
              columns={[
                {
                  title: 'Chiến dịch',
                  render: (_, row) => (
                    <div className="perf-creator-cell">
                      <button
                        type="button"
                        className="perf-campaign-row-btn"
                        onClick={() => onSelectCampaign(row.id)}
                      >
                        {row.name}
                      </button>
                      <span className="perf-cell-sub">
                        {row.platforms.length ? row.platforms.map(formatPlatform).join(' · ') : 'Chưa gắn nền tảng'}
                        {row.hasSharedFinancialSummary ? ' · Có doanh thu tổng' : ''}
                      </span>
                    </div>
                  ),
                },
                {
                  title: 'Trạng thái',
                  render: (_, row) => <StatusTag state={row.status} labels={campaignStates} />,
                },
                {
                  title: 'Hợp tác',
                  align: 'center',
                  sorter: (a, b) => a.eligibleCount - b.eligibleCount,
                  render: (_, row) => (
                    <AntTooltip title={`Đủ điều kiện báo cáo: ${row.eligibleCount} · Hoàn tất: ${row.completedCount} · Tổng hợp tác: ${row.totalCollaborations}`}>
                      <Tag color={row.eligibleCount > 0 ? 'green' : 'default'} style={{ margin: 0 }}>
                        {row.eligibleCount} / {row.totalCollaborations}
                      </Tag>
                    </AntTooltip>
                  ),
                },
                {
                  title: 'Chi phí',
                  align: 'right',
                  sorter: (a, b) => (a.actualCost ?? a.committedFee ?? -1) - (b.actualCost ?? b.committedFee ?? -1),
                  render: (_, row) => (
                    <div className="perf-creator-cell" style={{ alignItems: 'flex-end' }}>
                      <strong>{formatCompactMoney(row.actualCost ?? row.committedFee)}</strong>
                      {row.actualCost == null && row.committedFee != null && (
                        <span className="perf-cell-sub">Phí cam kết</span>
                      )}
                    </div>
                  ),
                },
                {
                  title: 'Lượt xem',
                  align: 'right',
                  sorter: (a, b) => (a.views ?? -1) - (b.views ?? -1),
                  render: (_, row) => (
                    <div className="perf-creator-cell" style={{ alignItems: 'flex-end' }}>
                      <strong>{formatCompactCount(row.views)}</strong>
                      {row.erRatio != null && (
                        <span className="perf-cell-sub">ER: {historyPercent(row.erRatio, 2)}</span>
                      )}
                    </div>
                  ),
                },
                {
                  title: 'GMV / Doanh thu',
                  align: 'right',
                  sorter: (a, b) => (a.gmv ?? -1) - (b.gmv ?? -1),
                  render: (_, row) => (
                    <div className="perf-creator-cell" style={{ alignItems: 'flex-end' }}>
                      <strong style={{ color: row.gmv != null ? '#6D28D9' : '#94A3B8' }}>{formatCompactMoney(row.gmv)}</strong>
                      {row.revenue != null && (
                        <span className="perf-cell-sub">DT: {formatCompactMoney(row.revenue)}</span>
                      )}
                    </div>
                  ),
                },
                {
                  title: 'ROAS / ROI',
                  align: 'right',
                  sorter: (a, b) => (a.roas ?? -1) - (b.roas ?? -1),
                  render: (_, row) => (
                    <div className="perf-creator-cell" style={{ alignItems: 'flex-end' }}>
                      <strong style={{ color: row.roas != null ? '#059669' : '#94A3B8' }}>
                        {row.roas != null ? `${historyRatio(row.roas, 1)}×` : '—'}
                      </strong>
                      {row.roi != null && (
                        <span className={`perf-cell-sub ${row.roi >= 0 ? 'perf-val-positive' : 'perf-val-negative'}`}>
                          ROI: {historyPercent(row.roi, 1, true)}
                        </span>
                      )}
                    </div>
                  ),
                },
                {
                  title: 'Thao tác',
                  align: 'right',
                  render: (_, row) => (
                    <Button type="link" size="small" style={{ padding: 0, fontWeight: 600, fontSize: 12.5 }} onClick={() => onSelectCampaign(row.id)}>
                      Chi tiết
                    </Button>
                  ),
                },
              ]}
            />
          </div>

          <div className="perf-comparison-mobile">
            {rows.map(row => (
              <article key={row.id} className="perf-comp-mobile-card">
                <div className="perf-comp-mobile-head">
                  <button type="button" className="perf-campaign-row-btn" onClick={() => onSelectCampaign(row.id)}>
                    {row.name}
                  </button>
                  <StatusTag state={row.status} labels={campaignStates} />
                </div>
                <div className="perf-cell-sub">
                  {row.platforms.length ? row.platforms.map(formatPlatform).join(' · ') : 'Chưa gắn nền tảng'} · Hợp tác {row.eligibleCount}/{row.totalCollaborations}
                </div>
                <div className="perf-comp-mobile-grid">
                  <div>
                    <span className="perf-cell-sub">Chi phí</span>
                    <strong>{formatCompactMoney(row.actualCost ?? row.committedFee)}</strong>
                  </div>
                  <div>
                    <span className="perf-cell-sub">Lượt xem</span>
                    <strong>{formatCompactCount(row.views)}</strong>
                  </div>
                  <div>
                    <span className="perf-cell-sub">GMV</span>
                    <strong style={{ color: '#6D28D9' }}>{formatCompactMoney(row.gmv)}</strong>
                  </div>
                  <div>
                    <span className="perf-cell-sub">ROAS</span>
                    <strong style={{ color: '#059669' }}>{row.roas != null ? `${historyRatio(row.roas, 1)}×` : '—'}</strong>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </Card>
      )}

      <Modal
        open={previewOpen}
        title={`Xem trước báo cáo Excel · Toàn bộ chiến dịch (${rows.length} chiến dịch)`}
        onCancel={() => setPreviewOpen(false)}
        width={900}
        centered
        footer={
          <Space>
            <Button onClick={() => setPreviewOpen(false)}>Đóng</Button>
            <Button type="primary" icon={<DownloadOutlined />} loading={exportingXlsx} onClick={handleExportAll}>
              Tải xuống .xlsx
            </Button>
          </Space>
        }
      >
        <div className="history-stack">
          <Alert
            showIcon
            type="info"
            title={`File Excel gồm Sheet 1: Tổng hợp toàn bộ (${summaryExportRows.length} chỉ số) và Sheet 2: So sánh từng chiến dịch (${campaignExportRows.length} dòng).`}
          />
          <Table
            rowKey="label"
            size="small"
            pagination={false}
            scroll={{ y: 320, x: 'max-content' }}
            dataSource={summaryExportRows}
            columns={[
              { title: 'Nhóm', dataIndex: 'group', width: 110, render: (val: string) => <Tag style={{ margin: 0 }}>{val}</Tag> },
              { title: 'Chỉ số tổng hợp', dataIndex: 'label', render: (val: string) => <strong>{val}</strong> },
              { title: 'Giá trị', dataIndex: 'formattedValue', render: (val: string) => <strong style={{ color: val === '—' ? '#94A3B8' : '#6D28D9' }}>{val}</strong> },
              { title: 'Phạm vi dữ liệu', dataIndex: 'coverageText' },
            ]}
          />
        </div>
      </Modal>
    </div>
  );
}
