import { useState } from 'react';
import { Button, Checkbox, Form, Input, InputNumber, Select } from 'antd';
import type { DealProposal } from '../../services/api/dealService';
import { localDate } from './proposalForm';
import type { ProposalForm } from './proposalForm';
import { buildQuickAdjustmentFormValues, type AdjustKey } from './quickNegotiation';

const kpiOptions = [
  { value: 'VIEWS', label: 'Lượt xem' },
  { value: 'CLICKS', label: 'Lượt nhấp' },
  { value: 'LIKES', label: 'Lượt thích' },
  { value: 'COMMENTS', label: 'Bình luận' },
  { value: 'SHARES', label: 'Lượt chia sẻ' },
];

export default function QuickAdjustmentPanel({
  proposal,
  busy,
  submitLabel,
  onCancel,
  onOpenFullEditor,
  onSubmit,
}: {
  proposal: DealProposal;
  busy: boolean;
  submitLabel: string;
  onCancel: () => void;
  onOpenFullEditor: () => void;
  onSubmit: (values: ProposalForm) => void;
}) {
  const [selected, setSelected] = useState<AdjustKey[]>(['fee']);
  const [fee, setFee] = useState<number>(proposal.fee);
  const [kpiType, setKpiType] = useState<string | undefined>(proposal.kpiType ?? undefined);
  const [kpiTarget, setKpiTarget] = useState<number | null>(proposal.kpiTarget ?? null);
  const [dueDates, setDueDates] = useState<string[]>(() => proposal.deliverables.map(u => localDate(u.dueAt)));
  const [revisions, setRevisions] = useState<number[]>(() => proposal.deliverables.map(u => u.maxRevisionRounds));
  const [terms, setTerms] = useState<string>(proposal.terms);
  const [reason, setReason] = useState<string>('');
  const [localError, setLocalError] = useState('');

  const handleApply = () => {
    setLocalError('');
    const nextFee = selected.includes('fee') ? Number(fee) : proposal.fee;
    if (!Number.isSafeInteger(nextFee) || nextFee <= 0) {
      setLocalError('Thù lao phải là số nguyên VND dương.');
      return;
    }
    const nextKpiType = selected.includes('kpi') ? kpiType : (proposal.kpiType ?? undefined);
    const nextKpiTarget = selected.includes('kpi') ? kpiTarget : (proposal.kpiTarget ?? null);
    if ((nextKpiType && (!nextKpiTarget || nextKpiTarget <= 0)) || (!nextKpiType && nextKpiTarget)) {
      setLocalError('Nếu đặt KPI, hãy chọn đủ loại KPI và mục tiêu > 0.');
      return;
    }
    const built = buildQuickAdjustmentFormValues(
      proposal,
      selected,
      {
        fee,
        kpiType: kpiType as DealProposal['kpiType'],
        kpiTarget,
        dueDates,
        revisions,
        terms,
        reason,
      },
      localDate,
    );
    if (!built.terms) {
      setLocalError('Điều khoản hợp tác không được để trống.');
      return;
    }
    onSubmit(built as ProposalForm);
  };

  return (
    <div
      style={{
        padding: 14,
        borderRadius: 12,
        border: '1px solid #DDD6FE',
        background: '#FAF5FF',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <strong style={{ fontSize: 13.5, color: '#4C1D95' }}>
          Điều chỉnh nhanh (chỉ chọn phần muốn sửa — phần còn lại giữ nguyên từ Bản {proposal.revision})
        </strong>
        <Button size="small" type="link" onClick={onOpenFullEditor} style={{ padding: 0 }}>
          Sửa toàn bộ chi tiết ↗
        </Button>
      </div>

      <Checkbox.Group
        value={selected}
        onChange={vals => setSelected(vals as AdjustKey[])}
        options={[
          { label: 'Thù lao', value: 'fee' },
          { label: 'KPI mục tiêu', value: 'kpi' },
          { label: 'Hạn bàn giao & Vòng sửa', value: 'schedule' },
          { label: 'Điều khoản', value: 'terms' },
        ]}
      />

      {selected.includes('fee') && (
        <Form layout="vertical" component={false}>
          <Form.Item label="Thù lao đề xuất mới (VND)" style={{ marginBottom: 0 }}>
            <InputNumber
              min={1000}
              step={100000}
              precision={0}
              style={{ width: '100%', maxWidth: 280 }}
              value={fee}
              onChange={v => setFee(Number(v ?? 0))}
              addonAfter="₫"
            />
          </Form.Item>
        </Form>
      )}

      {selected.includes('kpi') && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Select
            allowClear
            placeholder="Loại KPI"
            value={kpiType}
            onChange={v => { setKpiType(v); if (!v) setKpiTarget(null); }}
            options={kpiOptions}
            style={{ width: 180 }}
          />
          <InputNumber
            min={1}
            precision={0}
            placeholder="Mục tiêu KPI"
            disabled={!kpiType}
            value={kpiTarget ?? undefined}
            onChange={v => setKpiTarget(v == null ? null : Number(v))}
            style={{ width: 180 }}
          />
        </div>
      )}

      {selected.includes('schedule') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {proposal.deliverables.map((u, idx) => (
            <div key={`${u.creatorId}-${idx}`} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12.5, fontWeight: 600, minWidth: 160 }}>{u.quantity}x {u.contentType}</span>
              <Input
                type="datetime-local" aria-label="Hạn bàn giao theo giờ Việt Nam"
                value={dueDates[idx]}
                onChange={e => setDueDates(prev => prev.map((d, i) => (i === idx ? e.target.value : d)))}
                style={{ width: 225 }}
              />
              <InputNumber
                min={0}
                max={10}
                precision={0}
                addonAfter="vòng sửa"
                value={revisions[idx]}
                onChange={v => setRevisions(prev => prev.map((r, i) => (i === idx ? Number(v ?? 0) : r)))}
                style={{ width: 150 }}
              />
            </div>
          ))}
        </div>
      )}

      {selected.includes('terms') && (
        <Input.TextArea
          rows={3}
          maxLength={3500}
          showCount
          value={terms}
          onChange={e => setTerms(e.target.value)}
        />
      )}

      <Input
        maxLength={300}
        value={reason}
        onChange={e => setReason(e.target.value)}
        placeholder="Ghi chú ngắn lý do điều chỉnh (tuỳ chọn)..."
      />

      {localError && <span style={{ color: '#DC2626', fontSize: 12.5 }}>{localError}</span>}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
        <Button disabled={busy} onClick={onCancel}>Hủy</Button>
        <Button type="primary" loading={busy} onClick={handleApply} disabled={selected.length === 0 && !reason.trim()}>
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
