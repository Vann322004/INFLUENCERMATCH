import React from 'react';
import { useTranslation } from 'react-i18next';
import { Card, Row, Col, Space, Button, Tag } from 'antd';
import { CheckCircleFilled } from '@ant-design/icons';
import type { Creator, BrandCampaignItem } from './types';
import CreatorAvatar from './CreatorAvatar';
import CreatorDataAge from './CreatorDataAge';
import { formatEligibilityReasons, formatMatchReasonText } from './discoveryUtils';

interface CreatorListItemProps {
  creator: Creator;
  index: number;
  isSelected: boolean;
  matchedCampaign: BrandCampaignItem | null;
  onToggleSelect: (id: string) => void;
  onOpenCreator: (creator: Creator) => void;
  onOpenShortlist: (creator: Creator, e?: React.MouseEvent) => void;
}

export const CreatorListItem: React.FC<CreatorListItemProps> = ({
  creator,
  isSelected,
  matchedCampaign,
  onToggleSelect,
  onOpenCreator,
  onOpenShortlist,
}) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en') ?? false;
  return (
    <Card
      bordered={false}
      className={`cdiscovery-card${isSelected ? ' is-selected' : ''}`}
      styles={{ body: { padding: '16px 20px' } }}
    >
      <Row align="middle" gutter={[16, 16]}>
        <Col xs={24} sm={10} md={9}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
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
              style={{ display: 'flex', gap: 12, alignItems: 'center', cursor: 'pointer' }}
              onClick={() => onOpenCreator(creator)}
            >
              <CreatorAvatar src={creator.avatar} name={creator.name} size={46} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontWeight: 500, fontSize: 14.5, color: '#0F172A' }}>
                    {creator.name}
                  </span>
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
                    return reasonText ? <span style={{ color: '#9A3412', fontSize: 12 }}>{reasonText}</span> : null;
                  })()}
                  {matchedCampaign && creator.matchRate > 0 ? (
                    <span className="cdiscovery-match-tag-pill">
                      ✦ {creator.matchRate}% {isEn ? 'Match' : 'Phù hợp'}
                    </span>
                  ) : (
                    <Tag
                      color="default"
                      style={{
                        borderRadius: 12,
                        margin: 0,
                        fontWeight: 500,
                        fontSize: 11,
                        border: '1px solid #E2E8F0',
                        background: '#F8FAFC',
                        color: '#64748B',
                        textTransform: 'uppercase',
                      }}
                    >
                      {creator.platforms[0] || 'TikTok'}
                    </Tag>
                  )}
                </div>
                <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                  @{creator.username}
                </div>
                <CreatorDataAge creator={creator} />
              </div>
            </div>
          </div>
        </Col>

        <Col xs={24} sm={7} md={7}>
          <div style={{ display: 'flex', gap: 20 }}>
            <div>
              <div style={{ fontWeight: 500, fontSize: 14, color: '#0F172A' }}>
                {creator.followers}
              </div>
              <div style={{ fontSize: 11, color: '#94A3B8' }}>{isEn ? 'Followers' : 'Người theo dõi'}</div>
            </div>
            <div>
              <div style={{ fontWeight: 500, fontSize: 14, color: '#0F172A' }}>
                {creator.engagementRate}
              </div>
              <div style={{ fontSize: 11, color: '#94A3B8' }}>{isEn ? 'Engagement' : 'Tương tác'}</div>
            </div>
            <div>
              <div style={{ fontWeight: 500, fontSize: 14, color: '#0F172A' }}>
                {creator.avgPrice}
              </div>
              <div style={{ fontSize: 11, color: '#94A3B8' }}>{isEn ? 'Ref. price' : 'Báo giá tham khảo'}</div>
            </div>
          </div>
        </Col>

        <Col xs={24} sm={7} md={8} style={{ textAlign: 'right' }}>
          <Space size="small">
            <Button
              className="cdiscovery-btn-profile-card"
              onClick={() => onOpenCreator(creator)}
            >
              {isEn ? 'View profile' : 'Xem hồ sơ'}
            </Button>
            {creator.saved ? (
              <Tag color="success" style={{ margin: 0, padding: '5px 12px', borderRadius: 8, fontWeight: 600 }}>
                {isEn ? '✓ Saved' : '✓ Đã lưu'}
              </Tag>
            ) : (
              <Button
                type="primary"
                className="cdiscovery-btn-shortlist-card"
                onClick={(e) => onOpenShortlist(creator, e)}
              >
                {isEn ? '+ Save to shortlist' : '+ Lưu vào danh sách'}
              </Button>
            )}
          </Space>
        </Col>
      </Row>
    </Card>
  );
};

export default CreatorListItem;

