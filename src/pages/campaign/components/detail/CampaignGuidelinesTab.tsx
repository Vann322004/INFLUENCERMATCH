import { useState } from 'react';
import { Check, CheckCircle2, Copy, FileText, Package, Play, ShieldAlert, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import CampaignImage from '../../../../components/common/CampaignImage';
import type { CampaignResponse } from '../../../../types/api/campaign.types';
import { PlatformBrandChip, translateNiche } from './campaignDetailUtils';

interface Props {
  rawCampaign: CampaignResponse | null;
}

export const CampaignGuidelinesTab = ({ rawCampaign: c }: Props) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language === 'en';
  const [copied, setCopied] = useState(false);

  const deliverables = c?.deliverables ?? [];
  const niches = c?.niches ?? [];
  const platforms = c?.platforms ?? [];
  const audiences = c?.targetAudiences ?? [];
  const locations = c?.locations ?? [];

  const handleCopyBrief = () => {
    const text = c?.brief?.trim() || c?.productService?.trim();
    if (!text || typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  const doItems = [
    isEn
      ? `Mention the exact product name${c?.productService ? ` (${c.productService})` : ''} and key benefits.`
      : `Truyền tải đúng tên sản phẩm${c?.productService ? ` (${c.productService})` : ''} và lợi ích nổi bật.`,
    isEn
      ? 'Include campaign hashtags and tracking links as specified.'
      : 'Gắn hashtag chiến dịch và liên kết theo hướng dẫn hợp tác.',
    isEn
      ? 'Submit draft videos/images for approval before public posting.'
      : 'Gửi bản nháp duyệt trước khi đăng tải công khai.',
  ];

  const dontItems = [
    isEn
      ? 'Do not mention or directly compare against competing brands.'
      : 'Không đề cập hoặc so sánh trực tiếp với thương hiệu đối thủ.',
    isEn
      ? 'Do not use copyrighted audio/visuals or violate platform policies.'
      : 'Không dùng âm thanh/hình ảnh vi phạm bản quyền hoặc chính sách nền tảng.',
    isEn
      ? 'Do not alter approved product specs or pricing details.'
      : 'Không tự ý sửa thông số kỹ thuật hay giá bán sai thông tin đã duyệt.',
  ];

  return (
    <div className="cdetail-dm-split">
      {/* Left: Side-by-side Dos & Don'ts + Visual Deliverable Preview */}
      <div className="cdetail-dm-main">
        <div className="cdetail-card-modern">
          <div className="cdetail-card-header-modern">
            <div>
              <span className="cdetail-ov-title-row">
                <span className="cdetail-ov-icon" aria-hidden="true"><FileText size={15} /></span>
                <h3 className="cdetail-card-title-modern">
                  {isEn ? 'Brief & Content Guidelines' : 'Brief & Yêu cầu sáng tạo'}
                </h3>
              </span>
              <p className="cdetail-card-sub-modern" style={{ marginTop: 4 }}>
                {isEn
                  ? 'Core messaging guidelines so creators stay aligned with your brand'
                  : 'Định hướng thông điệp cốt lõi để Nhà sáng tạo triển khai đúng tinh thần thương hiệu'}
              </p>
            </div>
            {(c?.brief?.trim() || c?.productService?.trim()) && (
              <button type="button" className="cdetail-gl-copy-btn" onClick={handleCopyBrief}>
                {copied ? <Check size={13} /> : <Copy size={13} />}
                <span>{copied ? (isEn ? 'Copied' : 'Đã sao chép') : (isEn ? 'Copy brief' : 'Sao chép brief')}</span>
              </button>
            )}
          </div>

          {/* 2-Column Dos & Don'ts */}
          <div className="cdetail-gl-rules-grid">
            <div className="cdetail-gl-rule-col is-do">
              <div className="cdetail-gl-rule-col-head">
                <CheckCircle2 size={15} />
                <span>{isEn ? 'Dos (Highlight)' : 'Nên làm (Điểm nhấn)'}</span>
              </div>
              <ul className="cdetail-gl-rule-list is-do">
                {doItems.map((line, i) => (
                  <li key={i}>
                    <span className="cdetail-gl-rule-dot" aria-hidden="true">
                      <Check size={11} strokeWidth={3} />
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="cdetail-gl-rule-col is-dont">
              <div className="cdetail-gl-rule-col-head">
                <ShieldAlert size={15} />
                <span>{isEn ? 'Don’ts (Avoid)' : 'Lưu ý cần tránh'}</span>
              </div>
              <ul className="cdetail-gl-rule-list is-dont">
                {dontItems.map((line, i) => (
                  <li key={i}>
                    <span className="cdetail-gl-rule-dot" aria-hidden="true">!</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Visual Reference Strip: Product Image + Video Deliverable Format */}
          {(c?.imageUrl || deliverables.length > 0) && (
            <div className="cdetail-gl-media-strip">
              {c?.imageUrl && (
                <div className="cdetail-gl-media-product">
                  <CampaignImage
                    src={c.imageUrl}
                    alt={c.productService || c.name || ''}
                    className="cdetail-gl-media-img"
                  />
                  <div className="cdetail-gl-media-copy">
                    <span className="cdetail-gl-media-eyebrow">
                      {isEn ? 'Featured Product Visual' : 'Hình ảnh sản phẩm đối chiếu'}
                    </span>
                    <strong className="cdetail-gl-media-title">
                      {c.name || c.productService}
                    </strong>
                  </div>
                </div>
              )}

              {deliverables.length > 0 && (
                <div className="cdetail-gl-media-delivs">
                  {deliverables.map((item, idx) => (
                    <div key={`${item.platform}-${item.contentType}-${idx}`} className="cdetail-gl-video-pill">
                      <span className="cdetail-ov-deliv-thumb" aria-hidden="true">
                        <Play size={12} fill="currentColor" />
                      </span>
                      <PlatformBrandChip platform={item.platform} showLabel={false} />
                      <span className="cdetail-dm-deliverable-name">{item.contentType}</span>
                      <span className="cdetail-dm-qty-badge im-tabular">× {item.quantity}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: Clean Surface Sidebar (no dull gray) */}
      <aside className="cdetail-dm-sidebar cdetail-gl-sidebar">
        <div className="cdetail-gl-side-group">
          <div className="cdetail-guidelines-side-label">
            <Package size={14} />
            <span>{isEn ? 'Categories & Platforms' : 'Ngành hàng & Nền tảng'}</span>
          </div>
          {niches.length > 0 && (
            <div className="cdetail-ov-niche-row" style={{ paddingLeft: 0 }}>
              {niches.map((niche) => (
                <span key={niche} className="cdetail-ov-niche-pill">
                  {translateNiche(niche, isEn)}
                </span>
              ))}
            </div>
          )}
          {platforms.length > 0 && (
            <div className="cdetail-dm-chip-list">
              {platforms.map((p) => <PlatformBrandChip key={p} platform={p} />)}
            </div>
          )}
        </div>

        <div className="cdetail-gl-side-group">
          <div className="cdetail-guidelines-side-label">
            <Users size={14} />
            <span>{isEn ? 'Audience & Location' : 'Tệp khán giả & Khu vực'}</span>
          </div>
          <div className="cdetail-guidelines-chips">
            {audiences.length > 0 ? (
              audiences.map((aud) => (
                <span key={aud} className="cdetail-guidelines-chip">{aud}</span>
              ))
            ) : (
              <span className="cdetail-guidelines-muted">{isEn ? 'No audience restrictions' : 'Chưa giới hạn khán giả'}</span>
            )}
            {locations.map((loc) => (
              <span key={loc} className="cdetail-guidelines-chip is-slate">{loc}</span>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
};
