import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Typography, Card, Tabs, message, Alert, Button } from 'antd';
import { CrownOutlined, PieChartOutlined, HistoryOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../../contexts/languageHooks';

import type { SubscriptionPlan, QuotaMetric, PaymentInvoice } from '../../types/api/subscription.types';
import { subscriptionService, PLAN_CATALOG_CHANGED } from '../../services/api/subscriptionService';
import { brandService } from '../../services/api/brandService';
import type { PlanResponse, SubscriptionResponse } from '../../types/api/subscription.types';
import type { BrandResponse } from '../../types/api/brand.types';
import { getErrorMessage, getAccessToken, getStoredUser } from '../../services/apiClient';

import CurrentPlanBanner, { SubInfoData } from './components/CurrentPlanBanner';
import PlansTab from './components/PlansTab';
import QuotaTab from './components/QuotaTab';
import TopupOffers from './components/TopupOffers';
import HistoryTab from './components/HistoryTab';
import SubscriptionPlanModal from './components/SubscriptionPlanModal';
import InvoiceModal from './components/InvoiceModal';

import { getPaymentReturn, quotaTotal, reconcilePayment, subscriptionIsActive } from './billingState';
import './SubscriptionPage.css';

const { Title, Paragraph } = Typography;

/**
 * Format raw plans from backend API into UI SubscriptionPlan items.
 */
const mapPlans = (rawList: PlanResponse[], activePlanId?: string, en = false): SubscriptionPlan[] => {
  return rawList
    .map((p) => {
      const finalName = p.planName.replace(/-[0-9]+$/, '').trim();
      const subtitle = p.description || '';
      const isPopular = finalName.toUpperCase().includes('PRO');

      return {
        id: p.id,
        name: finalName,
        subtitle,
        priceMonthly: p.price,
        priceYearly: p.price,
        durationDays: p.durationDays,
        campaignQuota: p.campaignQuota,
        recommendationQuota: p.recommendationQuota,
        refreshQuota: p.refreshQuota,
        isCurrent: Boolean(activePlanId && p.id === activePlanId),
        popular: isPopular,
        badge: isPopular ? (en ? 'Popular choice' : 'Khuyên Dùng • Phổ Biến') : undefined,
        features: [
          { text: en ? `Up to ${p.campaignQuota} active campaigns` : `Tối đa ${p.campaignQuota} chiến dịch hoạt động`, included: true },
          { text: en ? `${p.recommendationQuota} creator recommendations per cycle` : `${p.recommendationQuota} lượt gợi ý nhà sáng tạo / chu kỳ`, included: true },
          { text: en ? `${p.refreshQuota} data refreshes per cycle` : `${p.refreshQuota} lượt làm mới dữ liệu / chu kỳ`, included: true },
          { text: en ? `${p.durationDays}-day billing cycle` : `Thời hạn chu kỳ: ${p.durationDays} ngày`, included: true },
        ],
      };
    })
    .sort((a, b) => {
      if (a.priceMonthly !== b.priceMonthly) {
        return a.priceMonthly - b.priceMonthly;
      }
      const zeroPriceOrder: Record<string, number> = { FREE: 1, TRIAL: 2 };
      return (zeroPriceOrder[a.name.toUpperCase()] || 99) - (zeroPriceOrder[b.name.toUpperCase()] || 99);
    });
};

export default function SubscriptionPage() {
  const { language } = useLanguage();
  const en = language === 'en';
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState<boolean>(true);
  const [plansError, setPlansError] = useState('');
  const [loadingSubInfo, setLoadingSubInfo] = useState<boolean>(true);
  const activePlanIdRef = useRef<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>('plans');
  const [selectedPlanForUpgrade, setSelectedPlanForUpgrade] = useState<SubscriptionPlan | null>(null);
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [paying, setPaying] = useState<boolean>(false);

  const navigate = useNavigate();
  const isMountedRef = useRef(true);

  // Active Subscription Info from API
  const [subInfo, setSubInfo] = useState<SubInfoData>({
    currentPlanName: '',
    renewalDate: '',
    totalDays: 30,
    daysRemaining: 0,
    isActive: false,
    usedCampaigns: 0,
    totalCampaigns: 0,
    usedRefresh: 0,
    totalRefresh: 0,
  });

  // Dynamic Quota State to allow interactive add-on quota buying
  const [quotas, setQuotas] = useState<QuotaMetric[]>([]);

  // Invoice state from API / Active Subscription
  const [historyPage, setHistoryPage] = useState(0);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [subscriptionError, setSubscriptionError] = useState('');
  const [invoices, setInvoices] = useState<PaymentInvoice[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<PaymentInvoice | null>(null);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);

  const [currentBrand, setCurrentBrand] = useState<BrandResponse | null>(null);
  const storedUser = useMemo(() => getStoredUser(), []);
  const [currentBrandId, setCurrentBrandId] = useState<string | null>(null);
  const [hasUsedTrial, setHasUsedTrial] = useState<boolean>(false);

  // Kiểm tra xem Brand hiện tại có đang sử dụng gói trả phí (PRO / ENTERPRISE) hay không
  const isPaidSubscriber = useMemo(() => {
    if (!subInfo.isActive) return false;
    const name = (subInfo.currentPlanName || '').toLowerCase();
    return !name.includes('free') && !name.includes('trải nghiệm') && !name.includes('trial');
  }, [subInfo.isActive, subInfo.currentPlanName]);

  // 2. Fetch brand & active subscription info concurrently
  const loadSubscriptionData = useCallback(async (forceRefresh = false) => {
    try {
      setSubscriptionError('');
      // 1. Luôn truy vấn profile brand chính chủ của token hiện tại từ /brands/me
      let brand = await brandService.getMyBrand(true);

      // 2. Nếu tài khoản Brand mới chưa có hồ sơ profile (404), tự động tạo hồ sơ brand để có ID riêng
      if (!brand?.id) {
        const user = getStoredUser();
        if (user) {
          brand = await brandService.createBrand({
            businessName: user?.fullName ? `Thương hiệu của ${user.fullName}` : 'Thương hiệu của tôi',
            industry: 'E-commerce',
            website: 'https://influencermatch.vn',
            location: 'Việt Nam',
            targetMarkets: ['Vietnam'],
            targetAudiences: ['General Audience'],
            brandTone: 'Chuyên nghiệp',
            preferredPlatforms: ['TIKTOK', 'INSTAGRAM'],
            description: 'Thương hiệu đối tác trên hệ thống InfluencerMatch.',
          }).catch(() => null);
        }
      }

      if (brand?.id) {
        try {
          localStorage.setItem('influencermatch_brand_id', brand.id);
        } catch {}
      } else {
        try {
          localStorage.removeItem('influencermatch_brand_id');
        } catch {}
      }

      if (brand && isMountedRef.current) {
        setCurrentBrand(brand);
      }

      let activeSub: SubscriptionResponse | null = null;
      let hadTrial = false;
      const effectiveBrandId = brand?.id || null;

      if (effectiveBrandId) {
        if (isMountedRef.current) setCurrentBrandId(effectiveBrandId);

        const subs = await subscriptionService.getBrandSubscriptions(effectiveBrandId, forceRefresh);

        activeSub = (subs || []).find((s) => subscriptionIsActive(s.status, s.expirationDate)) || null;
        hadTrial = (subs || []).some((s) => {
          const p = s.plan;
          return p?.price === 0 || p?.planName?.toLowerCase().includes('trial') || p?.planName?.toLowerCase() === 'free';
        });

      }

      if (!isMountedRef.current) return;
      setHasUsedTrial(hadTrial);

      if (activeSub) {
        const activePlanId = activeSub.plan?.id;
        activePlanIdRef.current = activePlanId || null;

        // Update current plan indicator on plans
        if (activePlanId) {
          setPlans((prev) =>
            prev.map((p) => ({
              ...p,
              isCurrent: p.id === activePlanId,
            }))
          );
        }

        const rawActiveName = activeSub.plan?.planName?.replace(/-[0-9]+$/, '').trim() || 'Professional';
        const isTrialActive =
          activeSub.plan?.price === 0 ||
          rawActiveName.toUpperCase() === 'FREE' ||
          rawActiveName.toLowerCase().includes('trial');
        const planName = isTrialActive ? 'Dùng Thử (Trial)' : rawActiveName;
        const expTime = new Date(activeSub.expirationDate).getTime();
        const daysRemaining = Math.max(0, Math.ceil((expTime - Date.now()) / (1000 * 60 * 60 * 24)));
        const renewalDate = new Date(activeSub.expirationDate).toLocaleDateString('vi-VN', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        });
        const durationDays = activeSub.plan?.durationDays || 30;
        const totalCamp = quotaTotal(activeSub.plan?.campaignQuota, (activeSub as any).campaignQuota);
        const usedCamp = activeSub.usedCampaignQuota || 0;
        const totalReco = quotaTotal(activeSub.plan?.recommendationQuota, (activeSub as any).recommendationQuota);
        const usedReco = activeSub.usedRecommendationQuota || 0;
        const totalRef = quotaTotal(activeSub.plan?.refreshQuota, (activeSub as any).refreshQuota);
        const usedRef = activeSub.usedRefreshQuota || 0;

        setSubInfo({
          currentPlanName: planName,
          renewalDate,
          totalDays: durationDays,
          daysRemaining,
          isActive: activeSub.status === 'ACTIVE',
          usedCampaigns: usedCamp,
          totalCampaigns: totalCamp,
          usedRefresh: usedRef,
          totalRefresh: totalRef,
        });

        setQuotas([
          {
            id: 'q-campaigns',
            title: en ? 'Campaigns created' : 'Chiến dịch đã tạo',
            used: usedCamp,
            total: totalCamp,
            unit: en ? 'campaigns' : 'chiến dịch',
            color: '#7C3AED',
            description: en ? 'Campaigns created during this plan cycle, including drafts.' : 'Số chiến dịch đã tạo trong chu kỳ gói, bao gồm bản nháp',
          },
          {
            id: 'q-discovery',
            title: en ? 'AI recommendations' : 'Chạy AI đề xuất',
            used: usedReco,
            total: totalReco,
            unit: en ? 'runs' : 'lượt',
            color: '#8B5CF6',
            description: en ? 'Each AI recommendation run uses one credit. Searching and filtering creators are free.' : 'Mỗi lượt chạy AI đề xuất trong chiến dịch dùng 1 lượt; tìm/lọc nhà sáng tạo không tính lượt',
          },
          {
            id: 'q-refresh',
            title: en ? 'Creator data refreshes' : 'Làm mới số liệu AI (Refresh)',
            used: usedRef,
            total: totalRef,
            unit: en ? 'refreshes' : 'lượt',
            color: '#10B981',
            description: en ? 'Refresh public creator metrics such as engagement and follower counts.' : 'Lượt cập nhật trực tiếp tương tác, người theo dõi của nhà sáng tạo từ mạng xã hội',
          },
        ]);
      } else {
        activePlanIdRef.current = null;
        setPlans(previous => previous.map(plan => ({ ...plan, isCurrent: false })));
        // Chưa có subscription hoạt động
        const usedCamp = 0;
        setSubInfo({
          currentPlanName: hadTrial ? (en ? 'Trial expired' : 'Đã hết hạn dùng thử') : (en ? 'Not activated' : 'Chưa kích hoạt'),
          renewalDate: en ? 'Not activated' : 'Chưa kích hoạt',
          daysRemaining: 0,
          isActive: false,
          usedCampaigns: usedCamp,
          totalCampaigns: 0,
          usedRefresh: 0,
          totalRefresh: 0,
        });

        setQuotas([
          {
            id: 'q-campaigns',
            title: en ? 'Campaigns created' : 'Chiến dịch đã tạo',
            used: usedCamp,
            total: 0,
            unit: en ? 'campaigns' : 'chiến dịch',
            color: '#7C3AED',
            description: en ? 'Choose a plan to start creating campaigns.' : 'Đăng ký gói dịch vụ để bắt đầu tạo chiến dịch',
          },
          {
            id: 'q-discovery',
            title: en ? 'AI recommendations' : 'Chạy AI đề xuất',
            used: 0,
            total: 0,
            unit: en ? 'runs' : 'lượt',
            color: '#8B5CF6',
            description: en ? 'Choose a plan to run AI recommendations for campaigns.' : 'Đăng ký gói dịch vụ để chạy AI đề xuất trong chiến dịch',
          },
          {
            id: 'q-refresh',
            title: en ? 'Creator data refreshes' : 'Làm mới số liệu AI (Refresh)',
            used: 0,
            total: 0,
            unit: en ? 'refreshes' : 'lượt',
            color: '#10B981',
            description: en ? 'Choose a plan to refresh creator metrics.' : 'Đăng ký gói dịch vụ để cập nhật số liệu nhà sáng tạo',
          },
        ]);
      }
    } catch (err) {
      console.error('Failed to load subscription data:', err);
      if (isMountedRef.current) setSubscriptionError(getErrorMessage(err, en ? 'Could not load your current plan. Please try again.' : 'Không tải được gói hiện tại. Vui lòng thử lại.'));
    } finally {
      if (isMountedRef.current) setLoadingSubInfo(false);
    }
  }, [en]);

  const catalogRequest = useRef(0);
  const loadCatalog = useCallback(async () => {
    const request = ++catalogRequest.current;
    try {
      const list = await subscriptionService.getAvailablePlans();
      if (!isMountedRef.current || request !== catalogRequest.current) return;
      setPlans(mapPlans(list, activePlanIdRef.current || undefined, en));
      setPlansError('');
    } catch (err) {
      if (isMountedRef.current && request === catalogRequest.current) setPlansError(getErrorMessage(err, en ? 'Could not load the latest plans.' : 'Không tải được danh sách gói mới nhất.'));
    } finally {
      if (isMountedRef.current && request === catalogRequest.current) setLoadingPlans(false);
    }
  }, [en]);

  useEffect(() => {
    isMountedRef.current = true;
    loadCatalog();
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      void loadCatalog();
      void loadSubscriptionData(true);
    };
    const changed = (event: StorageEvent) => { if (event.key === PLAN_CATALOG_CHANGED) refresh(); };
    window.addEventListener('focus', refresh);
    window.addEventListener(PLAN_CATALOG_CHANGED, refresh);
    window.addEventListener('storage', changed);
    document.addEventListener('visibilitychange', refresh);
    const timer = window.setInterval(refresh, 60000);

    // 2. Load active subscription
    void loadSubscriptionData(true);

    return () => {
      isMountedRef.current = false;
      ++catalogRequest.current;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener(PLAN_CATALOG_CHANGED, refresh);
      window.removeEventListener('storage', changed);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [loadSubscriptionData, loadCatalog]);

  useEffect(() => {
    if (activeTab === 'quota') void loadSubscriptionData(true);
  }, [activeTab, loadSubscriptionData]);

  // History comes from actual payment records, not subscription state or current plan price.
  useEffect(() => {
    if (activeTab !== 'history') return;
    const controller = new AbortController();
    setHistoryLoading(true);
    setHistoryError('');
    subscriptionService.getPaymentHistory(historyPage, 10, controller.signal).then(page => {
      if (controller.signal.aborted) return;
      const labels: Record<string, string> = en
        ? { PAID: 'Paid', PENDING: 'Pending', FAILED: 'Failed', REFUNDED: 'Refunded' }
        : { PAID: 'Đã thanh toán', PENDING: 'Đang chờ thanh toán', FAILED: 'Thanh toán thất bại', REFUNDED: 'Đã hoàn tiền' };
      setHistoryTotal(page.totalElements);
      setInvoices(page.items.map(payment => ({
        id: payment.id,
        code: payment.transactionCode || payment.id,
        planName: payment.planName,
        date: new Date(payment.paidAt || payment.createdAt).toLocaleString(en ? 'en-US' : 'vi-VN'),
        billingPeriod: payment.startDate && payment.expirationDate
          ? [payment.startDate, payment.expirationDate]
            .map(date => date.replace(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/, '$3/$2/$1'))
            .join(' – ')
          : '—',
        amount: Number(payment.amount), currency: payment.currency,
        method: payment.gateway,
        status: payment.status === 'PAID' ? 'success' : payment.status === 'PENDING' ? 'pending' : 'failed',
        statusText: labels[payment.status] || payment.status,
      })));
    }).catch(error => {
      if (!controller.signal.aborted) setHistoryError(getErrorMessage(error, en ? 'Could not load payment history.' : 'Không tải được lịch sử thanh toán.'));
    }).finally(() => { if (!controller.signal.aborted) setHistoryLoading(false); });
    return () => controller.abort();
  }, [activeTab, historyPage, historyVersion, en]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentReturn = getPaymentReturn(params);
    if (!paymentReturn) return;
    const { reference, cancelled } = paymentReturn;
    if (!reference) {
      message.warning(en ? 'No transaction reference was returned. Check your payment history.' : 'Chưa có mã giao dịch để xác minh thanh toán. Vui lòng kiểm tra lịch sử thanh toán.');
      return;
    }
    const controller = new AbortController();
    message.loading({ content: en ? 'Verifying payment with the server…' : 'Đang xác minh thanh toán với máy chủ...', key: 'payment_status_toast', duration: 0 });
    reconcilePayment(reference, (ref, signal) => subscriptionService.getPaymentStatus(ref, signal), controller.signal)
      .then(async payment => {
        if (controller.signal.aborted) return;
        if (payment.status === 'PAID') {
          if (payment.failureReason === 'TOPUP_NOT_APPLIED_REFUND_REQUIRED') {
            message.error({ content: en ? 'Payment was received after the plan expired. Quota was not added; please contact support for a refund.' : 'Thanh toán đến sau khi gói hết hạn. Lượt chưa được cộng; vui lòng liên hệ hỗ trợ để hoàn tiền.', key: 'payment_status_toast', duration: 12 });
          } else {
            message.success({ content: en ? 'Payment confirmed by the server.' : 'Máy chủ đã xác nhận thanh toán thành công.', key: 'payment_status_toast' });
          }
          subscriptionService.clearBrandSubsCache();
          await loadSubscriptionData(true);
          if (controller.signal.aborted) return;
          setActiveTab('quota');
        } else if (payment.status === 'PENDING') {
          message.info({ content: cancelled
            ? (en ? 'You left checkout before it was confirmed. The payment is still pending; check its status before paying again.' : 'Bạn đã hủy thao tác thanh toán. Giao dịch vẫn đang chờ xác nhận; kiểm tra lịch sử trước khi thanh toán lại.')
            : (en ? 'Payment is still pending. You can check its status in payment history.' : 'Giao dịch đang chờ xác nhận. Bạn có thể kiểm tra lại trong lịch sử thanh toán.'), key: 'payment_status_toast', duration: 6 });
          setActiveTab('history');
        } else {
          message.error({ content: payment.status === 'REFUNDED'
            ? (en ? 'This transaction has been refunded.' : 'Giao dịch đã được đánh dấu hoàn tiền.')
            : (en ? 'The server could not confirm this payment.' : 'Máy chủ xác nhận giao dịch không thành công.'), key: 'payment_status_toast' });
          setActiveTab('history');
        }
        setHistoryVersion(value => value + 1);
        params.delete('payment'); params.delete('txnRef'); params.delete('vnp_TxnRef');
        params.delete('status'); params.delete('vnp_ResponseCode'); params.delete('vnp_TransactionStatus');
        params.delete('orderCode'); params.delete('cancel'); params.delete('code'); params.delete('id');
        window.history.replaceState({}, '', window.location.pathname + (params.size ? `?${params}` : ''));
      }).catch(error => {
        if (!controller.signal.aborted) message.error({ content: getErrorMessage(error, en ? 'Could not verify the payment. Check your payment history.' : 'Chưa xác minh được giao dịch. Vui lòng kiểm tra lịch sử thanh toán.'), key: 'payment_status_toast' });
      });
    return () => { controller.abort(); message.destroy('payment_status_toast'); };
  }, [loadSubscriptionData, en]);

  // Handle plan upgrade click
  const handleOpenUpgrade = (plan: SubscriptionPlan) => {
    setSelectedPlanForUpgrade(plan);
    setIsPlanModalOpen(true);
  };

  const handleConfirmPayment = async (gateway: 'VNPAY' | 'PAYOS') => {
    if (!selectedPlanForUpgrade) return;
    if (!getAccessToken()) {
      message.warning(en ? 'Sign in with a Brand account to continue.' : 'Vui lòng đăng nhập tài khoản Brand để thực hiện thao tác.');
      navigate('/login');
      return;
    }

    setPaying(true);

    // Xử lý gói Dùng thử / Miễn phí 0đ
    if (selectedPlanForUpgrade.priceMonthly <= 0) {
      if (hasUsedTrial || isPaidSubscriber) {
        message.error(en ? 'This account has a paid plan or has already used its trial. It cannot switch back to a trial plan.' : 'Tài khoản của bạn đang dùng gói trả phí hoặc đã từng dùng thử. Không thể chuyển về gói dùng thử.');
        setIsPlanModalOpen(false);
        setPaying(false);
        return;
      }

      message.loading({ content: en ? 'Activating your trial…' : 'Đang kích hoạt gói dùng thử...', key: 'upgrade_msg' });
      try {
        let validBrandId = currentBrandId;
        if (!validBrandId) {
          const fresh = await brandService.getMyBrand(true);
          validBrandId = fresh?.id || null;
        }
        if (!validBrandId) {
          throw new Error(en ? 'Your Brand profile could not be found. Please reload the page.' : 'Không tìm thấy thông tin thương hiệu của bạn. Vui lòng thử tải lại trang.');
        }
        await subscriptionService.subscribeFreePlan(validBrandId, selectedPlanForUpgrade.id);
        message.success({ content: en ? 'Your trial has been activated.' : 'Kích hoạt gói dùng thử thành công!', key: 'upgrade_msg' });
        setIsPlanModalOpen(false);
        window.location.reload();
      } catch (err) {
        message.error({ content: getErrorMessage(err, en ? 'Could not activate the trial.' : 'Không thể kích hoạt gói dùng thử.'), key: 'upgrade_msg' });
      } finally {
        setPaying(false);
      }
      return;
    }

    const gatewayLabel = gateway === 'VNPAY' ? 'VNPAY' : 'PayOS';
    message.loading({ content: en ? `Connecting to ${gatewayLabel}…` : `Đang kết nối cổng thanh toán ${gatewayLabel}...`, key: 'upgrade_msg' });
    try {
      const res = await (gateway === 'VNPAY'
        ? subscriptionService.subscribeVNPay(selectedPlanForUpgrade.id)
        : subscriptionService.subscribePayOS(selectedPlanForUpgrade.id));
      if (res?.paymentUrl) {
        message.success({ content: en ? `Redirecting to ${gatewayLabel}…` : `Đang chuyển hướng tới cổng thanh toán ${gatewayLabel}...`, key: 'upgrade_msg' });
        window.location.href = res.paymentUrl;
      } else {
        message.error({ content: en ? 'The payment link was not returned.' : 'Không tìm thấy liên kết thanh toán.', key: 'upgrade_msg' });
      }
    } catch (err) {
      message.error({ content: getErrorMessage(err, en ? `Could not start payment with ${gatewayLabel}.` : `Khởi tạo thanh toán ${gatewayLabel} thất bại.`), key: 'upgrade_msg' });
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="subscription-container">
      {subscriptionError && <Alert type="error" showIcon title={en ? 'Could not load the current plan' : 'Không tải được gói hiện tại'} description={subscriptionError}
        action={<Button onClick={() => loadSubscriptionData(true)}>{en ? 'Retry' : 'Thử lại'}</Button>} style={{ marginBottom: 16 }} />}
      {/* 1. Header Section */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <Title level={2} style={{ margin: 0, fontWeight: 800, color: '#0F172A', letterSpacing: -0.5 }}>
              {en ? 'Plans & Usage' : 'Gói dịch vụ & Hạn mức'}
            </Title>
            <Paragraph style={{ color: '#64748B', fontSize: 13, margin: '4px 0 0 0' }}>
              {en ? 'Manage your Brand plan, track usage limits, and review payment history.' : 'Quản lý gói đăng ký nhãn hàng, kiểm tra dung lượng quota sử dụng và tra cứu lịch sử thanh toán hóa đơn.'}
            </Paragraph>
          </div>
        </div>
      </div>

      {/* 2. Current Subscription Highlight Card */}
      <CurrentPlanBanner
        subInfo={subInfo}
        loading={loadingSubInfo}
        onGoToPlans={() => setActiveTab('plans')}
        onGoToQuota={() => setActiveTab('quota')}
      />

      {/* 3. Main Navigation Tabs */}
      <Card
        style={{ borderRadius: 16, borderColor: '#EEF0F6' }}
        bodyStyle={{ padding: '8px 24px 24px 24px' }}
      >
        <Tabs
          activeKey={activeTab}
          onChange={(key) => setActiveTab(key)}
          size="large"
          items={[
            {
              key: 'plans',
              label: (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                  <CrownOutlined /> {en ? 'Plans & upgrades' : 'Gói dịch vụ & Nâng cấp'}
                </span>
              ),
              children: (
                <>
                {plansError && <Alert type="warning" title={en ? 'Could not refresh plans' : 'Chưa cập nhật được danh sách gói'} description={plansError} action={<Button onClick={() => { setLoadingPlans(true); loadCatalog(); }}>{en ? 'Retry' : 'Thử lại'}</Button>} />}
                <PlansTab
                  plans={plans}
                  loading={loadingPlans}
                  hasUsedTrial={hasUsedTrial}
                  isPaidSubscriber={isPaidSubscriber}
                  currentPlanName={subInfo.currentPlanName}
                  onUpgrade={handleOpenUpgrade}
                />
                </>
              ),
            },
            {
              key: 'quota',
              label: (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                  <PieChartOutlined /> {en ? 'Usage limits' : 'Hạn mức sử dụng'}
                </span>
              ),
              children: (
                <><QuotaTab
                  quotas={quotas}
                  subInfo={subInfo}
                  loading={loadingSubInfo}
                  onGoToPlans={() => setActiveTab('plans')}
                /><TopupOffers active={isPaidSubscriber && subInfo.daysRemaining > 1} renewalDate={subInfo.renewalDate} /></>
              ),
            },
            {
              key: 'history',
              label: (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                  <HistoryOutlined /> {en ? 'Payment history' : 'Lịch sử thanh toán'}
                </span>
              ),
              children: (
                <HistoryTab
                  currentBrand={currentBrand}
                  storedUser={storedUser}
                  invoices={invoices}
                  loading={historyLoading}
                  page={historyPage}
                  total={historyTotal}
                  error={historyError}
                  onRetry={() => setHistoryVersion(value => value + 1)}
                  onPageChange={setHistoryPage}
                  onViewInvoice={(invoice) => {
                    setSelectedInvoice(invoice);
                    setIsInvoiceModalOpen(true);
                  }}
                  onRetryPayment={(invoice) => {
                    const matchedPlan = plans.find(
                      (p) => p.name.trim().toUpperCase() === invoice.planName.trim().toUpperCase()
                    );
                    if (matchedPlan) {
                      setSelectedPlanForUpgrade(matchedPlan);
                      setIsPlanModalOpen(true);
                    } else {
                      setActiveTab('plans');
                    }
                  }}
                />
              ),
            },
          ]}
        />
      </Card>

      {/* 4. Payment / Upgrade Modal */}
      <SubscriptionPlanModal
        open={isPlanModalOpen}
        plan={selectedPlanForUpgrade}
        paying={paying}
        onCancel={() => setIsPlanModalOpen(false)}
        onConfirm={handleConfirmPayment}
      />

      {/* 5. Detailed Invoice Modal */}
      <InvoiceModal
        open={isInvoiceModalOpen}
        invoice={selectedInvoice}
        currentBrand={currentBrand}
        storedUser={storedUser}
        onCancel={() => setIsInvoiceModalOpen(false)}
      />
    </div>
  );
}
