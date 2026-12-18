import { Tag } from 'antd';
import type { Deal } from '../../services/api/dealService';
import { compareProposals } from './quickNegotiation';

export default function NegotiationSummary({ deal }: { deal: Deal }) {
  const current = deal.lastSentProposal ?? (deal.proposalDraft ? null : deal.proposal);
  if (!current) return null;
  const time = current.sentAt ?? current.createdAt;
  const sender = current.kind === 'COUNTEROFFER' ? 'Nhà sáng tạo' : 'Thương hiệu';
  const diff = deal.previousSentProposal && compareProposals(current, deal.previousSentProposal);
  const changes = diff && [
    diff.feeChanged && 'phí', diff.kpiChanged && 'KPI', diff.termsChanged && 'điều khoản',
    diff.unitDiffs.some(u => u.kind !== 'UNCHANGED') && 'ấn phẩm hoặc hạn bàn giao',
  ].filter(Boolean).join(', ');
  return <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 12, marginBlock: 6 }}>
    <strong>Lượt thương lượng</strong>
    <Tag color="purple">Thương hiệu · {deal.brandResponseCount ?? '—'}</Tag>
    <Tag color="blue">Nhà sáng tạo · {deal.creatorResponseCount ?? '—'}</Tag>
    <span>{sender} {changes ? 'điều chỉnh ' + changes : 'gửi đề xuất'}{time && ' · ' + new Date(time).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })}</span>
  </div>;
}
