import React from 'react';
import { Button, Tag, Tooltip, Spin } from 'antd';
import { CheckCircleFilled, CloseCircleFilled } from '@ant-design/icons';
import type { SubscriptionPlan } from '../../../types/api/subscription.types';
import { useLanguage } from '../../../contexts/languageHooks';

interface PlansTabProps {
  plans: SubscriptionPlan[];
  loading: boolean;
  hasUsedTrial: boolean;
  isPaidSubscriber: boolean;
  currentPlanName: string;
  onUpgrade: (plan: SubscriptionPlan) => void;
}

export default function PlansTab({
  plans,
  loading,
  hasUsedTrial,
  isPaidSubscriber,
  currentPlanName,
  onUpgrade,
}: PlansTabProps) {
  const { language } = useLanguage();
  const en = language === 'en';
  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 0' }}>
        <Spin size="large" tip={en ? 'Loading plans…' : 'Đang tải danh sách gói dịch vụ...'} />
      </div>
    );
  }

  if (plans.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '40px 0', color: '#64748B' }}>
        {en ? 'No plan data available.' : 'Chưa có dữ liệu gói dịch vụ.'}
      </div>
    );
  }

  const currentPlan = plans.find((p) => p.isCurrent);
  const currentPlanPrice = currentPlan ? currentPlan.priceMonthly : 0;

  return (
    <div style={{ marginTop: 16 }}>
      <div className="subscription-catalog-grid">
        {plans.map((plan) => {
          const isCurrent = plan.isCurrent;
          const isFree = plan.name === 'FREE';
          const isTrial = plan.name === 'TRIAL';
          const isDowngrade = !isCurrent && currentPlanPrice > 0 && plan.priceMonthly < currentPlanPrice;
          const isTrialExpiredOrUsed = isTrial && hasUsedTrial && !isCurrent;

          let buttonDisabled = false;
          let buttonText = en ? `Upgrade to ${plan.name}` : `Nâng cấp lên ${plan.name}`;
          let buttonTooltip = '';
          let statusTag = null;

          if (isCurrent) {
            buttonDisabled = true;
            buttonText = en ? 'Your current plan' : 'Gói hiện tại của bạn';
            statusTag = (
              <Tag color="#7C3AED" style={{ borderRadius: 999, fontWeight: 700, margin: 0 }}>
                {isTrial ? (en ? 'Trial active' : 'Đang dùng thử') : (en ? 'Active' : 'Đang dùng')}
              </Tag>
            );
          } else if ((isFree || isTrial) && isPaidSubscriber) {
            buttonDisabled = true;
            buttonText = en ? 'Downgrade unavailable' : 'Không thể hạ cấp';
            buttonTooltip = en ? `You are on the ${currentPlanName} plan and cannot switch to a free or trial plan.` : `Bạn đang sử dụng gói ${currentPlanName}. Không thể chuyển về gói cơ bản/dùng thử.`;
            statusTag = (
              <Tag color="default" style={{ borderRadius: 999, fontWeight: 600, margin: 0 }}>
                {en ? 'Unavailable' : 'Không khả dụng'}
              </Tag>
            );
          } else if (isTrialExpiredOrUsed) {
            buttonDisabled = true;
            buttonText = en ? 'Trial already used' : 'Đã hết lượt dùng thử (Chỉ 1 lần)';
            buttonTooltip = en ? 'Each Brand account can activate the trial only once.' : 'Mỗi tài khoản Brand chỉ được đăng ký gói dùng thử 1 lần duy nhất.';
            statusTag = (
              <Tag color="default" style={{ borderRadius: 999, fontWeight: 600, margin: 0 }}>
                {en ? 'Used' : 'Đã sử dụng'}
              </Tag>
            );
          } else if (isDowngrade) {
            buttonDisabled = true;
            buttonText = en ? 'Lower-tier plan' : 'Gói cấp thấp hơn';
            buttonTooltip = en ? `This plan is lower than your current plan (${currentPlanName}).` : `Gói này thấp hơn gói hiện tại của bạn (${currentPlanName}).`;
            statusTag = (
              <Tag color="default" style={{ borderRadius: 999, fontWeight: 600, margin: 0 }}>
                {en ? 'Unavailable' : 'Không khả dụng'}
              </Tag>
            );
          } else if (isTrial) {
            buttonDisabled = false;
            buttonText = en ? 'Start 7-day trial' : 'Kích hoạt Dùng thử (7 ngày)';
            statusTag = (
              <Tag color="cyan" style={{ borderRadius: 999, fontWeight: 600, margin: 0 }}>
                {en ? '7-day trial' : 'Dùng thử 7 ngày'}
              </Tag>
            );
          } else if (isFree) {
            buttonDisabled = true;
            buttonText = en ? 'Default free plan' : 'Gói cơ bản mặc định';
          } else {
            buttonDisabled = false;
            buttonText = en ? `Upgrade to ${plan.name}` : `Nâng cấp lên ${plan.name}`;
          }

          return (
            <div className="subscription-catalog-item" key={plan.id}>
              <div className={`pricing-card ${plan.popular ? 'popular' : ''}`}>
                {plan.badge && <div className="popular-badge">{en ? 'Popular choice' : plan.badge}</div>}

                <div className="pricing-card-header">
                  <h3 className="pricing-plan-title">
                    {plan.name}
                  </h3>
                  <div className="pricing-tag-wrapper">
                    {statusTag}
                  </div>
                </div>

                <div className="pricing-subtitle-wrapper">
                  <p className="pricing-subtitle-text">
                    {en && (!plan.subtitle || /[À-ỹ]/.test(plan.subtitle))
                      ? (isTrial ? 'Try the platform with a limited free plan.' : isFree ? 'Essential tools to get started.' : 'More room to manage creator campaigns.')
                      : plan.subtitle}
                  </p>
                </div>

                <div className="price-wrapper">
                  <span className="price-amount">
                    {plan.priceMonthly.toLocaleString(en ? 'en-US' : 'vi-VN')}
                    <span className="price-currency">₫</span>
                  </span>
                  <span className="price-cycle">
                    {plan.priceMonthly <= 0 ? (en ? 'Free' : '(Miễn phí)') : (en ? '/ cycle' : '/ chu kỳ')}
                  </span>
                </div>

                <div className="pricing-action-wrapper">
                  <Tooltip title={buttonTooltip}>
                    <div style={{ width: '100%' }}>
                      <Button
                        type={isCurrent || buttonDisabled || isTrial ? 'default' : 'primary'}
                        size="large"
                        block
                        disabled={buttonDisabled}
                        onClick={() => onUpgrade(plan)}
                        style={{
                          height: 42,
                          borderRadius: 10,
                          fontWeight: 700,
                          background: buttonDisabled
                            ? '#F1F5F9'
                            : isTrial && !buttonDisabled
                              ? '#059669'
                              : '#7C3AED',
                          borderColor: buttonDisabled
                            ? '#E2E8F0'
                            : isTrial && !buttonDisabled
                              ? '#059669'
                              : '#7C3AED',
                          color: buttonDisabled
                            ? '#94A3B8'
                            : '#FFFFFF',
                        }}
                      >
                        {buttonText}
                      </Button>
                    </div>
                  </Tooltip>
                </div>

                <div className="pricing-features-section">
                  <div className="pricing-features-heading">
                    {en ? 'Included features:' : 'Tính năng bao gồm:'}
                  </div>
                  <div className="pricing-features-list">
                    {plan.features.map((feat, idx) => (
                      <div className="feature-row" key={idx}>
                        {feat.included ? (
                          <CheckCircleFilled
                            style={{
                              color: feat.highlight ? '#7C3AED' : '#10B981',
                              fontSize: 15,
                              marginTop: 2,
                              flexShrink: 0,
                            }}
                          />
                        ) : (
                          <CloseCircleFilled
                            style={{ color: '#CBD5E1', fontSize: 15, marginTop: 2, flexShrink: 0 }}
                          />
                        )}
                        <span
                          style={{
                            color: feat.included ? (feat.highlight ? '#5B21B6' : '#334155') : '#94A3B8',
                            fontWeight: feat.highlight ? 700 : 400,
                            textDecoration: feat.included ? 'none' : 'line-through',
                          }}
                        >
                          {en
                            ? feat.text
                                .replace(/^Tối đa (\d+) chiến dịch hoạt động$/, 'Up to $1 active campaigns')
                                .replace(/^(\d+) lượt gợi ý nhà sáng tạo \/ chu kỳ$/, '$1 creator recommendations per cycle')
                                .replace(/^(\d+) lượt làm mới dữ liệu \/ chu kỳ$/, '$1 data refreshes per cycle')
                                .replace(/^Thời hạn chu kỳ: (\d+) ngày$/, '$1-day billing cycle')
                            : feat.text}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
