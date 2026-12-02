import { Alert, Descriptions, Tag } from 'antd';
import type { QualityItem } from '../types';

export default function AuditImpactPanel({ item }: { item: QualityItem }) {
  const impact = item.auditImpact;
  if (!impact) return null;
  const decision = impact.decision;
  const eligibility = (value: boolean) => value ? 'Đủ điều kiện tìm kiếm' : 'Không thuộc nguồn tìm kiếm';
  return <div style={{ marginTop: 16 }}>
    <Alert type={impact.discoveryEligible ? 'success' : 'info'} showIcon
      title={impact.visibilityReason} description="Trạng thái được kiểm tra trực tiếp với điều kiện của nguồn tìm kiếm nhà sáng tạo." />
    {decision && <Descriptions size="small" column={1} bordered style={{ marginTop: 12 }} items={[
      { key: 'result', label: 'Hiệu quả quyết định', children: typeof decision.beforeEligible === 'boolean' && typeof decision.afterEligible === 'boolean'
        ? `${eligibility(decision.beforeEligible)} → ${eligibility(decision.afterEligible)}` : 'Quyết định trước đây chưa ghi nhận trạng thái tìm kiếm trước/sau' },
      { key: 'classification', label: 'Phân loại trước → sau', children: `${decision.beforeType || 'Chưa xác định'} → ${item.creatorType}` },
      { key: 'niche', label: 'Ngành trước → sau', children: `${decision.beforeNiche || 'Chưa xác định'} → ${item.niche || 'Chưa xác định'}` },
      { key: 'reason', label: 'Lý do đã lưu', children: decision.reason },
      { key: 'time', label: 'Thời gian lưu', children: new Date(decision.reviewedAt).toLocaleString('vi-VN') },
      { key: 'current', label: 'Tìm kiếm hiện tại', children: <Tag color={impact.discoveryEligible ? 'green' : 'default'}>{eligibility(impact.discoveryEligible)}</Tag> },
    ]} />}
  </div>;
}
