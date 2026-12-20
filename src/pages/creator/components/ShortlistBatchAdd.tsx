import { useEffect, useRef, useState } from 'react';
import { Alert, Button, ConfigProvider, Form, Input, Modal, Select } from 'antd';
import viVN from 'antd/locale/vi_VN';
import { shortlistService } from '../../../services/api/shortlistService';
import { getAuthSessionId, getStoredUser } from '../../../services/authSession';
import type { ShortlistPriority } from '../../../types/api/creator.types';
import type { BatchAddResult } from '../../../types/api/shortlist.types';
import { shortlistLabel } from './shortlistDisplay';

type Channel = { id: string; name: string };
const scope = () => { const user = getStoredUser(); return JSON.stringify([getAuthSessionId(), user?.id, user?.role, user?.authVersion, user?.permissions]); };
const SHORTLIST_RECOMMENDED_MAX = 50;

export default function ShortlistBatchAdd({ campaignId, creators, existingCount = 0, onClose, onChanged }: {
  campaignId: string; creators: Channel[]; existingCount?: number; onClose: () => void; onChanged: (result: BatchAddResult) => void;
}) {
  const [saving, setSaving] = useState(false), [error, setError] = useState(false);
  const [result, setResult] = useState<BatchAddResult | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const submit = async (values: { priority: ShortlistPriority; note?: string }) => {
    const session = scope(); setSaving(true); setError(false);
    try {
      const response = await shortlistService.batchAdd(campaignId, creators.map(item => item.id), values.priority, values.note);
      if (mounted.current && session === scope()) { setResult(response); onChanged(response); }
    } catch { if (mounted.current && session === scope()) setError(true); }
    finally { if (mounted.current) setSaving(false); }
  };
  return (
    <ConfigProvider locale={viVN}>
      <Modal
        title="Lưu các kênh đã chọn"
        open
        centered
        onCancel={() => { if (!saving) onClose(); }}
        footer={null}
        width={560}
        destroyOnHidden
        mask={{ closable: !saving }}
        styles={{
          wrapper: { overflow: 'hidden' },
          body: { maxHeight: 'calc(100dvh - 140px)', overflowY: 'auto' },
        }}
      >
        {error && <Alert type="error" title="Chưa lưu được danh sách. Vui lòng thử lại." style={{ marginBottom: 12 }} />}
        {result ? (
          <div>
            <p style={{ margin: '0 0 10px', fontSize: 13, color: '#475569' }}>
              Kết quả xác nhận từ hệ thống (<strong>{result.results.length}</strong> kênh):
            </p>
            <ul
              className="sl-batch-results"
              style={{
                listStyle: 'none',
                margin: '0 0 14px',
                padding: 0,
                border: '1px solid #E2E8F0',
                borderRadius: 10,
                maxHeight: 'min(340px, calc(100dvh - 280px))',
                overflowY: 'auto',
              }}
            >
              {result.results.map((row, idx) => {
                const isFailed = ['INVALID', 'FAILED'].includes(row.action);
                return (
                  <li
                    key={row.creatorId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '8px 12px',
                      borderTop: idx > 0 ? '1px solid #F1F5F9' : 'none',
                      fontSize: 13,
                    }}
                  >
                    <strong style={{ color: '#0F172A', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {creators.find(item => item.id === row.creatorId)?.name || 'Kênh đã chọn'}
                    </strong>
                    <span
                      style={{
                        flexShrink: 0,
                        padding: '2px 8px',
                        borderRadius: 999,
                        fontSize: 11.5,
                        fontWeight: 600,
                        background: isFailed ? '#FEF2F2' : '#ECFDF5',
                        color: isFailed ? '#DC2626' : '#047857',
                      }}
                    >
                      {shortlistLabel(row.action)}{row.errorCode ? ` · ${shortlistLabel(row.errorCode)}` : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
            {result.results.some(row => ['INVALID', 'FAILED'].includes(row.action)) && (
              <p style={{ margin: '0 0 12px', fontSize: 12, color: '#B45309' }}>
                Các kênh chưa lưu thành công vẫn được đánh dấu để bạn thử lại.
              </p>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button type="primary" onClick={onClose}>Đóng</Button>
            </div>
          </div>
        ) : (
          <Form layout="vertical" initialValues={{ priority: 'MEDIUM' }} onFinish={submit} disabled={saving}>
            <p>Lưu {creators.length} kênh từ trang khám phá vào danh sách đã chọn của chiến dịch.</p>
            {existingCount + creators.length > SHORTLIST_RECOMMENDED_MAX && (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 12 }}
                title={`Danh sách sau khi lưu sẽ có ${existingCount + creators.length} kênh (khuyến nghị tối đa ~${SHORTLIST_RECOMMENDED_MAX} kênh)`}
                description="Bạn vẫn có thể lưu, nhưng nên giữ danh sách gọn để dễ đối chiếu và AI đánh giá tập trung hơn."
              />
            )}
            <Form.Item name="priority" label="Ưu tiên" rules={[{ required: true }]}>
              <Select options={[{ value: 'HIGH', label: 'Cao' }, { value: 'MEDIUM', label: 'Trung bình' }, { value: 'LOW', label: 'Thấp' }]} />
            </Form.Item>
            <Form.Item name="note" label="Ghi chú chung">
              <Input.TextArea rows={3} />
            </Form.Item>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button onClick={onClose} disabled={saving}>Hủy</Button>
              <Button type="primary" htmlType="submit" loading={saving}>Lưu vào danh sách đã chọn</Button>
            </div>
          </Form>
        )}
      </Modal>
    </ConfigProvider>
  );
}
