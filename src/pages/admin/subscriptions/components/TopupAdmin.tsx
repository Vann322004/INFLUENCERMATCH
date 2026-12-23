import { useEffect, useState } from 'react';
import { Alert, Button, Card, Form, InputNumber, Space, Switch, message } from 'antd';
import { subscriptionService } from '../../../../services/api/subscriptionService';
import type { QuotaTopupOffer } from '../../../../types/api/subscription.types';

const labels = { CAMPAIGN: 'Chiến dịch', RECOMMENDATION: 'AI đề xuất', REFRESH: 'Làm mới dữ liệu' };

export default function TopupAdmin() {
  const [offers, setOffers] = useState<QuotaTopupOffer[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { subscriptionService.getTopupOffers(true).then(setOffers).catch(() => setError('Không tải được cấu hình gói bổ sung.')); }, []);
  const save = async (offer: QuotaTopupOffer, data: { units: number; price: number; active: boolean }) => {
    setBusy(offer.kind);
    try {
      const updated = await subscriptionService.saveTopupOffer(offer.kind, data);
      setOffers(old => old.map(item => item.kind === offer.kind ? updated : item));
      message.success('Đã lưu gói bổ sung.');
    } catch { message.error('Không lưu được gói bổ sung. Kiểm tra số lượt và giá.'); }
    finally { setBusy(null); }
  };
  return <Card title="Gói mua thêm hạn mức" style={{ margin: '24px 0' }}>
    <p>Nhập số lượt và giá VND rồi bật mở bán. Giá được chốt tại lúc tạo thanh toán.</p>
    {error && <Alert type="error" message={error} />}
    <Space wrap align="start">
      {offers.map(offer => <Card size="small" key={offer.kind} title={labels[offer.kind]} style={{ minWidth: 260 }}>
        <Form key={`${offer.kind}-${offer.units}-${offer.price}-${offer.active}`} initialValues={offer} onFinish={data => save(offer, data)} layout="vertical">
          <Form.Item name="units" label="Số lượt" rules={[{ required: true }]}><InputNumber min={1} precision={0} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="price" label="Giá (₫)" rules={[{ required: true }]}><InputNumber min={1} max={9999999999} precision={0} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="active" label="Mở bán" valuePropName="checked"><Switch /></Form.Item>
          <Button type="primary" htmlType="submit" loading={busy === offer.kind}>Lưu cấu hình</Button>
        </Form>
      </Card>)}
    </Space>
  </Card>;
}
