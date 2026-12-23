import { useEffect, useState } from 'react';
import { Alert, Button, Card, Form, InputNumber, Switch, Tag, message } from 'antd';
import { subscriptionService } from '../../../../services/api/subscriptionService';
import type { QuotaTopupOffer } from '../../../../types/api/subscription.types';

const labels = {
  CAMPAIGN: 'Chiến dịch',
  RECOMMENDATION: 'AI đề xuất',
  REFRESH: 'Làm mới dữ liệu',
};

export default function TopupAdmin() {
  const [offers, setOffers] = useState<QuotaTopupOffer[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    subscriptionService
      .getTopupOffers(true)
      .then(setOffers)
      .catch(() => setError('Không tải được cấu hình gói bổ sung.'));
  }, []);

  const save = async (offer: QuotaTopupOffer, data: { units: number; price: number; active: boolean }) => {
    setBusy(offer.kind);
    try {
      const updated = await subscriptionService.saveTopupOffer(offer.kind, data);
      setOffers(old => old.map(item => (item.kind === offer.kind ? updated : item)));
      message.success('Đã lưu gói bổ sung.');
    } catch {
      message.error('Không lưu được gói bổ sung. Kiểm tra số lượt và giá.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card
      style={{ margin: '24px 0 0', borderRadius: 14, border: '1px solid #E2E8F0' }}
      styles={{ body: { padding: 20 } }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0F172A' }}>Gói mua thêm hạn mức</h3>
          <p style={{ margin: '2px 0 0', fontSize: 13, color: '#64748B' }}>
            Nhập số lượt và giá VNĐ rồi bật mở bán. Giá được chốt tại lúc tạo thanh toán.
          </p>
        </div>
      </div>

      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} />}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
        {offers.map(offer => (
          <div
            key={offer.kind}
            style={{
              border: '1px solid #E2E8F0',
              borderRadius: 12,
              padding: 16,
              background: '#FAFBFF',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <strong style={{ fontSize: 15, color: '#0F172A' }}>{labels[offer.kind]}</strong>
              <Tag color={offer.active ? 'success' : 'default'} style={{ margin: 0 }}>
                {offer.active ? 'Đang mở bán' : 'Đang tắt'}
              </Tag>
            </div>

            <Form
              key={`${offer.kind}-${offer.units}-${offer.price}-${offer.active}`}
              initialValues={offer}
              onFinish={data => save(offer, data)}
              layout="vertical"
              requiredMark={false}
            >
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: 10 }}>
                <Form.Item
                  name="units"
                  label="Số lượt"
                  style={{ marginBottom: 12 }}
                  rules={[{ required: true, message: 'Nhập số lượt' }]}
                >
                  <InputNumber min={1} precision={0} controls={false} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item
                  name="price"
                  label="Giá (₫)"
                  style={{ marginBottom: 12 }}
                  rules={[{ required: true, message: 'Nhập giá' }]}
                >
                  <InputNumber<number>
                    min={1}
                    max={9999999999}
                    precision={0}
                    controls={false}
                    style={{ width: '100%' }}
                    formatter={value => (value == null || String(value) === '' ? '' : String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.'))}
                    parser={value => {
                      const digits = (value ?? '').replace(/[^\d]/g, '');
                      return (digits ? Number(digits) : '') as unknown as number;
                    }}
                  />
                </Form.Item>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4 }}>
                <Form.Item
                  name="active"
                  valuePropName="checked"
                  style={{ marginBottom: 0 }}
                >
                  <Switch checkedChildren="Mở bán" unCheckedChildren="Tắt" />
                </Form.Item>
                <Button type="primary" htmlType="submit" loading={busy === offer.kind}>
                  Lưu cấu hình
                </Button>
              </div>
            </Form>
          </div>
        ))}
      </div>
    </Card>
  );
}
