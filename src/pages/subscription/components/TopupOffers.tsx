import { useEffect, useState } from 'react';
import { Alert, Button, Card, message, Modal, Space, Spin } from 'antd';
import { subscriptionService } from '../../../services/api/subscriptionService';
import type { QuotaTopupOffer } from '../../../types/api/subscription.types';

const labels = { CAMPAIGN: 'chiến dịch', RECOMMENDATION: 'lượt AI đề xuất', REFRESH: 'lượt làm mới dữ liệu' };

export default function TopupOffers({ active, renewalDate }: { active: boolean; renewalDate: string }) {
  const [offers, setOffers] = useState<QuotaTopupOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let mounted = true;
    subscriptionService.getTopupOffers().then(data => { if (mounted) setOffers(data); })
      .catch(() => { if (mounted) setError('Không tải được các gói mua thêm.'); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  const buy = (offer: QuotaTopupOffer) => {
    Modal.confirm({
      title: `Mua thêm ${offer.units} ${labels[offer.kind]}?`,
      content: `Giá ${offer.price.toLocaleString('vi-VN')} ₫. Lượt bổ sung chỉ dùng đến ${renewalDate}; ngày hết hạn gói không đổi. Thanh toán qua PayOS.`,
      okText: 'Tiếp tục thanh toán', cancelText: 'Hủy',
      onOk: async () => {
        setBusy(offer.kind);
        try {
          const checkout = await subscriptionService.buyTopup(offer.kind);
          window.location.assign(checkout.paymentUrl);
        } catch {
          message.error('Không tạo được thanh toán. Vui lòng thử lại.');
          setBusy(null);
        }
      },
    });
  };

  if (!active) return null;
  return <Card id="quota-topup-offers" title="Mua thêm hạn mức" style={{ marginTop: 20 }}>
    <p>Lượt bổ sung có hiệu lực trong chu kỳ hiện tại, đến {renewalDate}.</p>
    {loading && <Spin />}
    {error && <Alert type="error" message={error} />}
    {!loading && !error && offers.length === 0 && <Alert type="info" message="Admin chưa mở bán gói bổ sung." />}
    <Space wrap>
      {offers.map(offer => <Card size="small" key={offer.kind} style={{ minWidth: 230 }}>
        <strong>{offer.units} {labels[offer.kind]}</strong>
        <p>{offer.price.toLocaleString('vi-VN')} ₫</p>
        <Button type="primary" loading={busy === offer.kind} disabled={busy !== null && busy !== offer.kind} onClick={() => buy(offer)}>Mua thêm</Button>
      </Card>)}
    </Space>
  </Card>;
}
