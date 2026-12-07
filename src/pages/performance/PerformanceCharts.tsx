import { Card, Empty, Tag, Tooltip as AntTooltip } from 'antd';
import { BarChart3, CircleHelp, Coins, Eye, TrendingUp } from 'lucide-react';
import {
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

  return (
    <div className="perf-analytics-stack">
      {/* 4 Marketing KPI Summary Cards */}
      <div className="perf-kpi-grid">
        <div className="perf-kpi-card">
          <div className="perf-kpi-head">
            <span className="perf-kpi-label-wrap">
              <span>{actualCost != null || committedFee == null ? 'Chi phí thực tế' : 'Phí cam kết'}</span>
              <AntTooltip title="Tổng chi phí thực tế Brand thanh toán cho các hợp tác đủ điều kiện đối soát (hoặc phí cam kết khi chưa có chi phí thực tế).">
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
              <span>Ngân sách chiến dịch</span>
              <strong>{formatDisplayMoney(currentCampaign.totalBudget)}</strong>
            </div>
            <div className="perf-kpi-row">
              <span>{budgetRatio != null ? 'Tỷ lệ đã sử dụng' : 'Phí cam kết hợp đồng'}</span>
              <strong>{budgetRatio ?? formatDisplayMoney(committedFee)}</strong>
            </div>
          </div>
        </div>

        <div className="perf-kpi-card">
          <div className="perf-kpi-head">
            <span className="perf-kpi-label-wrap">
              <span>Tổng lượt xem (Views)</span>
              <AntTooltip title="Tổng lượt xem của các bài đăng đã nghiệm thu. Tỷ lệ tương tác (ER) = Tổng lượt tương tác / Tổng lượt xem.">
                <CircleHelp size={13} className="perf-kpi-help" />
              </AntTooltip>
            </span>
            <span className="perf-kpi-icon perf-icon-blue"><Eye size={16} /></span>
          </div>
          <div className="perf-kpi-main">
            <strong className="perf-kpi-value">{views != null ? historyNumber(views, 0) : '—'}</strong>
            {views != null && <span className="perf-kpi-unit">lượt xem</span>}
          </div>
          <div className="perf-kpi-rows">
            <div className="perf-kpi-row">
              <span>Tổng tương tác</span>
              <strong>{engagements != null ? `${historyNumber(engagements, 0)} lượt` : '—'}</strong>
            </div>
            <div className="perf-kpi-row">
              <span>Tỷ lệ tương tác (ER)</span>
              <strong>{engagementRate}</strong>
            </div>
          </div>
        </div>

        <div className="perf-kpi-card">
          <div className="perf-kpi-head">
            <span className="perf-kpi-label-wrap">
              <span>{showingGmvPrimary ? 'Giá trị đơn hàng (GMV)' : 'Doanh thu thuần'}</span>
              <AntTooltip title="GMV là tổng giá trị đơn hàng phát sinh từ chiến dịch; Doanh thu thuần là doanh thu thực tế ghi nhận sau giảm trừ/chiết khấu.">
                <CircleHelp size={13} className="perf-kpi-help" />
              </AntTooltip>
            </span>
            <span className="perf-kpi-icon perf-icon-purple"><BarChart3 size={16} /></span>
          </div>
          <div className="perf-kpi-main">
            <strong className="perf-kpi-value">{formatDisplayMoney(showingGmvPrimary ? gmv : revenue)}</strong>
            {(gmv != null || revenue != null) && (
              <span className="perf-kpi-unit">{showingGmvPrimary ? 'GMV' : 'Doanh thu'}</span>
            )}
          </div>
          <div className="perf-kpi-rows">
            <div className="perf-kpi-row">
              <span>Doanh thu thuần</span>
              <strong>{formatDisplayMoney(revenue)}</strong>
            </div>
            <div className="perf-kpi-row">
              <span>Chênh lệch (Thu − Chi)</span>
              <strong className={netGain != null ? (netGain >= 0 ? 'perf-val-positive' : 'perf-val-negative') : undefined}>
                {netGain != null ? `${netGain > 0 ? '+' : ''}${formatDisplayMoney(netGain)}` : '—'}
              </strong>
            </div>
          </div>
        </div>

        <div className="perf-kpi-card">
          <div className="perf-kpi-head">
            <span className="perf-kpi-label-wrap">
              <span>Hiệu quả quảng cáo (ROAS)</span>
              <AntTooltip title="ROAS = GMV / Chi phí thực tế (1 ₫ chi phí tạo ra bao nhiêu ₫ GMV). ROI = (Doanh thu − Chi phí) / Chi phí. CPM = Chi phí cho 1.000 lượt xem. CPE = Chi phí cho 1 lượt tương tác.">
                <CircleHelp size={13} className="perf-kpi-help" />
              </AntTooltip>
            </span>
            <span className="perf-kpi-icon perf-icon-green"><TrendingUp size={16} /></span>
          </div>
          <div className="perf-kpi-main">
            <strong className="perf-kpi-value">{roas != null ? `${historyRatio(roas, 2)}×` : '—'}</strong>
            {roas != null && <span className="perf-kpi-unit">GMV / Chi phí</span>}
          </div>
          <div className="perf-kpi-rows">
            <div className="perf-kpi-row">
              <span>ROI (Lợi nhuận / Chi)</span>
              <strong className={roi != null ? (roi >= 0 ? 'perf-val-positive' : 'perf-val-negative') : undefined}>
                {historyPercent(roi, 1, true)}
              </strong>
            </div>
            <div className="perf-kpi-row">
              <span>CPM (mỗi 1.000 view)</span>
              <strong>{cpm != null ? formatDisplayMoney(cpm) : '—'}</strong>
            </div>
            <div className="perf-kpi-row">
              <span>CPE (mỗi tương tác)</span>
              <strong>{cpe != null ? formatDisplayMoney(cpe) : '—'}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Winning Insight & Next Campaign Bridge (right above Recharts) */}
      <WinningInsightCard
        detail={detail}
        collaborations={collaborations}
        snapshots={snapshots}
        loading={insightsLoading}
        onDuplicateBrief={onDuplicateBrief}
        onViewMetrics={onViewMetrics}
      />

      {/* Charts Grid */}
      <div className="perf-charts-grid">
        <Card
          className="perf-chart-card"
          title="Phân bổ lượt tương tác"
          extra={
            <Tag color="purple">
              {engagements != null ? `Tổng: ${historyNumber(engagements, 0)} lượt` : 'Theo loại tương tác'}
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
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={val => historyNumber(Number(val), 0)}
                  />
                  <Tooltip
                    formatter={(val: unknown) => {
                      const num = Number(val);
                      const pct = engagements && engagements > 0 ? ` (${historyPercent(num / engagements, 1)})` : '';
                      return [`${historyNumber(num, 0)} lượt${pct}`, 'Số lượng'];
                    }}
                    contentStyle={{ borderRadius: 10, borderColor: '#E1E7F0' }}
                  />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={48}>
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
          title="Đối chiếu Tài chính (₫)"
          extra={<Tag color="green">{report.eligibleCount}/{report.completedCount} hợp tác đủ điều kiện</Tag>}
        >
          {hasFinanceChart ? (
            <div className="perf-chart-box">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={financeChartData} margin={{ top: 10, right: 12, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={{ stroke: '#E1E7F0' }} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={val => formatAxisVnd(Number(val))}
                  />
                  <Tooltip
                    formatter={(val: unknown) => [historyMoney(Number(val), 'VND'), 'Số tiền']}
                    contentStyle={{ borderRadius: 10, borderColor: '#E1E7F0' }}
                  />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={48}>
                    {financeChartData.map(entry => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu tài chính đủ điều kiện." />
          )}
        </Card>

        <Card
          className="perf-chart-card"
          title="Cơ cấu hợp tác Creator"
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
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chiến dịch chưa có hợp tác." />
          )}
        </Card>
      </div>
    </div>
  );
}
