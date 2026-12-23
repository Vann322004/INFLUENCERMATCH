import React from 'react';
import { Button, Progress, Spin } from 'antd';
import { useLanguage } from '../../../contexts/languageHooks';

export interface SubInfoData {
  currentPlanName: string;
  renewalDate: string;
  startDate?: string;
  totalDays?: number;
  daysRemaining: number;
  isActive: boolean;
  usedCampaigns: number;
  totalCampaigns: number;
  usedRefresh: number;
  totalRefresh: number;
}

interface CurrentPlanBannerProps {
  subInfo: SubInfoData;
  loading: boolean;
  onGoToPlans: () => void;
  onGoToQuota: () => void;
}

export default function CurrentPlanBanner({ subInfo, loading, onGoToPlans, onGoToQuota }: CurrentPlanBannerProps) {
  const { language } = useLanguage();
  const en = language === 'en';
  const totalDays = Math.max(1, subInfo.totalDays || 30);
  const daysRemaining = Math.max(0, subInfo.daysRemaining);
  const daysUsed = Math.max(0, Math.min(totalDays, totalDays - daysRemaining));
  const percentUsed = subInfo.isActive ? Math.round((daysUsed / totalDays) * 100) : 0;

  return (
    <section className="sub-current-card" aria-label={en ? 'Current plan' : 'Gói dịch vụ hiện tại'}>
      {loading ? (
        <div className="sub-current-card-loading"><Spin tip={en ? 'Loading plan details…' : 'Đang tải thông tin gói dịch vụ...'} /></div>
      ) : (
        <div className="sub-plan-overview">
          <div className="sub-plan-summary">
            <div className="sub-plan-eyebrow">{en ? 'CURRENT PLAN' : 'GÓI HIỆN TẠI'}</div>
            <div className="sub-plan-heading">
              <h2>{subInfo.isActive ? `${en ? 'Plan' : 'Gói'} ${subInfo.currentPlanName}` : (en ? 'No plan selected' : 'Chưa đăng ký gói')}</h2>
              <span className={`sub-plan-status${subInfo.isActive ? ' is-active' : ''}`}>
                <span aria-hidden="true" />
                {subInfo.isActive ? (en ? 'Active' : 'Đang sử dụng') : (en ? 'Not activated' : 'Chưa kích hoạt')}
              </span>
            </div>
            <p className="sub-plan-description">
              {subInfo.isActive
                ? (en ? 'Manage campaigns, discover creators, and track your usage.' : 'Quản lý chiến dịch, khám phá nhà sáng tạo và theo dõi hạn mức của bạn.')
                : (en ? 'Choose a plan to start using InfluencerMatch.' : 'Chọn gói dịch vụ phù hợp để bắt đầu sử dụng các tính năng của InfluencerMatch.')}
            </p>
            <div className="sub-plan-actions">
              <Button type="primary" onClick={subInfo.currentPlanName.toUpperCase().includes('ENTERPRISE') ? onGoToQuota : onGoToPlans}>
                {subInfo.currentPlanName.toUpperCase().includes('ENTERPRISE')
                  ? (en ? 'Buy extra usage' : 'Mua thêm hạn mức')
                  : subInfo.isActive ? (en ? 'Upgrade plan' : 'Nâng cấp gói') : (en ? 'View plans' : 'Xem các gói dịch vụ')}
              </Button>
              <Button type="text" onClick={onGoToQuota}>{en ? 'View usage' : 'Xem hạn mức'} <span aria-hidden="true">→</span></Button>
            </div>
          </div>
          <div className="sub-plan-cycle">
            <div className="sub-plan-cycle-heading">
              <span>{en ? 'Billing cycle' : 'Chu kỳ sử dụng'}</span>
              <strong>{subInfo.isActive ? (en ? `${daysRemaining} days left` : `Còn ${daysRemaining} ngày`) : (en ? 'Not started' : 'Chưa bắt đầu')}</strong>
            </div>
            {subInfo.isActive ? (
              <>
                <Progress percent={percentUsed} strokeColor="#64748B" trailColor="#EDF0F3" showInfo={false} size="small" />
                <div className="sub-plan-cycle-meta">
                  <span>{en ? `${daysUsed} of ${totalDays} days used` : `Đã dùng ${daysUsed}/${totalDays} ngày`}</span>
                  {subInfo.renewalDate && <span>{en ? 'Expires' : 'Hết hạn'} <strong>{subInfo.renewalDate}</strong></span>}
                </div>
              </>
            ) : (
              <p className="sub-plan-cycle-empty">{en ? 'Your plan duration will appear here after activation.' : 'Thời hạn sử dụng sẽ hiển thị sau khi kích hoạt gói.'}</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
