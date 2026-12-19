import type { CampaignObjective } from '../../types/api/campaign.types';
import type { HistoryDetail, HistoryMetric } from '../../types/api/campaignHistory.types';
import type { CollaborationSummary, ExecutionSnapshot, OutcomeRevision } from '../../types/api/collaboration.types';
import { historyMoney, historyNumber, historyPercent, historyRatio } from '../history/historyView';

export interface CanonicalOutcomeMetrics {
  actualCost: number | null;
  gmv: number | null;
  revenue: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  clicks: number | null;
  /** Canonical engagement definition matching OutcomeFinance.java: likes + comments + shares (excluding clicks). */
  engagements: number | null;
  engagementRate: number | null;
  roas: number | null;
  roi: number | null;
  cpm: number | null;
  cpe: number | null;
}

export interface DeterministicInsight {
  id: string;
  category: 'EFFICIENCY' | 'CONTENT' | 'COVERAGE' | 'GOAL';
  title: string;
  observedFact: string;
  supportingMetric: string;
  comparisonBasis: string;
  limitation: string;
  nextAction: string;
}

export interface CreatorMatrixRow {
  collaborationId: string;
  creatorName: string;
  platform: string;
  status: CollaborationSummary['status'];
  agreedFee: number | null;
  actualCost: number | null;
  costBasis: 'ACTUAL_CONFIRMED' | 'NONE';
  views: number | null;
  engagements: number | null;
  clicks: number | null;
  gmv: number | null;
  roas: number | null;
  cpe: number | null;
  cpm: number | null;
  eligibleForComparison: boolean;
  exclusionReason?: string;
}

export interface CreatorInvestmentCohort {
  primaryMetric: 'roas' | 'cpe' | 'cpm';
  primaryMetricLabel: string;
  medianPrimaryValue: number | null;
  medianCost: number | null;
  eligibleRows: CreatorMatrixRow[];
  excludedRows: CreatorMatrixRow[];
  degenerateReason?: string;
}

export interface DataReliabilitySummary {
  completedCount: number;
  eligibleCount: number;
  distinctPostCount: number;
  apiOrCrawlerMetricCount: number;
  creatorReportedMetricCount: number;
  brandFinancialConfirmedCount: number;
  missingMetricCount: number;
  totalDeclaredMetricSlots: number;
}

export function availableMetricNumber(metric?: HistoryMetric): number | null {
  return metric && metric.availability === 'AVAILABLE' && metric.value != null ? metric.value : null;
}

export function pickAcceptedOrLatestOutcome(snapshot?: ExecutionSnapshot): OutcomeRevision | undefined {
  if (!snapshot?.outcomeRevisions.length) return undefined;
  const activeAcceptance = snapshot.acceptances.find(entry => !entry.reopenedAt);
  if (activeAcceptance) {
    const matched = snapshot.outcomeRevisions.find(rev => rev.revision === activeAcceptance.outcomeRevision);
    if (matched) return matched;
  }
  return snapshot.outcomeRevisions[snapshot.outcomeRevisions.length - 1];
}

export function sumPostMetric(
  outcome: OutcomeRevision | undefined,
  key: 'views' | 'likes' | 'comments' | 'shares' | 'clicks',
): number | null {
  if (!outcome) return null;
  const fromCalc = outcome.calculation[key];
  if (fromCalc != null) return fromCalc;
  const posts = outcome.payload.posts ?? [];
  if (!posts.length) return null;
  let total = 0;
  for (const post of posts) {
    const val = post[key];
    if (val == null) return null;
    total += val;
  }
  return total;
}

/**
 * Canonical metric extraction aligned 1:1 with BE OutcomeFinance.java & CampaignHistoryCalculator.java.
 * - engagements = likes + comments + shares (all three required; clicks is separate)
 * - ROAS/ROI/CPM/CPE require positive confirmed actualCost (never inferred from agreedFee)
 */
