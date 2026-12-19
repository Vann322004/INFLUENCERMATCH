import { useState } from 'react';
import { Alert, Button, Empty, Segmented, Skeleton, Tag, Tooltip } from 'antd';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Clock, ShieldCheck, Wallet } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { CooperationBudget } from '../../services/api/dealService';
import { formatMoney } from './ExecutionForms';
import {
  deriveCampaignHealthSummary,
  deriveOperationalTasks,
  type HealthCategory,
  type OperationalCollaborationItem,
} from './commandCenter';

const HEALTH_META: Record<HealthCategory, { label: string; color: string; toneClass: string }> = {
  OVERDUE: { label: 'Có mục quá hạn', color: 'error', toneClass: 'is-overdue' },
  AT_RISK: { label: 'Cần lưu ý rủi ro', color: 'warning', toneClass: 'is-risk' },
  ON_TRACK: { label: 'Đúng tiến độ', color: 'success', toneClass: 'is-track' },
  UNKNOWN: { label: 'Chưa đủ dữ liệu', color: 'default', toneClass: 'is-unknown' },
};

function formatVndCompact(value: number | null | undefined, currency?: string | null): string {
  if (value == null) return '—';
  if (!currency || currency.toUpperCase() === 'VND') {
    return `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} đ`;
  }
  return formatMoney(value, currency);
}

