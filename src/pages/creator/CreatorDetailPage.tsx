import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Card, Empty, Spin, Tag, message } from 'antd';
import {
  ArrowLeftOutlined,
  CalendarOutlined,
  CheckCircleFilled,
  EyeOutlined,
  LikeOutlined,
  LinkOutlined,
  MessageOutlined,
  PlayCircleOutlined,
  SafetyCertificateOutlined,
  ShareAltOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { creatorService } from '../../services/api/creatorService';
import { creatorPortalService, type CreatorRateCardPackage } from '../../services/api/creatorPortalService';
import { shortlistService } from '../../services/api/shortlistService';
import { authService } from '../../services/api/authService';
import { activeCampaignId } from '../../services/campaignContext';
import { getStoredUser } from '../../services/authSession';
import type { CreatorDetail } from '../../types/api/creator.types';
import CreatorAvatar from './components/discovery/CreatorAvatar';
import { formatVietnamDate, formatVietnamDateTime } from '../../utils/dateUtils';
import { formatCreatorNicheLabel } from './components/discovery/discoveryUtils';
import AddToShortlistModal from '../../components/discovery/AddToShortlistModal';
import './CreatorDetailPage.css';

const numberText = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
  ? value.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) : 'Chưa có dữ liệu';
const integerText = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
  ? Math.round(value).toLocaleString('vi-VN') : 'Chưa có dữ liệu';
