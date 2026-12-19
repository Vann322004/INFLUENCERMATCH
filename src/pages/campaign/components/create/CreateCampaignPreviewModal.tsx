import { Button, Modal } from 'antd';
import { Calendar, CheckCircle2, Eye, Sparkles, Users } from 'lucide-react';
import CampaignImage from '../../../../components/common/CampaignImage';
import type { CampaignPlanningFields } from '../../../../types/api/campaign.types';

interface Props {
  open: boolean;
  mode: 'preview' | 'confirm';
  onClose: () => void;
  onConfirm?: () => void;
  isSubmitting?: boolean;
  imageUrl?: string;
  campaignName: string;
  product: string;
  budgetTotal: number;
  startDate: string;
  endDate: string;
  selectedPlatforms: string[];
  creatorQuantity: number;
  creatorTier: string;
  selectedAges: string[];
  selectedGender: string;
  locationState: string;
  brief: string;
  deliverables: NonNullable<CampaignPlanningFields['deliverables']>;
}

const dateLabel = (value: string) => (value ? value.split('-').reverse().join('/') : 'Chưa chọn');

const TIER_MAP: Record<string, string> = {
  nano: 'Quy mô nhỏ',
  micro: 'Quy mô vừa',
  macro: 'Quy mô lớn',
  mega: 'Quy mô rất lớn',
};

const PLATFORM_MAP: Record<string, string> = {
  tiktok: 'TikTok',
  instagram: 'Instagram',
  facebook: 'Facebook',
};

export const CreateCampaignPreviewModal = ({
  open,
  mode,
  onClose,
  onConfirm,
  isSubmitting,
  imageUrl,
  campaignName,
  product,
  budgetTotal,
  startDate,
  endDate,
  selectedPlatforms,
  creatorQuantity,
  creatorTier,
  selectedAges,
  selectedGender,
  locationState,
  brief,
  deliverables,
}: Props) => {
  const budgetValid = Number.isSafeInteger(budgetTotal) && budgetTotal > 0;
  const tierLabel = TIER_MAP[creatorTier] ?? '';
  const audienceText =
    [
      [...selectedAges].sort((a, b) => parseInt(a, 10) - parseInt(b, 10)).join(', '),
      ({ all: 'Tất cả giới tính', female: 'Nữ', male: 'Nam' } as Record<string, string>)[selectedGender],
      locationState === 'nationwide'
        ? 'Toàn quốc'
        : locationState === 'Vietnam'
          ? 'Việt Nam'
          : locationState,
    ]
      .filter(Boolean)
      .join(' · ') || 'Chưa thiết lập';

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={620}
      centered
      className="ccreate-preview-modal"
      styles={{
        body: {
          maxHeight: 'calc(100vh - 120px)',
          overflowY: 'auto',
          paddingTop: 6,
        },
      }}
      title={
        <div className="ccreate-preview-modal-title">
          {mode === 'confirm' ? <CheckCircle2 size={18} color="#6D28D9" /> : <Eye size={18} color="#6D28D9" />}
          <span>
            {mode === 'confirm' ? 'Xác nhận thông tin trước khi chốt' : 'Xem trước chiến dịch'}
          </span>
        </div>
      }
    >
      <div className="ccreate-preview-modal-body">
        {/* Hero strip with Campaign Image */}
        <div className="ccreate-preview-hero">
          <div className="ccreate-preview-thumb-wrap">
            <CampaignImage src={imageUrl} className="ccreate-preview-thumb" alt={campaignName || 'Ảnh chiến dịch'} />
          </div>
          <div className="ccreate-preview-hero-info">
            <div className="ccreate-preview-badges">
              <span className="ccreate-preview-badge is-status">
                <Sparkles size={11} />
                {mode === 'confirm' ? 'Sẵn sàng khám phá' : 'Bản xem trước'}
              </span>
              {selectedPlatforms.map((plat) => (
                <span key={plat} className="ccreate-preview-badge is-platform">
                  {PLATFORM_MAP[plat] ?? plat}
                </span>
              ))}
            </div>
            <h3 className="ccreate-preview-name">{campaignName || 'Chưa đặt tên chiến dịch'}</h3>
            <p className="ccreate-preview-product">{product || 'Chưa nhập sản phẩm / dịch vụ'}</p>
          </div>
        </div>

        {/* 3-Column KPI Strip */}
        <div className="ccreate-preview-kpi-grid">
          <div className={`ccreate-preview-kpi ${budgetValid ? 'is-emerald' : ''}`}>
            <span className="ccreate-preview-kpi-label">Ngân sách kế hoạch</span>
            <span className="ccreate-preview-kpi-val">
              {budgetValid ? `${budgetTotal.toLocaleString('vi-VN')} ₫` : 'Chưa nhập'}
            </span>
          </div>
          <div className="ccreate-preview-kpi">
            <span className="ccreate-preview-kpi-label">
              <Users size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
              Nhà sáng tạo
            </span>
            <span className="ccreate-preview-kpi-val">
              {creatorQuantity} kênh{tierLabel ? ` · ${tierLabel}` : ''}
            </span>
          </div>
          <div className="ccreate-preview-kpi">
            <span className="ccreate-preview-kpi-label">
              <Calendar size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
              Thời gian
            </span>
            <span className="ccreate-preview-kpi-val">
              {dateLabel(startDate)} – {dateLabel(endDate)}
            </span>
          </div>
        </div>

        {/* Audience & Deliverables */}
        <div className="ccreate-preview-detail-grid">
          <div className="ccreate-preview-box">
            <span className="ccreate-overview-item-label">Khán giả &amp; Khu vực</span>
            <div className="ccreate-preview-box-val">{audienceText}</div>
          </div>

          <div className="ccreate-preview-box">
            <span className="ccreate-overview-item-label">Ấn phẩm dự kiến ({deliverables.length})</span>
            {deliverables.length > 0 ? (
              <div className="ccreate-overview-deliverable-list">
                {deliverables.map((item, idx) => (
                  <div key={`${item.platform}-${item.contentType}-${idx}`} className="ccreate-overview-deliverable-pill">
                    <span className="ccreate-overview-platform-badge">{item.platform}</span>
                    <span className="ccreate-overview-deliverable-type">{item.contentType}</span>
                    <span className="ccreate-overview-deliverable-qty">×{item.quantity}</span>
                  </div>
                ))}
              </div>
            ) : (
              <span className="ccreate-overview-empty">Chưa thêm ấn phẩm</span>
            )}
          </div>
        </div>

        {/* Brief */}
        <div className="ccreate-overview-brief-box">
          <span className="ccreate-overview-item-label">Yêu cầu sáng tạo (Brief)</span>
          <p className="ccreate-overview-brief-text">{brief || 'Chưa nhập yêu cầu sáng tạo'}</p>
        </div>

        {/* Modal Footer */}
        <div className="ccreate-preview-modal-footer">
          <Button onClick={onClose} disabled={isSubmitting}>
            {mode === 'confirm' ? 'Quay lại chỉnh sửa' : 'Đóng'}
          </Button>
          {mode === 'confirm' && onConfirm && (
            <Button
              type="primary"
              className="ccreate-btn-next"
              loading={isSubmitting}
              onClick={onConfirm}
            >
              Xác nhận &amp; Sẵn sàng khám phá
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default CreateCampaignPreviewModal;
