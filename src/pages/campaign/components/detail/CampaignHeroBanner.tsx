import CampaignImage from '../../../../components/common/CampaignImage';
import React, { useCallback, useSyncExternalStore } from 'react';
import { Dropdown } from 'antd';
import type { MenuProps } from 'antd';
import { BarChartOutlined, EllipsisOutlined, SearchOutlined, TeamOutlined, ThunderboltOutlined, EditOutlined } from '@ant-design/icons';
import { Calendar, Clock } from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { rememberCampaign, campaignPath, campaignEditor } from '../../../../services/campaignContext';
import type { CampaignResponse } from '../../../../types/api/campaign.types';
import { aiRecommendationService } from '../../../../services/api/aiRecommendationService';
import { getAuthSessionId, getStoredUser, subscribeAuthSession } from '../../../../services/authSession';
import { useAsyncResource } from '../../../../hooks/useAsyncResource';
import { PlatformBrandChip } from './campaignDetailUtils';

import type { CampaignStatusType, CampaignDetailTabKey } from './campaignDetailTypes';
export type { CampaignStatusType, CampaignDetailTabKey };

interface CampaignHeroBannerProps {
  campaignTitle: string;
  rawCampaign: CampaignResponse | null;
  currentStatus: CampaignStatusType;
  resolvedId: string;
  handleActivate: () => void;
  handleComplete: () => void;
  moreMenuItems: MenuProps['items'];
  setActiveTab: (tab: CampaignDetailTabKey) => void;
  translateObjective: (obj?: string, isEn?: boolean) => string;
  translateNiche: (niche?: string, isEn?: boolean) => string;
}

