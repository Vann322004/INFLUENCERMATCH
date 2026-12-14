import { Alert, App, Button, Card, Empty, Modal, Select, Space, Spin, Table, Tag, Tooltip as AntTooltip } from 'antd';
import { DownloadOutlined, EyeOutlined } from '@ant-design/icons';
import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  CircleHelp,
  Coins,
  Eye,
  Layers,
  PieChart as PieChartIcon,
  Sparkles,
  TrendingUp,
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
import { campaignHistoryService } from '../../services/api/campaignHistoryService';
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

const PLATFORM_LABELS: Record<string, string> = {
  TIKTOK: 'TikTok',
  YOUTUBE: 'YouTube',
  INSTAGRAM: 'Instagram',
  FACEBOOK: 'Facebook',
};

function formatPlatform(raw?: string | null): string {
  if (!raw) return 'Khác';
  const key = raw.trim().toUpperCase();
  return PLATFORM_LABELS[key] ?? raw;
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
  const platforms = detail?.currentCampaign.platforms ?? campaign.platforms ?? [];
  const budget = detail?.currentCampaign.totalBudget ?? campaign.totalBudget ?? null;

  if (!detail) {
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

export default function AllCampaignsReport({
  campaigns,
  onSelectCampaign,
}: {
  campaigns: CampaignResponse[];
  onSelectCampaign: (campaignId: string) => void;
}) {
  const { message } = App.useApp();
  const [details, setDetails] = useState<Record<string, HistoryDetail>>({});
  const [loading, setLoading] = useState(true);
  const [loadedCount, setLoadedCount] = useState(0);
  const [failedAll, setFailedAll] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const [statusFilter, setStatusFilter] = useState<CampaignStatus | undefined>();
  const [platformFilter, setPlatformFilter] = useState<CampaignPlatform | undefined>();
  const [activeTab, setActiveTab] = useState<'overview' | 'comparison'>('overview');
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function loadAll() {
      await Promise.resolve();
      if (signal.aborted) return;
      setLoading(true);
      setLoadedCount(0);
      setFailedAll(false);
      const map: Record<string, HistoryDetail> = {};
      let okCount = 0;
      let done = 0;

      for (let i = 0; i < campaigns.length && !signal.aborted; i += 5) {
        const chunk = campaigns.slice(i, i + 5);
        const settled = await Promise.allSettled(
          chunk.map(item => campaignHistoryService.detail(item.id, signal)),
        );
        if (signal.aborted) return;
        settled.forEach((res, idx) => {
          done += 1;
          if (res.status === 'fulfilled') {
            map[chunk[idx].id] = res.value;
            okCount += 1;
          }
        });
        setLoadedCount(done);
        setDetails({ ...map });
      }

      if (!signal.aborted) {
        setFailedAll(campaigns.length > 0 && okCount === 0);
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
        shortName: truncateLabel(r.name, 18),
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
      label: 'Tổng hợp tác Creator',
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

  const handleExportAll = () => {
    exportAllCampaignsReportXlsx(summaryExportRows, campaignExportRows, rows.length);
    setPreviewOpen(false);
    message.success('Đã xuất báo cáo tổng hợp toàn bộ chiến dịch (.xlsx)');
  };

  if (failedAll) {
    return (
      <RetryAlert
        error="Không tải được dữ liệu báo cáo tổng hợp của các chiến dịch."
        retry={() => setAttempt(v => v + 1)}
      />
    );
  }

  return (
    <div className="history-stack perf-report-stack">
      {/* Portfolio Status & Filter Strip */}
      <div className="perf-status-strip">
        <span className="perf-status-heading">
          <Layers size={15} style={{ verticalAlign: 'text-bottom', marginRight: 6, color: '#7C3AED' }} />
          Tổng hợp {rows.length} chiến dịch:
        </span>
        <span className="perf-status-pill">
          <i className="perf-status-dot" style={{ backgroundColor: '#10B981' }} />
          Hoàn tất: <strong>{portfolio.completedCount}</strong>
        </span>
        <span className="perf-status-pill">
          <i className="perf-status-dot" style={{ backgroundColor: '#7C3AED' }} />
          Đang thực hiện: <strong>{portfolio.unfinishedCount}</strong>
        </span>
        <span className="perf-status-pill">
          <i className="perf-status-dot" style={{ backgroundColor: '#F59E0B' }} />
          Dừng giữa chừng: <strong>{portfolio.terminatedCount}</strong>
        </span>
        <span className="perf-status-pill">
          <i className="perf-status-dot" style={{ backgroundColor: '#EF4444' }} />
          Đã hủy: <strong>{portfolio.cancelledCount}</strong>
        </span>

        {loading ? (
          <span className="perf-status-eligible">
            <Spin size="small" /> Đang tổng hợp {loadedCount}/{campaigns.length} chiến dịch…
          </span>
        ) : (
          <AntTooltip title="Chỉ cộng gộp số liệu từ các hợp tác đã nghiệm thu & đánh giá cuối hoặc số tổng tài chính Campaign do Brand đối soát (không cộng trùng 2 nguồn trên cùng 1 chiến dịch).">
            <span className="perf-status-eligible">
              Đã đối soát: <strong>{portfolio.reconciledCampaigns}/{rows.length} chiến dịch</strong> ({portfolio.eligibleCount} hợp tác)
              <CircleHelp size={13} />
            </span>
          </AntTooltip>
        )}
      </div>

      {/* Sub-tabs + Quick Portfolio Filters */}
      <div className="perf-portfolio-bar">
        <nav className="perf-tabs-bar" aria-label="Mục báo cáo toàn bộ chiến dịch">
          <button
            type="button"
            className={'perf-tab-btn' + (activeTab === 'overview' ? ' active' : '')}
            onClick={() => setActiveTab('overview')}
          >
            <PieChartIcon size={15} />
            <span>Tổng quan &amp; Biểu đồ so sánh</span>
          </button>
          <button
            type="button"
            className={'perf-tab-btn' + (activeTab === 'comparison' ? ' active' : '')}
            onClick={() => setActiveTab('comparison')}
          >
            <BarChart3 size={15} />
            <span>Bảng so sánh chiến dịch &amp; Xuất Excel ({rows.length})</span>
          </button>
        </nav>

        <Space wrap size={8} className="perf-portfolio-filters">
          <Select
            allowClear
            placeholder="Tất cả trạng thái"
            value={statusFilter}
            onChange={val => setStatusFilter(val)}
            style={{ minWidth: 175 }}
            options={Object.entries(campaignStates).map(([value, [label]]) => ({ value, label }))}
          />
          <Select
            allowClear
            placeholder="Tất cả nền tảng"
            value={platformFilter}
            onChange={val => setPlatformFilter(val)}
            style={{ minWidth: 155 }}
            options={(['TIKTOK', 'INSTAGRAM', 'YOUTUBE', 'FACEBOOK'] as CampaignPlatform[]).map(p => ({
              value: p,
              label: formatPlatform(p),
            }))}
          />
          <Button icon={<EyeOutlined />} onClick={() => setPreviewOpen(true)} disabled={loading && rows.length === 0}>
            Xuất Excel toàn bộ
          </Button>
        </Space>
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
          {/* 4 Portfolio KPI Cards */}
          <div className="perf-kpi-grid">
            <div className="perf-kpi-card">
              <div className="perf-kpi-head">
                <span className="perf-kpi-label-wrap">
                  <span>{portfolio.actualCostVal != null || portfolio.committedVal == null ? 'Tổng chi phí thực tế' : 'Tổng phí cam kết'}</span>
                  <AntTooltip title="Tổng chi phí thực tế thanh toán trên toàn bộ các chiến dịch đã đối soát (hoặc tổng phí cam kết khi chưa ghi nhận chi phí thực tế).">
                    <CircleHelp size={13} className="perf-kpi-help" />
                  </AntTooltip>
                </span>
                <span className="perf-kpi-icon perf-icon-amber"><Coins size={16} /></span>
              </div>
              <div className="perf-kpi-main">
                <strong className="perf-kpi-value">{formatDisplayMoney(primarySpend)}</strong>
              </div>
              <div className="perf-kpi-rows">
                <div className="perf-kpi-row">
                  <span>Tổng ngân sách ({portfolio.budgetCount} CD)</span>
                  <strong>{formatDisplayMoney(portfolio.budgetVal)}</strong>
                </div>
                <div className="perf-kpi-row">
                  <span>{budgetRatio != null ? 'Tỷ lệ giải ngân tổng' : 'Tổng phí cam kết'}</span>
                  <strong>{budgetRatio ?? formatDisplayMoney(portfolio.committedVal)}</strong>
                </div>
              </div>
            </div>

            <div className="perf-kpi-card">
              <div className="perf-kpi-head">
                <span className="perf-kpi-label-wrap">
                  <span>Tổng lượt xem toàn bộ</span>
                  <AntTooltip title="Cộng gộp lượt xem của tất cả bài đăng đã nghiệm thu trên toàn bộ chiến dịch. ER tổng hợp = Tổng tương tác / Tổng lượt xem.">
                    <CircleHelp size={13} className="perf-kpi-help" />
                  </AntTooltip>
                </span>
                <span className="perf-kpi-icon perf-icon-blue"><Eye size={16} /></span>
              </div>
              <div className="perf-kpi-main">
                <strong className="perf-kpi-value">{portfolio.viewsVal != null ? historyNumber(portfolio.viewsVal, 0) : '—'}</strong>
                {portfolio.viewsVal != null && <span className="perf-kpi-unit">lượt xem</span>}
              </div>
              <div className="perf-kpi-rows">
                <div className="perf-kpi-row">
                  <span>Tổng tương tác ({portfolio.engagementsCount} CD)</span>
                  <strong>{portfolio.engagementsVal != null ? `${historyNumber(portfolio.engagementsVal, 0)} lượt` : '—'}</strong>
                </div>
                <div className="perf-kpi-row">
                  <span>ER trung bình toàn bộ</span>
                  <strong>{engagementRate}</strong>
                </div>
              </div>
            </div>

            <div className="perf-kpi-card">
              <div className="perf-kpi-head">
                <span className="perf-kpi-label-wrap">
                  <span>{showingGmvPrimary ? 'Tổng GMV toàn bộ' : 'Tổng doanh thu thuần'}</span>
                  <AntTooltip title="Cộng gộp GMV và Doanh thu thuần từ tất cả chiến dịch (ưu tiên số tổng tài chính Campaign khi Brand nhập mã chung để không cộng trùng với Creator).">
                    <CircleHelp size={13} className="perf-kpi-help" />
                  </AntTooltip>
                </span>
                <span className="perf-kpi-icon perf-icon-purple"><BarChart3 size={16} /></span>
              </div>
              <div className="perf-kpi-main">
                <strong className="perf-kpi-value">
                  {formatDisplayMoney(showingGmvPrimary ? portfolio.gmvVal : portfolio.revenueVal)}
                </strong>
                {(portfolio.gmvVal != null || portfolio.revenueVal != null) && (
                  <span className="perf-kpi-unit">{showingGmvPrimary ? `${portfolio.gmvCount} chiến dịch` : 'Doanh thu'}</span>
                )}
              </div>
              <div className="perf-kpi-rows">
                <div className="perf-kpi-row">
                  <span>Tổng doanh thu thuần</span>
                  <strong>{formatDisplayMoney(portfolio.revenueVal)}</strong>
                </div>
                <div className="perf-kpi-row">
                  <span>Chênh lệch (Thu − Chi)</span>
                  <strong className={portfolio.netGain != null ? (portfolio.netGain >= 0 ? 'perf-val-positive' : 'perf-val-negative') : undefined}>
                    {portfolio.netGain != null ? `${portfolio.netGain > 0 ? '+' : ''}${formatDisplayMoney(portfolio.netGain)}` : '—'}
                  </strong>
                </div>
              </div>
            </div>

            <div className="perf-kpi-card">
              <div className="perf-kpi-head">
                <span className="perf-kpi-label-wrap">
                  <span>Hiệu quả tổng hợp (ROAS)</span>
                  <AntTooltip title="ROAS, ROI, CPM, CPE toàn danh mục được tính theo trọng số thực tế trên các chiến dịch đã có đủ cặp dữ liệu tương ứng.">
                    <CircleHelp size={13} className="perf-kpi-help" />
                  </AntTooltip>
                </span>
                <span className="perf-kpi-icon perf-icon-green"><TrendingUp size={16} /></span>
              </div>
              <div className="perf-kpi-main">
                <strong className="perf-kpi-value">{portfolio.roas != null ? `${historyRatio(portfolio.roas, 2)}×` : '—'}</strong>
                {portfolio.roas != null && <span className="perf-kpi-unit">GMV / Chi phí</span>}
              </div>
              <div className="perf-kpi-rows">
                <div className="perf-kpi-row">
                  <span>ROI tổng hợp</span>
                  <strong className={portfolio.roi != null ? (portfolio.roi >= 0 ? 'perf-val-positive' : 'perf-val-negative') : undefined}>
                    {historyPercent(portfolio.roi, 1, true)}
                  </strong>
                </div>
                <div className="perf-kpi-row">
                  <span>CPM / CPE trung bình</span>
                  <strong>
                    {portfolio.cpm != null ? formatDisplayMoney(portfolio.cpm) : '—'}
                    {' · '}
                    {portfolio.cpe != null ? formatDisplayMoney(portfolio.cpe) : '—'}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* Portfolio Winning Insight Banner */}
          <section className="perf-insight-card" aria-label="Điểm sáng hiệu quả toàn bộ chiến dịch">
            <div className="perf-insight-header">
              <div className="perf-insight-title-wrap">
                <span className="perf-insight-badge">
                  <Sparkles size={14} />
                  <span>Tổng kết danh mục</span>
                </span>
                <h2 className="perf-insight-title">Điểm sáng hiệu quả trên toàn bộ chiến dịch</h2>
                <Tag color="purple" style={{ margin: 0 }}>
                  {portfolio.reconciledCampaigns}/{rows.length} chiến dịch đã có kết quả đối soát
                </Tag>
              </div>
              <Button icon={<BarChart3 size={14} />} onClick={() => setActiveTab('comparison')} className="perf-insight-cta">
                Xem bảng so sánh {rows.length} chiến dịch
              </Button>
            </div>

            <div className="perf-insight-grid">
              <div className="perf-insight-item">
                <span className="perf-insight-icon perf-icon-purple"><Award size={17} /></span>
                <div className="perf-insight-body">
                  <span className="perf-insight-label">Chiến dịch dẫn đầu hiệu quả</span>
                  {portfolio.topCampaign ? (
                    <>
                      <strong className="perf-insight-value">{portfolio.topCampaign.name}</strong>
                      <span className="perf-insight-sub">
                        {[
                          portfolio.topCampaign.roas != null ? `ROAS ${historyRatio(portfolio.topCampaign.roas, 2)}×` : null,
                          portfolio.topCampaign.gmv != null ? `GMV ${formatDisplayMoney(portfolio.topCampaign.gmv)}` : null,
                          portfolio.topCampaign.views != null ? `${historyNumber(portfolio.topCampaign.views, 0)} lượt xem` : null,
                        ].filter(Boolean).join(' · ') || 'Đã ghi nhận dữ liệu đối soát'}
                        {' · '}
                        <button
                          type="button"
                          className="perf-inline-link-btn"
                          onClick={() => onSelectCampaign(portfolio.topCampaign!.id)}
                        >
                          Mở báo cáo chiến dịch →
                        </button>
                      </span>
                    </>
                  ) : (
                    <>
                      <strong className="perf-insight-value">Chưa có chiến dịch hoàn tất đối soát</strong>
                      <span className="perf-insight-sub">Hoàn tất nghiệm thu hợp tác để hệ thống xếp hạng chiến dịch dẫn đầu.</span>
                    </>
                  )}
                </div>
              </div>

              <div className="perf-insight-item">
                <span className="perf-insight-icon perf-icon-green"><TrendingUp size={17} /></span>
                <div className="perf-insight-body">
                  <span className="perf-insight-label">Nền tảng chủ lực toàn hệ thống</span>
                  {portfolio.bestPlatform ? (
                    <>
                      <strong className="perf-insight-value">
                        {portfolio.bestPlatform.label}
                        {portfolio.bestPlatform.cost > 0
                          ? ` · ROAS ${historyRatio(portfolio.bestPlatform.gmv / portfolio.bestPlatform.cost, 2)}×`
                          : ''}
                      </strong>
                      <span className="perf-insight-sub">
                        {[
                          `Góp mặt trong ${portfolio.bestPlatform.count} chiến dịch`,
                          portfolio.bestPlatform.views > 0
                            ? `${historyNumber(Math.round(portfolio.bestPlatform.views), 0)} lượt xem tích lũy`
                            : null,
                        ].filter(Boolean).join(' · ')}
                      </span>
                    </>
                  ) : (
                    <>
                      <strong className="perf-insight-value">Chưa xác định nền tảng</strong>
                      <span className="perf-insight-sub">Cần ít nhất 1 chiến dịch gắn nền tảng mục tiêu.</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Full-width Campaign Financial Comparison Chart */}
          <Card
            className="perf-chart-card"
            title="So sánh Chi phí, GMV & Doanh thu giữa các chiến dịch (₫)"
            extra={
              <Tag color="purple">
                {campaignFinanceBars.length > 0
                  ? `Top ${campaignFinanceBars.length} chiến dịch có dữ liệu tài chính`
                  : 'Chưa có số liệu tài chính'}
              </Tag>
            }
          >
            {campaignFinanceBars.length > 0 ? (
              <div className="perf-chart-box">
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={campaignFinanceBars} margin={{ top: 12, right: 16, left: 8, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="shortName"
                      tick={{ fontSize: 12, fill: '#334155' }}
                      axisLine={{ stroke: '#E1E7F0' }}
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
                    <Legend wrapperStyle={{ fontSize: 12.5, paddingTop: 6 }} />
                    <Bar dataKey="chiPhi" name="Chi phí (Thực tế / Cam kết)" fill="#F59E0B" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="gmv" name="GMV" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="doanhThu" name="Doanh thu thuần" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có chiến dịch nào ghi nhận chi phí hoặc doanh thu đối soát." />
            )}
          </Card>

          {/* 3 Bottom Charts: Reach by Campaign, Engagement Breakdown, Collaboration Donut */}
          <div className="perf-charts-grid">
            <Card
              className="perf-chart-card"
              title="Lượt xem theo chiến dịch"
              extra={<Tag color="blue">{portfolio.viewsVal != null ? `Tổng: ${historyNumber(portfolio.viewsVal, 0)}` : 'Views'}</Tag>}
            >
              {campaignReachBars.length > 0 ? (
                <div className="perf-chart-box">
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={campaignReachBars} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="shortName" tick={{ fontSize: 11.5, fill: '#475569' }} axisLine={{ stroke: '#E1E7F0' }} tickLine={false} />
                      <YAxis
                        tick={{ fontSize: 11.5, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={val => formatAxisVnd(Number(val))}
                      />
                      <Tooltip
                        labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                        formatter={(val: unknown, name: unknown) => [`${historyNumber(Number(val), 0)} lượt`, String(name)]}
                        contentStyle={{ borderRadius: 10, borderColor: '#E1E7F0' }}
                      />
                      <Bar dataKey="views" name="Lượt xem" fill="#2563EB" radius={[8, 8, 0, 0]} maxBarSize={42} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có chiến dịch nào có lượt xem được nghiệm thu." />
              )}
            </Card>

            <Card
              className="perf-chart-card"
              title="Phân bổ tương tác toàn bộ"
              extra={
                <Tag color="purple">
                  {portfolio.engagementsVal != null ? `Tổng: ${historyNumber(portfolio.engagementsVal, 0)} lượt` : 'Tương tác'}
                </Tag>
              }
            >
              {hasEngagementChart ? (
                <div className="perf-chart-box">
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={engagementChartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={{ stroke: '#E1E7F0' }} tickLine={false} />
                      <YAxis
                        tick={{ fontSize: 11.5, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={val => formatAxisVnd(Number(val))}
                      />
                      <Tooltip
                        formatter={(val: unknown) => {
                          const num = Number(val);
                          const pct = portfolio.engagementsVal && portfolio.engagementsVal > 0
                            ? ` (${historyPercent(num / portfolio.engagementsVal, 1)})`
                            : '';
                          return [`${historyNumber(num, 0)} lượt${pct}`, 'Số lượng'];
                        }}
                        contentStyle={{ borderRadius: 10, borderColor: '#E1E7F0' }}
                      />
                      <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={46}>
                        {engagementChartData.map(entry => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa đủ dữ liệu tương tác được nghiệm thu." />
              )}
            </Card>

            <Card
              className="perf-chart-card"
              title="Cơ cấu hợp tác toàn hệ thống"
              extra={totalCollaborations > 0 ? <Tag>Tổng: {totalCollaborations} hợp tác</Tag> : undefined}
            >
              {statusData.length ? (
                <div className="perf-donut-wrap">
                  <div className="perf-chart-box perf-donut-chart">
                    <ResponsiveContainer width="100%" height={210}>
                      <PieChart>
                        <Pie
                          data={statusData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={52}
                          outerRadius={80}
                          paddingAngle={3}
                        >
                          {statusData.map(entry => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#E1E7F0' }} />
                      </PieChart>
                    </ResponsiveContainer>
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
            </Card>
          </div>
        </div>
      ) : (
        <Card
          className="perf-table-card"
          title={`Bảng so sánh hiệu suất từng chiến dịch (${rows.length} chiến dịch)`}
          extra={
            <Button size="small" icon={<EyeOutlined />} onClick={() => setPreviewOpen(true)}>
              Xem trước &amp; Xuất Excel toàn bộ
            </Button>
          }
        >
          <Table<ReconciledCampaignRow>
            rowKey="id"
            loading={loading && Object.keys(details).length === 0}
            dataSource={rows}
            scroll={{ x: 'max-content' }}
            pagination={rows.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
            columns={[
              {
                title: 'Chiến dịch',
                fixed: 'left',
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
                      {row.hasSharedFinancialSummary ? ' · Có doanh thu tổng Campaign' : ''}
                    </span>
                  </div>
                ),
              },
              {
                title: 'Trạng thái',
                render: (_, row) => <StatusTag state={row.status} labels={campaignStates} />,
              },
              {
                title: 'Hợp tác (Đủ ĐK / Tổng)',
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
                title: 'Chi phí thực tế',
                align: 'right',
                sorter: (a, b) => (a.actualCost ?? a.committedFee ?? -1) - (b.actualCost ?? b.committedFee ?? -1),
                render: (_, row) => (
                  <div className="perf-creator-cell" style={{ alignItems: 'flex-end' }}>
                    <strong>{formatDisplayMoney(row.actualCost ?? row.committedFee)}</strong>
                    {row.actualCost == null && row.committedFee != null && (
                      <span className="perf-cell-sub">Phí cam kết</span>
                    )}
                  </div>
                ),
              },
              {
                title: 'Lượt xem & ER',
                align: 'right',
                sorter: (a, b) => (a.views ?? -1) - (b.views ?? -1),
                render: (_, row) => (
                  <div className="perf-creator-cell" style={{ alignItems: 'flex-end' }}>
                    <strong>{row.views != null ? historyNumber(row.views, 0) : '—'}</strong>
                    {row.erRatio != null && (
                      <span className="perf-cell-sub">ER: {historyPercent(row.erRatio, 2)}</span>
                    )}
                  </div>
                ),
              },
              {
                title: 'GMV',
                align: 'right',
                sorter: (a, b) => (a.gmv ?? -1) - (b.gmv ?? -1),
                render: (_, row) => <strong>{formatDisplayMoney(row.gmv)}</strong>,
              },
              {
                title: 'Doanh thu thuần',
                align: 'right',
                sorter: (a, b) => (a.revenue ?? -1) - (b.revenue ?? -1),
                render: (_, row) => <strong>{formatDisplayMoney(row.revenue)}</strong>,
              },
              {
                title: 'ROAS',
                align: 'right',
                sorter: (a, b) => (a.roas ?? -1) - (b.roas ?? -1),
                render: (_, row) => (
                  <strong style={{ color: row.roas != null ? '#6D28D9' : '#94A3B8' }}>
                    {row.roas != null ? `${historyRatio(row.roas, 2)}×` : '—'}
                  </strong>
                ),
              },
              {
                title: 'ROI',
                align: 'right',
                sorter: (a, b) => (a.roi ?? -9999) - (b.roi ?? -9999),
                render: (_, row) => (
                  <strong className={row.roi != null ? (row.roi >= 0 ? 'perf-val-positive' : 'perf-val-negative') : undefined}>
                    {historyPercent(row.roi, 1, true)}
                  </strong>
                ),
              },
              {
                title: 'Thao tác',
                align: 'right',
                render: (_, row) => (
                  <Button type="link" size="small" style={{ padding: 0, fontWeight: 600 }} onClick={() => onSelectCampaign(row.id)}>
                    Xem chi tiết →
                  </Button>
                ),
              },
            ]}
          />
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
            <Button type="primary" icon={<DownloadOutlined />} onClick={handleExportAll}>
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
