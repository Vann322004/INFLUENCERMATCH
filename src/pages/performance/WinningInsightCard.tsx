import { Button, Skeleton, Tag } from 'antd';
import { Award, BarChart3, Copy, Sparkles, TrendingUp } from 'lucide-react';
import type { CollaborationSummary, ExecutionSnapshot, OutcomeRevision } from '../../types/api/collaboration.types';
import type { HistoryDetail } from '../../types/api/campaignHistory.types';
import { historyMoney, historyNumber, historyRatio } from '../history/historyView';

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

function formatCompactVnd(value: number | null | undefined): string {
  if (value == null) return '—';
  if (Math.abs(value) >= 1_000_000_000) {
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value / 1_000_000_000)} tỷ ₫`;
  }
  return historyMoney(value, 'VND');
}

function pickOutcome(snapshot?: ExecutionSnapshot): OutcomeRevision | undefined {
  if (!snapshot?.outcomeRevisions.length) return undefined;
  const activeAcceptance = snapshot.acceptances.find(entry => !entry.reopenedAt);
  if (activeAcceptance) {
    const matched = snapshot.outcomeRevisions.find(rev => rev.revision === activeAcceptance.outcomeRevision);
    if (matched) return matched;
  }
  return snapshot.outcomeRevisions[snapshot.outcomeRevisions.length - 1];
}

function sumPostMetric(outcome: OutcomeRevision, key: 'views' | 'likes' | 'comments' | 'shares' | 'clicks'): number | null {
  const fromCalc = outcome.calculation[key];
  if (fromCalc != null) return fromCalc;
  let total = 0;
  let hasAny = false;
  for (const post of outcome.payload.posts ?? []) {
    const val = post[key];
    if (val != null) {
      total += val;
      hasAny = true;
    }
  }
  return hasAny ? total : null;
}

interface CreatorPerformanceItem {
  id: string;
  name: string;
  platform: string;
  actualCost: number | null;
  gmv: number | null;
  roas: number | null;
  cpe: number | null;
  views: number | null;
}

function buildInsights(summaries: CollaborationSummary[], snapshots: Record<string, ExecutionSnapshot>) {
  const items: CreatorPerformanceItem[] = [];
  const platformBuckets = new Map<string, {
    label: string;
    gmv: number;
    costForRoas: number;
    engagements: number;
    costForCpe: number;
    views: number;
    count: number;
  }>();

  for (const row of summaries) {
    const snapshot = snapshots[row.id];
    const outcome = pickOutcome(snapshot);
    if (!outcome) continue;

    const platforms = [...new Set(
      (row.channels?.length ? row.channels.map(c => c.platform) : [row.platform])
        .filter((p): p is string => Boolean(p)),
    )];
    const primaryPlatform = formatPlatform(platforms[0]);
    const actualCost = outcome.calculation.actualCost ?? row.agreedFee ?? null;
    const gmv = outcome.payload.gmv ?? null;
    const roas = outcome.calculation.roas ?? (actualCost != null && actualCost > 0 && gmv != null ? gmv / actualCost : null);
    const views = sumPostMetric(outcome, 'views');
    const likes = sumPostMetric(outcome, 'likes') ?? 0;
    const comments = sumPostMetric(outcome, 'comments') ?? 0;
    const shares = sumPostMetric(outcome, 'shares') ?? 0;
    const clicks = sumPostMetric(outcome, 'clicks') ?? 0;
    const engagements = likes + comments + shares + clicks;
    const cpe = outcome.calculation.cpe ?? (actualCost != null && actualCost > 0 && engagements > 0 ? actualCost / engagements : null);

    const displayName = row.creatorName
      || row.channelName
      || row.channels?.map(c => c.creatorName || (c.username ? `@${c.username.replace(/^@+/, '')}` : '')).filter(Boolean).join(', ')
      || 'Creator';

    items.push({ id: row.id, name: displayName, platform: primaryPlatform, actualCost, gmv, roas, cpe, views });

    const targets = platforms.length ? platforms : ['OTHER'];
    const shareFactor = targets.length;
    for (const rawPlat of targets) {
      const key = rawPlat.trim().toUpperCase();
      const bucket = platformBuckets.get(key) ?? {
        label: formatPlatform(rawPlat),
        gmv: 0,
        costForRoas: 0,
        engagements: 0,
        costForCpe: 0,
        views: 0,
        count: 0,
      };
      bucket.count += 1;
      if (views != null) bucket.views += views / shareFactor;
      if (actualCost != null && actualCost > 0 && gmv != null) {
        bucket.gmv += gmv / shareFactor;
        bucket.costForRoas += actualCost / shareFactor;
      }
      if (actualCost != null && actualCost > 0 && engagements > 0) {
        bucket.engagements += engagements / shareFactor;
        bucket.costForCpe += actualCost / shareFactor;
      }
      platformBuckets.set(key, bucket);
    }
  }

  const platformStats = [...platformBuckets.values()].map(b => ({
    label: b.label,
    roas: b.costForRoas > 0 ? b.gmv / b.costForRoas : null,
    cpe: b.engagements > 0 && b.costForCpe > 0 ? b.costForCpe / b.engagements : null,
    views: b.views,
    count: b.count,
  }));

  const bestRoasPlatform = [...platformStats]
    .filter(p => p.roas != null)
    .sort((a, b) => (b.roas ?? 0) - (a.roas ?? 0))[0];

  const bestCpePlatform = [...platformStats]
    .filter(p => p.cpe != null)
    .sort((a, b) => (a.cpe ?? Infinity) - (b.cpe ?? Infinity))[0];

  const topCreator = [...items].sort((a, b) => {
    if ((a.roas != null) !== (b.roas != null)) return a.roas != null ? -1 : 1;
    if (a.roas != null && b.roas != null && a.roas !== b.roas) return b.roas - a.roas;
    if ((a.cpe != null) !== (b.cpe != null)) return a.cpe != null ? -1 : 1;
    if (a.cpe != null && b.cpe != null && a.cpe !== b.cpe) return a.cpe - b.cpe;
    return (b.views ?? 0) - (a.views ?? 0);
  })[0];

  return { bestRoasPlatform, bestCpePlatform, topCreator, evaluatedCount: items.length };
}

export function WinningInsightCard({
  detail,
  collaborations,
  snapshots,
  loading,
  onDuplicateBrief,
  onViewMetrics,
}: {
  detail: HistoryDetail;
  collaborations: CollaborationSummary[];
  snapshots: Record<string, ExecutionSnapshot>;
  loading: boolean;
  onDuplicateBrief?: () => void;
  onViewMetrics?: () => void;
}) {
  const { bestRoasPlatform, bestCpePlatform, topCreator, evaluatedCount } = buildInsights(collaborations, snapshots);

  const primaryPlatform = bestRoasPlatform ?? bestCpePlatform;
  const platformHeadline = bestRoasPlatform
    ? `${bestRoasPlatform.label} · ROAS ${historyRatio(bestRoasPlatform.roas, 2)}×`
    : bestCpePlatform
      ? `${bestCpePlatform.label} · CPE ${formatCompactVnd(bestCpePlatform.cpe)}/tương tác`
      : 'Chưa đủ dữ liệu nền tảng';

  const platformSub = bestRoasPlatform && bestCpePlatform
    ? [
        `CPE thấp nhất: ${bestCpePlatform.label} (${formatCompactVnd(bestCpePlatform.cpe)} / lượt tương tác)`,
        bestRoasPlatform.views > 0 ? `${historyNumber(Math.round(bestRoasPlatform.views), 0)} lượt xem` : null,
      ].filter(Boolean).join(' · ')
    : primaryPlatform
      ? `Tổng hợp từ ${primaryPlatform.count} hợp tác đã ghi nhận kết quả`
      : 'Cần ít nhất 1 hợp tác đã lưu KPI hoặc tài chính';

  const creatorHeadline = topCreator ? topCreator.name : 'Chưa có Top Creator';
  const creatorSub = topCreator
    ? [
        `Kênh: ${topCreator.platform}`,
        topCreator.roas != null ? `ROAS ${historyRatio(topCreator.roas, 2)}×` : null,
        topCreator.gmv != null ? `GMV ${formatCompactVnd(topCreator.gmv)}` : null,
        topCreator.cpe != null ? `CPE ${formatCompactVnd(topCreator.cpe)}/tương tác` : null,
        topCreator.views != null ? `${historyNumber(topCreator.views, 0)} lượt xem` : null,
      ].filter(Boolean).join(' · ')
    : 'Hoàn tất nghiệm thu Creator để xếp hạng hiệu quả';

  return (
    <section className="perf-insight-card" aria-label="Tổng kết hiệu quả chiến dịch">
      <div className="perf-insight-header">
        <div className="perf-insight-title-wrap">
          <span className="perf-insight-badge">
            <Sparkles size={14} />
            <span>Điểm sáng hiệu quả</span>
          </span>
          <h2 className="perf-insight-title">Tổng kết hiệu quả chiến dịch</h2>
          <Tag color="purple" style={{ margin: 0 }}>
            {evaluatedCount > 0 ? `${evaluatedCount} hợp tác đã đối soát` : `${detail.report.completedCount} hợp tác hoàn tất`}
          </Tag>
        </div>
        {onViewMetrics ? (
          <Button icon={<BarChart3 size={14} />} onClick={onViewMetrics} className="perf-insight-cta">
            Xem bảng chỉ số chi tiết
          </Button>
        ) : onDuplicateBrief ? (
          <Button type="primary" icon={<Copy size={14} />} onClick={onDuplicateBrief} className="perf-insight-cta">
            Dùng lại brief
          </Button>
        ) : null}
      </div>

      {loading && evaluatedCount === 0 ? (
        <Skeleton active paragraph={{ rows: 1 }} title={false} />
      ) : (
        <div className="perf-insight-grid">
          <div className="perf-insight-item">
            <span className="perf-insight-icon perf-icon-green"><TrendingUp size={17} /></span>
            <div className="perf-insight-body">
              <span className="perf-insight-label">Nền tảng tối ưu chi phí &amp; doanh số</span>
              <strong className="perf-insight-value">{platformHeadline}</strong>
              <span className="perf-insight-sub">{platformSub}</span>
            </div>
          </div>

          <div className="perf-insight-item">
            <span className="perf-insight-icon perf-icon-purple"><Award size={17} /></span>
            <div className="perf-insight-body">
              <span className="perf-insight-label">Nhà sáng tạo đóng góp nổi bật nhất</span>
              <strong className="perf-insight-value">{creatorHeadline}</strong>
              <span className="perf-insight-sub">{creatorSub}</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

