import React from 'react';
import { Drawer, Button, Tag } from 'antd';
import { SyncOutlined } from '@ant-design/icons';
import type { Creator, BrandCampaignItem } from './types';
import CreatorAvatar from './CreatorAvatar';
import CreatorDataAge from './CreatorDataAge';
import { formatEligibilityReasons } from './discoveryUtils';

interface CreatorDetailDrawerProps {
  visible: boolean;
  creator: Creator | null;
  matchedCampaign: BrandCampaignItem | null;
  isRefreshing?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (creator: Creator) => void;
  onClose: () => void;
  onRefreshStats?: () => void;
  onOpenShortlist: (creator: Creator) => void;
  showMatch?: boolean;
  actionLabel?: string;
  actionDisabled?: boolean;
}

export const CreatorDetailDrawer: React.FC<CreatorDetailDrawerProps> = ({
  visible, creator, matchedCampaign, isRefreshing = false, isSelected = false, onToggleSelect, onClose, onRefreshStats,
  onOpenShortlist, showMatch = true, actionLabel, actionDisabled,
}) => {
  const hasMatch = showMatch && matchedCampaign && creator && Number.isFinite(creator.matchRate)
    && creator.matchRate > 0;
  const bio = creator?.bio?.trim();
  const hasBio = !!bio;
  const categories = [...new Set(creator?.categories.filter(Boolean) ?? [])];
  const platformNames: Record<string, string> = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', facebook: 'Facebook', x: 'X' };

  return (
    <Drawer rootClassName="cdiscovery-drawer creator-profile-drawer" title="Hồ sơ nhà sáng tạo"
      placement="right" size="min(560px, 100vw)" onClose={onClose} open={visible}
      extra={onRefreshStats && <Button type="text" size="small" icon={<SyncOutlined />} loading={isRefreshing} onClick={onRefreshStats}>Cập nhật dữ liệu · 1 lượt</Button>}
      footer={creator && <div className="creator-profile-footer">
        <Button onClick={onClose}>Đóng</Button>
        {onToggleSelect && !creator.saved && (
          <Button
            type={isSelected ? 'default' : 'dashed'}
            onClick={() => onToggleSelect(creator)}
          >
            {isSelected ? '✓ Đã chọn vào lô' : '+ Chọn vào lô'}
          </Button>
        )}
        <Button type="primary"
          disabled={actionDisabled ?? (!actionLabel && creator.saved === true)}
          onClick={() => onOpenShortlist(creator)}>{actionLabel || (creator.saved ? 'Đã trong danh sách chọn' : 'Lưu vào danh sách')}</Button>
      </div>}
    >
      {creator && <div className="creator-profile-content">
        <header className="creator-profile-identity">
          <CreatorAvatar src={creator.avatar} name={creator.name} size={60} />
          <div><h2>{creator.name || 'Kênh chưa có tên'}</h2><p>{creator.username ? '@' + creator.username.replace(/^@+/, '') : 'Chưa có tên tài khoản'}</p>
            <div className="creator-profile-tags">{creator.platforms.map(platform => <Tag key={platform}>{platformNames[platform] || platform}</Tag>)}{creator.isVerified && <Tag>Đã xác minh</Tag>}</div>
          </div>
        </header>

        <section className="creator-profile-section"><h3>Thông tin kênh</h3>
          <CreatorDataAge creator={creator} />
          <dl className="creator-profile-metrics">
            <div><dt>Người theo dõi</dt><dd>{creator.followers || 'Chưa có dữ liệu'}</dd></div>
            <div><dt>Tỷ lệ tương tác</dt><dd>{creator.engagementRate || 'Chưa có dữ liệu'}</dd></div>
          </dl>
          <div className="creator-profile-fee"><span>Báo giá tham khảo</span><strong>{creator.avgPrice && creator.avgPrice !== '0 ₫' ? creator.avgPrice : 'Chưa có báo giá'}</strong>{creator.priceSource && <small>{creator.priceSource}</small>}</div>
        </section>

        <section className="creator-profile-section"><h3>Tiểu sử kênh</h3><p style={{ whiteSpace: 'pre-wrap' }}>{hasBio ? bio : 'Chưa có tiểu sử'}</p></section>
        <section className="creator-profile-section"><h3>Lĩnh vực nội dung</h3>{categories.length ? <div className="creator-profile-categories">{categories.map(category => <Tag key={category}>{category}</Tag>)}</div> : <p>Chưa có thông tin lĩnh vực.</p>}</section>
        <section className="creator-profile-section"><h3>Địa điểm</h3><p>{creator.location || 'Chưa có thông tin địa điểm.'}</p></section>
        {creator.isSimilarFallback && creator.matchReason && <section className="creator-profile-section"><h3>Gần phù hợp</h3><p>{creator.matchReason}</p></section>}
        {(creator.campaignEligibility === 'OUTSIDE_REQUIREMENTS' || creator.campaignEligibility === 'INSUFFICIENT_DATA') && (
          <section className="creator-profile-section">
            <h3>Trạng thái đáp ứng chiến dịch</h3>
            <Tag color={creator.campaignEligibility === 'INSUFFICIENT_DATA' ? 'default' : 'volcano'} style={{ marginBottom: 6 }}>
              {creator.campaignEligibility === 'INSUFFICIENT_DATA' ? 'Chưa đủ dữ liệu xác định' : 'Ngoài yêu cầu chiến dịch'}
            </Tag>
            {creator.eligibilityReasons && creator.eligibilityReasons.length > 0 && (
              <p>{formatEligibilityReasons(creator.eligibilityReasons)}</p>
            )}
          </section>
        )}

        {hasMatch && <section className="creator-profile-section creator-profile-match"><h3>Đánh giá với chiến dịch</h3><p className="creator-profile-campaign">{matchedCampaign.name}</p><div><span>Điểm phù hợp</span><strong>{creator.matchRate.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} / 100</strong></div>{creator.matchReason && <p>{creator.matchReason}</p>}</section>}
      </div>}
    </Drawer>
  );
};

export default CreatorDetailDrawer;