export default function CollaborationCommandCenter({
  items,
  loading,
  error,
  onRetry,
  selectedCampaignId,
  budget,
  actualCost,
  returnTo,
  returnToState,
}: {
  items: OperationalCollaborationItem[];
  loading: boolean;
  error?: string;
  onRetry?: () => void;
  selectedCampaignId?: string;
  budget?: CooperationBudget | null;
  actualCost?: number | null;
  returnTo: string;
  returnToState: { campaignId?: string };
}) {
  const navigate = useNavigate();
  const [actorFilter, setActorFilter] = useState<'ALL' | 'BRAND' | 'CREATOR'>('ALL');
  const [expanded, setExpanded] = useState(false);

  const health = deriveCampaignHealthSummary(items);
  const allTasks = deriveOperationalTasks(items);
  const visibleTasks = actorFilter === 'ALL'
    ? allTasks
    : allTasks.filter(t => t.actor === actorFilter);
  const brandTaskCount = allTasks.filter(t => t.actor === 'BRAND').length;
  const creatorTaskCount = allTasks.filter(t => t.actor === 'CREATOR').length;

  const paymentCounts = items.reduce(
    (acc, item) => {
      if (item.status === 'CANCELLED' || item.status === 'TERMINATED') return acc;
      const st = item.paymentStatus ?? 'PENDING';
      if (st === 'PAID') acc.paid += 1;
      else if (st === 'BRAND_REPORTED') acc.reported += 1;
      else if (st === 'DISPUTED') acc.disputed += 1;
      else acc.pending += 1;
      return acc;
    },
    { paid: 0, reported: 0, disputed: 0, pending: 0 },
  );

  const healthMeta = HEALTH_META[health.overall];

  return (
    <section className={`collab-command-center ${expanded ? 'is-expanded' : 'is-collapsed'}`} aria-label="Trung tâm điều hành hợp tác">
      <div className="collab-cc-header">
        <div className="collab-cc-title-row">
          <span className={`collab-cc-health-badge ${healthMeta.toneClass}`}>
            {health.overall === 'ON_TRACK'
              ? <CheckCircle2 size={14} aria-hidden="true" />
              : health.overall === 'OVERDUE' || health.overall === 'AT_RISK'
                ? <AlertTriangle size={14} aria-hidden="true" />
                : <Clock size={14} aria-hidden="true" />}
            <span>{healthMeta.label}</span>
          </span>
          <strong className="collab-cc-heading">Trung tâm điều hành &amp; Sức khỏe chiến dịch</strong>
          <span className="collab-cc-scope-note">
            Đánh giá toàn chiến dịch ({health.totalEvaluated} hợp tác hiệu lực · ngưỡng sắp hạn {health.dueSoonThresholdHours}h)
          </span>
        </div>
        <Button
          type="text"
          size="small"
          icon={expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          onClick={() => setExpanded(v => !v)}
        >
          {expanded ? 'Thu gọn' : 'Mở rộng'}
        </Button>
      </div>

      {expanded && (
        <div className="collab-cc-body">
          {error ? (
            <Alert
              type="warning"
              showIcon
              title="Chưa tải được dữ liệu giám sát toàn chiến dịch"
              description={error}
              action={onRetry && <Button size="small" onClick={onRetry}>Thử lại</Button>}
            />
          ) : loading && items.length === 0 ? (
            <Skeleton active paragraph={{ rows: 2 }} />
          ) : (
            <>
              {/* C02: Campaign Health Monitor */}
              <div className="collab-cc-health-strip">
                <div className="collab-cc-health-cell">
                  <span>Quá hạn</span>
                  <strong className={health.overdueCount > 0 ? 'is-danger' : ''}>{health.overdueCount}</strong>
                </div>
                <div className="collab-cc-health-cell">
                  <span>Có rủi ro</span>
                  <strong className={health.atRiskCount > 0 ? 'is-warning' : ''}>{health.atRiskCount}</strong>
                </div>
                <div className="collab-cc-health-cell">
                  <span>Đúng tiến độ</span>
                  <strong className="is-success">{health.onTrackCount}</strong>
                </div>
                <div className="collab-cc-health-cell">
                  <span>Chưa đủ dữ liệu</span>
                  <strong>{health.unknownCount}</strong>
                </div>
                <div className="collab-cc-health-cell">
                  <span>Điểm nghẽn Thương hiệu</span>
                  <strong>{health.brandBottleneckCount}</strong>
                </div>
                <div className="collab-cc-health-cell">
                  <span>Điểm nghẽn Nhà sáng tạo</span>
                  <strong>{health.creatorBottleneckCount}</strong>
                </div>
              </div>

              {/* C04: Financial Control Ledger (when 1 campaign is selected) */}
              {selectedCampaignId && budget && (
                <div className="collab-cc-finance-strip" aria-label="Kiểm soát ngân sách chiến dịch">
                  <div className="collab-cc-finance-head">
                    <span className="collab-cc-finance-title">
                      <Wallet size={14} aria-hidden="true" />
                      <strong>Kiểm soát ngân sách &amp; Thanh toán ngoài hệ thống</strong>
                    </span>
                    <span className="collab-cc-finance-note">
                      Thanh toán trực tiếp là xác nhận hai bên, không phải tiền xử lý qua nền tảng.
                    </span>
                  </div>
                  <div className="collab-cc-finance-grid">
                    <div>
                      <span>Tổng ngân sách</span>
                      <strong>{formatVndCompact(budget.totalBudget, budget.currency)}</strong>
                    </div>
                    <div>
                      <Tooltip title="Gồm phần đang chờ ký và phần đã ký/ghi nhận; không cộng trùng.">
                        <span>Đã cam kết</span>
                      </Tooltip>
                      <strong>{formatVndCompact(budget.committedBudget, budget.currency)}</strong>
                      <small>
                        Chờ ký: {formatVndCompact(budget.pendingSignatureBudget, budget.currency)} · Đã ký: {formatVndCompact(budget.signedOrRecordedBudget, budget.currency)}
                      </small>
                    </div>
                    <div>
                      <span>Khả dụng để mời</span>
                      <strong>{formatVndCompact(budget.availableToInvite, budget.currency)}</strong>
                      <small>Đang thương lượng: {formatVndCompact(budget.negotiatingBudget, budget.currency)}</small>
                    </div>
                    <div>
                      <span>Chi phí thực tế đã xác nhận</span>
                      <strong>{formatVndCompact(actualCost ?? null, budget.currency)}</strong>
                      <small>
                        Thanh toán ngoài HT: {paymentCounts.paid} đã nhận · {paymentCounts.reported} chờ xác nhận{paymentCounts.disputed > 0 ? ` · ${paymentCounts.disputed} khiếu nại` : ''}
                      </small>
                    </div>
                  </div>
                </div>
              )}

              {/* C01: Action Center */}
              <div className="collab-cc-actions-box">
                <div className="collab-cc-actions-head">
                  <span className="collab-cc-actions-title">
                    <ShieldCheck size={14} aria-hidden="true" />
                    <strong>Việc cần xử lý ({allTasks.length})</strong>
                  </span>
                  <Segmented
                    size="small"
                    value={actorFilter}
                    onChange={val => setActorFilter(val as 'ALL' | 'BRAND' | 'CREATOR')}
                    options={[
                      { label: `Tất cả (${allTasks.length})`, value: 'ALL' },
                      { label: `Cần Thương hiệu (${brandTaskCount})`, value: 'BRAND' },
                      { label: `Chờ Nhà sáng tạo (${creatorTaskCount})`, value: 'CREATOR' },
                    ]}
                  />
                </div>

                {visibleTasks.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Không có tác vụ tồn đọng theo bộ lọc hiện tại."
                  />
                ) : (
                  <div className="collab-cc-task-list">
                    {visibleTasks.slice(0, 6).map(task => (
                      <div key={task.id} className="collab-cc-task-row">
                        <div className="collab-cc-task-main">
                          <div className="collab-cc-task-tags">
                            <Tag color={task.urgency === 'HIGH' ? 'error' : task.urgency === 'MEDIUM' ? 'warning' : 'default'} style={{ margin: 0 }}>
                              {task.urgency === 'HIGH' ? 'Ưu tiên cao' : task.urgency === 'MEDIUM' ? 'Cần xử lý' : 'Theo dõi'}
                            </Tag>
                            <Tag color={task.actor === 'BRAND' ? 'purple' : 'blue'} style={{ margin: 0 }}>
                              {task.actor === 'BRAND' ? 'Thương hiệu' : 'Nhà sáng tạo'}
                            </Tag>
                            <strong>{task.creatorName}</strong>
                            {task.campaignName && <span className="collab-cc-task-camp">· {task.campaignName}</span>}
                          </div>
                          <div className="collab-cc-task-title">{task.title}</div>
                          <div className="collab-cc-task-reason">{task.reason}</div>
                        </div>
                        <Button
                          size="small"
                          type={task.actor === 'BRAND' && task.urgency === 'HIGH' ? 'primary' : 'default'}
                          onClick={() => navigate(`/collaboration/detail?tab=${task.targetTab}`, {
                            state: { collaborationId: task.collaborationId, returnTo, returnToState },
                          })}
                        >
                          {task.actionLabel}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
