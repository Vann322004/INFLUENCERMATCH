import { Button, Skeleton, Tag } from 'antd';
import { BarChart3, Copy, Sparkles, TrendingUp, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { CollaborationSummary, ExecutionSnapshot } from '../../types/api/collaboration.types';
import type { HistoryDetail } from '../../types/api/campaignHistory.types';
import { buildDeterministicInsights } from './performanceIntelligence';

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
  const insights = buildDeterministicInsights(detail, collaborations, snapshots);

  return (
    <section className="perf-insight-card" aria-label="Nhận định hiệu quả chiến dịch">
      <div className="perf-insight-header">
        <div className="perf-insight-title-wrap">
          <span className="perf-insight-badge">
            <Sparkles size={14} />
            <span>Nhận định xác thực</span>
          </span>
          <h2 className="perf-insight-title">Phân tích hiệu quả &amp; Khuyến nghị</h2>
          <Tag color="purple" style={{ margin: 0 }}>
            {detail.report.eligibleCount}/{detail.report.completedCount} hợp tác đối soát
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

      {loading && insights.length === 0 ? (
        <Skeleton active paragraph={{ rows: 2 }} title={false} />
      ) : insights.length === 0 ? (
        <div className="perf-insight-empty">
          Chưa đủ số liệu đã nghiệm thu để tổng hợp nhận định. Hoàn tất ghi nhận KPI và chi phí để kích hoạt phân tích.
        </div>
      ) : (
        <div className="perf-structured-insights">
          {insights.map(item => (
            <article key={item.id} className="perf-structured-insight-item">
              <div className="perf-structured-insight-top">
                <span className={`perf-insight-icon ${item.category === 'COVERAGE' ? 'perf-icon-amber' : 'perf-icon-purple'}`}>
                  {item.category === 'COVERAGE' ? <AlertCircle size={16} /> : <TrendingUp size={16} />}
                </span>
                <div>
                  <strong className="perf-structured-insight-title">{item.title}</strong>
                  <p className="perf-structured-insight-fact">{item.observedFact}</p>
                </div>
              </div>
              <dl className="perf-structured-insight-meta">
                <div>
                  <dt>Bằng chứng số liệu</dt>
                  <dd>{item.supportingMetric}</dd>
                </div>
                <div>
                  <dt>Cơ sở so sánh</dt>
                  <dd>{item.comparisonBasis}</dd>
                </div>
                <div>
                  <dt>Giới hạn dữ liệu</dt>
                  <dd>{item.limitation}</dd>
                </div>
                <div className="is-action">
                  <dt><CheckCircle2 size={13} aria-hidden="true" /> Hành động gợi ý</dt>
                  <dd>{item.nextAction}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
