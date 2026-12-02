import { Button } from 'antd';
import type { MenuProps } from 'antd';
import type { CampaignResponse } from '../../../../types/api/campaign.types';
import type { CampaignStatusType, CampaignCreatorRow } from './campaignDetailTypes';
import { translateObjective } from './campaignDetailUtils';

interface Props {
  rawCampaign: CampaignResponse | null;
  currentStatus: CampaignStatusType;
  participatingCreators: CampaignCreatorRow[];
  handleNavigateToEdit: () => void;
  moreMenuItems: MenuProps['items'];
  onViewRequirements: () => void;
}

export const CampaignOverviewTab = ({ rawCampaign: c, handleNavigateToEdit, onViewRequirements }: Props) => (
  <div className="cdetail-dm-split">
    {/* Cột trái: Nội dung chính */}
    <div className="cdetail-dm-main">
      <div className="cdetail-dm-heading">
        <div>
          <h2>Sản phẩm &amp; yêu cầu chiến dịch</h2>
          <p>Thông tin sản phẩm, ngành hàng và yêu cầu hợp tác dành cho Nhà sáng tạo.</p>
        </div>
        {c?.status === 'DRAFT' && (
          <Button onClick={handleNavigateToEdit}>Chỉnh sửa</Button>
        )}
      </div>

      <div className="cdetail-dm-product-strip">
        <span className="cdetail-dm-strip-label">Sản phẩm / Dịch vụ</span>
        <strong className="cdetail-dm-product-title">{c?.productService || 'Chưa thiết lập'}</strong>
        {!!c?.niches?.length && (
          <div className="cdetail-dm-tags">
            {c.niches.map(n => <span key={n}>{n}</span>)}
          </div>
        )}
      </div>

      <div className="cdetail-dm-section">
        <div className="cdetail-dm-section-head">
          <h3>Yêu cầu hợp tác</h3>
          {c?.brief && (
            <button type="button" className="cdetail-dm-link-btn" onClick={onViewRequirements}>
              Xem đầy đủ yêu cầu →
            </button>
          )}
        </div>
        <div className="cdetail-dm-brief-box">
          <p className="cdetail-dm-brief-text">
            {c?.brief || 'Chưa có yêu cầu hợp tác'}
          </p>
        </div>
      </div>

      <div className="cdetail-dm-section">
        <div className="cdetail-dm-section-head">
          <h3>Ấn phẩm bàn giao</h3>
          <span>{c?.deliverables?.length ? `${c.deliverables.length} hạng mục` : '0 hạng mục'}</span>
        </div>
        {c?.deliverables?.length ? (
          <div className="cdetail-dm-deliverable-grid">
            {c.deliverables.map((d, index) => (
              <div className="cdetail-dm-deliverable-item" key={index}>
                <div className="cdetail-dm-deliverable-left">
                  <span className="cdetail-dm-platform-chip">{d.platform}</span>
                  <span className="cdetail-dm-deliverable-name">{d.contentType}</span>
                </div>
                <span className="cdetail-dm-qty-badge">×{d.quantity}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="cdetail-dm-empty-note">Chưa thiết lập ấn phẩm bàn giao</p>
        )}
      </div>
    </div>

    {/* Cột phải: Sidebar tóm tắt chiến dịch */}
    <aside className="cdetail-dm-sidebar" aria-label="Thông tin chiến dịch">
      <div className="cdetail-dm-sidebar-head">
        <h3>Thông tin chiến dịch</h3>
        <p>Các thông số mục tiêu và phạm vi triển khai.</p>
      </div>

      <div className="cdetail-dm-summary-card">
        <div className="cdetail-dm-summary-row">
          <span>Mục tiêu</span>
          <span className="cdetail-dm-obj-pill">{translateObjective(c?.objective) || 'Chưa thiết lập'}</span>
        </div>
        <div className="cdetail-dm-summary-row">
          <span>Nền tảng</span>
          {c?.platforms?.length ? (
            <div className="cdetail-dm-chip-list">
              {c.platforms.map(p => <span key={p} className="cdetail-dm-platform-chip">{p}</span>)}
            </div>
          ) : <strong>Chưa thiết lập</strong>}
        </div>
        <div className="cdetail-dm-summary-row is-stacked">
          <span>Khán giả mục tiêu</span>
          {c?.targetAudiences?.length ? (
            <div className="cdetail-dm-audience-chips">
              {c.targetAudiences.map(a => <span key={a}>{a}</span>)}
            </div>
          ) : <strong>Chưa thiết lập</strong>}
        </div>
        <div className="cdetail-dm-summary-row">
          <span>Khu vực</span>
          <strong>{c?.locations?.length ? c.locations.join(', ') : 'Chưa thiết lập'}</strong>
        </div>
        <div className="cdetail-dm-summary-row">
          <span>Nhà sáng tạo mục tiêu</span>
          <strong>{c?.targetCreatorCount != null ? `${c.targetCreatorCount} kênh` : 'Chưa thiết lập'}</strong>
        </div>
        <div className="cdetail-dm-summary-row">
          <span>Mô hình</span>
          <strong>{c?.creatorMode === 'MULTI' ? 'Nhiều nhà sáng tạo' : c?.creatorMode === 'SINGLE' ? 'Một nhà sáng tạo' : 'Chưa thiết lập'}</strong>
        </div>
      </div>

      <p className="cdetail-dm-sidebar-note">
        Các thông số này là căn cứ để hệ thống đối soát và đánh giá mức độ phù hợp của Nhà sáng tạo.
      </p>

      {c?.brief && (
        <div className="cdetail-dm-sidebar-action">
          <Button block onClick={onViewRequirements}>Xem chi tiết yêu cầu nội dung</Button>
        </div>
      )}
    </aside>
  </div>
);
