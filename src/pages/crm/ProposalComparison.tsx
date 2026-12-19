import { Tag } from 'antd';
import type { DealProposal } from '../../services/api/dealService';
import { compareProposals } from './quickNegotiation';

const kpiLabels: Record<string, string> = {
  VIEWS: 'Lượt xem',
  CLICKS: 'Lượt nhấp',
  LIKES: 'Lượt thích',
  COMMENTS: 'Bình luận',
  SHARES: 'Lượt chia sẻ',
};

export default function ProposalComparison({
  current,
  previous,
  brandBudgetRemaining,
}: {
  current: DealProposal;
  previous?: DealProposal | null;
  brandBudgetRemaining?: number | null;
}) {
  if (!previous) return null;

  const { feeDiff, feePct, feeChanged, kpiChanged, termsChanged, unitDiffs } = compareProposals(current, previous);

  const prevKpi = previous.kpiType ? `${kpiLabels[previous.kpiType] ?? previous.kpiType}: ${(previous.kpiTarget ?? 0).toLocaleString('vi-VN')}` : 'Không đặt KPI';
  const currKpi = current.kpiType ? `${kpiLabels[current.kpiType] ?? current.kpiType}: ${(current.kpiTarget ?? 0).toLocaleString('vi-VN')}` : 'Không đặt KPI';

  const changedUnits = unitDiffs.filter(u => u.kind !== 'UNCHANGED');
  if (!feeChanged && !kpiChanged && !termsChanged && !changedUnits.length) return null;

  return (
    <div
      style={{
        padding: '12px 14px',
        borderRadius: 10,
        border: '1px solid var(--im-accent-soft-border)',
        background: 'var(--im-surface)',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <strong style={{ fontSize: 13, color: 'var(--im-success)' }}>
          So sánh thay đổi: Bản {previous.revision} → Bản {current.revision} ({current.kind === 'COUNTEROFFER' ? 'Nhà sáng tạo điều chỉnh' : 'Thương hiệu đề xuất'})
        </strong>
      </div>

      {feeChanged && (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12.5 }}>
          <Tag color={feeDiff > 0 ? 'orange' : 'green'} style={{ margin: 0 }}>Thù lao</Tag>
          <span style={{ color: 'var(--im-text-2)', textDecoration: 'line-through' }}>{previous.fee.toLocaleString('vi-VN')} ₫</span>
          <span>→</span>
          <strong style={{ color: 'var(--im-success)' }}>{current.fee.toLocaleString('vi-VN')} ₫</strong>
          <span style={{ color: feeDiff > 0 ? 'var(--im-accent-text)' : 'var(--im-success)', fontWeight: 600 }}>
            ({feeDiff > 0 ? '+' : ''}{feeDiff.toLocaleString('vi-VN')} ₫, {feeDiff > 0 ? '+' : ''}{feePct}%)
          </span>
          {brandBudgetRemaining != null && (
            <span style={{ color: 'var(--im-text-2)' }}>
              · Ngân sách khả dụng: <strong>{Math.max(0, brandBudgetRemaining).toLocaleString('vi-VN')} ₫</strong>
            </span>
          )}
        </div>
      )}

      {kpiChanged && (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12.5 }}>
          <Tag color="blue" style={{ margin: 0 }}>KPI</Tag>
          <span style={{ color: 'var(--im-text-2)' }}>{prevKpi}</span>
          <span>→</span>
          <strong style={{color: 'var(--im-success)'}}>{currKpi}</strong>
        </div>
      )}

      {changedUnits.map((u, idx) => (
        <div key={idx} style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12.5 }}>
          <Tag color={u.kind === 'ADDED' ? 'green' : u.kind === 'REMOVED' ? 'red' : 'purple'} style={{ margin: 0 }}>
            {u.kind === 'ADDED' ? 'Thêm mới' : u.kind === 'REMOVED' ? 'Loại bỏ' : 'Điều chỉnh'}
          </Tag>
          <strong>{u.label}</strong>
          {u.detail && <span style={{ color: 'var(--im-text-2)' }}>{u.detail}</span>}
        </div>
      ))}

      {termsChanged && (
        <div style={{ fontSize: 12.5 }}>
          <Tag color="geekblue" style={{ marginRight: 8 }}>Điều khoản</Tag>
          <span style={{ color: 'var(--im-text-2)', overflowWrap: 'anywhere' }}>{previous.terms}</span>
          <span> → </span>
          <strong style={{ color: 'var(--im-success)', overflowWrap: 'anywhere' }}>{current.terms}</strong>
        </div>
      )}

    </div>
  );
}
