import { uploadCreatorAccountAvatar } from '../../../services/creatorAccountAvatar';
import { isAxiosError } from 'axios';
import { CreatorMatch } from './CreatorMatch';
import { wf, workflowLocale, workflowMoney } from '../../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import ImageUploadButton from '../../../components/common/ImageUploadButton';
import CreatorAvatar from '../components/discovery/CreatorAvatar';
import { creatorService } from '../../../services/api/creatorService';
import { useRealtimePageSync } from '../../../hooks/useRealtimePageSync';
import { invalidateCreatorKey, peekCreatorCache, runCreatorCached } from '../../../services/creatorCache';
import React, { useCallback, useState, useEffect, useRef } from 'react';
import {
  Alert,
  Card,
  Row,
  Col,
  Tag,
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  Progress,
  Divider,
  Space,
  App,
  Popconfirm,
  Descriptions,
  Tooltip,
  Table, Tabs,
} from 'antd';
import {
  SafetyCertificateOutlined,
  DollarOutlined,
  ClockCircleOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  EyeOutlined,
  CheckCircleFilled,
  ThunderboltOutlined,
  CalendarOutlined,
  IdcardOutlined,
  RiseOutlined,
  CheckOutlined,
  StarFilled,
  GlobalOutlined,
  VideoCameraOutlined,
  FireOutlined,
} from '@ant-design/icons';
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  creatorPortalService, RATE_CARD_TEMPLATES,
  type AggregatedReachResponse,
  CreatorIdentityVerification,
  CreatorRateCardPackage,
} from '../../../services/api/creatorPortalService';
import { authService } from '../../../services/api/authService';
import { getErrorMessage } from '../../../i18n/workflowErrors';
import { channelVerificationService, type LinkedChannel } from '../../../services/api/channelVerificationService';
import ChannelVerification from './ChannelVerification';
import './CreatorPortalPage.css';

import CreatorCooperationPage from './CreatorCooperationPage';

export default function CreatorPortalPage() {
  return <PortalContent key={authService.getCurrentUser()?.id} />;
}

function rateError(error: unknown, writing: boolean) {
  if (isAxiosError(error)) {
    switch (error.response?.status) {
      case 401: case 403: return 'rcDenied';
      case 409: case 412: case 428: return 'rcConflict';
      case 400: case 422: return 'rcInvalid';
      case undefined: return 'rcNetwork';
    }
  }
  return writing ? 'rcSaveFailed' : 'rcProfileError';
}

