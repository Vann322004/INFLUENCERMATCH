import React from 'react';
import { ArrowUpRight, Bookmark, CheckCircle2, Users, Wallet } from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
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

const PLATFORM_NAMES: Record<string, string> = {
  TIKTOK: 'TikTok',
  INSTAGRAM: 'Instagram',
  FACEBOOK: 'Facebook',
  YOUTUBE: 'YouTube',
  THREADS: 'Threads',
  TWITTER: 'X',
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
  const { i18n } = useTranslation();
  const isEn = i18n.language === 'en';
  const minF = formatCompactFollowers(rawCampaign?.followerMin);
  const maxF = formatCompactFollowers(rawCampaign?.followerMax);
  const followerRange = minF && maxF
    ? `${minF} – ${maxF}`
    : minF
      ? (isEn ? `From ${minF}` : `Từ ${minF}`)
      : maxF
        ? (isEn ? `Up to ${maxF}` : `Đến ${maxF}`)
        : (isEn ? 'Unlimited' : 'Không giới hạn');
  const followerTitle = [
    rawCampaign?.followerMin != null ? `${isEn ? 'Min' : 'Tối thiểu'}: ${rawCampaign.followerMin.toLocaleString('vi-VN')}` : null,
    rawCampaign?.followerMax != null ? `${isEn ? 'Max' : 'Tối đa'}: ${rawCampaign.followerMax.toLocaleString('vi-VN')}` : null,
  ].filter(Boolean).join(' · ') || undefined;

  const totalBudgetNum = rawCampaign?.totalBudget ?? rawCampaign?.budgetMax ?? rawCampaign?.budgetMin ?? 0;
  const allocatedNum = allocatedBudget ?? 0;
  const remainingBudgetNum = Math.max(0, totalBudgetNum - allocatedNum);
  const budgetPct = Math.min(100, Math.max(0, progressPercent ?? 0));

  const ringR = 23;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - budgetPct / 100);

  const confirmed = confirmedCreatorCount ?? 0;
  const target = targetCreatorCount ?? 1;
  const remainingCount = Math.max(0, target - confirmed);
  const isTargetMet = confirmedCreatorCount != null && remainingCount === 0 && !isOverTarget;

  const shortlistNum = shortlistCount ?? 0;
  const funnelMax = Math.max(1, shortlistNum, target, confirmed);
  const shortlistBarPct = shortlistCount == null ? 0 : Math.max(8, Math.round((shortlistNum / funnelMax) * 100));
  const targetBarPct = Math.max(8, Math.round((target / funnelMax) * 100));
  const confirmedBarPct = confirmedCreatorCount == null || confirmed === 0 ? 0 : Math.max(8, Math.round((confirmed / funnelMax) * 100));

  const platformText = rawCampaign?.platforms?.length
    ? rawCampaign.platforms.map((p) => PLATFORM_NAMES[String(p).toUpperCase()] || p).join(', ')
    : (isEn ? 'All platforms' : 'Mọi nền tảng');

  return (
    <div className="cdetail-macro-deck">
      {/* Module 1: Macro Budget & Allocation Telemetry */}
      <button
        type="button"
        className="cdetail-macro-card is-budget"
        onClick={() => setActiveTab('budget')}
      >
        <div className="cdetail-macro-head">
          <span className="cdetail-metric-label-row">
            <span className="cdetail-metric-icon" aria-hidden="true"><Wallet size={14} /></span>
            <span className="cdetail-metric-title">{isEn ? 'Campaign budget' : 'Ngân sách chiến dịch'}</span>
          </span>
          <span className="cdetail-macro-link">
            {isEn ? 'Details' : 'Xem chi tiết'} <ArrowUpRight size={13} aria-hidden="true" />
          </span>
        </div>

        <div className="cdetail-budget-hero-row">
          <div className="cdetail-donut-wrap">
            <svg width="58" height="58" viewBox="0 0 58 58" aria-hidden="true">
              <circle cx="29" cy="29" r={ringR} fill="none" stroke="var(--im-border)" strokeWidth="5" />
              <motion.circle
                cx="29"
                cy="29"
                r={ringR}
                fill="none"
                stroke="var(--im-accent-action)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={ringCirc}
                initial={{ strokeDashoffset: ringCirc }}
                animate={{ strokeDashoffset: ringOffset }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                transform="rotate(-90 29 29)"
              />
            </svg>
            <span className="cdetail-donut-pct im-tabular">{budgetPct}%</span>
          </div>

          <div className="cdetail-budget-main">
            <div className="cdetail-macro-big im-tabular">{campaignBudgetFormatted}</div>
            <span className="cdetail-allocation-label">{budgetPct}% {isEn ? 'allocated' : 'đã phân bổ'}</span>
            <div className="cdetail-budget-stack-track" aria-hidden="true">
              <motion.div
                className="cdetail-budget-stack-fill"
                initial={{ width: 0 }}
                animate={{ width: `${budgetPct}%` }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
            <div className="cdetail-budget-breakdown im-tabular">
              <span>
                <i className="is-committed" /> {isEn ? 'Committed:' : 'Đã chốt:'} <strong>{allocatedBudget != null ? `${allocatedNum.toLocaleString('vi-VN')} ₫` : '—'}</strong>
              </span>
              <span>
                <i className="is-remaining" /> {isEn ? 'Remaining:' : 'Còn lại:'} <strong>{totalBudgetNum > 0 ? `${remainingBudgetNum.toLocaleString('vi-VN')} ₫` : '—'}</strong>
              </span>
            </div>
          </div>
        </div>
      </button>

      {/* Module 2: Macro Creator Funnel & Audience Scope */}
      <button
        type="button"
        className="cdetail-macro-card is-funnel"
        onClick={() => setActiveTab('creators')}
        title={followerTitle}
      >
        <div className="cdetail-macro-head">
          <span className="cdetail-metric-label-row">
            <span className="cdetail-metric-icon" aria-hidden="true"><CheckCircle2 size={14} /></span>
            <span className="cdetail-metric-title">{isEn ? 'Creator selection progress' : 'Tiến độ chọn Nhà sáng tạo'}</span>
          </span>
          <span className="cdetail-macro-badge im-tabular">
            {confirmedCreatorCount == null
              ? (isEn ? `Target ${target}` : `Mục tiêu ${target} kênh`)
              : isOverTarget
                ? (isEn ? `Over target (${confirmed}/${target})` : `Vượt chỉ tiêu (${confirmed}/${target})`)
                : remainingCount === 0
                  ? (isEn ? `${confirmed} / ${target} filled` : `Đủ ${confirmed} / ${target} kênh`)
                  : (isEn ? `Need ${remainingCount} more` : `Cần thêm ${remainingCount} kênh`)}
          </span>
        </div>

        <div className="cdetail-selection-summary">
          <span><strong>{confirmedCreatorCount == null ? '—' : confirmed} / {target}</strong> {isEn ? 'channels confirmed' : 'kênh đã chốt'}</span>
          <span>{isEn ? 'Size:' : 'Quy mô:'} {followerRange}</span>
        </div>
        <div className="cdetail-selection-track" role="progressbar" aria-label={isEn ? 'Creator selection' : 'Tiến độ chọn nhà sáng tạo'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(confirmed / Math.max(1, target) * 100))}>
          <span style={{ width: `${Math.min(100, confirmed / Math.max(1, target) * 100)}%` }} />
        </div>
        <div className="cdetail-funnel-rows">
          <div className="cdetail-funnel-row">
            <span className="cdetail-funnel-lbl">
              <Bookmark size={12} aria-hidden="true" /> {isEn ? 'Saved' : 'Đã lưu'}
            </span>
            <div className="cdetail-funnel-track">
              <motion.div
                className="cdetail-funnel-bar is-soft"
                initial={{ width: 0 }}
                animate={{ width: `${shortlistBarPct}%` }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
            <span className="cdetail-funnel-val im-tabular">
              {shortlistCount == null ? '—' : isEn ? `${shortlistCount}` : `${shortlistCount} kênh`}
            </span>
          </div>

          <div className="cdetail-funnel-row">
            <span className="cdetail-funnel-lbl">
              <Users size={12} aria-hidden="true" /> {isEn ? 'Target' : 'Cần tuyển'}
            </span>
            <div className="cdetail-funnel-track">
              <motion.div
                className="cdetail-funnel-bar is-target"
                initial={{ width: 0 }}
                animate={{ width: `${targetBarPct}%` }}
                transition={{ duration: 0.45, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
            <span className="cdetail-funnel-val im-tabular">{isEn ? target : `${target} kênh`}</span>
          </div>

          <div className="cdetail-funnel-row">
            <span className="cdetail-funnel-lbl">
              <CheckCircle2 size={12} aria-hidden="true" /> {isEn ? 'Confirmed' : 'Đã chốt'}
            </span>
            <div className="cdetail-funnel-track">
              <motion.div
                className={`cdetail-funnel-bar ${isTargetMet ? 'is-emerald' : 'is-primary'}`}
                initial={{ width: 0 }}
                animate={{ width: `${confirmedBarPct}%` }}
                transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
            <span className="cdetail-funnel-val im-tabular">
              {confirmedCreatorCount == null ? '—' : isEn ? `${confirmed}` : `${confirmed} kênh`}
            </span>
          </div>
        </div>

        <div className="cdetail-funnel-foot">
          <span>{isEn ? 'Channel size:' : 'Quy mô kênh:'} <strong className="im-tabular">{followerRange}</strong></span>
          <span>{isEn ? 'Platforms:' : 'Nền tảng:'} <strong>{platformText}</strong></span>
        </div>
      </button>
    </div>
  );
};
