import { Alert, Card, Empty, Space, Spin, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckCircle2, Database, ShieldCheck, Target, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CampaignObjective } from '../../types/api/campaign.types';
import type { CampaignLearningSummary, HistoryDetail, HistoryMetric } from '../../types/api/campaignHistory.types';
import type { CollaborationSummary, ExecutionSnapshot } from '../../types/api/collaboration.types';
import { historyMoney, historyNumber, historyPercent, historyRatio } from '../history/historyView';
import {
  availableMetricNumber,
  buildCreatorInvestmentCohort,
  buildDataReliabilitySummary,
  type CreatorMatrixRow,
} from './performanceIntelligence';

function objectiveLabel(objective?: CampaignObjective): string {
  switch (objective) {
    case 'CONVERSION':
      return 'Chuyển đổi & Doanh số';
    case 'ENGAGEMENT':
      return 'Tương tác & Thảo luận';
    case 'TRAFFIC':
      return 'Lưu lượng truy cập';
    case 'AWARENESS':
    default:
      return 'Nhận diện thương hiệu';
  }
}

function formatMetric(metric: HistoryMetric | undefined, kind: 'count' | 'money' | 'percent' | 'ratio'): string {
  const val = availableMetricNumber(metric);
  if (val == null) return 'Chưa có dữ liệu';
  if (kind === 'money') return historyMoney(val);
  if (kind === 'percent') return historyPercent(val, 2);
  if (kind === 'ratio') return `${historyRatio(val, 2)}×`;
  return historyNumber(val, 0);
}

export function GoalAwareKpiStrip({ detail }: { detail: HistoryDetail }) {
  const objective = detail.currentCampaign.objective;
  const m = detail.report.metrics;
  const totalCount = detail.report.completedCount
    + detail.report.unfinishedCount
    + detail.report.cancelledCount
    + (detail.report.terminatedCount ?? 0);

  const primaryCards = (() => {
    if (objective === 'CONVERSION') {
      return [
        { label: 'GMV ghi nhận', value: formatMetric(m.gmv, 'money'), note: 'Đơn hàng phát sinh' },
        { label: 'ROAS', value: formatMetric(m.roas, 'ratio'), note: 'GMV / Chi phí thực tế' },
        { label: 'ROI', value: formatMetric(m.roi, 'percent'), note: 'Trên doanh thu thuần' },
        { label: 'Chi phí thực tế', value: formatMetric(m.actualCost, 'money'), note: 'Brand đã xác nhận' },
      ];
    }
    if (objective === 'ENGAGEMENT') {
      return [
        { label: 'Tổng tương tác', value: formatMetric(m.engagements, 'count'), note: 'Likes + Comments + Shares' },
        { label: 'Tỷ lệ tương tác (ER)', value: formatMetric(m.engagementRate, 'percent'), note: 'Tương tác / Lượt xem' },
        { label: 'CPE', value: formatMetric(m.cpe, 'money'), note: 'Chi phí / Lượt tương tác' },
        { label: 'Lượt xem', value: formatMetric(m.views, 'count'), note: 'Từ bài đăng nghiệm thu' },
      ];
    }
    if (objective === 'TRAFFIC') {
      return [
        { label: 'Lượt nhấp (Clicks)', value: formatMetric(m.clicks, 'count'), note: 'Tách riêng khỏi tương tác' },
        { label: 'Lượt xem', value: formatMetric(m.views, 'count'), note: 'Độ phủ nội dung' },
        { label: 'CPM', value: formatMetric(m.cpm, 'money'), note: 'Chi phí / 1.000 lượt xem' },
        { label: 'Chi phí thực tế', value: formatMetric(m.actualCost, 'money'), note: 'Brand đã xác nhận' },
      ];
    }
    return [
      { label: 'Tổng lượt xem', value: formatMetric(m.views, 'count'), note: 'Độ phủ nhận diện' },
      { label: 'CPM', value: formatMetric(m.cpm, 'money'), note: 'Chi phí / 1.000 lượt xem' },
      { label: 'Tổng tương tác', value: formatMetric(m.engagements, 'count'), note: 'Likes + Comments + Shares' },
      { label: 'Tỷ lệ tương tác (ER)', value: formatMetric(m.engagementRate, 'percent'), note: 'Tương tác / Lượt xem' },
    ];
  })();

  return (
    <section className="perf-goal-strip" aria-label="Chỉ số trọng tâm theo mục tiêu chiến dịch">
      <div className="perf-goal-head">
        <div className="perf-goal-title-group">
          <Target size={16} aria-hidden="true" />
          <strong>Chỉ số trọng tâm theo mục tiêu: {objectiveLabel(objective ?? undefined)}</strong>
        </div>
        <div className="perf-goal-badges">
          <Tag color="purple">
            Độ phủ dữ liệu: {detail.report.eligibleCount}/{detail.report.completedCount} hợp tác đạt chuẩn
          </Tag>
          <Tag>Tổng hợp tác: {totalCount}</Tag>
        </div>
      </div>

      <div className="perf-goal-cards">
        {primaryCards.map(item => (
          <div key={item.label} className="perf-goal-kpi">
            <span className="perf-goal-kpi-label">{item.label}</span>
            <strong className="perf-goal-kpi-value">{item.value}</strong>
            <span className="perf-goal-kpi-note">{item.note}</span>
          </div>
        ))}
      </div>

      <p className="perf-goal-footnote">
        Lưu ý: Mức đạt KPI phản ánh hiệu quả truyền thông/kinh doanh thực tế và tách biệt với điều kiện nghiệm thu bàn giao trong hợp đồng.
      </p>
    </section>
  );
}

