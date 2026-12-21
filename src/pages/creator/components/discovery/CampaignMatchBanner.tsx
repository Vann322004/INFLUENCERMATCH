import React from 'react';
import { useTranslation } from 'react-i18next';
import { Select, Tag } from 'antd';
import { CompassOutlined } from '@ant-design/icons';
import { DOWNWARD_SELECT_PLACEMENTS } from '../../../../utils/selectPlacements';
import CampaignImage from '../../../../components/common/CampaignImage';
import type { BrandCampaignItem } from './types';

const platformLabels: Record<string, string> = {
  tiktok: 'TikTok',
  instagram: 'Instagram',
  facebook: 'Facebook',
};

interface CampaignMatchBannerProps {
  matchedCampaign: BrandCampaignItem | null;
  campaignsList: BrandCampaignItem[];
  selectedCampaignId: string | null;
  onSelectCampaign: (campaignId: string) => void;
  savedCount?: number;
}

export const CampaignMatchBanner: React.FC<CampaignMatchBannerProps> = ({
  matchedCampaign,
  campaignsList,
  selectedCampaignId,
  onSelectCampaign,
  savedCount,
}) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en') ?? false;
  if (matchedCampaign) {
    const targetCount = matchedCampaign.targetCreatorCount;
    const hasSavedCount = typeof savedCount === 'number';
    const isTargetMet =
      hasSavedCount && typeof targetCount === 'number' && targetCount > 0 && savedCount >= targetCount;
    const savedPillLabel = hasSavedCount
      ? typeof targetCount === 'number' && targetCount > 0
        ? (isEn ? `Saved ${savedCount}/${targetCount} channels` : `Đã lưu ${savedCount}/${targetCount} kênh`)
        : (isEn ? `Saved ${savedCount} channels` : `Đã lưu ${savedCount} kênh`)
      : typeof targetCount === 'number' && targetCount > 0
        ? (isEn ? `Target: ${targetCount} channels` : `Mục tiêu: ${targetCount} kênh`)
        : null;

    return (
      <section className="cdiscovery-campaign-summary">
        <div className="cdiscovery-campaign-summary-main">
          <div className="cdiscovery-campaign-thumb-wrap">
            <CampaignImage src={matchedCampaign.imageUrl} className="cdiscovery-campaign-thumb" />
          </div>
          <div className="cdiscovery-campaign-summary-copy">
            <div className="cdiscovery-campaign-eyebrow-row">
              <span className="cdiscovery-campaign-eyebrow">{isEn ? 'DISCOVERING FOR CAMPAIGN' : 'CHIẾN DỊCH ĐANG KHÁM PHÁ'}</span>
              {(matchedCampaign.channels ?? []).map((ch) => (
                <Tag key={ch} className="cdiscovery-campaign-chip">{platformLabels[ch] || (isEn ? 'Other' : 'Khác')}</Tag>
              ))}
            </div>
            <h2>{matchedCampaign.name}</h2>
            <p className="cdiscovery-campaign-meta-line">
              {matchedCampaign.budget && (
                <span>{isEn ? 'Budget:' : 'Ngân sách:'} <strong>{matchedCampaign.budget}</strong></span>
              )}
              {matchedCampaign.budget && savedPillLabel && <span aria-hidden="true"> · </span>}
              {savedPillLabel && (
                <span className={isTargetMet ? 'cdiscovery-campaign-saved-ok' : undefined}>
                  {savedPillLabel}
                </span>
              )}
            </p>
          </div>
        </div>
        {campaignsList.length > 1 && (
          <div className="cdiscovery-campaign-switcher">
            <span>{isEn ? 'Switch campaign' : 'Đổi chiến dịch'}</span>
            <Select
              value={selectedCampaignId || undefined}
              onChange={onSelectCampaign}
              placement="bottomLeft"
              builtinPlacements={DOWNWARD_SELECT_PLACEMENTS}
              style={{ width: 230 }}
              options={campaignsList.map((c) => ({ value: c.id, label: c.name }))}
            />
          </div>
        )}
      </section>
    );
  }

  if (selectedCampaignId) return null;

  return (
    <div
      style={{
        background: '#F8FAFC',
        border: '1px solid #E2E8F0',
        borderRadius: 14,
        padding: '12px 18px',
        marginBottom: 16,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <CompassOutlined style={{ fontSize: 18, color: '#7C3AED' }} />
        <div style={{ fontSize: 13, color: '#475569' }}>
          {isEn ? 'Select a campaign to discover and save matching channels.' : 'Chọn chiến dịch để khám phá và lưu các kênh phù hợp với yêu cầu.'}
        </div>
      </div>
      {campaignsList.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 12.5, color: '#64748B', fontWeight: 500 }}>{isEn ? 'Target campaign:' : 'Chiến dịch mục tiêu:'}</span>
          <Select
            placeholder={isEn ? 'Select campaign...' : 'Chọn chiến dịch...'}
            placement="bottomLeft"
            builtinPlacements={DOWNWARD_SELECT_PLACEMENTS}
            style={{ width: 230 }}
            value={selectedCampaignId || undefined}
            onChange={onSelectCampaign}
            options={campaignsList.map((c) => ({ value: c.id, label: c.name }))}
          />
        </div>
      )}
    </div>
  );
};

export default CampaignMatchBanner;
