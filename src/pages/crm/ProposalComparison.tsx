import { useState } from 'react';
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
  const [showUnchanged, setShowUnchanged] = useState(false);
  if (!previous) return null;

  const { feeDiff, feePct, feeChanged, kpiChanged, termsChanged, unitDiffs } = compareProposals(current, previous);

  const prevKpi = previous.kpiType ? `${kpiLabels[previous.kpiType] ?? previous.kpiType}: ${(previous.kpiTarget ?? 0).toLocaleString('vi-VN')}` : 'Không đặt KPI';
  const currKpi = current.kpiType ? `${kpiLabels[current.kpiType] ?? current.kpiType}: ${(current.kpiTarget ?? 0).toLocaleString('vi-VN')}` : 'Không đặt KPI';

  const changedUnits = unitDiffs.filter(u => u.kind !== 'UNCHANGED');
  const unchangedItems: string[] = [];
  if (!feeChanged) unchangedItems.push(`Thù lao giữ nguyên (${current.fee.toLocaleString('vi-VN')} ₫)`);
  if (!kpiChanged) unchangedItems.push(`KPI giữ nguyên (${currKpi})`);
  if (!termsChanged) unchangedItems.push('Điều khoản hợp tác giữ nguyên');
  unitDiffs.filter(u => u.kind === 'UNCHANGED').forEach(u => unchangedItems.push(u.label));

  return (
    <div
      style={{
        padding: '12px 14px',
        borderRadius: 10,
        border: '1px solid #e9d5ff',
        background: '#faf7ff',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <strong style={{ fontSize: 13, color: '#047857' }}>
          So sánh thay đổi: Bản {previous.revision} → Bản {current.revision} ({current.kind === 'COUNTEROFFER' ? 'Nhà sáng tạo điều chỉnh' : 'Thương hiệu đề xuất'})
        </strong>
        {unchangedItems.length > 0 && (
          <button
            type="button"
            onClick={() => setShowUnchanged(v => !v)}
            style={{ border: 0, background: 'transparent', color: '#6D28D9', fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: 0 }}
          >
            {showUnchanged ? 'Ẩn phần giữ nguyên' : `Xem ${unchangedItems.length} mục giữ nguyên`}
          </button>
        )}
      </div>

      {feeChanged && (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12.5 }}>
          <Tag color={feeDiff > 0 ? 'orange' : 'green'} style={{ margin: 0 }}>Thù lao</Tag>
          <span style={{ color: '#64748B', textDecoration: 'line-through' }}>{previous.fee.toLocaleString('vi-VN')} ₫</span>
          <span>→</span>
          <strong style={{ color: '#047857' }}>{current.fee.toLocaleString('vi-VN')} ₫</strong>
          <span style={{ color: feeDiff > 0 ? '#C2410C' : '#047857', fontWeight: 600 }}>
            ({feeDiff > 0 ? '+' : ''}{feeDiff.toLocaleString('vi-VN')} ₫, {feeDiff > 0 ? '+' : ''}{feePct}%)
          </span>
          {brandBudgetRemaining != null && (
            <span style={{ color: '#475569' }}>
              · Ngân sách khả dụng: <strong>{Math.max(0, brandBudgetRemaining).toLocaleString('vi-VN')} ₫</strong>
            </span>
          )}
        </div>
      )}

      {kpiChanged && (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12.5 }}>
          <Tag color="blue" style={{ margin: 0 }}>KPI</Tag>
          <span style={{ color: '#64748B' }}>{prevKpi}</span>
          <span>→</span>
          <strong style={{color: '#047857'}}>{currKpi}</strong>
        </div>
      )}

      {changedUnits.map((u, idx) => (
        <div key={idx} style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12.5 }}>
          <Tag color={u.kind === 'ADDED' ? 'green' : u.kind === 'REMOVED' ? 'red' : 'purple'} style={{ margin: 0 }}>
            {u.kind === 'ADDED' ? 'Thêm mới' : u.kind === 'REMOVED' ? 'Loại bỏ' : 'Điều chỉnh'}
          </Tag>
          <strong>{u.label}</strong>
          {u.detail && <span style={{ color: '#475569' }}>{u.detail}</span>}
        </div>
      ))}

      {termsChanged && (
        <div style={{ fontSize: 12.5 }}>
          <Tag color="geekblue" style={{ marginRight: 8 }}>Điều khoản</Tag>
          <span style={{ color: '#64748B', overflowWrap: 'anywhere' }}>{previous.terms}</span>
          <span> → </span>
          <strong style={{ color: '#047857', overflowWrap: 'anywhere' }}>{current.terms}</strong>
        </div>
      )}

      {!feeChanged && !kpiChanged && changedUnits.length === 0 && !termsChanged && (
        <span style={{ fontSize: 12.5, color: '#64748b' }}>Không có thay đổi so với bản trước.</span>
      )}

      {showUnchanged && unchangedItems.length > 0 && (
        <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 12, color: '#64748b' }}>
          {unchangedItems.map((item, i) => <li key={i}>{item}</li>)}
        </ul>
      )}
    </div>
  );
}
