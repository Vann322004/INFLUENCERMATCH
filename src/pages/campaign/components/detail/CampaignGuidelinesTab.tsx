import { CheckCircle2, FileText, Package, ShieldAlert, Users } from 'lucide-react';
import type { CampaignResponse } from '../../../../types/api/campaign.types';

interface Props {
  rawCampaign: CampaignResponse | null;
}

export const CampaignGuidelinesTab = ({ rawCampaign: c }: Props) => {
  const deliverables = c?.deliverables ?? [];
  const niches = c?.niches ?? [];
  const platforms = c?.platforms ?? [];
  const audiences = c?.targetAudiences ?? [];
  const locations = c?.locations ?? [];

  return (
    <div className="cdetail-dm-split">
      {/* Left: Brief & Key Points */}
      <div className="cdetail-dm-main">
        <div className="cdetail-card-modern">
          <div className="cdetail-card-header-modern">
            <div>
              <h3 className="cdetail-card-title-modern">
                <FileText size={16} style={{ verticalAlign: '-2px', marginRight: 6, color: '#6D28D9' }} />
                Brief &amp; Yêu cầu sáng tạo nội dung
              </h3>
              <p className="cdetail-card-sub-modern">
                Định hướng thông điệp cốt lõi để nhà sáng tạo triển khai đúng tinh thần thương hiệu
              </p>
            </div>
          </div>

          <div className="cdetail-dm-brief-box">
            {c?.brief?.trim() ? (
              <p className="cdetail-guidelines-brief-text">{c.brief}</p>
            ) : (
              <p className="cdetail-guidelines-empty">
                Chưa có mô tả chi tiết cho chiến dịch này. Bạn có thể cập nhật phần Brief trong mục Chỉnh sửa chiến dịch.
              </p>
            )}
          </div>

          <div className="cdetail-guidelines-dos-grid">
            <div className="cdetail-guidelines-box is-do">
              <div className="cdetail-guidelines-box-title">
                <CheckCircle2 size={15} />
                <span>Điểm cần nhấn mạnh (Nên làm)</span>
              </div>
              <ul className="cdetail-guidelines-list">
                <li>Truyền tải đúng tên sản phẩm{c?.productService ? ` (${c.productService})` : ''} và lợi ích nổi bật.</li>
                <li>Gắn hashtag chiến dịch và liên kết theo hướng dẫn trong hợp tác.</li>
                <li>Gửi bản nháp video/hình ảnh duyệt trước khi đăng tải công khai.</li>
              </ul>
            </div>

            <div className="cdetail-guidelines-box is-dont">
              <div className="cdetail-guidelines-box-title">
                <ShieldAlert size={15} />
                <span>Lưu ý cần tránh</span>
              </div>
              <ul className="cdetail-guidelines-list">
                <li>Không đề cập hoặc so sánh trực tiếp với thương hiệu đối thủ.</li>
                <li>Không sử dụng âm thanh, hình ảnh vi phạm bản quyền hoặc chính sách nền tảng.</li>
                <li>Không tự ý chỉnh sửa thông số kỹ thuật hay giá bán sai lệch thông tin đã duyệt.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Product Summary, Audience & Deliverables */}
      <aside className="cdetail-dm-sidebar">
        <div className="cdetail-dm-summary-card">
          <div className="cdetail-guidelines-side-section">
            <div className="cdetail-guidelines-side-label">
              <Package size={14} />
              <span>Sản phẩm &amp; Ngành hàng</span>
            </div>
            <div className="cdetail-dm-product-strip">
              <div className="cdetail-guidelines-product-name">
                {c?.productService || 'Chưa cập nhật sản phẩm / dịch vụ'}
              </div>
              {niches.length > 0 && (
                <div className="cdetail-guidelines-chips">
                  {niches.map((niche) => (
                    <span key={niche} className="cdetail-guidelines-chip is-violet">
                      {niche}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="cdetail-guidelines-side-section">
            <div className="cdetail-guidelines-side-label">
              <Users size={14} />
              <span>Tệp khán giả &amp; Khu vực</span>
            </div>
            <div className="cdetail-guidelines-chips">
              {audiences.length > 0 ? (
                audiences.map((aud) => (
                  <span key={aud} className="cdetail-guidelines-chip">
                    {aud}
                  </span>
                ))
              ) : (
                <span className="cdetail-guidelines-muted">Chưa giới hạn đối tượng khán giả</span>
              )}
              {locations.map((loc) => (
                <span key={loc} className="cdetail-guidelines-chip is-slate">
                  {loc}
                </span>
              ))}
            </div>
            {platforms.length > 0 && (
              <div className="cdetail-guidelines-platforms">
                Nền tảng ưu tiên: <strong>{platforms.join(', ')}</strong>
              </div>
            )}
          </div>

          <div className="cdetail-guidelines-side-section">
            <div className="cdetail-guidelines-side-label">
              <span>Ấn phẩm cần bàn giao ({deliverables.length})</span>
            </div>
            {deliverables.length > 0 ? (
              <div className="cdetail-dm-deliverable-grid">
                {deliverables.map((item, idx) => (
                  <div key={`${item.platform}-${item.contentType}-${idx}`} className="cdetail-dm-deliverable-item">
                    <span className="cdetail-dm-deliverable-platform">{item.platform}</span>
                    <span className="cdetail-dm-deliverable-type">{item.contentType}</span>
                    <span className="cdetail-dm-deliverable-qty">×{item.quantity}</span>
                  </div>
                ))}
              </div>
            ) : (
              <span className="cdetail-guidelines-muted">Chưa cấu hình ấn phẩm bàn giao</span>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
