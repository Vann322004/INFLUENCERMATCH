import { Card, Empty, Tag, Tooltip as AntTooltip } from 'antd';
import { BarChart3, CircleHelp, Coins, Eye, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CollaborationSummary, ExecutionSnapshot } from '../../types/api/collaboration.types';
import type { HistoryDetail, HistoryMetric } from '../../types/api/campaignHistory.types';
import { historyMoney, historyNumber, historyPercent, historyRatio } from '../history/historyView';
import { WinningInsightCard } from './WinningInsightCard';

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

export function PerformanceOverviewSection({
  detail,
  collaborations = [],
  snapshots = {},
  insightsLoading = false,
  onDuplicateBrief,
  onViewMetrics,
}: {
  detail: HistoryDetail;
  collaborations?: CollaborationSummary[];
  snapshots?: Record<string, ExecutionSnapshot>;
  insightsLoading?: boolean;
  onDuplicateBrief?: () => void;
  onViewMetrics?: () => void;
}) {
  const { currentCampaign, report } = detail;
  const m = report.metrics;

  const views = availableNumber(m.views);
  const engagements = availableNumber(m.engagements);
  const engagementRate = views && views > 0 && engagements != null
    ? historyPercent(engagements / views, 2)
    : '—';

  const actualCost = availableNumber(m.actualCost);
  const committedFee = availableNumber(m.committedFee);
  const gmv = availableNumber(m.gmv);
  const revenue = availableNumber(m.revenue);
  const roas = availableNumber(m.roas);
  const roi = availableNumber(m.roi);
  const cpm = availableNumber(m.cpm);
  const cpe = availableNumber(m.cpe);

  const primarySpend = actualCost ?? committedFee;
  const budgetRatio = currentCampaign.totalBudget != null && currentCampaign.totalBudget > 0 && primarySpend != null
    ? historyPercent(primarySpend / currentCampaign.totalBudget, 1)
    : null;
  const netGain = revenue != null && actualCost != null ? revenue - actualCost : null;
  const showingGmvPrimary = gmv != null || revenue == null;

  const engagementChartData = [
    { name: 'Lượt thích', value: availableNumber(m.likes) ?? 0, available: availableNumber(m.likes) != null, color: '#7C3AED' },
    { name: 'Bình luận', value: availableNumber(m.comments) ?? 0, available: availableNumber(m.comments) != null, color: '#2563EB' },
    { name: 'Chia sẻ', value: availableNumber(m.shares) ?? 0, available: availableNumber(m.shares) != null, color: '#0EA5E9' },
    { name: 'Lượt nhấp', value: availableNumber(m.clicks) ?? 0, available: availableNumber(m.clicks) != null, color: '#10B981' },
  ];
  const hasEngagementChart = engagementChartData.some(item => item.available && item.value > 0);

  const financeChartData = [
    { name: 'Phí cam kết', value: committedFee ?? 0, available: committedFee != null, color: '#94A3B8' },
    { name: 'Chi phí thực tế', value: actualCost ?? 0, available: actualCost != null, color: '#F59E0B' },
    { name: 'GMV', value: gmv ?? 0, available: gmv != null, color: '#7C3AED' },
    { name: 'Doanh thu', value: revenue ?? 0, available: revenue != null, color: '#10B981' },
  ];
  const hasFinanceChart = financeChartData.some(item => item.available && item.value > 0);

  const statusData = [
    { name: 'Hoàn tất', value: report.completedCount, color: '#10B981' },
    { name: 'Đang thực hiện', value: report.unfinishedCount, color: '#7C3AED' },
    { name: 'Đã hủy', value: report.cancelledCount, color: '#EF4444' },
    { name: 'Dừng giữa chừng', value: report.terminatedCount ?? 0, color: '#F59E0B' },
  ].filter(item => item.value > 0);

  const totalCollaborations = report.completedCount
    + report.unfinishedCount
    + report.cancelledCount
    + (report.terminatedCount ?? 0);

  const primaryPartner = collaborations.find(c => c.status === 'COMPLETED' || c.hasOutcome) ?? collaborations[0];
  const partnerName = primaryPartner?.creatorName || primaryPartner?.channelName;
  const partnerHandle = primaryPartner?.channels?.[0]?.username
    ? (primaryPartner.channels[0].username.startsWith('@') ? primaryPartner.channels[0].username : `@${primaryPartner.channels[0].username}`)
    : primaryPartner?.platform || '';

  const totalBudget = currentCampaign.totalBudget ?? null;
  const remainingBudget = totalBudget != null && primarySpend != null ? Math.max(0, totalBudget - primarySpend) : null;
  const remainingPct = totalBudget && totalBudget > 0 && remainingBudget != null ? historyPercent(remainingBudget / totalBudget, 1) : null;
  const financeMax = Math.max(totalBudget ?? 0, gmv ?? 0, revenue ?? 0, primarySpend ?? 0, 1);
  const barWidth = (val: number | null) => val != null && val > 0 ? `${Math.max(6, Math.min(100, Math.round((val / financeMax) * 100)))}%` : '0%';

  return (
    <div className="perf-analytics-stack">
      <div className="perf-mockup-grid">
        {/* Left Card: Real Engagement Breakdown + Partner Summary */}
        <div className="perf-panel-card perf-single-left-card">
          <div className="perf-panel-head">
            <div>
              <h2 className="perf-panel-title">Hiệu quả nội dung &amp; tương tác</h2>
              <p className="perf-panel-sub">Tổng hợp lượt tương tác từ các bài đăng đã nghiệm thu</p>
            </div>
            <span className="perf-unit-pill">
              {engagements != null ? `${historyNumber(engagements, 0)} tương tác` : 'Theo loại tương tác'}
            </span>
          </div>

          {hasEngagementChart ? (
            <div className="perf-chart-box">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={engagementChartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F6" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11.5, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={val => historyNumber(Number(val), 0)}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(109, 40, 217, 0.06)' }}
                    formatter={(val: unknown) => {
                      const num = Number(val);
                      const pct = engagements && engagements > 0 ? ` (${historyPercent(num / engagements, 1)})` : '';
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

          <div className="perf-partner-summary-strip">
            <div className="perf-partner-summary-name">
              <strong>{partnerName || `${totalCollaborations} đối tác tham gia`}</strong>
              {partnerHandle && <span> · {partnerHandle}</span>}
            </div>
            <div className="perf-partner-pills">
              {engagementChartData.filter(item => item.available && item.value > 0).slice(0, 3).map(item => (
                <span key={item.name} className="perf-partner-pill">
                  <strong>{historyNumber(item.value, 0)}</strong> {item.name.toLowerCase()}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Right Card: Budget-to-GMV Financial Summary (SME Friendly) */}
        <div className="perf-panel-card perf-single-finance-card">
          <div className="perf-panel-head">
            <div>
              <h2 className="perf-panel-title">Tóm tắt chi phí &amp; doanh thu</h2>
              <p className="perf-panel-sub">Đối soát ngân sách, chi phí và GMV</p>
            </div>
            {roas != null && (
              <span className="perf-reconciled-pill is-green">ROAS {historyRatio(roas, 1)}×</span>
            )}
          </div>

          <div className="perf-finance-rows">
            <div className="perf-finance-row">
              <div className="perf-finance-row-meta">
                <span>Ngân sách dự kiến</span>
                <strong>{formatDisplayMoney(totalBudget)}</strong>
              </div>
              <div className="perf-finance-track"><div className="perf-finance-fill is-slate" style={{ width: barWidth(totalBudget) }} /></div>
            </div>

            <div className="perf-finance-row">
              <div className="perf-finance-row-meta">
                <span>{actualCost != null || committedFee == null ? `Chi phí thực tế${budgetRatio ? ` (${budgetRatio})` : ''}` : 'Phí cam kết'}</span>
                <strong className="is-amber">{primarySpend != null ? `− ${formatDisplayMoney(primarySpend)}` : '—'}</strong>
              </div>
              <div className="perf-finance-track"><div className="perf-finance-fill is-amber" style={{ width: barWidth(primarySpend) }} /></div>
            </div>

            <div className="perf-finance-row">
              <div className="perf-finance-row-meta">
                <span>Doanh thu thuần sau phí</span>
                <strong className="is-green">{revenue != null ? `+ ${formatDisplayMoney(revenue)}` : '—'}</strong>
              </div>
              <div className="perf-finance-track"><div className="perf-finance-fill is-green" style={{ width: barWidth(revenue) }} /></div>
            </div>

            <div className="perf-finance-row">
              <div className="perf-finance-row-meta">
                <span>Tổng giá trị đơn (GMV)</span>
                <strong className="is-purple">{formatDisplayMoney(gmv)}</strong>
              </div>
              <div className="perf-finance-track">
                <div className="perf-finance-fill is-gradient" style={{ width: barWidth(gmv) }} />
              </div>
              {roi != null && (
                <div className="perf-finance-subnote">
                  <span>{historyPercent(roi, 1, true)} ROI</span>
                  <span>{report.eligibleCount}/{report.completedCount} đạt chuẩn</span>
                </div>
              )}
            </div>
          </div>

          {remainingBudget != null && (
            <div className="perf-finance-footer">
              <span>Ngân sách còn lại chưa dùng</span>
              <strong>{formatDisplayMoney(remainingBudget)}{remainingPct ? ` (${remainingPct})` : ''}</strong>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
