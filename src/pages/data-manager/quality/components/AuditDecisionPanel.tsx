import { useEffect, useState } from 'react';
import { Alert, Button, Card, Form, Input, Radio, Select, Space, Spin, Typography } from 'antd';
import { auditReviewError, dataQualityService } from '../../../../services/api/dataQualityService';
import { nicheService } from '../../../../services/api/nicheService';
import { auditRecommendation } from '../../../../services/auditPresentation';
import { DATA_MANAGER_ROUTES } from '../../../../constants/adminRoutes';
import type { QualityItem } from '../types';
import type { AuditItem } from './BatchAuditTab';
import AuditImpactPanel from './AuditImpactPanel';

export default function AuditDecisionPanel({ item, onReviewed }: { item: AuditItem; onReviewed: (value: QualityItem) => void }) {
  const [form] = Form.useForm();
  const [current, setCurrent] = useState<QualityItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reviewAgain, setReviewAgain] = useState(false);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const [action, setAction] = useState<'KEEP' | 'EXCLUDE'>(auditRecommendation(item) === 'excluded' ? 'EXCLUDE' : 'KEEP');
  const [niches, setNiches] = useState<string[]>([]);
  const [nicheError, setNicheError] = useState('');
  const [nichesLoading, setNichesLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setReviewAgain(false);
    setError('');
    dataQualityService.auditStatuses([item.creatorId]).then(rows => {
      if (!active) return;
      const value = rows.find(row => row.creatorId === item.creatorId);
      if (!value) throw new Error('Hồ sơ không còn trong dữ liệu hiện tại. Hãy rà soát lại.');
      setCurrent(value);
    }).catch(err => { if (active) { setCurrent(null); setError(auditReviewError(err)); } })
      .finally(() => { if (active) setLoading(false); });
    nicheService.list.invalidate();
    setNichesLoading(true);
    setNicheError('');
    nicheService.list().then(rows => { if (active) setNiches(rows.filter(row => row.active).map(row => row.name)); })
      .catch(() => { if (active) { setNiches([]); setNicheError('Không tải được ngành hàng. Có thể tải lại hoặc chọn Loại hồ sơ nếu đã xác minh.'); } })
      .finally(() => { if (active) setNichesLoading(false); });
    return () => { active = false; };
  }, [item.creatorId, form, version]);

  useEffect(() => {
    if (!current || loading || (current.qualityReviewedAt && !reviewAgain)) return;
    const valid = (current.niche || '').split(',').map(value => value.trim()).filter(value => niches.includes(value));
    form.setFieldsValue({ niches: valid, creatorType: ['KOC', 'KOL'].includes(current.creatorType || '') ? current.creatorType : 'KOC' });
  }, [current, niches, loading, form, reviewAgain]);

  const save = async (values: { creatorType: string; excludedType: string; niches: string[]; reason: string }) => {
    if (!current || saving || (current.qualityReviewedAt && !reviewAgain)) return;
    setSaving(true);
    setError('');
    try {
      const updated = await dataQualityService.reviewAuditedCreator(item.creatorId, {
        expectedMetricId: current.metricId, expectedCollectedAt: current.collectedAt,
        expectedQualityReviewedAt: current.qualityReviewedAt || null,
        action, creatorType: action === 'KEEP' ? values.creatorType : values.excludedType,
        niche: action === 'KEEP' ? values.niches.join(', ') : undefined, reason: values.reason.trim(),
      });
      setCurrent(updated);
      setReviewAgain(false);
      onReviewed(updated);
    } catch (err: any) {
      setError(auditReviewError(err));
    } finally { setSaving(false); }
  };
  const collectionUrl = `${DATA_MANAGER_ROUTES.JOBS}?username=${encodeURIComponent(item.username)}&platform=${encodeURIComponent(item.platform)}`;
  return <Card size="small" title="Bước tiếp theo: xử lý hồ sơ" style={{ marginTop: 20 }}>
    {loading ? <Spin /> : <>
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
      {current?.qualityReviewedAt ? <Alert type="success" showIcon
        title={['KOC', 'KOL'].includes(current.creatorType || '') ? 'Đã lưu quyết định giữ lại hồ sơ' : 'Đã lưu quyết định loại hồ sơ'}
        description={`${new Date(current.qualityReviewedAt).toLocaleString('vi-VN')} · Phân loại: ${current.creatorType}${current.niche ? ` · Ngành: ${current.niche}` : ''}. Quyết định đã được lưu tại máy chủ.`} />
        : null}
      {current?.qualityReviewedAt && !reviewAgain && <Button style={{ marginTop: 12 }}
        onClick={() => { form.resetFields(); setReviewAgain(true); }}>Đánh giá lại hồ sơ</Button>}
      {current && (!current.qualityReviewedAt || reviewAgain) && <>
          {reviewAgain && <Alert type="warning" showIcon style={{ marginBottom: 12 }}
            title="Đang đánh giá lại quyết định trước"
            description="Quyết định mới cần lý do và được ghi thêm vào lịch sử. Bài đăng, số liệu và lịch sử hợp tác được giữ lại." />}
          <Typography.Paragraph type="secondary">Dữ liệu hiện tại: {current.creatorType || 'Chưa phân loại'} · {current.niche || 'Chưa có ngành'} · Thu thập {new Date(current.collectedAt).toLocaleString('vi-VN')}. Đối chiếu ở bước xem bằng chứng trước khi lưu.</Typography.Paragraph>
          <Radio.Group aria-label="Quyết định xử lý hồ sơ" value={action} onChange={event => setAction(event.target.value)} disabled={saving} style={{ marginBottom: 16 }}>
            <Radio.Button value="KEEP">Giữ lại hồ sơ</Radio.Button>
            <Radio.Button value="EXCLUDE">Loại hồ sơ</Radio.Button>
          </Radio.Group>
          <Form form={form} layout="vertical" onFinish={save} initialValues={{ creatorType: 'KOC', excludedType: 'BRAND' }} disabled={saving}>
            {action === 'KEEP' ? <>
              <Form.Item name="creatorType" label="Phân loại nhà sáng tạo" rules={[{ required: true }]}>
                <Select options={[{ value: 'KOC', label: 'KOC' }, { value: 'KOL', label: 'KOL' }]} />
              </Form.Item>
              <Form.Item name="niches" label="Ngành hàng đã xác minh" rules={[{ required: true, type: 'array', min: 1, message: 'Chọn ngành hàng trước khi giữ lại hồ sơ.' },
                { validator: (_, values: string[] = []) => values.every(value => niches.includes(value)) && values.join(', ').length <= 120 ? Promise.resolve() : Promise.reject(new Error('Chọn ngành đang bật, tổng độ dài tối đa 120 ký tự.')) }]}>
                <Select aria-label="Ngành hàng đã xác minh" mode="multiple" loading={nichesLoading} disabled={saving || nichesLoading || !niches.length} options={niches.map(value => ({ value, label: value }))} placeholder="Chọn ngành hàng" />
              </Form.Item>
              {nicheError && <Alert type="warning" title={nicheError} style={{ marginBottom: 12 }} />}
            </> : <>
              <Form.Item name="excludedType" label="Lý do phân loại lại" rules={[{ required: true }]}>
                <Select options={[{ value: 'BRAND', label: 'Gian hàng / Nhãn hàng' }, { value: 'REJECTED', label: 'Trùng hồ sơ / sai ID / không phù hợp' }]} />
              </Form.Item>
              <Alert type="info" title="Hồ sơ sẽ được đổi phân loại và không còn thuộc nhóm KOC/KOL trong tìm kiếm nhà sáng tạo. Dữ liệu gốc vẫn được lưu." style={{ marginBottom: 12 }} />
            </>}
            <Form.Item name="reason" label="Ghi chú quyết định" rules={[{ required: true, whitespace: true, message: 'Nhập lý do để lưu trong lịch sử kiểm định.' }, { max: 255 }]}>
              <Input.TextArea rows={2} maxLength={255} placeholder="Nội dung đã đối chiếu và lý do giữ hoặc loại hồ sơ" />
            </Form.Item>
            <Button type="primary" danger={action === 'EXCLUDE'} htmlType="submit" loading={saving} disabled={action === 'KEEP' && (nichesLoading || !niches.length)}>
              {action === 'KEEP' ? 'Lưu quyết định giữ lại' : 'Lưu quyết định loại hồ sơ'}
            </Button>
            {reviewAgain && <Button style={{ marginLeft: 8 }} disabled={saving} onClick={() => setReviewAgain(false)}>Hủy đánh giá lại</Button>}
          </Form>
        </>}
      <Space wrap style={{ marginTop: 14 }}>
        {!current?.qualityReviewedAt && (auditRecommendation(item) === 'review' || !current) && <Button href={collectionUrl} disabled={saving}>Thu thập bổ sung</Button>}
        {(error || nicheError) && <Button onClick={() => setVersion(value => value + 1)} disabled={saving}>Tải lại trạng thái</Button>}
      </Space>
      {current && <AuditImpactPanel item={current} />}
    </>}
  </Card>;
}
