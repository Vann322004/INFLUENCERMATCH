import React from 'react';
import { Tag, Dropdown } from 'antd';
import {
  CheckCircleFilled,
  MoreOutlined,
  SaveOutlined,
  UnorderedListOutlined,
  ExportOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { Creator, BrandCampaignItem } from './types';
import CreatorAvatar from './CreatorAvatar';
import CreatorDataAge from './CreatorDataAge';
import { getDisplayBio, formatEligibilityReasons, formatMatchReasonText, formatCreatorNicheLabel } from './discoveryUtils';

interface CreatorCardProps {
  creator: Creator;
  index: number;
  isSelected: boolean;
  matchedCampaign: BrandCampaignItem | null;
  safeCurrentPage: number;
  onToggleSelect: (id: string) => void;
  onOpenCreator: (creator: Creator) => void;
  onOpenShortlist: (creator: Creator, e?: React.MouseEvent) => void;
  onMessage: () => void;
}

const getSocialProfileUrl = (platform: string, username: string): string | null => {
  const clean = username.replace(/^@+/, '').trim();
  if (!clean) return null;
  const p = platform.toLowerCase();
  if (p === 'tiktok') return `https://www.tiktok.com/@${encodeURIComponent(clean)}`;
  if (p === 'instagram') return `https://www.instagram.com/${encodeURIComponent(clean)}/`;
  if (p === 'facebook') return `https://www.facebook.com/${encodeURIComponent(clean)}`;
  return null;
};

export const CreatorCard: React.FC<CreatorCardProps> = ({
  creator,
  index,
  isSelected,
  matchedCampaign,
  safeCurrentPage,
  onToggleSelect,
  onOpenCreator,
  onOpenShortlist,
  onMessage,
}) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en');
  const rawTags = (creator.sourceCategories && creator.sourceCategories.length > 0)
    ? creator.sourceCategories
    : (creator.categories || []);
  const displayTags = [...new Set(
    rawTags
      .flatMap((cat) => cat.split(/[,;]/).map((s) => formatCreatorNicheLabel(s.trim(), isEn)))
      .filter(Boolean)
  )].slice(0, 3);

  return (
    <div className={`cdiscovery-card${isSelected ? ' is-selected' : ''}`}>
      {/* Hàng 1: Checkbox + Avatar + Tên + Badge Phù hợp + Menu ⋮ */}
      <div className="cdiscovery-card-top-row">
        <div className="cdiscovery-card-left-group">
          {!creator.saved && (
            <input
              type="checkbox"
              title={isEn ? 'Select channel' : 'Chọn kênh'}
              checked={isSelected}
              onChange={(e) => {
                e.stopPropagation();
                onToggleSelect(creator.id);
              }}
              className="cdiscovery-checkbox"
            />
          )}
          <div
            className="cdiscovery-card-avatar-wrap"
            onClick={() => onOpenCreator(creator)}
          >
            <CreatorAvatar src={creator.avatar} name={creator.name} size={44} />
          </div>
          <div
            className="cdiscovery-card-author-meta"
            onClick={() => onOpenCreator(creator)}
          >
            <div className="cdiscovery-card-name-title">
              <span>{creator.name}</span>
              {creator.isVerified && (
                <CheckCircleFilled style={{ color: '#8B5CF6', fontSize: 13 }} />
              )}
              {creator.isSimilarFallback && creator.campaignEligibility !== 'OUTSIDE_REQUIREMENTS' && creator.campaignEligibility !== 'INSUFFICIENT_DATA' && (
                <Tag color="orange" title={creator.matchReason} style={{ borderRadius: 999, fontSize: 10, padding: '0 6px', margin: '0 0 0 4px', lineHeight: '18px', fontWeight: 500 }}>
                  {isEn ? 'Close match' : 'Gần phù hợp'}
                </Tag>
              )}
              {(creator.campaignEligibility === 'OUTSIDE_REQUIREMENTS' || creator.campaignEligibility === 'INSUFFICIENT_DATA') && (
                <Tag
                  color={creator.campaignEligibility === 'INSUFFICIENT_DATA' ? 'default' : 'volcano'}
                  title={formatEligibilityReasons(creator.eligibilityReasons) || (isEn ? 'Outside current campaign requirements' : 'Ngoài yêu cầu chiến dịch hiện tại')}
                  style={{ borderRadius: 999, fontSize: 10, padding: '0 6px', margin: '0 0 0 4px', lineHeight: '18px', fontWeight: 600 }}
                >
                  {creator.campaignEligibility === 'INSUFFICIENT_DATA' ? (isEn ? 'Insufficient data' : 'Thiếu dữ liệu') : (isEn ? 'Outside criteria' : 'Ngoài yêu cầu')}
                </Tag>
              )}
            </div>
            <div className="cdiscovery-card-username-text">
              @{creator.username}
            </div>
          </div>
        </div>

        <div className="cdiscovery-card-right-group">
          {matchedCampaign && safeCurrentPage === 1 && index === 0 && creator.matchRate >= 70 && (
            <span style={{
              background: '#FEF9C3',
              color: '#854D0E',
              fontWeight: 500,
              fontSize: 10.5,
              padding: '2px 8px',
              borderRadius: 999,
              border: '1px solid #FDE047',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 2,
              boxShadow: '0 1px 2px rgba(234, 179, 8, 0.15)',
            }}>
              Top 1
            </span>
          )}
          {matchedCampaign && safeCurrentPage === 1 && index === 1 && creator.matchRate >= 70 && (
            <span style={{
              background: '#F1F5F9',
              color: '#475569',
              fontWeight: 500,
              fontSize: 10.5,
              padding: '2px 8px',
              borderRadius: 999,
              border: '1px solid #CBD5E1',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 2,
            }}>
              Top 2
            </span>
          )}
          {matchedCampaign && safeCurrentPage === 1 && index === 2 && creator.matchRate >= 70 && (
            <span style={{
              background: '#FFF7ED',
              color: '#9A3412',
              fontWeight: 500,
              fontSize: 10.5,
              padding: '2px 8px',
              borderRadius: 999,
              border: '1px solid #FDBA74',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 2,
            }}>
              Top 3
            </span>
          )}
          {matchedCampaign && creator.matchRate > 0 && (
            <span className="cdiscovery-match-tag-pill">
              ✦ {creator.matchRate}%
            </span>
          )}
          <span className="cdiscovery-platform-pill">
            {(creator.platforms[0] || 'tiktok').toUpperCase()}
          </span>
          <Dropdown
            menu={{
              items: [
                creator.saved
                  ? {
                      key: 'shortlist',
                      label: isEn ? 'Open in Shortlist' : 'Mở trong Danh sách chọn lọc',
                      icon: <UnorderedListOutlined />,
                    }
                  : {
                      key: 'shortlist',
                      label: isEn ? 'Save to shortlist' : 'Lưu vào danh sách',
                      icon: <SaveOutlined />,
                    },
                ...(getSocialProfileUrl(creator.platforms[0] || 'tiktok', creator.username)
                  ? [{
                      key: 'social',
                      label: `${isEn ? 'Open' : 'Mở kênh'} ${(creator.platforms[0] || 'tiktok').toUpperCase()}`,
                      icon: <ExportOutlined />,
                    }]
                  : []),
              ],
              onClick: ({ key, domEvent }) => {
                domEvent.stopPropagation();
                if (key === 'shortlist') {
                  if (creator.saved) onMessage();
                  else onOpenShortlist(creator);
                } else if (key === 'social') {
                  const url = getSocialProfileUrl(creator.platforms[0] || 'tiktok', creator.username);
                  if (url) window.open(url, '_blank', 'noopener,noreferrer');
                }
              },
            }}
            trigger={['click']}
          >
            <button
              className="cdiscovery-card-dots-btn"
              onClick={(e) => e.stopPropagation()}
            >
              <MoreOutlined />
            </button>
          </Dropdown>
        </div>
      </div>

      {/* Hàng 2: Tags Niche / Category pastel */}
      <div className="cdiscovery-card-tags-row">
        {displayTags.map((tag) => (
          <span key={tag} className="cdiscovery-niche-pill">
            {tag}
          </span>
        ))}
      </div>

      {/* Hàng 3: 3 ô KPI ngữ nghĩa đồng bộ /creators/detail */}
      <div className="cdiscovery-card-kpi-grid">
        <div className="cdiscovery-kpi-tile">
          <span className="cdiscovery-kpi-val">{creator.followers}</span>
          <span className="cdiscovery-kpi-lbl">{isEn ? 'Followers' : 'Người theo dõi'}</span>
        </div>
        <div className="cdiscovery-kpi-tile is-emerald">
          <span className="cdiscovery-kpi-val">{creator.engagementRate}</span>
          <span className="cdiscovery-kpi-lbl">{isEn ? 'Engagement' : 'Tương tác'}</span>
        </div>
        {matchedCampaign && creator.matchRate > 0 ? (
          <div className="cdiscovery-kpi-tile is-violet">
            <span className="cdiscovery-kpi-val">{creator.matchRate}%</span>
            <span className="cdiscovery-kpi-lbl">{isEn ? 'Match' : 'Độ phù hợp'}</span>
          </div>
        ) : (
          <div className="cdiscovery-kpi-tile is-rose">
            <span className="cdiscovery-kpi-val">{creator.avgPrice}</span>
            <span className="cdiscovery-kpi-lbl">{isEn ? 'Quote' : 'Báo giá'}</span>
          </div>
        )}
      </div>

      {/* Hàng 4: Bio ngắn */}
      <div className="cdiscovery-card-bio-text" title={getDisplayBio(creator)}>
        {getDisplayBio(creator)}
      </div>
      <CreatorDataAge creator={creator} />
      {(creator.isSimilarFallback || creator.campaignEligibility === 'OUTSIDE_REQUIREMENTS' || creator.campaignEligibility === 'INSUFFICIENT_DATA') && (() => {
        const reasonText = formatMatchReasonText(
          creator.matchReason,
          creator.eligibilityReasons,
          creator.campaignEligibility,
          {
            creatorFollowers: creator.followers,
            creatorFollowersCount: creator.followersCount,
            creatorPlatform: creator.platforms[0],
            campaign: matchedCampaign,
          },
        );
        return reasonText ? (
          <p style={{ color: '#9A3412', fontSize: 12, margin: '0 0 8px' }}>{reasonText}</p>
        ) : null;
      })()}

      {/* Hàng 5: Nút hành động ở chân thẻ */}
      <div className="cdiscovery-card-actions-row">
        <button
          type="button"
          className="cdiscovery-btn-profile-soft"
          onClick={() => onOpenCreator(creator)}
        >
          {isEn ? 'View profile' : 'Xem hồ sơ'}
        </button>
        {creator.saved ? (
          <Tag color="success" style={{ margin: 0, padding: '6px 12px', borderRadius: 10, fontWeight: 600 }}>
            {isEn ? '✓ Saved' : '✓ Đã lưu'}
          </Tag>
        ) : (
          <button
            type="button"
            className="cdiscovery-btn-shortlist-pill"
            onClick={(e) => onOpenShortlist(creator, e)}
          >
            {isEn ? '+ Shortlist' : '+ Chọn lọc'}
          </button>
        )}
      </div>
    </div>
  );
};

export default CreatorCard;

