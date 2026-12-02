import React from 'react';
import type { CampaignResponse } from '../../../../types/api/campaign.types';
import type { CampaignCreatorRow, CampaignDetailTabKey } from './campaignDetailTypes';
export type { CampaignCreatorRow, CampaignDetailTabKey };

interface CampaignMetricCardsProps {
  campaignBudgetFormatted: string;
  allocatedBudget: number | null;
  progressPercent: number | null;
  rawCampaign: CampaignResponse | null;
  participatingCreators: CampaignCreatorRow[];
  confirmedCreatorCount?: number | null;
  targetCreatorCount?: number | null;
  shortlistCount?: number | null;
  isOverTarget?: boolean;
  setActiveTab: (tab: CampaignDetailTabKey) => void;
}

const formatCompactFollowers = (value?: number | null) => {
  if (value == null || !Number.isFinite(value)) return null;
  if (value >= 1_000_000) return `${Number((value / 1_000_000).toFixed(1))}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`;
  return value.toLocaleString('vi-VN');
};

export const CampaignMetricCards: React.FC<CampaignMetricCardsProps> = ({
  campaignBudgetFormatted,
  allocatedBudget,
  progressPercent,
  rawCampaign,
  confirmedCreatorCount = 0,
  targetCreatorCount = 1,
  shortlistCount = 0,
  isOverTarget = false,
  setActiveTab,
}) => {
  const minF = formatCompactFollowers(rawCampaign?.followerMin);
  const maxF = formatCompactFollowers(rawCampaign?.followerMax);
  const followerRange = minF && maxF
    ? `${minF} – ${maxF}`
    : minF
      ? `Từ ${minF}`
      : maxF
        ? `Đến ${maxF}`
        : 'Không giới hạn';
  const followerTitle = [
    rawCampaign?.followerMin != null ? `Tối thiểu: ${rawCampaign.followerMin.toLocaleString('vi-VN')}` : null,
    rawCampaign?.followerMax != null ? `Tối đa: ${rawCampaign.followerMax.toLocaleString('vi-VN')}` : null,
  ].filter(Boolean).join(' · ') || undefined;

  const confirmed = confirmedCreatorCount ?? 0;
  const target = targetCreatorCount ?? 1;
  const remainingCount = Math.max(0, target - confirmed);
  const isTargetMet = confirmedCreatorCount != null && remainingCount === 0 && !isOverTarget;

  return (
    <div className="cdetail-metrics-grid">
      {/* 1. Ngân sách */}
      <button
        type="button"
        className="cdetail-metric-card is-clickable"
        onClick={() => setActiveTab('budget')}
      >
        <div className="cdetail-metric-top">
          <span className="cdetail-metric-title">Ngân sách dự kiến</span>
          {progressPercent != null && (
            <span className="cdetail-metric-progress-label">Đã dùng {progressPercent}%</span>
          )}
        </div>
        <div className="cdetail-metric-value is-rose">{campaignBudgetFormatted}</div>
        <div className="cdetail-metric-progress-bar">
          <div className="cdetail-metric-progress-fill" style={{ width: `${Math.min(100, progressPercent ?? 0)}%` }} />
        </div>
        <div className="cdetail-metric-footer">
          <span>Đã cam kết: {allocatedBudget != null ? `${allocatedBudget.toLocaleString('vi-VN')} ₫` : '0 ₫'}</span>
        </div>
      </button>

      {/* 2. Quy mô kênh */}
      <div className="cdetail-metric-card" title={followerTitle}>
        <div className="cdetail-metric-top">
          <span className="cdetail-metric-title">Quy mô người theo dõi</span>
        </div>
        <div className="cdetail-metric-value">{followerRange}</div>
        <div className="cdetail-metric-footer">
          <span>{rawCampaign?.platforms?.length ? `Nền tảng: ${rawCampaign.platforms.join(', ')}` : 'Mọi nền tảng'}</span>
        </div>
      </div>

      {/* 3. Kênh đã lưu */}
      <div className="cdetail-metric-card">
        <div className="cdetail-metric-top">
          <span className="cdetail-metric-title">Danh sách đã lưu</span>
        </div>
        <div className="cdetail-metric-value is-violet">
          {shortlistCount == null ? '—' : `${shortlistCount} kênh`}
        </div>
        <div className="cdetail-metric-footer">
          <span>
            {rawCampaign?.creatorMode === 'MULTI'
              ? 'Nhiều nhà sáng tạo'
              : rawCampaign?.creatorMode === 'SINGLE'
                ? 'Một nhà sáng tạo'
                : 'Chưa chọn mô hình'}
          </span>
        </div>
      </div>

      {/* 4. Tiến độ tuyển chọn */}
      <button
        type="button"
        className={`cdetail-metric-card is-clickable ${isTargetMet ? 'is-success-highlight' : isOverTarget ? 'is-warning-highlight' : ''}`}
        onClick={() => setActiveTab('creators')}
      >
        <div className="cdetail-metric-top">
          <span className="cdetail-metric-title">Đã chốt hợp tác</span>
        </div>
        <div className={`cdetail-metric-value ${isTargetMet ? 'is-emerald' : ''}`}>
          {confirmedCreatorCount ?? '—'} / {targetCreatorCount ?? '—'} kênh
        </div>
        <div className="cdetail-metric-footer">
          {isOverTarget ? (
            <span style={{ color: '#D97706', fontWeight: 600 }}>Vượt chỉ tiêu ({confirmed} &gt; {target})</span>
          ) : confirmedCreatorCount == null ? (
            <span>Chưa có dữ liệu chốt</span>
          ) : remainingCount === 0 ? (
            <span style={{ color: '#059669', fontWeight: 600 }}>Đã đủ số lượng mục tiêu</span>
          ) : (
            <span>Cần thêm {remainingCount} nhà sáng tạo</span>
          )}
        </div>
      </button>
    </div>
  );
};