function PortalContent() {
  const { message } = App.useApp();
  useTranslation('outreach');
  const location = useLocation();
  const navigate = useNavigate();

  const getTabFromPath = () => {
    const path = location.pathname;
    if (path.includes('verification')) return 'verification';
    if (path.includes('social')) return 'social';
    if (path.includes('rate-card')) return 'ratecard';
    if (path.includes('booking')) return 'bookings';
    return 'reach';
  };

  const [activeTab, setActiveTab] = useState<string>(getTabFromPath());

  useEffect(() => {
    setActiveTab(getTabFromPath());
  }, [location.pathname]);

  const handleTabChange = (key: string) => {
    setActiveTab(key);
    const routeMap: Record<string, string> = {
      reach: '/creator/dashboard',
      verification: '/creator/verification',
      social: '/creator/social-accounts',
      ratecard: '/creator/rate-card',
      bookings: '/creator/bookings',
    };
    if (routeMap[key]) {
      navigate(routeMap[key]);
    }
  };

  // State data
  const [verification, setVerification] = useState<CreatorIdentityVerification>(
    creatorPortalService.getVerification(),
  );
  const [linked, setLinked] = useState<LinkedChannel[] | null>(
    () => peekCreatorCache<LinkedChannel[]>('portal-linked-channels')?.value ?? null,
  );
  const [linkedError, setLinkedError] = useState('');
  const [rateCards, setRateCards] = useState<CreatorRateCardPackage[]>([]);
  const [templates, setTemplates] = useState(RATE_CARD_TEMPLATES);
  const [samples, setSamples] = useState(false);
  const [selection, setSelection] = useState<string[]>([]);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [profileState, setProfileState] = useState<'loading'|'error'|'ready'>('loading');
  const [profileError, setProfileError] = useState<'rcProfileError'|'rcConflict'|'rcDenied'|'rcNetwork'|'rcInvalid'|'rcSaveFailed'>('rcProfileError');
  const [reloadProfile, setReloadProfile] = useState(0);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const published = new Set(rateCards.map(card => card.id));
  const selectedTemplates = templates.filter(card => selection.includes(card.id) && !published.has(card.id));
  const catalog = samples ? templates : rateCards;
  const ready = profileState === 'ready' && !saving;
  const [rateCardSearch, setRateCardSearch] = useState('');
  const [rateCardPlatform, setRateCardPlatform] = useState<string>('ALL');
  const profileEtagRef = useRef<string | undefined>(undefined);
  const [reach, setReach] = useState<AggregatedReachResponse | null>(
    () => peekCreatorCache<AggregatedReachResponse>('portal-reach')?.value ?? null,
  );
  const user = authService.getCurrentUser();
  const { accountAvatar } = useOutletContext<{ accountAvatar?: string }>();
  const activeCreator = user?.role === 'CREATOR' && user.status === 'ACTIVE';
  const canVerify = activeCreator && (user.permissions?.includes('CLAIM_CREATOR_PROFILE') ?? false);
  const canViewClaims = activeCreator && (user.permissions?.includes('VIEW_OWN_CREATOR_CLAIM') ?? false);
  const channels = linked ?? [];
  const isVerified = channels.some(channel => channel.verifiedByInfluencerMatch);

  const [avatarUploading, setAvatarUploading] = useState(false);
  async function changeAvatar(creatorId: string, file: File, signal: AbortSignal) {
    const stored = await creatorService.uploadAvatar(creatorId, file, signal);
    if (!signal.aborted) setLinked(previous => previous?.map(channel =>
      channel.id === creatorId ? { ...channel, avatarUrl: stored.url } : channel) ?? null);
  }

  // Modal Rate Card
  const [rateCardModalOpen, setRateCardModalOpen] = useState(false);
  const [editingRateCard, setEditingRateCard] = useState<CreatorRateCardPackage | null>(null);
  const [rateCardForm] = Form.useForm();

  // Modal Update Verification CCCD
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [verifyForm] = Form.useForm();

  const linkedRequest = useRef(0);
  const fetchLinkedCached = useCallback(async (force: boolean, signal?: AbortSignal) => {
    const request = ++linkedRequest.current;
    const isCurrent = () => !signal?.aborted && request === linkedRequest.current;
    setLinkedError('');
    if (force) invalidateCreatorKey('portal-linked-channels');
    try {
      const items = await runCreatorCached(
        'portal-linked-channels',
        () => channelVerificationService.listLinked(),
        { ttl: 120_000, tags: ['creator-channels'], retryInvalidated: isCurrent },
      );
      if (!isCurrent()) return null;
      setLinkedError('');
      setLinked(items);
      return items;
    } catch (error) {
      if (isCurrent()) {
        if (!peekCreatorCache('portal-linked-channels')) setLinked(null);
        setLinkedError(getErrorMessage(error, wf('cannotLoadLinkedChannels')));
      }
      return null;
    }
  }, []);

  const reloadLinked = useCallback(
    (signal?: AbortSignal) => fetchLinkedCached(true, signal),
    [fetchLinkedCached],
  );

  useEffect(() => {
    if (!canVerify) {
      setLinked(null);
      setReach(null);
      return;
    }
    const cachedLinked = peekCreatorCache<LinkedChannel[]>('portal-linked-channels');
    if (cachedLinked) setLinked(cachedLinked.value);
    const cachedReach = peekCreatorCache<AggregatedReachResponse>('portal-reach');
    if (cachedReach) setReach(cachedReach.value);

    const controller = new AbortController();
    void fetchLinkedCached(false, controller.signal);
    void runCreatorCached(
      'portal-reach',
      () => creatorPortalService.fetchAggregatedReach(),
      { ttl: 120_000, tags: ['creator-reach'] },
    ).then((data) => {
      if (!controller.signal.aborted) setReach(data);
    });
    return () => {
      linkedRequest.current++;
      controller.abort();
    };
  }, [canVerify, user?.id, fetchLinkedCached]);

  useRealtimePageSync(() => { void reloadLinked(); }, canVerify, { syncOnFocus: true, pollIntervalMs: 30_000 });

  useEffect(() => {
    if (!activeCreator || !user?.id) return;
    const controller = new AbortController();
    void creatorPortalService.fetchProfileApi(user.id, controller.signal).then(snapshot => {
      if (controller.signal.aborted) return;
      profileEtagRef.current = snapshot.etag;
      setRateCards(snapshot.cards);
      setSelection(ids => ids.filter(id => !snapshot.cards.some(card => card.id === id)));
      setProfileState('ready');
    }).catch(error => {
      if (controller.signal.aborted) return;
      setProfileError(rateError(error, false));
      setProfileState('error');
    });
    return () => controller.abort();
  }, [activeCreator, user?.id, reloadProfile]);

  const retryProfile = () => {
    setProfileState('loading');
    setReloadProfile(n => n + 1);
  };

  const persistCards = async (updated: CreatorRateCardPackage[]) => {
    if (!user?.id || !ready || savingRef.current || !profileEtagRef.current) return false;
    if (updated.length > 20) {
      message.error(wf('rcLimit'));
      return false;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const result = await creatorPortalService.updateProfileApi(user.id, updated, profileEtagRef.current);
      if (authService.getCurrentUser()?.id !== user.id) return false;
      profileEtagRef.current = result.etag;
      invalidateCreatorKey('portal-profile');
      setRateCards(result.cards);
      return true;
    } catch (error) {
      const reason = rateError(error, true);
      message.error(wf(reason));
      setConfirmPublish(false);
      setProfileError(reason);
      if (reason !== 'rcInvalid') setProfileState('error');
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const publishSelected = async () => {
    if (!selectedTemplates.length || !await persistCards([...rateCards, ...selectedTemplates])) return;
    setSelection([]);
    setSamples(false);
    setRateCardSearch('');
    setRateCardPlatform('ALL');
    setConfirmPublish(false);
    message.success(wf('rcPublished'));
  };

  const handleOpenClaimModal = () => navigate('/creator/social-accounts?claim=new');

  // 1. Handlers cho Rate Card
  const handleOpenAddRateCard = () => {
    setEditingRateCard(null);
    rateCardForm.resetFields();
    rateCardForm.setFieldsValue({
      platform: 'TIKTOK',
      format: 'VIDEO',
      turnaroundDays: 3,
      usageRightsDays: 30,
      priceVnd: 15000000,
    });
    setRateCardModalOpen(true);
  };

  const handleOpenEditRateCard = (pkg: CreatorRateCardPackage) => {
    setEditingRateCard(pkg);
    rateCardForm.setFieldsValue({
      name: pkg.name,
      platform: pkg.platform,
      format: pkg.format,
      priceVnd: pkg.priceVnd,
      turnaroundDays: pkg.turnaroundDays,
      usageRightsDays: pkg.usageRightsDays,
      description: pkg.description,
      deliverablesText: pkg.deliverables.join('\n'),
    });
    setRateCardModalOpen(true);
  };

  const handleSaveRateCard = async () => {
    try {
      const values = await rateCardForm.validateFields();
      const deliverables = values.deliverablesText
        ? values.deliverablesText.split('\n').filter((d: string) => d.trim().length > 0)
        : [];

      const payload: CreatorRateCardPackage = {
        id: editingRateCard ? editingRateCard.id : 'rc_' + Date.now(),
        name: values.name,
        platform: values.platform,
        format: values.format,
        priceVnd: values.priceVnd,
        turnaroundDays: values.turnaroundDays,
        usageRightsDays: values.usageRightsDays,
        description: values.description || '',
        deliverables,
        isPopular: editingRateCard ? editingRateCard.isPopular : false,
      };

      const replace = (card: CreatorRateCardPackage) => card.id === payload.id ? payload : card;
      if (samples && editingRateCard) {
        setTemplates(templates.map(replace));
        setSelection(previous => [...new Set([...previous, payload.id])]);
      } else {
        if (!await persistCards(editingRateCard ? rateCards.map(replace) : [...rateCards, payload])) return;
        setSamples(false);
        message.success(editingRateCard ? wf('packageUpdated') : wf('packageAdded'));
      }
      setRateCardModalOpen(false);
    } catch { /* Form shows validation errors inline. */ }
  };

  const handleDeleteRateCard = async (id: string) => {
    if (await persistCards(rateCards.filter(card => card.id !== id))) message.success(wf('packageRemoved'));
  };

  // 4. Handlers cho Xác minh CCCD
  const handleOpenVerifyModal = () => {
    verifyForm.setFieldsValue({
      fullName: verification.fullName,
      idNumber: verification.idNumber,
      dateOfBirth: verification.dateOfBirth,
      phone: verification.phone,
      email: verification.email,
    });
    setVerifyModalOpen(true);
  };

  const handleSubmitVerification = async () => {
    try {
      const values = await verifyForm.validateFields();
      const updated = creatorPortalService.saveVerification(values);
      setVerification(updated);
      message.success(wf('idSubmittedForReview'));
      setVerifyModalOpen(false);
    } catch {}
  };

  const connectedChannelsCount = linked?.length;
  const avgRateCardPrice =
    rateCards.length > 0
      ? Math.round(rateCards.reduce((sum, r) => sum + r.priceVnd, 0) / rateCards.length)
      : 0;

  return (
    <div className="creator-studio-page">
      {/* ========================================================================= */}
      {/* VIEW 1: TỔNG QUAN CREATOR STUDIO (/creator/dashboard)                     */}
      {/* ========================================================================= */}
      {activeTab === 'reach' && (
        <div className="creator-studio-stack">
          {/* 1. Pastel Lavender Wave Hero Banner matching Admin Mockup 1:1 */}
          <header className="creator-hero-banner">
            <svg
              className="creator-hero-waves"
              viewBox="0 0 700 260"
              fill="none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M120 260 C 260 150, 360 220, 490 110 C 575 40, 645 65, 700 20 L 700 260 Z"
                fill="url(#creatorWave1)"
              />
              <path
                d="M240 260 C 370 180, 470 215, 580 125 C 635 80, 675 95, 700 65 L 700 260 Z"
                fill="url(#creatorWave2)"
              />
              <defs>
                <linearGradient id="creatorWave1" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#DDD6FE" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#C4B5FD" stopOpacity="0.65" />
                </linearGradient>
                <linearGradient id="creatorWave2" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#A78BFA" stopOpacity="0.45" />
                </linearGradient>
              </defs>
            </svg>

            <div className="creator-hero-left">
              <div className="creator-avatar-ring-wrap">
                <CreatorAvatar size={78} src={accountAvatar} name={user?.fullName} />
                {activeCreator && <div className="creator-account-camera">
                  <ImageUploadButton label={wf('changePhoto')} disabled={avatarUploading}
                    onBusyChange={setAvatarUploading}
                    upload={(file, signal) => uploadCreatorAccountAvatar(user.id, file, signal)} />
                </div>}
                <span
                  className={`creator-status-dot ${isVerified ? 'verified' : 'unverified'}`}
                  title={isVerified ? wf('verifiedChannelOnInfluencerMatch') : wf('verificationUnconfirmed')}
                />
              </div>

              <div className="creator-hero-info">
                <div className="creator-hero-status-row">
                  <span className="creator-live-pill">
                    <span className="creator-live-dot" />
                    {isVerified ? wf('verifiedChannel') : wf('creatorProfile')}
                  </span>
                </div>

                <h1 className="creator-editorial-title">
                  {user?.fullName || wf('creatorLabel504')} <span className="creator-editorial-italic">Creator Studio</span>
                </h1>

                <p className="creator-hero-bio">
                  {wf('linkAndVerifyYourChannelsToDisplay')}
                </p>

                <div className="creator-hero-chips">
                  <span className="creator-meta-chip">
                    <strong>{wf('linkedChannelsLabel822')}</strong> {connectedChannelsCount ?? '—'}
                  </span>
                </div>
              </div>
            </div>

            <div className="creator-hero-actions">
              <Button
                icon={<CalendarOutlined />}
                onClick={() => handleTabChange('bookings')}
                className="creator-secondary-btn"
              >
                {wf('myCollaborations')}
              </Button>
              <Button
                icon={<DollarOutlined />}
                onClick={() => handleTabChange('ratecard')}
                className="creator-secondary-btn"
              >
                {wf('rateCard')}{rateCards.length})
              </Button>
              <Button
                type="primary"
                icon={<SafetyCertificateOutlined />}
                onClick={handleOpenClaimModal}
                className="creator-primary-btn"
              >
                {wf('submitVerificationClaim')}
              </Button>
            </div>
          </header>

          {/* 2. 4 Core KPI Bento Cards (Real data from /creators/portal/analytics/reach) */}
          {(() => {
            const totalFollowers = reach?.totalFollowers ?? 0;
            const totalAvgViews = reach?.totalAvgViews ?? 0;
            const rawEr = reach?.averageEngagementRate ?? 0;
            const erPct = rawEr > 0 ? (rawEr <= 1 ? rawEr * 100 : rawEr) : 0;
            const channelTotal = reach?.channelCount ?? connectedChannelsCount ?? 0;
            const fmtCount = (n: number) =>
              n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M`
              : n >= 1_000 ? `${(n / 1_000).toFixed(1)}K`
              : n.toLocaleString(workflowLocale());
            const breakdown = reach?.platformBreakdown ?? [];
            const chartData = breakdown.map(item => ({
              name: item.userName ? `@${item.userName.replace(/^@+/, '')}` : item.platform,
              platform: item.platform,
              followers: Number(item.followers ?? 0),
              avgViews: Number(item.avgViews ?? 0),
            }));

            return <>
              <div className="creator-bento-grid-4">
                <section className="creator-bento-card">
                  <div className="creator-bento-row">
                    <div className="creator-bento-icon blue">
                      <EyeOutlined />
                    </div>
                    <div className="creator-bento-body">
                      <span className="creator-bento-label">{wf('totalFollowers')}</span>
                      <p className="creator-bento-value">{fmtCount(totalFollowers)}</p>
                      <div>
                        <span className="creator-bento-badge neutral">
                          {wf('combined')} {channelTotal} {wf('channels')}
                        </span>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="creator-bento-card">
                  <div className="creator-bento-row">
                    <div className="creator-bento-icon amber">
                      <VideoCameraOutlined />
                    </div>
                    <div className="creator-bento-body">
                      <span className="creator-bento-label">{wf('averageViewsPerVideo')}</span>
                      <p className="creator-bento-value">{fmtCount(totalAvgViews)}</p>
                      <div>
                        <span className="creator-bento-badge neutral">
                          {wf('basedOnVerifiedData')}
                        </span>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="creator-bento-card">
                  <div className="creator-bento-row">
                    <div className="creator-bento-icon green">
                      <FireOutlined />
                    </div>
                    <div className="creator-bento-body">
                      <span className="creator-bento-label">{wf('engagementRateER')}</span>
                      <p className="creator-bento-value">
                        {erPct > 0 ? `${erPct.toFixed(2)}%` : '—'}
                      </p>
                      <div>
                        <span className="creator-growth-pill">
                          {erPct > 0 ? wf('weightedAverage') : wf('erUnavailable')}
                        </span>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="creator-bento-card">
                  <div className="creator-bento-row">
                    <div className="creator-bento-icon purple">
                      <GlobalOutlined />
                    </div>
                    <div className="creator-bento-body">
                      <span className="creator-bento-label">{wf('linkedChannels')}</span>
                      <p className="creator-bento-value">{channelTotal} {wf('channels')}</p>
                      <div>
                        <span className="creator-bento-badge">
                          {reach?.platforms?.length ? reach.platforms.join(', ') : wf('noLinkedChannelsLabel833')}
                        </span>
                      </div>
                    </div>
                  </div>
                </section>
              </div>

              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: 12,
                  background: '#FAF5FF',
                  border: '1px solid #E9D5FF',
                  fontSize: 13,
                  color: '#334155',
                  lineHeight: 1.55,
                  marginBottom: 18,
                }}
              >
                <strong style={{ color: '#6D28D9' }}>{wf('aiRecommendationsMemoryPostCampaignLearning')}</strong>{' '}
                {wf('timelyCollaborationsMeetingKPIsWithPositiveReviews')}{' '}
                <strong>{wf('mTrackRecord')}</strong> {wf('and')} <strong>{wf('mBrandFit')}</strong>{wf('helpingFutureRecommendations')}
              </div>

              {/* 3. Real Analytics Row: Channel Comparison BarChart + Linked Channel Breakdown */}
              <Row gutter={[18, 18]}>
                <Col xs={24} lg={14}>
                  <Card
                    variant="borderless"
                    className="creator-section-card"
                    title={
                      <div className="creator-card-header-inline">
                        <div>
                          <div className="creator-card-title">{wf('linkedChannelPerformance')}</div>
                          <div className="creator-card-subtitle">{wf('compareFollowersAndAverageViews')}</div>
                        </div>
                        <Tag color="blue" style={{ borderRadius: 999, fontWeight: 600, margin: 0 }}>
                          {wf('actualData')}
                        </Tag>
                      </div>
                    }
                  >
                    {chartData.length ? (
                      <div style={{ width: '100%', height: 260 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartData} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                            <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                            <YAxis
                              tick={{ fontSize: 11.5, fill: '#64748B' }}
                              axisLine={false}
                              tickLine={false}
                              tickFormatter={(val: number) => fmtCount(val)}
                            />
                            <RechartsTooltip
                              formatter={(val: unknown, name: unknown) => [
                                Number(val).toLocaleString(workflowLocale()),
                                name === 'followers' ? wf('followers') : wf('averageViews'),
                              ]}
                              contentStyle={{ borderRadius: 10, borderColor: '#E2E8F0', fontSize: 12.5 }}
                            />
                            <Legend formatter={(value) => (value === 'followers' ? wf('followers') : wf('averageViews'))} />
                            <Bar dataKey="followers" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={42} />
                            <Bar dataKey="avgViews" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={42} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div style={{ textAlign: 'center', padding: '36px 16px', color: '#64748B' }}>
                        <p style={{ marginBottom: 12 }}>{wf('verifyAChannelToViewMetrics')}</p>
                        <Button type="primary" className="creator-primary-btn" onClick={handleOpenClaimModal}>
                          {wf('linkVerifyNow')}
                        </Button>
                      </div>
                    )}
                  </Card>
                </Col>

                <Col xs={24} lg={10}>
                  <Card
                    variant="borderless"
                    className="creator-section-card"
                    title={
                      <div>
                        <div className="creator-card-title">{wf('channelDetails')}</div>
                        <div className="creator-card-subtitle">{wf('syncedMetricsByChannel')}</div>
                      </div>
                    }
                  >
                    {breakdown.length ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {breakdown.map((ch) => {
                          const chEr = ch.engagementRate != null
                            ? (ch.engagementRate <= 1 ? ch.engagementRate * 100 : ch.engagementRate)
                            : null;
                          return (
                            <div key={ch.channelId} className="creator-mini-row" style={{ background: '#F8FAFC', borderColor: '#E1E7F0' }}>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 700, color: '#0F172A', fontSize: 13.5 }}>
                                  {ch.displayName || ch.userName || ch.platform}
                                </div>
                                <div style={{ fontSize: 12, color: '#64748B' }}>
                                  {ch.platform} · {ch.userName ? `@${ch.userName.replace(/^@+/, '')}` : '—'}
                                </div>
                              </div>
                              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                <div style={{ fontWeight: 700, color: '#2563EB', fontSize: 13 }}>
                                  {fmtCount(Number(ch.followers ?? 0))} followers
                                </div>
                                <div style={{ fontSize: 12, color: '#64748B' }}>
                                  {fmtCount(Number(ch.avgViews ?? 0))} views · ER {chEr != null ? `${chEr.toFixed(2)}%` : '—'}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div style={{ textAlign: 'center', padding: '36px 16px', color: '#64748B' }}>
                        {wf('noAnalyticsAvailable')}
                      </div>
                    )}
                  </Card>
                </Col>
              </Row>
            </>;
          })()}

          {/* 4. Quick Workspace Overview: Linked Channels & Active Rate Cards */}
          <Row gutter={[18, 18]}>
            <Col xs={24} lg={12}>
              <Card
                bordered={false}
                className="creator-section-card"
                title={<span className="creator-card-title">{wf('linkedSocialChannels')}{connectedChannelsCount ?? '—'})</span>}
                extra={
                  <Button type="link" size="small" onClick={() => handleTabChange('social')} style={{ fontWeight: 700, color: '#7C3AED', padding: 0 }}>
                    {wf('manageChannels')}
                  </Button>
                }
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {channels.slice(0, 3).map((ch) => (
                    <div key={ch.id} className="creator-mini-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <CreatorAvatar size={40} src={ch.avatarUrl ?? undefined} name={ch.displayName || ch.userName || ch.externalId} />
                        <ImageUploadButton label={wf('changePhoto')} disabled={!activeCreator || avatarUploading}
                          onBusyChange={setAvatarUploading}
                          upload={(file, signal) => changeAvatar(ch.id, file, signal)} />
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontWeight: 700, color: '#0F172A', fontSize: 13.5 }}>{ch.displayName || ch.userName || ch.externalId}</span>
                            <Tag style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', margin: 0 }}>
                              {ch.platform}
                            </Tag>
                          </div>
                          <div style={{ fontSize: 12, color: '#64748B' }}>
                            {ch.userName || ch.externalId}
                          </div>
                        </div>
                      </div>
                      <Tag color={ch.verifiedByInfluencerMatch ? 'success' : 'default'} style={{ borderRadius: 999, fontWeight: 600, margin: 0 }}>
                        {ch.verifiedByInfluencerMatch ? wf('verifiedLabel852') : wf('linked')}
                      </Tag>
                    </div>
                  ))}
                </div>
              </Card>
            </Col>

            <Col xs={24} lg={12}>
              <Card
                bordered={false}
                className="creator-section-card"
                title={<span className="creator-card-title">{wf('featuredPackages')}{rateCards.length} {wf('packages')}</span>}
                extra={
                  <Button type="link" size="small" onClick={() => handleTabChange('ratecard')} style={{ fontWeight: 700, color: '#7C3AED', padding: 0 }}>
                    {wf('editRateCard')}
                  </Button>
                }
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {rateCards.slice(0, 3).map((pkg) => (
                    <div key={pkg.id} className="creator-mini-row">
                      <div style={{ minWidth: 0, flex: 1, paddingRight: 12 }}>
                        <div style={{ fontWeight: 700, color: '#1E1B4B', fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {pkg.name}
                        </div>
                        <div style={{ fontSize: 12, color: '#6B7280' }}>
                          {pkg.platform} • {pkg.format} {wf('delivery')} {pkg.turnaroundDays} {wf('days')}
                        </div>
                      </div>
                      <div style={{ fontWeight: 800, color: '#6D28D9', fontSize: 14, whiteSpace: 'nowrap' }}>
                        {workflowMoney(pkg.priceVnd)}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </Col>
          </Row>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 2: BẢNG GIÁ RATE CARD (/creator/rate-card - Đồng bộ Admin Table UI)  */}
      {/* ========================================================================= */}
      {activeTab === 'ratecard' && (
        <div className="creator-admin-rate-page">
          <CreatorMatch type="RATE_CARD" />
          <header className="creator-admin-rate-header">
            <div>
              <h1>{wf('rateCardLabel859')}</h1>
              <p>{wf('manageProductionPackagesPricesAndDeliveryTerms')}</p>
            </div>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              disabled={!ready} onClick={handleOpenAddRateCard}
              style={{ fontWeight: 600, borderRadius: 8 }}
            >
              {wf('addPackage')}
            </Button>
          </header>

          <div className="creator-admin-rate-stats">
            <section>
              <span>{wf('listedPackages')}</span>
              <strong>{rateCards.length} {wf('packagesLabel863')}</strong>
              <small>{wf('visibleToBrands')}</small>
            </section>
            <section>
              <span>{wf('averagePrice')}</span>
              <strong>{rateCards.length ? workflowMoney(avgRateCardPrice) : '—'}</strong>
              <small>{wf('basedOn')} {rateCards.length} {wf('currentPackages')}</small>
            </section>
            <section>
              <span>{wf('availability')}</span>
              <strong>{wf('openLabel869')}</strong>
              <small>{wf('acceptingInvitations')}</small>
            </section>
          </div>

          {profileState === 'error' && <Alert type="error" showIcon title={wf(profileError)}
            action={<Button onClick={retryProfile}>{wf('retry')}</Button>}/>}
          <div className="creator-admin-rate-table">
            <div style={{paddingInline:16}}>
              <Tabs activeKey={samples ? 'samples' : 'live'} onChange={tab => {
                setSamples(tab === 'samples'); setRateCardSearch(''); setRateCardPlatform('ALL');
              }} items={[
                {key:'live', label:wf('rcLive')+' ('+rateCards.length+')'},
                {key:'samples', label:wf('rcTemplates')+' ('+templates.length+')'},
              ]}/>
              {samples && <Space wrap>
                <span>{wf('rcTemplateHint')}</span>
                <Button type="primary" disabled={!ready || !selectedTemplates.length}
                  onClick={() => setConfirmPublish(true)}>{wf('rcPublish')} ({selectedTemplates.length})</Button>
              </Space>}
            </div>
            <Modal open={confirmPublish} title={wf('rcConfirmPublish')} onOk={publishSelected}
              okText={wf('rcPublish')} cancelText={wf('cancel')} confirmLoading={saving}
              okButtonProps={{disabled:!ready}} onCancel={() => !saving && setConfirmPublish(false)}>
              {selectedTemplates.map(pkg => <p key={pkg.id}>{pkg.name} · <strong>{workflowMoney(pkg.priceVnd)}</strong></p>)}
            </Modal>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', padding: '14px 16px', borderBottom: '1px solid #EEF2F6' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: 1 }}>
                <Input
                  allowClear
                  value={rateCardSearch}
                  onChange={e => setRateCardSearch(e.target.value)}
                  placeholder={wf('searchPackagesDescriptionsOrDeliverables')}
                  style={{ maxWidth: 340 }}
                />
                <Select
                  value={rateCardPlatform}
                  onChange={setRateCardPlatform}
                  style={{ width: 170 }}
                  options={[
                    { value: 'ALL', label: wf('allPlatforms') },
                    { value: 'TIKTOK', label: 'TikTok' },
                    { value: 'INSTAGRAM', label: 'Instagram' },
                    { value: 'FACEBOOK', label: 'Facebook' },
                    { value: 'MULTI_PLATFORM', label: wf('crossPlatform') },
                  ]}
                />
              </div>
              <span style={{ fontSize: 12.5, color: '#64748B' }}>
                {(() => {
                  const q = rateCardSearch.trim().toLowerCase();
                  const count = catalog.filter(pkg => {
                    if (rateCardPlatform !== 'ALL' && pkg.platform !== rateCardPlatform) return false;
                    if (!q) return true;
                    return [pkg.name, pkg.description, pkg.platform, pkg.format, ...pkg.deliverables]
                      .filter(Boolean)
                      .some(v => String(v).toLowerCase().includes(q));
                  }).length;
                  return wf('packagesLabel874', { v0: count });
                })()}
              </span>
            </div>

            <Table<CreatorRateCardPackage>
              rowKey="id"
              loading={profileState === 'loading'}
              rowSelection={samples ? {
                selectedRowKeys:selection, preserveSelectedRowKeys:true,
                onChange: keys => setSelection(keys.map(String)),
                getCheckboxProps: pkg => ({disabled:!ready || published.has(pkg.id)}),
              } : undefined}
              dataSource={catalog.filter(pkg => {
                if (rateCardPlatform !== 'ALL' && pkg.platform !== rateCardPlatform) return false;
                const q = rateCardSearch.trim().toLowerCase();
                if (!q) return true;
                return [pkg.name, pkg.description, pkg.platform, pkg.format, ...pkg.deliverables]
                  .filter(Boolean)
                  .some(v => String(v).toLowerCase().includes(q));
              })}
              pagination={{ pageSize: 5, hideOnSinglePage: true, showSizeChanger: false }}
              scroll={{ x: 960 }}
              locale={{ emptyText: wf('noMatchingPackagesSelectAddPackageTo') }}
              columns={[
                {
                  title: wf('package'),
                  key: 'name',
                  width: 235,
                  render: (_, pkg) => (
                    <div className="creator-rate-table-name">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <strong>{pkg.name}</strong>
                        {pkg.isPopular && <Tag color="purple" style={{ margin: 0, fontSize: 11 }}>{wf('popular')}</Tag>}
                      </div>
                      <p title={pkg.description}>{pkg.description || wf('noDescription')}</p>
                    </div>
                  ),
                },
                {
                  title: wf('platformFormat'),
                  key: 'platform',
                  width: 155,
                  render: (_, pkg) => (
                    <Tag color="geekblue" style={{ margin: 0, fontWeight: 600 }}>
                      {pkg.platform} · {pkg.format}
                    </Tag>
                  ),
                },
                {
                  title: wf('listPrice'),
                  key: 'price',
                  width: 145,
                  render: (_, pkg) => (
                    <div className="creator-rate-table-price">
                      <strong>{workflowMoney(pkg.priceVnd)}</strong>
                      <span>{wf('deliveryLabel881')} {pkg.turnaroundDays} {wf('days')}</span>
                    </div>
                  ),
                },
                {
                  title: <span style={{ whiteSpace: 'nowrap' }}>{wf('usageRights')}</span>,
                  dataIndex: 'usageRightsDays',
                  key: 'usageRightsDays',
                  width: 105,
                  render: (days: number) => <span style={{ whiteSpace: 'nowrap' }}>{days} {wf('days')}</span>,
                },
                {
                  title: wf('deliverablesLabel883'),
                  key: 'deliverables',
                  width: 245,
                  render: (_, pkg) => (
                    <ul className="creator-rate-deliverables-mini">
                      {pkg.deliverables.map((d, idx) => (
                        <li key={idx}>{d}</li>
                      ))}
                    </ul>
                  ),
                },
                {
                  title: '',
                  key: 'actions',
                  width: 140,
                  align: 'right',
                  render: (_, pkg) => samples && published.has(pkg.id) ? <Tag color="green">{wf('rcLive')}</Tag> : (
                    <Space size={6}>
                      <Button size="small" disabled={!ready} onClick={() => handleOpenEditRateCard(pkg)}>{wf('edit')}</Button>
                      {!samples && <Popconfirm title={wf('deleteThisPackage')} okText={wf('delete')} cancelText={wf('cancel')} onConfirm={() => handleDeleteRateCard(pkg.id)}>
                        <Button size="small" disabled={!ready} danger>{wf('delete')}</Button>
                      </Popconfirm>}
                    </Space>
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 3: KÊNH LIÊN KẾT & CLAIM TÍCH XANH (/creator/social-accounts)        */}
      {/* ========================================================================= */}
      {activeTab === 'social' && <ChannelVerification canVerify={canVerify} canViewClaims={canViewClaims}
        linked={linked} linkedError={linkedError} reloadLinked={reloadLinked} />}

      {/* ========================================================================= */}
      {/* VIEW 4: ĐỊNH DANH PHÁP LÝ eKYC (/creator/verification)                    */}
      {/* ========================================================================= */}
      {activeTab === 'verification' && <Card className="creator-section-card" title={wf('legalIdentity')}>
        <Alert type="info" showIcon title={wf('idVerificationUnavailable')}
          description={wf('verifyViaPlatformOrSubmitManualEvidence')} />
        <Button style={{ marginTop: 16 }} onClick={() => handleTabChange('social')}>{wf('goToLinkedChannels')}</Button>
      </Card>}

      {/* ========================================================================= */}
      {/* VIEW 5: QUẢN LÝ HỢP TÁC & BOOKING (/creator/bookings)                     */}
      {/* ========================================================================= */}
      {activeTab === 'bookings' && <CreatorCooperationPage />}

      {/* MODAL 1: ADD / EDIT RATE CARD */}
      <Modal
        centered
        rootClassName="rate-card-modal"
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15.5, fontWeight: 700, color: '#0F172A' }}>
            <DollarOutlined style={{ color: '#7C3AED' }} />
            <span>{editingRateCard ? wf('editPackage') : wf('addPackage')}</span>
          </div>
        }
        footer={(_, {OkBtn, CancelBtn}) => <>
          {profileState === 'error' && <Button onClick={retryProfile}>{wf('retry')}</Button>}
          <CancelBtn/><OkBtn/>
        </>}
        open={rateCardModalOpen} confirmLoading={saving} okButtonProps={{disabled:!ready}}
        onCancel={() => setRateCardModalOpen(false)}
        onOk={() => void handleSaveRateCard()}
        okText={samples && editingRateCard ? wf('rcKeepEdit') : wf('savePackage')}
        cancelText={wf('cancel')}
        width={660}
        destroyOnHidden
      >
        <Form form={rateCardForm} layout="vertical" className="rate-card-modal-form">
          <Form.Item name="name" label={wf('packageName')} rules={[{ required: true, message: wf('enterPackageName') }]}>
            <Input placeholder={wf('exampleInDepthTikTokReviewS')} />
          </Form.Item>

          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item name="platform" label={wf('platform')} rules={[{ required: true }]}>
                <Select
                  options={[
                    { value: 'TIKTOK', label: 'TikTok' },
                    { value: 'INSTAGRAM', label: 'Instagram' },
                    { value: 'FACEBOOK', label: 'Facebook' },
                    { value: 'MULTI_PLATFORM', label: wf('crossPlatform') },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="format" label={wf('format')} rules={[{ required: true }]}>
                <Select
                  options={[
                    { value: 'VIDEO', label: wf('shortVideoS') },
                    { value: 'REEL', label: wf('verticalVideoReel') },
                    { value: 'STORY', label: wf('hourStory') },
                    { value: 'REVIEW', label: wf('longVideoReview') },
                    { value: 'COMBO', label: wf('bundle') },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col xs={24} sm={10}>
              <Form.Item name="priceVnd" label={wf('listPriceVND')} rules={[{ required: true, message: wf('enterPrice') }]}>
                <InputNumber<number>
                  style={{ width: '100%' }}
                  formatter={(val) => val == null ? '' : `${val}`.replace(/\B(?=(\d{3})+(?!\d))/g, workflowLocale() === 'en-US' ? ',' : '.')}
                  parser={(val) => Number((val ?? '').replace(/[.,]/g, ''))}
                  addonAfter="₫"
                  min={1000000}
                  step={1000000}
                />
              </Form.Item>
            </Col>
            <Col xs={12} sm={7}>
              <Form.Item name="turnaroundDays" label={wf('deliveryDays')} rules={[{ required: true }]}>
                <InputNumber min={1} max={30} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={12} sm={7}>
              <Form.Item name="usageRightsDays" label={wf('usageRightsDays')} rules={[{ required: true }]}>
                <InputNumber min={7} max={365} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="description" label={wf('benefits')}>
            <Input.TextArea autoSize={{ minRows: 2 }} style={{ overflow: 'hidden', resize: 'none' }} placeholder={wf('describeStyleScriptAndEngagementTargets')} />
          </Form.Item>

          <Form.Item name="deliverablesText" label={wf('deliverablesOnePerLine')} style={{ marginBottom: 0 }}>
            <Input.TextArea autoSize={{ minRows: 3 }} style={{ overflow: 'hidden', resize: 'none' }} placeholder={wf('hdTikTokVideoSBioLinkFor')} />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL 3: VERIFICATION CCCD */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 800 }}>
            <IdcardOutlined style={{ color: '#7C3AED' }} />
            <span>{wf('updateIdentityProfileEKYC')}</span>
          </div>
        }
        open={verifyModalOpen}
        onCancel={() => setVerifyModalOpen(false)}
        onOk={() => void handleSubmitVerification()}
        okText={wf('submitForReview')}
        cancelText={wf('cancel')}
        width={520}
        destroyOnHidden
      >
        <Form form={verifyForm} layout="vertical" style={{ marginTop: 14 }}>
          <Form.Item name="fullName" label={wf('fullLegalName')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="idNumber" label={wf('idNumberDigits')} rules={[{ required: true }]}>
                <Input maxLength={12} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="dateOfBirth" label={wf('dateOfBirthYYYYMMDD')} rules={[{ required: true }]}>
                <Input placeholder="1997-11-13" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="phone" label={wf('registeredPhone')} rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="email" label={wf('notificationEmail')} rules={[{ required: true, type: 'email' }]}>
                <Input />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </div>
  );
}