export const CampaignHeroBanner: React.FC<CampaignHeroBannerProps> = ({
  campaignTitle,
  rawCampaign,
  currentStatus,
  resolvedId,
  handleActivate,
  handleComplete,
  moreMenuItems,
  setActiveTab,
  translateObjective,
  translateNiche,
}) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language === 'en';
  const navigate = useNavigate();
  const sessionId = useSyncExternalStore(subscribeAuthSession, getAuthSessionId);
  const permissions = getStoredUser()?.permissions ?? [];
  const canViewRecommendations = permissions.includes('VIEW_OWN_RECOMMENDATION');
  const historyQuery = useCallback(() => {
    if (getAuthSessionId() !== sessionId) throw new Error('Phiên đăng nhập đã thay đổi.');
    return aiRecommendationService.getRecommendationRuns(resolvedId);
  }, [resolvedId, sessionId]);
  const history = useAsyncResource(historyQuery, !!resolvedId && canViewRecommendations);
  const latestRun = history.data?.filter(run => run.status === 'COMPLETED' && Array.isArray(run.scoringSnapshot))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))[0];
  const isCompleted = rawCampaign?.status === 'COMPLETED' || currentStatus === 'completed';
  const handleViewPerformanceReport = () => {
    if (!resolvedId) return;
    rememberCampaign(resolvedId);
    navigate(`/performance?campaign=${encodeURIComponent(resolvedId)}`);
  };
  const toolbarMenu: MenuProps['items'] = [
    ...(['DRAFT', 'READY_FOR_DISCOVERY'].includes(rawCampaign?.status ?? '')
      ? [{ key: 'activate', label: isEn ? 'Activate campaign' : 'Kích hoạt chiến dịch', onClick: handleActivate }] : []),
    ...(rawCampaign?.status === 'ACTIVE'
      ? [{ key: 'complete', label: isEn ? 'Complete campaign' : 'Hoàn thành chiến dịch', onClick: handleComplete }] : []),
    ...(isCompleted && resolvedId
      ? [{ key: 'performance', label: isEn ? 'View performance report' : 'Xem báo cáo hiệu suất', onClick: handleViewPerformanceReport }] : []),
    ...(moreMenuItems ?? []),
  ];

  const durationDays = (() => {
    if (!rawCampaign?.startDate || !rawCampaign?.endDate) return null;
    const s = new Date(rawCampaign.startDate).getTime();
    const e = new Date(rawCampaign.endDate).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e < s) return null;
    return Math.max(1, Math.round((e - s) / 86_400_000) + 1);
  })();

  return (
    <motion.div
      className="cdetail-hero-banner"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Top Bar: Workspace Eyebrow, Status & Date Range */}
      <div className="cdetail-hero-top-row">
        <div className="cdetail-hero-meta-left">
          <span className="cdetail-hero-eyebrow">{isEn ? 'CAMPAIGN WORKSPACE' : 'KHÔNG GIAN CHIẾN DỊCH'}</span>
          <span className={`cdetail-hero-status-tag ${currentStatus}`}>
            <span className="cdetail-status-dot-pulse" />
            {rawCampaign?.status === 'CLOSED' ? (isEn ? 'Closed' : 'Đã đóng') : currentStatus === 'running'
              ? (isEn ? 'Active' : 'Đang triển khai')
              : currentStatus === 'completed'
                ? (isEn ? 'Completed' : 'Hoàn thành')
                : currentStatus === 'cancelled'
                  ? (isEn ? 'Archived' : 'Đã lưu trữ')
                  : rawCampaign?.status === 'READY_FOR_DISCOVERY'
                    ? (isEn ? 'Ready for discovery' : 'Sẵn sàng lựa chọn')
                    : (isEn ? 'Draft' : 'Bản nháp')}
          </span>
        </div>

        <div className="cdetail-hero-date-group">
          <div className="cdetail-hero-date-chip">
            <Calendar size={13} aria-hidden="true" />
            <strong>
              {rawCampaign?.startDate ? new Date(rawCampaign.startDate).toLocaleDateString(isEn ? 'en-US' : 'vi-VN') : (isEn ? 'Not set' : 'Chưa thiết lập')}
              {' – '}
              {rawCampaign?.endDate ? new Date(rawCampaign.endDate).toLocaleDateString(isEn ? 'en-US' : 'vi-VN') : (isEn ? 'Not set' : 'Chưa thiết lập')}
            </strong>
          </div>
          {durationDays !== null && (
            <div className="cdetail-hero-date-chip">
              <Clock size={13} aria-hidden="true" />
              <strong>{isEn ? `${durationDays} days` : `${durationDays} ngày`}</strong>
            </div>
          )}
        </div>
      </div>

      {/* Main Title, Stepper, Brief & Categorization Tags */}
      <div className="cdetail-hero-meta">
        <div className="cdetail-hero-image-wrap">
          <CampaignImage src={rawCampaign?.imageUrl} className="cdetail-hero-image" />
        </div>
        <div className="cdetail-hero-copy">
          <h1 className="cdetail-hero-title">
            {campaignTitle}
          </h1>

          {(() => {
            const st = rawCampaign?.status;
            const stageIdx =
              st === 'COMPLETED' ? 4 :
                st === 'ACTIVE' ? 3 :
                  st === 'READY_FOR_DISCOVERY' ? 1 : 0;
            const stages = [
              { key: 'setup', label: isEn ? 'Setup' : 'Thiết lập' },
              { key: 'shortlist', label: isEn ? 'Shortlist' : 'Chọn lọc' },
              { key: 'ai', label: isEn ? 'AI Match' : 'Đánh giá AI' },
              { key: 'collab', label: isEn ? 'Collaborate' : 'Hợp tác' },
            ];
            return (
              <div className="cdetail-hero-stepper" aria-label={isEn ? 'Campaign progress' : 'Tiến trình chiến dịch'}>
                {stages.map((stage, idx) => {
                  const isDone = idx < stageIdx;
                  const isActive = idx === stageIdx;
                  return (
                    <React.Fragment key={stage.key}>
                      <div
                        className={`cdetail-hero-step ${isDone ? 'is-done' : ''} ${isActive ? 'is-active' : ''}`}
                      >
                        <span className="cdetail-hero-step-dot">
                          {isDone ? '✓' : idx + 1}
                        </span>
                        <span className="cdetail-hero-step-label">{stage.label}</span>
                      </div>
                      {idx < stages.length - 1 && (
                        <span
                          className={`cdetail-hero-step-connector ${idx < stageIdx ? 'is-done' : ''}`}
                          aria-hidden="true"
                        />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            );
          })()}

          <p className="cdetail-hero-desc">
            {rawCampaign?.brief || rawCampaign?.productService || ''}
          </p>

          <div className="cdetail-hero-badge-row">
            <span className="cdetail-hero-tag highlight">
              {translateObjective(rawCampaign?.objective, isEn)}
            </span>

            {(rawCampaign?.platforms ?? []).map((p) => (
              <PlatformBrandChip key={p} platform={p} />
            ))}

            {(rawCampaign?.niches || []).map((n) => (
              <span key={n} className="cdetail-hero-tag">
                {translateNiche(n, isEn)}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Actions Toolbar */}
      <div className="cdetail-hero-toolbar">
        <span className="cdetail-hero-toolbar-note">
          <span className="cdetail-toolbar-dot" aria-hidden="true" />
          {rawCampaign?.status === 'DRAFT' ? (isEn ? 'Draft · Brief can still be edited' : 'Bản nháp · Có thể chỉnh sửa yêu cầu')
            : rawCampaign?.status === 'READY_FOR_DISCOVERY' ? (isEn ? 'Ready to discover & evaluate creators' : 'Sẵn sàng tìm & đánh giá kênh')
              : rawCampaign?.status === 'ACTIVE' ? (isEn ? 'Active · Tracking collaborations' : 'Đang triển khai & theo dõi hợp tác')
                : rawCampaign?.status === 'COMPLETED' ? (isEn ? 'Campaign completed' : 'Chiến dịch đã kết thúc')
                  : (isEn ? 'Campaign archived' : 'Chiến dịch đã lưu trữ')}
        </span>

        <div className="cdetail-hero-actions-group">
          {isCompleted || ['ARCHIVED', 'CLOSED'].includes(rawCampaign?.status ?? '') ? (
            <>
              {isCompleted && resolvedId && (
                <button
                  type="button"
                  className="cdetail-hero-btn primary-action"
                  onClick={handleViewPerformanceReport}
                >
                  <BarChartOutlined />
                  <span>{isEn ? 'View performance report' : 'Xem báo cáo hiệu suất'}</span>
                </button>
              )}
              <button
                type="button"
                className={`cdetail-hero-btn ${isCompleted ? 'secondary' : 'primary-action'}`}
                onClick={() => navigate('/campaigns/create')}
              >
                {isEn ? 'Create new campaign' : 'Tạo chiến dịch mới'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="cdetail-hero-btn primary-action"
                onClick={() => {
                  if (!resolvedId) return;
                  rememberCampaign(resolvedId);
                  navigate(campaignPath('/discovery', resolvedId));
                }}
              >
                <SearchOutlined />
                <span>{isEn ? 'Discover Creators' : 'Khám phá KOC'}</span>
              </button>

              <div className="cdetail-hero-secondary-group">
                <button
                  type="button"
                  className="cdetail-hero-btn secondary"
                  onClick={() => {
                    rememberCampaign(resolvedId);
                    navigate('/creators/shortlist', { state: { shortlistContext: { sessionId, campaignId: resolvedId } } });
                  }}
                >
                  <TeamOutlined />
                  <span>{isEn ? 'Shortlist' : 'Danh sách lưu'}</span>
                </button>

                {canViewRecommendations && (
                  <button
                    type="button"
                    className="cdetail-hero-btn secondary"
                    onClick={() => {
                      rememberCampaign(resolvedId);
                      navigate(`/campaign-management?tab=recommendation&campaignId=${encodeURIComponent(resolvedId)}`, {
                        state: {
                          recommendationContext: { sessionId, campaignId: resolvedId, creatorIds: [] },
                          recommendationViewRunId: latestRun?.id,
                        }
                      });
                    }}
                  >
                    <ThunderboltOutlined />
                    <span>{isEn ? 'AI Picks' : 'Gợi ý AI'}</span>
                  </button>
                )}

                {resolvedId && permissions.includes('MANAGE_OWN_RELATIONSHIP') && (
                  <button
                    type="button"
                    className="cdetail-hero-btn secondary"
                    onClick={() => {
                      rememberCampaign(resolvedId);
                      navigate('/crm', { state: { campaignId: resolvedId } });
                    }}
                  >
                    {isEn ? 'Deals' : 'Thỏa thuận'}
                  </button>
                )}
              </div>

              {rawCampaign?.status === 'DRAFT' && (
                <button
                  type="button"
                  className="cdetail-hero-btn secondary"
                  onClick={() => {
                    const target = campaignEditor(resolvedId);
                    navigate(target.path, { state: target.state });
                  }}
                >
                  <EditOutlined />
                  <span>{isEn ? 'Edit' : 'Chỉnh sửa'}</span>
                </button>
              )}
            </>
          )}

          <Dropdown menu={{ items: toolbarMenu }} trigger={['click']} placement="bottomRight">
            <button type="button" className="cdetail-hero-btn icon-btn" title={isEn ? 'More actions' : 'Thao tác khác'}>
              <EllipsisOutlined style={{ fontSize: 16 }} />
            </button>
          </Dropdown>
        </div>
      </div>
    </motion.div>
  );
};