export function computeCanonicalOutcomeMetrics(outcome?: OutcomeRevision): CanonicalOutcomeMetrics {
  if (!outcome) {
    return {
      actualCost: null,
      gmv: null,
      revenue: null,
      views: null,
      likes: null,
      comments: null,
      shares: null,
      clicks: null,
      engagements: null,
      engagementRate: null,
      roas: null,
      roi: null,
      cpm: null,
      cpe: null,
    };
  }
  const actualCost = outcome.calculation.actualCost ?? null;
  const gmv = outcome.payload.gmv ?? null;
  const revenue = outcome.payload.revenue ?? null;
  const views = sumPostMetric(outcome, 'views');
  const likes = sumPostMetric(outcome, 'likes');
  const comments = sumPostMetric(outcome, 'comments');
  const shares = sumPostMetric(outcome, 'shares');
  const clicks = sumPostMetric(outcome, 'clicks');

  const engagements = likes != null && comments != null && shares != null
    ? likes + comments + shares
    : null;
  const engagementRate = engagements != null && views != null && views > 0
    ? engagements / views
    : null;

  const roas = outcome.calculation.roas
    ?? (actualCost != null && actualCost > 0 && gmv != null ? gmv / actualCost : null);
  const roi = outcome.calculation.roi
    ?? (actualCost != null && actualCost > 0 && revenue != null ? (revenue - actualCost) / actualCost : null);
  const cpm = outcome.calculation.cpm
    ?? (actualCost != null && actualCost > 0 && views != null && views > 0 ? (actualCost * 1000) / views : null);
  const cpe = outcome.calculation.cpe
    ?? (actualCost != null && actualCost > 0 && engagements != null && engagements > 0 ? actualCost / engagements : null);

  return {
    actualCost,
    gmv,
    revenue,
    views,
    likes,
    comments,
    shares,
    clicks,
    engagements,
    engagementRate,
    roas,
    roi,
    cpm,
    cpe,
  };
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function buildCreatorInvestmentCohort(
  collaborations: CollaborationSummary[],
  snapshots: Record<string, ExecutionSnapshot>,
  objective?: CampaignObjective,
): CreatorInvestmentCohort {
  const primaryMetric: 'roas' | 'cpe' | 'cpm' = objective === 'CONVERSION'
    ? 'roas'
    : objective === 'ENGAGEMENT'
      ? 'cpe'
      : 'cpm';
  const primaryMetricLabel = primaryMetric === 'roas'
    ? 'ROAS (GMV / Chi phí thực tế)'
    : primaryMetric === 'cpe'
      ? 'CPE (Chi phí / Tương tác)'
      : 'CPM (Chi phí / 1.000 lượt xem)';

  const rows: CreatorMatrixRow[] = collaborations
    .filter(row => row.status !== 'CANCELLED' && row.status !== 'TERMINATED')
    .map(row => {
      const snapshot = snapshots[row.id];
      const outcome = pickAcceptedOrLatestOutcome(snapshot);
      const m = computeCanonicalOutcomeMetrics(outcome);
      const creatorName = row.creatorName
        || row.channelName
        || row.channels?.map(c => c.creatorName || (c.username ? `@${c.username.replace(/^@+/, '')}` : '')).filter(Boolean).join(', ')
        || 'Nhà sáng tạo';
      const platform = row.channels?.map(c => c.platform).filter(Boolean).join(', ') || row.platform || '—';

      let exclusionReason: string | undefined;
      if (!outcome) {
        exclusionReason = 'Chưa có bản ghi kết quả';
      } else if (m.actualCost == null || m.actualCost <= 0) {
        exclusionReason = 'Chưa xác nhận chi phí thực tế (VND)';
      } else if (primaryMetric === 'roas' && m.roas == null) {
        exclusionReason = 'Thiếu GMV hoặc kỳ đo tài chính không khớp';
      } else if (primaryMetric === 'cpe' && m.cpe == null) {
        exclusionReason = 'Thiếu lượt tương tác (Likes/Comments/Shares > 0)';
      } else if (primaryMetric === 'cpm' && m.cpm == null) {
        exclusionReason = 'Thiếu lượt xem hợp lệ (> 0)';
      }

      return {
        collaborationId: row.id,
        creatorName,
        platform,
        status: row.status,
        agreedFee: row.agreedFee ?? null,
        actualCost: m.actualCost,
        costBasis: m.actualCost != null && m.actualCost > 0 ? 'ACTUAL_CONFIRMED' : 'NONE',
        views: m.views,
        engagements: m.engagements,
        clicks: m.clicks,
        gmv: m.gmv,
        roas: m.roas,
        cpe: m.cpe,
        cpm: m.cpm,
        eligibleForComparison: !exclusionReason,
        exclusionReason,
      };
    });

  const eligibleRows = rows.filter(r => r.eligibleForComparison);
  const excludedRows = rows.filter(r => !r.eligibleForComparison);
  const primaryValues = eligibleRows
    .map(r => r[primaryMetric])
    .filter((v): v is number => v != null && Number.isFinite(v));
  const costValues = eligibleRows
    .map(r => r.actualCost)
    .filter((v): v is number => v != null && Number.isFinite(v));

  let degenerateReason: string | undefined;
  if (eligibleRows.length < 2) {
    degenerateReason = eligibleRows.length === 0
      ? 'Chưa có hợp tác nào đủ chi phí thực tế và chỉ số hợp lệ để so sánh.'
      : 'Cần tối thiểu 2 hợp tác đủ điều kiện cùng đơn vị đo để so sánh tương đối theo trung vị nhóm.';
  }

  return {
    primaryMetric,
    primaryMetricLabel,
    medianPrimaryValue: eligibleRows.length >= 2 ? median(primaryValues) : null,
    medianCost: eligibleRows.length >= 2 ? median(costValues) : null,
    eligibleRows,
    excludedRows,
    degenerateReason,
  };
}

export function buildDataReliabilitySummary(
  detail: HistoryDetail,
  snapshots: Record<string, ExecutionSnapshot>,
): DataReliabilitySummary {
  const { report } = detail;
  const firstCoverage = Object.values(report.metrics)[0]?.coverage;
  let apiOrCrawlerMetricCount = 0;
  let creatorReportedMetricCount = 0;
  let brandFinancialConfirmedCount = 0;
  let missingMetricCount = 0;
  let totalDeclaredMetricSlots = 0;

  for (const snapshot of Object.values(snapshots)) {
    const outcome = pickAcceptedOrLatestOutcome(snapshot);
    if (!outcome) continue;
    if (outcome.payload.financialConfirmed && outcome.calculation.actualCost != null && outcome.calculation.actualCost > 0) {
      brandFinancialConfirmedCount += 1;
    }
    for (const post of outcome.payload.posts ?? []) {
      const keys: ('views' | 'clicks' | 'likes' | 'comments' | 'shares')[] = ['views', 'clicks', 'likes', 'comments', 'shares'];
      for (const k of keys) {
        totalDeclaredMetricSlots += 1;
        if (post[k] == null || post.unavailableMetrics?.includes(k)) {
          missingMetricCount += 1;
          continue;
        }
        const src = post.metricSources?.[k];
        if (src === 'PUBLIC_POST_CRAWL') {
          apiOrCrawlerMetricCount += 1;
        } else {
          creatorReportedMetricCount += 1;
        }
      }
    }
  }

  return {
    completedCount: report.completedCount,
    eligibleCount: report.eligibleCount,
    distinctPostCount: firstCoverage?.distinctPostCount ?? 0,
    apiOrCrawlerMetricCount,
    creatorReportedMetricCount,
    brandFinancialConfirmedCount,
    missingMetricCount,
    totalDeclaredMetricSlots,
  };
}

export function buildDeterministicInsights(
  detail: HistoryDetail,
  collaborations: CollaborationSummary[],
  snapshots: Record<string, ExecutionSnapshot>,
): DeterministicInsight[] {
  const insights: DeterministicInsight[] = [];
  const { currentCampaign, report } = detail;
  const m = report.metrics;
  const cohort = buildCreatorInvestmentCohort(collaborations, snapshots, currentCampaign.objective ?? undefined);

  const views = availableMetricNumber(m.views);
  const engagements = availableMetricNumber(m.engagements);
  const cpm = availableMetricNumber(m.cpm);
  const cpe = availableMetricNumber(m.cpe);
  const roas = availableMetricNumber(m.roas);
  const actualCost = availableMetricNumber(m.actualCost);

  if (cohort.eligibleRows.length >= 2 && cohort.medianPrimaryValue != null) {
    const sorted = [...cohort.eligibleRows].sort((a, b) => {
      const va = a[cohort.primaryMetric] ?? 0;
      const vb = b[cohort.primaryMetric] ?? 0;
      return cohort.primaryMetric === 'roas' ? vb - va : va - vb;
    });
    const leader = sorted[0];
    const leaderVal = leader[cohort.primaryMetric];
    const formattedLeader = cohort.primaryMetric === 'roas'
      ? `${historyRatio(leaderVal, 2)}×`
      : historyMoney(leaderVal, 'VND');
    const formattedMedian = cohort.primaryMetric === 'roas'
      ? `${historyRatio(cohort.medianPrimaryValue, 2)}×`
      : historyMoney(cohort.medianPrimaryValue, 'VND');

    insights.push({
      id: 'cohort-leader',
      category: 'EFFICIENCY',
      title: `${leader.creatorName} dẫn đầu hiệu quả theo ${cohort.primaryMetricLabel}`,
      observedFact: `${leader.creatorName} đạt ${formattedLeader}, tốt hơn trung vị nhóm (${formattedMedian}).`,
      supportingMetric: `Chi phí thực tế ${historyMoney(leader.actualCost, 'VND')} · ${leader.views != null ? `${historyNumber(leader.views, 0)} lượt xem` : 'Chưa đủ lượt xem'}`,
      comparisonBasis: `So sánh ${cohort.eligibleRows.length} hợp tác cùng đơn vị đo (${cohort.primaryMetric.toUpperCase()}) trong chiến dịch.`,
      limitation: cohort.excludedRows.length > 0
        ? `${cohort.excludedRows.length} hợp tác bị loại khỏi xếp hạng do thiếu chi phí thực tế hoặc chỉ số hợp lệ.`
        : 'Chưa bao gồm các yếu tố ngoài nền tảng chưa được ghi nhận.',
      nextAction: 'Ưu tiên xem lại định dạng nội dung và lịch đăng của hợp tác này khi nhân rộng brief.',
    });
  } else if (actualCost != null && actualCost > 0) {
    const metricText = roas != null
      ? `ROAS đạt ${historyRatio(roas, 2)}×`
      : cpm != null
        ? `CPM đạt ${historyMoney(cpm, 'VND')} / 1.000 lượt xem`
        : cpe != null
          ? `CPE đạt ${historyMoney(cpe, 'VND')} / tương tác`
          : `Chi phí thực tế đã xác nhận ${historyMoney(actualCost, 'VND')}`;
    insights.push({
      id: 'campaign-efficiency',
      category: 'EFFICIENCY',
      title: 'Hiệu suất đầu tư trên dữ liệu đã nghiệm thu',
      observedFact: metricText,
      supportingMetric: `${views != null ? `${historyNumber(views, 0)} lượt xem` : 'Chưa đủ lượt xem'} · ${engagements != null ? `${historyNumber(engagements, 0)} tương tác (Thích + Bình luận + Chia sẻ)` : 'Chưa đủ tương tác'}`,
      comparisonBasis: `Tính từ ${report.eligibleCount}/${report.completedCount} hợp tác hoàn tất đạt chuẩn nghiệm thu.`,
      limitation: cohort.degenerateReason ?? 'Chưa đủ mẫu đa hợp tác để so sánh chéo nội bộ.',
      nextAction: report.eligibleCount < report.completedCount
        ? 'Bổ sung nghiệm thu và xác nhận chi phí cho các hợp tác hoàn tất còn lại.'
        : 'Lưu cấu hình chiến dịch làm mẫu tham khảo cho đợt triển khai tiếp theo.',
    });
  }

  if (report.completedCount > report.eligibleCount) {
    insights.push({
      id: 'coverage-gap',
      category: 'COVERAGE',
      title: 'Độ phủ dữ liệu đối soát chưa đạt 100%',
      observedFact: `Mới có ${report.eligibleCount}/${report.completedCount} hợp tác hoàn tất đủ điều kiện đưa vào báo cáo tổng hợp.`,
      supportingMetric: `${report.completedCount - report.eligibleCount} hợp tác chưa có Outcome nghiệm thu hợp lệ hoặc chưa xác nhận chi phí VND.`,
      comparisonBasis: 'Đối chiếu giữa tổng số hợp tác COMPLETED và số hợp tác thỏa mãn cổng nghiệm thu báo cáo.',
      limitation: 'Các chỉ số tổng hợp và tỷ số hiện tại chưa phản ánh toàn bộ hợp tác đã hoàn tất.',
      nextAction: 'Kiểm tra tab Hợp tác theo đối tác để hoàn tất ghi nhận KPI, chi phí và nghiệm thu.',
    });
  } else if (views != null && views > 0 && engagements != null) {
    const er = engagements / views;
    insights.push({
      id: 'content-engagement',
      category: 'CONTENT',
      title: 'Tỷ lệ tương tác thực tế (ER) trên bài đăng đã nghiệm thu',
      observedFact: `Tỷ lệ tương tác đạt ${historyPercent(er, 2)} (${historyNumber(engagements, 0)} tương tác trên ${historyNumber(views, 0)} lượt xem).`,
      supportingMetric: 'Định nghĩa chuẩn: Tương tác = Lượt thích + Bình luận + Chia sẻ (tách riêng Lượt nhấp).',
      comparisonBasis: 'Tổng hợp trên các bài đăng có đủ cả lượt xem và tương tác trong cùng kỳ đo.',
      limitation: 'Chỉ số phụ thuộc vào độ phủ bài đăng đã được thu thập hoặc tự báo cáo.',
      nextAction: er < 0.01 ? 'Rà soát hook mở đầu và lời kêu gọi hành động trên các ấn phẩm tiếp theo.' : 'Duy trì định dạng nội dung đang tạo tương tác tốt.',
    });
  }

  return insights;
}