export function CreatorInvestmentMatrixCard({
  detail,
  collaborations,
  snapshots,
  loading,
}: {
  detail: HistoryDetail;
  collaborations: CollaborationSummary[];
  snapshots: Record<string, ExecutionSnapshot>;
  loading?: boolean;
}) {
  const cohort = buildCreatorInvestmentCohort(collaborations, snapshots, detail.currentCampaign.objective ?? undefined);

  const columns: ColumnsType<CreatorMatrixRow> = [
    {
      title: 'Nhà sáng tạo',
      key: 'creator',
      render: (_, row) => (
        <div className="perf-creator-cell">
          <strong>{row.creatorName}</strong>
          <span className="perf-cell-sub">{row.platform}</span>
        </div>
      ),
    },
    {
      title: 'Chi phí thực tế',
      dataIndex: 'actualCost',
      key: 'actualCost',
      align: 'right',
      render: (val: number | null) => (val != null ? historyMoney(val) : '—'),
    },
    {
      title: 'Lượt xem',
      dataIndex: 'views',
      key: 'views',
      align: 'right',
      render: (val: number | null) => (val != null ? historyNumber(val, 0) : '—'),
    },
    {
      title: 'Tương tác',
      dataIndex: 'engagements',
      key: 'engagements',
      align: 'right',
      render: (val: number | null) => (val != null ? historyNumber(val, 0) : '—'),
    },
    {
      title: cohort.primaryMetric === 'roas' ? 'ROAS' : cohort.primaryMetric === 'cpe' ? 'CPE' : 'CPM',
      key: 'primary',
      align: 'right',
      render: (_, row) => {
        if (cohort.primaryMetric === 'roas') return row.roas != null ? `${historyRatio(row.roas, 2)}×` : '—';
        if (cohort.primaryMetric === 'cpe') return row.cpe != null ? historyMoney(row.cpe) : '—';
        return row.cpm != null ? historyMoney(row.cpm) : '—';
      },
    },
    {
      title: 'So với trung vị nhóm',
      key: 'benchmark',
      render: (_, row) => {
        const val = row[cohort.primaryMetric];
        const med = cohort.medianPrimaryValue;
        if (val == null || med == null) return <Tag>Chưa đủ dữ liệu</Tag>;
        const better = cohort.primaryMetric === 'roas' ? val >= med : val <= med;
        return better
          ? <Tag color="green">Tốt hơn hoặc bằng trung vị</Tag>
          : <Tag color="gold">Thấp hơn trung vị nhóm</Tag>;
      },
    },
    {
      title: 'Chi tiết',
      key: 'action',
      align: 'right',
      render: (_, row) => (
        <Link className="perf-action-link" to="/collaboration/detail?tab=kpi" state={{ collaborationId: row.collaborationId }}>
          Mở hợp tác
        </Link>
      ),
    },
  ];

  const medianLabel = cohort.medianPrimaryValue == null
    ? 'Chưa đủ mẫu'
    : cohort.primaryMetric === 'roas'
      ? `${historyRatio(cohort.medianPrimaryValue, 2)}×`
      : historyMoney(cohort.medianPrimaryValue);

  return (
    <Card
      className="perf-matrix-card perf-table-card"
      title={
        <Space size={8}>
          <TrendingUp size={16} aria-hidden="true" />
          <span>Ma trận hiệu quả đầu tư theo Nhà sáng tạo</span>
        </Space>
      }
      extra={
        <Space size={8} wrap>
          <Tag color="purple">Chỉ số so sánh: {cohort.primaryMetricLabel}</Tag>
          {cohort.medianPrimaryValue != null && <Tag>Trung vị: {medianLabel}</Tag>}
        </Space>
      }
    >
      {loading ? (
        <div style={{ padding: '24px 0', textAlign: 'center' }}><Spin size="small" /></div>
      ) : (
        <Space orientation="vertical" size={12} style={{ width: '100%' }}>
          {cohort.degenerateReason && (
            <Alert
              type="info"
              showIcon
              message={cohort.degenerateReason}
              description="Hệ thống chỉ đưa vào bảng so sánh các hợp tác có cùng mục tiêu và đã xác nhận đủ chi phí thực tế lẫn chỉ số đầu ra."
            />
          )}

          {cohort.eligibleRows.length > 0 ? (
            <Table
              rowKey="collaborationId"
              size="small"
              pagination={false}
              columns={columns}
              dataSource={cohort.eligibleRows}
              scroll={{ x: 760 }}
            />
          ) : (
            !cohort.degenerateReason && (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có hợp tác đủ điều kiện so sánh hiệu quả." />
            )
          )}

          {cohort.excludedRows.length > 0 && (
            <div className="perf-excluded-box">
              <strong>Tách riêng {cohort.excludedRows.length} hợp tác chưa đủ điều kiện so sánh:</strong>
              <ul>
                {cohort.excludedRows.map(item => (
                  <li key={item.collaborationId}>
                    <Link to="/collaboration/detail?tab=kpi" state={{ collaborationId: item.collaborationId }}>
                      {item.creatorName}
                    </Link>
                    {' — '}
                    <span>{item.exclusionReason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Space>
      )}
    </Card>
  );
}

export function DataReliabilityCard({
  detail,
  snapshots,
}: {
  detail: HistoryDetail;
  snapshots: Record<string, ExecutionSnapshot>;
}) {
  const summary = buildDataReliabilitySummary(detail, snapshots);

  return (
    <Card
      className="perf-reliability-card"
      title={
        <Space size={8}>
          <Database size={16} aria-hidden="true" />
          <span>Nguồn gốc &amp; Độ tin cậy dữ liệu</span>
        </Space>
      }
    >
      <div className="perf-reliability-grid">
        <div className="perf-reliability-item">
          <span>Thu thập tự động từ nền tảng</span>
          <strong>{summary.apiOrCrawlerMetricCount} chỉ số</strong>
          <small>Lấy tự động khi nền tảng hỗ trợ</small>
        </div>
        <div className="perf-reliability-item">
          <span>Nhà sáng tạo tự khai báo</span>
          <strong>{summary.creatorReportedMetricCount} chỉ số</strong>
          <small>Kèm liên kết bài đăng &amp; chứng từ</small>
        </div>
        <div className="perf-reliability-item">
          <span>Thương hiệu xác nhận tài chính</span>
          <strong>{summary.brandFinancialConfirmedCount} bản ghi</strong>
          <small>Chi phí thực tế, GMV &amp; doanh thu</small>
        </div>
        <div className="perf-reliability-item">
          <span>Thiếu / Chưa khả dụng</span>
          <strong>{summary.missingMetricCount}/{summary.totalDeclaredMetricSlots}</strong>
          <small>Không tự quy đổi về 0</small>
        </div>
      </div>

      <div className="perf-reliability-note">
        <Typography.Text type="secondary">
          Độ phủ dữ liệu ({summary.eligibleCount}/{summary.completedCount} hợp tác đạt chuẩn trên {summary.distinctPostCount} bài đăng duy nhất) phản ánh mức độ đầy đủ của bằng chứng đã ghi nhận, không đồng nghĩa với kiểm toán độc lập từ nền tảng bên thứ ba.
        </Typography.Text>
      </div>
    </Card>
  );
}

export function CampaignLearningRecordCard({
  summary,
  detail,
  loading,
}: {
  summary: CampaignLearningSummary | null;
  detail?: HistoryDetail;
  loading: boolean;
  error?: string;
}) {
  const effective: CampaignLearningSummary | null = summary ?? (detail ? {
    completedCollaborations: detail.report.completedCount,
    recordedCompletionEvidence: detail.report.completedCount,
    m1EligibleEvidence: detail.report.eligibleCount,
    excludedByPolicy: detail.report.cancelledCount + (detail.report.terminatedCount ?? 0) + Math.max(0, detail.report.completedCount - detail.report.eligibleCount),
    cancelledCount: detail.report.cancelledCount,
    terminatedCount: detail.report.terminatedCount ?? 0,
    eligibleCreatorsCount: detail.report.eligibleCount,
    policyWindow: '24 tháng gần nhất',
    gateRuleSummary: 'Chỉ hợp tác đã hoàn tất và có bằng chứng hiệu lực trong 24 tháng gần nhất mới đủ điều kiện sử dụng; hợp tác bị hủy, dừng giữa chừng và trạng thái thanh toán không được đưa vào.',
  } : null);

  return (
    <Card
      className="perf-learning-card"
      title={
        <Space size={8}>
          <ShieldCheck size={16} aria-hidden="true" />
          <span>Hồ sơ học hỏi sau chiến dịch (M1)</span>
        </Space>
      }
      extra={effective && <Tag color="purple">{effective.policyWindow}</Tag>}
    >
      {loading && !effective && <Spin size="small" />}
      {effective && (
        <Space orientation="vertical" size={12} style={{ width: '100%' }}>
          <div className="perf-reliability-grid">
            <div className="perf-reliability-item">
              <span>Hợp tác đã hoàn tất</span>
              <strong>{effective.completedCollaborations}</strong>
              <small>Hợp tác đã nghiệm thu hoàn tất</small>
            </div>
            <div className="perf-reliability-item">
              <span>Bằng chứng đã ghi nhận</span>
              <strong>{effective.recordedCompletionEvidence}</strong>
              <small>Có bản ghi lịch sử hoàn tất</small>
            </div>
            <div className="perf-reliability-item">
              <span>Đạt chuẩn sử dụng</span>
              <strong>{effective.m1EligibleEvidence}</strong>
              <small>{effective.eligibleCreatorsCount} nhà sáng tạo đủ điều kiện</small>
            </div>
            <div className="perf-reliability-item">
              <span>Loại trừ theo chính sách</span>
              <strong>{effective.excludedByPolicy}</strong>
              <small>Thiếu dữ liệu hoặc bị hủy</small>
            </div>
          </div>

          <div className="perf-learning-gate-note">
            <CheckCircle2 size={15} aria-hidden="true" />
            <Typography.Text type="secondary">{effective.gateRuleSummary}</Typography.Text>
          </div>
        </Space>
      )}
    </Card>
  );
}