const compactMetricText = (value: unknown) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'Chưa có';
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} Tr`;
  if (value >= 1_000) return `${Math.round(value / 1_000).toLocaleString('vi-VN')} N`;
  return Math.round(value).toLocaleString('vi-VN');
};
const formatCreatorNiche = (value: string, isEn: boolean) => formatCreatorNicheLabel(value, isEn);
const safeLink = (value: unknown) => {
  try { const url = new URL(String(value)); return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined; }
  catch { return undefined; }
};
const formatPostDate = (value?: string | null) => {
  if (!value) return null;
  return formatVietnamDate(value) ?? value.replace('T', ' ').replace(/\.\d+/, '');
};
function PostCardMedia({ src, views, platform }: { src?: string | null; views?: number | null; platform?: string | null }) {
  const validUrl = safeLink(src);
  const [broken, setBroken] = useState(false);
  const viewText = typeof views === 'number' && Number.isFinite(views)
    ? `${Math.round(views).toLocaleString('vi-VN')} lượt xem`
    : null;

  if (!validUrl || broken) {
    return (
      <div className="cd-dm-post-noimg-head">
        <span className="cd-dm-post-platform">{platform || 'VIDEO'}</span>
        {viewText && (
          <span className="cd-dm-post-views-pill">
            <EyeOutlined /> {viewText}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="cd-dm-post-cover">
      <img
        className="cd-dm-post-cover-backdrop"
        src={validUrl}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
      />
      <img
        className="cd-dm-post-cover-img"
        src={validUrl}
        alt="Ảnh bài đăng"
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
      />
      {viewText && (
        <span className="cd-dm-post-views-overlay">
          <EyeOutlined /> {viewText}
        </span>
      )}
    </div>
  );
}

const pointerKey = () => `im_creator_detail:${getStoredUser()?.id ?? 'anonymous'}`;
const storedCreator = () => { try { return sessionStorage.getItem(pointerKey()) || ''; } catch { return ''; } };

export default function CreatorDetailPage() {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en');
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const creatorId = id || location.state?.creatorId || location.state?.creator?.id || storedCreator();
  const campaignId = new URLSearchParams(location.search).get('campaignId') || location.state?.campaignId || location.state?.campaign?.id || activeCampaignId();
  const [creator, setCreator] = useState<CreatorDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [saved, setSaved] = useState<boolean | null>(null);
  const [shortlistError, setShortlistError] = useState(false);
  const [shortlistOpen, setShortlistOpen] = useState(false);
  const [rateCards, setRateCards] = useState<CreatorRateCardPackage[]>([]);

  const signedInUser = authService.getCurrentUser();
  const canClaim = signedInUser?.role === 'CREATOR' && signedInUser.status === 'ACTIVE'
    && signedInUser.permissions?.includes('CLAIM_CREATOR_PROFILE');

  useEffect(() => {
    if (!creatorId) return;
    try { sessionStorage.setItem(pointerKey(), creatorId); } catch { /* Optional navigation pointer. */ }
    if (id || location.search) navigate('/creators/detail', { replace: true,
      state: { ...location.state, creatorId, campaignId } });
  }, [creatorId, campaignId, id, location.search, location.state, navigate]);

  useEffect(() => {
    let active = true;
    setCreator(null); setError(''); setLoading(Boolean(creatorId)); setSaved(null); setShortlistError(false);
    if (!creatorId) return;
    creatorService.getCreatorById(creatorId).then(data => { if (active) setCreator(data); })
      .catch(err => { if (active) setError(err?.response?.data?.detail || 'Không thể tải hồ sơ nhà sáng tạo.'); })
      .finally(() => { if (active) setLoading(false); });
    if (campaignId) shortlistService.all(campaignId).then(items => {
      if (active) setSaved(items.some(item => item.creatorId === creatorId && item.status !== 'REMOVED'));
    }).catch(() => { if (active) setShortlistError(true); });
    if (signedInUser?.role === 'BRAND') {
      creatorPortalService.fetchCreatorRateCards(creatorId).then(cards => {
        if (active) setRateCards(cards);
      }).catch(() => { if (active) setRateCards([]); });
    }
    return () => { active = false; };
  }, [creatorId, campaignId, retry, signedInUser?.role]);

  const backTarget = location.state?.returnTo || (location.state?.from === 'compare' ? '/creators/shortlist/compare' : location.state?.from === 'shortlist' ? '/creators/shortlist' : '/discovery');
  const backLabel = location.state?.from === 'compare' ? 'Quay lại so sánh' : location.state?.from === 'shortlist' ? 'Quay lại danh sách chọn' : 'Quay lại khám phá';
  const [refreshingData, setRefreshingData] = useState(false);
  const [pollingRefresh, setPollingRefresh] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState<string>('');

  useEffect(() => {
    if (!pollingRefresh || !creatorId) return;
    let cancelled = false;
    const creatorAny = creator as (CreatorDetail & { observedAt?: string; collectedAt?: string }) | null;
    const beforeStamp = creatorAny?.observedAt || creatorAny?.collectedAt || creator?.authorizedAt || '';
    const beforePostId = creator?.recentPosts?.[0]?.id || '';
    let attempts = 0;
    const maxAttempts = 15; // ~60s

    const timer = window.setInterval(async () => {
      attempts += 1;
      try {
        const latest = await creatorService.getCreatorById(creatorId);
        if (cancelled) return;
        const latestAny = latest as CreatorDetail & { observedAt?: string; collectedAt?: string };
        const latestStamp = latestAny.observedAt || latestAny.collectedAt || latest.authorizedAt || '';
        const latestPostId = latest.recentPosts?.[0]?.id || '';
        const changed = (latestStamp && latestStamp !== beforeStamp)
          || (latestPostId && latestPostId !== beforePostId)
          || latest.followers !== creator?.followers
          || latest.avgViews !== creator?.avgViews
          || latest.engagementRate !== creator?.engagementRate;
        if (changed) {
          setCreator(latest);
          setPollingRefresh(false);
          setRefreshNotice('');
          message.success('Dữ liệu kênh vừa được cập nhật mới!');
          return;
        }
      } catch {
        // Keep polling quietly while background crawler finishes
      }
      if (attempts >= maxAttempts && !cancelled) {
        setPollingRefresh(false);
        setRefreshNotice('Hệ thống vẫn đang thu thập dữ liệu; bạn có thể tải lại trang sau ít phút để xem số liệu mới nhất.');
      }
    }, 4000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [pollingRefresh, creatorId, creator]);

  const handleRefreshCreatorData = async () => {
    if (refreshingData || pollingRefresh || !creatorId) return;
    if (!campaignId) {
      message.info('Vui lòng chọn chiến dịch trước khi gửi yêu cầu cập nhật dữ liệu.');
      return;
    }
    setRefreshingData(true);
    setRefreshNotice('');
    message.loading({ content: `Đang gửi yêu cầu cập nhật dữ liệu cho ${username ? `@${username}` : 'kênh này'}...`, key: 'refresh_detail_creator' });
    try {
      const result = await creatorService.requestDataRefresh(campaignId, creatorId, crypto.randomUUID());
      message.success({ content: result.message || 'Đã ghi nhận yêu cầu. Hệ thống đang tự động kiểm tra dữ liệu mới...', key: 'refresh_detail_creator', duration: 5 });
      setPollingRefresh(true);
    } catch (err: any) {
      message.error({ content: err?.response?.data?.message || err?.message || 'Chưa gửi được yêu cầu cập nhật. Dữ liệu đã lưu vẫn dùng được.', key: 'refresh_detail_creator' });
    } finally {
      setRefreshingData(false);
    }
  };

  const back = () =>
    navigate(backTarget, {
      state: {
        ...(campaignId ? { campaignId } : {}),
        fromCreatorDetail: true,
        discoveryPage: location.state?.discoveryPage,
        discoveryTab: location.state?.discoveryTab,
      },
    });

  if (!creatorId) return <div className="creator-detail-container"><Empty description="Chọn một nhà sáng tạo từ trang khám phá hoặc danh sách chọn để xem hồ sơ" /><Button onClick={() => navigate('/discovery')}>Về trang khám phá</Button></div>;
  if (loading) return <div className="creator-detail-container"><div className="creator-detail-loading"><Spin size="large" /></div></div>;
  if (error || !creator) return <div className="creator-detail-container"><Alert type="error" title={error || 'Không tìm thấy nhà sáng tạo.'} action={<><Button onClick={() => setRetry(value => value + 1)}>Thử lại</Button><Button onClick={back}>{backLabel}</Button></>} /></div>;

  const name = creator.displayName || creator.userName || 'Nhà sáng tạo';
  const username = creator.userName?.replace(/^@+/, '');
  const categories = [...new Set([creator.niche, creator.category].filter(Boolean).flatMap(value => value!.split(/[,;]/)).map(value => value.trim()).filter(Boolean))];
  const profileLink = safeLink(creator.profileUrl);
  const posts = creator.recentPosts ?? [];

  const engagementText = typeof creator.engagementRate === 'number' && Number.isFinite(creator.engagementRate)
    ? `${(creator.engagementRate * 100).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
    : 'Chưa có';

  const chartData = [...posts]
    .slice(0, 8)
    .reverse()
    .map((post, index) => {
      const dateLabel = post.postedAt
        ? new Date(post.postedAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
        : `Bài ${index + 1}`;
      const views = typeof post.views === 'number' && Number.isFinite(post.views) ? post.views : 0;
      const interactions =
        (typeof post.likes === 'number' && Number.isFinite(post.likes) ? post.likes : 0) +
        (typeof post.comments === 'number' && Number.isFinite(post.comments) ? post.comments : 0) +
        (typeof post.shares === 'number' && Number.isFinite(post.shares) ? post.shares : 0);
      return {
        name: dateLabel === 'Invalid Date' ? `Bài ${index + 1}` : dateLabel,
        views,
        interactions,
      };
    });
  const showChart = chartData.length >= 2 && chartData.some((item) => item.views > 0 || item.interactions > 0);
  const fees = [creator.estimatedFeeMin, creator.estimatedFeeMax];
  const hasFee = fees.some(value => typeof value === 'number' && Number.isFinite(value));
  const feeText = hasFee ? `${fees[0] != null ? integerText(fees[0]) : 'Chưa có mức tối thiểu'} – ${fees[1] != null ? integerText(fees[1]) : 'Chưa có mức tối đa'} ₫` : 'Chưa có dữ liệu';
  const sourceLabel = creator.sourceType === 'AUTHORIZED' ? 'Kênh đã cấp quyền truy cập' : creator.sourceType === 'PUBLIC' ? 'Dữ liệu công khai' : 'Chưa có thông tin nguồn';

  return (
    <div className="creator-detail-container creator-detail-live">
      <Button type="text" icon={<ArrowLeftOutlined />} onClick={back} className="creator-detail-back">{backLabel}</Button>

      {/* 1. Thẻ tổng quan kênh phong cách Data Manager */}
      <Card className="cd-dm-hero-card">
        <div className="cd-dm-hero-top">
          <div className="cd-dm-hero-identity">
            <CreatorAvatar src={creator.avatarUrl} name={name} size={56} />
            <div className="cd-dm-hero-title-block">
              <div className="cd-dm-hero-name-row">
                <h1>{name}</h1>
                {creator.verifiedByInfluencerMatch === true && (
                  <CheckCircleFilled style={{ color: '#7C3AED', fontSize: 16 }} title="Đã xác minh trên InfluencerMatch" />
                )}
                {creator.platform && <span className="cd-dm-platform-badge">{creator.platform}</span>}
                {saved === true && <Tag color="purple" style={{ margin: 0, borderRadius: 6 }}>Đã lưu trong chiến dịch</Tag>}
              </div>
              {username && <p className="cd-dm-hero-handle">@{username}</p>}
            </div>
          </div>

          <div className="cd-dm-hero-actions">
            {profileLink && (
              <a href={profileLink} target="_blank" rel="noopener noreferrer" className="cd-dm-profile-link">
                <LinkOutlined /> Mở trang cá nhân ↗
              </a>
            )}
            <Button
              icon={<SyncOutlined spin={refreshingData || pollingRefresh} />}
              loading={refreshingData}
              disabled={pollingRefresh}
              onClick={() => void handleRefreshCreatorData()}
            >
              {pollingRefresh ? 'Đang chờ cào mới...' : 'Cập nhật dữ liệu'}
            </Button>
            {canClaim && (
              <Button icon={<SafetyCertificateOutlined style={{ color: '#1D4ED8' }} />} onClick={() => navigate('/creator/social-accounts?claim=new')}>
                Gửi bằng chứng thủ công
              </Button>
            )}
            <Button
              type="primary"
              disabled={Boolean(campaignId) && saved === null}
              onClick={() => saved && campaignId ? navigate('/creators/shortlist', { state: { campaignId } }) : setShortlistOpen(true)}
            >
              {saved ? 'Xem trong danh sách chọn' : 'Lưu vào danh sách'}
            </Button>
          </div>
        </div>

        {(pollingRefresh || refreshNotice) && (
          <Alert
            type={pollingRefresh ? 'info' : 'warning'}
            showIcon
            style={{ marginBottom: 14 }}
            title={pollingRefresh ? 'Đang cào lại dữ liệu kênh trong nền — trang sẽ tự cập nhật ngay khi có kết quả mới.' : refreshNotice}
          />
        )}

        {/* Tiểu sử kênh */}
        <div className="cd-dm-bio-box">
          <span className="cd-dm-bio-label">TIỂU SỬ KÊNH</span>
          <p className="cd-dm-bio-text">
            {creator.bio?.trim() || 'Chưa có tiểu sử'}
          </p>
        </div>

        {/* 4 Ô chỉ số chuẩn Data Manager */}
        <div className="cd-dm-stat-grid">
          <div className="cd-dm-stat-card">
            <span className="cd-dm-stat-label">NGƯỜI THEO DÕI</span>
            <strong className="cd-dm-stat-value">{compactMetricText(creator.followers)}</strong>
            <span className="cd-dm-stat-sub is-green">
              {typeof creator.followers === 'number' ? integerText(creator.followers) : 'Chưa có dữ liệu'}
            </span>
          </div>

          <div className="cd-dm-stat-card">
            <span className="cd-dm-stat-label">LƯỢT XEM TRUNG BÌNH</span>
            <strong className="cd-dm-stat-value is-rose">{compactMetricText(creator.avgViews)}</strong>
            <span className="cd-dm-stat-sub">
              {typeof creator.avgViews === 'number'
                ? (creator.avgViews >= 1000 ? integerText(creator.avgViews) : 'Trung bình / video')
                : 'Chưa có dữ liệu'}
            </span>
          </div>

          <div className="cd-dm-stat-card">
            <span className="cd-dm-stat-label">LƯỢT THÍCH TRUNG BÌNH</span>
            <strong className="cd-dm-stat-value is-purple">{compactMetricText(creator.avgLikes)}</strong>
            <span className="cd-dm-stat-sub">
              {typeof creator.avgLikes === 'number'
                ? (creator.avgLikes >= 1000 ? `${integerText(creator.avgLikes)} / bài` : 'Trung bình / video')
                : 'Chưa có dữ liệu'}
            </span>
          </div>

          <div className="cd-dm-stat-card is-highlight">
            <span className="cd-dm-stat-label is-green">TƯƠNG TÁC</span>
            <strong className="cd-dm-stat-value is-green">{engagementText}</strong>
            <span className="cd-dm-stat-sub is-green">Trung bình bài viết</span>
          </div>
        </div>

        {/* Thanh meta dưới thẻ */}
        <div className="cd-dm-meta-footer">
          {categories.length > 0 && (
            <span>Ngành hàng: <strong>{categories.map((cat) => formatCreatorNiche(cat, isEn)).join(', ')}</strong></span>
          )}
          <span>Khu vực: <strong>{creator.location || 'Chưa có dữ liệu'}</strong></span>
          <span>Phí ước tính: <strong>{feeText}</strong></span>
          <span>Nguồn: <strong>{sourceLabel}</strong></span>
          {(creator.authorizedAt || location.state?.creator?.observedAt || location.state?.creator?.collectedAt) && (
            <span>
              Cập nhật:{' '}
              <strong>
                {formatVietnamDateTime(
                  creator.authorizedAt || location.state?.creator?.observedAt || location.state?.creator?.collectedAt,
                )}
              </strong>
            </span>
          )}
        </div>

        {shortlistError && (
          <Alert
            type="warning"
            title="Chưa kiểm tra được trạng thái danh sách chọn"
            action={<Button size="small" onClick={() => setRetry(value => value + 1)}>Thử lại</Button>}
            style={{ marginTop: 12 }}
          />
        )}
      </Card>

      {/* 2. Danh sách nội dung trích xuất (4 cột giống Data Manager Jobs) */}
      <section className="cd-dm-posts-section" aria-label="Danh sách nội dung đã ghi nhận">
        <div className="cd-dm-section-heading">
          <h2>Danh sách nội dung đã ghi nhận: {posts.length} bài đăng</h2>
          <span>Trích xuất từ trang cá nhân công khai gần nhất</span>
        </div>

        {posts.length ? (
          <div className={posts.length <= 3 ? 'cd-dm-posts-grid is-few' : 'cd-dm-posts-grid'}>
            {posts.map((post, index) => {
              const link = safeLink(post.postUrl);
              const postedDate = formatPostDate(post.postedAt);
              return (
                <article key={`${post.platformPostId ?? 'post'}-${index}`} className="cd-dm-post-card">
                  <PostCardMedia src={post.thumbnailUrl || post.coverUrl} views={post.views} platform={creator.platform} />
                  <div className="cd-dm-post-body">
                    {postedDate && (
                      <div className="cd-dm-post-date">
                        <CalendarOutlined /> Ngày đăng: {postedDate}
                      </div>
                    )}
                    <p className="cd-dm-post-caption" title={post.caption || undefined}>
                      {post.caption?.trim() || 'Bài đăng chưa có mô tả'}
                    </p>
                    <div className="cd-dm-post-footer">
                      <div className="cd-dm-post-reactions">
                        <span className="is-likes"><LikeOutlined /> {integerText(post.likes)}</span>
                        <span className="is-comments"><MessageOutlined /> {integerText(post.comments)}</span>
                        <span className="is-shares"><ShareAltOutlined /> {integerText(post.shares)}</span>
                      </div>
                      {link && (
                        <a href={link} target="_blank" rel="noopener noreferrer" className="cd-dm-post-link-btn">
                          Xem bài đăng trên {(creator.platform || 'KÊNH').toUpperCase()} ↗
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <Card className="cd-dm-empty-posts">
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có bài đăng được đồng bộ" />
            {profileLink && (
              <Button href={profileLink} target="_blank" rel="noopener noreferrer">
                Xem nội dung trên kênh
              </Button>
            )}
          </Card>
        )}
      </section>

      {/* 3. Biểu đồ xu hướng & Rate Card (nếu có) */}
      {(showChart || rateCards.length > 0) && (
        <div className="cd-dm-extra-grid">
          {showChart && (
            <Card className="creator-detail-chart-card">
              <div className="creator-detail-chart-head">
                <div>
                  <h3>Xu hướng lượt xem &amp; tương tác gần đây</h3>
                  <p>Thống kê trên {chartData.length} bài đăng công khai gần nhất.</p>
                </div>
                <div className="creator-detail-chart-legend">
                  <span><i style={{ background: '#7C3AED' }} />Lượt xem</span>
                  <span><i style={{ background: '#10B981' }} />Tương tác</span>
                </div>
              </div>
              <div className="creator-detail-chart-wrap">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EEF0F6" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} width={52} tickFormatter={(v) => Number(v).toLocaleString('vi-VN')} />
                    <Tooltip
                      formatter={(value: unknown, name: unknown) => [
                        integerText(Number(value)),
                        name === 'views' ? 'Lượt xem' : 'Tương tác',
                      ]}
                      contentStyle={{ borderRadius: 10, borderColor: '#E1E7F0', fontSize: 12.5 }}
                    />
                    <Bar dataKey="views" name="views" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="interactions" name="interactions" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          {rateCards.length > 0 && (
            <Card title="Bảng giá dịch vụ do nhà sáng tạo công bố" className="cd-dm-ratecard-panel">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {rateCards.map((pkg) => (
                  <div key={pkg.id} style={{ padding: '12px 14px', border: '1px solid #E1E7F0', borderRadius: 10, background: '#FAFBFD' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ color: '#0F172A', fontSize: 14 }}>{pkg.name}</strong>
                      <strong style={{ color: '#7C3AED', fontSize: 15 }}>{pkg.priceVnd.toLocaleString('vi-VN')} ₫</strong>
                    </div>
                    <div style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>
                      {pkg.platform} · {pkg.format} · Giao bài {pkg.turnaroundDays} ngày · Bản quyền {pkg.usageRightsDays} ngày
                    </div>
                    {pkg.deliverables?.length > 0 && (
                      <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12.5, color: '#334155' }}>
                        {pkg.deliverables.map((d, i) => <li key={i}>{d}</li>)}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      <AddToShortlistModal
        open={shortlistOpen}
        onClose={() => setShortlistOpen(false)}
        defaultCampaignId={campaignId || undefined}
        creator={{ id: creator.id, name, username: username || '', avatar: creator.avatarUrl || '', platform: creator.platform }}
        onSuccess={selectedCampaignId => { if (selectedCampaignId === campaignId) setSaved(true); }}
      />
    </div>
  );
}
