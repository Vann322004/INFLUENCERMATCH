import { useEffect, useState } from 'react';
import { Alert, Button, Card, Divider, message, Modal, Spin, Tag } from 'antd';
import { QrcodeOutlined, RocketOutlined, SyncOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { subscriptionService } from '../../../services/api/subscriptionService';
import type { QuotaTopupOffer } from '../../../types/api/subscription.types';

const metaByKind = {
  CAMPAIGN: { label: 'chiến dịch', desc: 'Tạo thêm chiến dịch mới trong chu kỳ hiện tại', icon: <RocketOutlined /> },
  RECOMMENDATION: { label: 'lượt AI đề xuất', desc: 'Chạy AI gợi ý nhà sáng tạo phù hợp cho chiến dịch', icon: <ThunderboltOutlined /> },
  REFRESH: { label: 'lượt làm mới dữ liệu', desc: 'Cập nhật tức thì số liệu mới nhất từ mạng xã hội', icon: <SyncOutlined /> },
};

export default function TopupOffers({ active, renewalDate }: { active: boolean; renewalDate: string }) {
  const [offers, setOffers] = useState<QuotaTopupOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOffer, setSelectedOffer] = useState<QuotaTopupOffer | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    subscriptionService.getTopupOffers().then(data => { if (mounted) setOffers(data); })
      .catch(() => { if (mounted) setError('Không tải được các gói mua thêm.'); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  const handleCheckout = async () => {
    if (!selectedOffer || paying) return;
    setPaying(true);
    try {
      const checkout = await subscriptionService.buyTopup(selectedOffer.kind);
      window.location.assign(checkout.paymentUrl);
    } catch {
      message.error('Không tạo được thanh toán qua PayOS. Vui lòng thử lại.');
      setPaying(false);
    }
  };

  if (!active) return null;

  return (
    <>
      <Card
        id="quota-topup-offers"
        style={{ marginTop: 20, borderRadius: 16, border: '1px solid #E2E8F0' }}
        styles={{ body: { padding: 18 } }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0F172A' }}>Mua thêm hạn mức</h3>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: '#64748B' }}>
              Lượt bổ sung có hiệu lực trong chu kỳ hiện tại đến <strong>{renewalDate}</strong> (ngày hết hạn gói không đổi).
            </p>
          </div>
          <Tag color="purple" style={{ margin: 0, borderRadius: 999, padding: '2px 10px', fontWeight: 600 }}>
            Thanh toán PayOS
          </Tag>
        </div>

        {loading && <div style={{ padding: '20px 0', textAlign: 'center' }}><Spin /></div>}
        {error && <Alert type="error" showIcon message={error} />}
        {!loading && !error && offers.length === 0 && (
          <Alert type="info" showIcon message="Admin chưa mở bán gói bổ sung." />
        )}

        {!loading && !error && offers.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 310px))', gap: 14 }}>
            {offers.map(offer => {
              const meta = metaByKind[offer.kind];
              return (
                <div
                  key={offer.kind}
                  style={{
                    border: '1px solid #E2E8F0',
                    borderRadius: 12,
                    padding: '14px 16px',
                    background: '#FAFBFF',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                    <span
                      style={{
                        width: 32,
                        height: 32,
                        flexShrink: 0,
                        borderRadius: 9,
                        background: '#EDE9FE',
                        color: '#6D28D9',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 15,
                      }}
                    >
                      {meta.icon}
                    </span>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 800, color: '#0F172A', lineHeight: 1.3 }}>
                        +{offer.units.toLocaleString('vi-VN')} {meta.label}
                      </div>
                      <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>{meta.desc}</div>
                    </div>
                  </div>

                  <div>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 }}>
                      <span style={{ fontSize: 18, fontWeight: 800, color: '#6D28D9' }}>
                        {offer.price.toLocaleString('vi-VN')} ₫
                      </span>
                      <span style={{ fontSize: 11.5, color: '#64748B' }}>Đến {renewalDate}</span>
                    </div>
                    <Button
                      type="primary"
                      block
                      style={{ borderRadius: 8, fontWeight: 600 }}
                      onClick={() => setSelectedOffer(offer)}
                    >
                      Mua thêm ngay
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal
        open={!!selectedOffer}
        onCancel={() => { if (!paying) setSelectedOffer(null); }}
        footer={null}
        centered
        width={480}
        destroyOnHidden
        className="subscription-plan-modal"
        title={
          selectedOffer
            ? `Mua thêm ${selectedOffer.units.toLocaleString('vi-VN')} ${metaByKind[selectedOffer.kind].label}`
            : ''
        }
      >
        {selectedOffer && (
          <div>
            <div
              style={{
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: 12,
                padding: '12px 14px',
                marginBottom: 16,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <div style={{ fontWeight: 700, color: '#0F172A' }}>
                  +{selectedOffer.units.toLocaleString('vi-VN')} {metaByKind[selectedOffer.kind].label}
                </div>
                <div style={{ fontSize: 12.5, color: '#64748B' }}>
                  Dùng trong chu kỳ hiện tại đến {renewalDate}
                </div>
              </div>
              <strong style={{ fontSize: 18, color: '#6D28D9' }}>
                {selectedOffer.price.toLocaleString('vi-VN')} ₫
              </strong>
            </div>

            <div className="subscription-plan-modal__payment-section">
              <div className="subscription-plan-modal__section-heading">Phương thức thanh toán</div>
              <div className="subscription-plan-modal__method is-selected" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span className="subscription-plan-modal__method-icon">
                  <QrcodeOutlined />
                </span>
                <span className="subscription-plan-modal__method-copy">
                  <span className="subscription-plan-modal__method-name">PayOS · QR ngân hàng</span>
                  <span className="subscription-plan-modal__method-description">
                    Quét mã QR bằng ứng dụng ngân hàng
                  </span>
                </span>
              </div>
            </div>

            <Divider className="subscription-plan-modal__divider" />

            <div className="subscription-plan-modal__actions">
              <Button className="subscription-plan-modal__cancel" onClick={() => setSelectedOffer(null)} disabled={paying}>
                Hủy bỏ
              </Button>
              <Button type="primary" loading={paying} onClick={() => void handleCheckout()}>
                Thanh toán qua PayOS
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
