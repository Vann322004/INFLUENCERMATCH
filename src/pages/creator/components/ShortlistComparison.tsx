import { useMemo, useState, type ReactNode } from 'react';
import { Select, Tag, Tooltip } from 'antd';
import {
  BarChartOutlined,
  CalendarOutlined,
  CommentOutlined,
  CrownOutlined,
  EyeOutlined,
  HeartOutlined,
  InfoCircleOutlined,
  RiseOutlined,
  SafetyCertificateOutlined,
  ShareAltOutlined,
  TagOutlined,
  TeamOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Comparison, CompareItem } from '../../../types/api/shortlist.types';
import CreatorAvatar from './discovery/CreatorAvatar';
import { formatCreatorNicheLabel } from './discovery/discoveryUtils';
import { shortlistLabel } from './shortlistDisplay';

const text = (value: string | null | undefined) => (value == null || value === '' ? 'Chưa có' : value);

const formatCompareNiche = (raw: string | null | undefined, isEn: boolean): string => {
  if (!raw) return '';
  const cleaned = [...new Set(
    raw
      .split(/[,;]/)
      .map((part) => part.trim())
      .filter((part) => part && part.toUpperCase() !== 'UNKNOWN')
      .map((part) => formatCreatorNicheLabel(part, isEn))
      .filter(Boolean)
  )];
  return cleaned.join(', ');
};

function formatInt(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return '—';
  return Math.round(value).toLocaleString('vi-VN');
}

function formatEr(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${(value * 100).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

function formatCollectedAt(value: string | null | undefined) {
  if (!value) return 'Chưa có';
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return 'Chưa có';
  return new Date(ts).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function confidencePct(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return value <= 1 ? Math.round(value * 100) : Math.round(value);
}

type CompareTab = 'overview' | 'performance' | 'profile';

interface CompareRow {
  key: string;
  group: 'performance' | 'profile' | 'workflow';
  label: string;
  icon: ReactNode;
  numeric?: (item: CompareItem) => number | null | undefined;
  value: (item: CompareItem) => string;
  renderType?: 'metric' | 'confidence' | 'pill' | 'text';
  tooltip?: (item: CompareItem) => string;
}

const fields: CompareRow[] = [
  {
    key: 'followers',
    group: 'performance',
    label: 'Người theo dõi',
    icon: <TeamOutlined />,
    numeric: item => item.metrics?.followers,
    value: item => formatInt(item.metrics?.followers),
    renderType: 'metric',
  },
  {
    key: 'engagementRate',
    group: 'performance',
    label: 'Tỷ lệ tương tác',
    icon: <ThunderboltOutlined />,
    numeric: item => item.metrics?.engagementRate,
    value: item => formatEr(item.metrics?.engagementRate),
    renderType: 'metric',
  },
  {
    key: 'avgViews',
    group: 'performance',
    label: 'Lượt xem TB / nội dung',
    icon: <EyeOutlined />,
    numeric: item => item.metrics?.avgViews,
    value: item => formatInt(item.metrics?.avgViews),
    renderType: 'metric',
  },
  {
    key: 'avgLikes',
    group: 'performance',
    label: 'Lượt thích TB',
    icon: <HeartOutlined />,
    numeric: item => item.metrics?.avgLikes,
    value: item => formatInt(item.metrics?.avgLikes),
    renderType: 'metric',
  },
  {
    key: 'avgComments',
    group: 'performance',
    label: 'Bình luận TB',
    icon: <CommentOutlined />,
    numeric: item => item.metrics?.avgComments,
    value: item => formatInt(item.metrics?.avgComments),
    renderType: 'metric',
  },
  {
    key: 'avgShares',
    group: 'performance',
    label: 'Chia sẻ TB',
    icon: <ShareAltOutlined />,
    numeric: item => item.metrics?.avgShares,
    value: item => formatInt(item.metrics?.avgShares),
    renderType: 'metric',
  },
  {
    key: 'dataConfidence',
    group: 'profile',
    label: 'Độ tin cậy dữ liệu',
    icon: <SafetyCertificateOutlined />,
    value: item => {
      const pct = confidencePct(item.metrics?.dataConfidence);
      return pct != null ? `${pct}%` : 'Chưa xác định';
    },
    renderType: 'confidence',
    tooltip: item => {
      const source = item.sourceType ? shortlistLabel(item.sourceType) : 'Dữ liệu công khai';
      const verified = item.verifiedByInfluencerMatch ? 'Đã xác minh' : 'Chưa xác minh';
      return `Nguồn: ${source} · ${verified}`;
    },
  },
  {
    key: 'freshness',
    group: 'profile',
    label: 'Cập nhật dữ liệu',
    icon: <CalendarOutlined />,
    value: item => formatCollectedAt(item.metrics?.collectedAt),
    renderType: 'text',
  },
  {
    key: 'feeStatus',
    group: 'profile',
    label: 'Trạng thái báo giá',
    icon: <TagOutlined />,
    value: item => {
      const status = item.feeAssessmentStatus?.trim().toUpperCase();
      if (!status || status === 'MISSING' || status === 'UNAVAILABLE' || status === 'UNKNOWN') return 'Chưa có báo giá';
      if (status === 'AVAILABLE' || status === 'READY' || status === 'RATE_CARD') return 'Đã có báo giá';
      if (status === 'ESTIMATED') return 'Giá tham khảo';
      return shortlistLabel(status, 'Chưa có báo giá');
    },
    renderType: 'pill',
  },
  {
    key: 'triage',
    group: 'workflow',
    label: 'Ưu tiên & Trạng thái',
    icon: <InfoCircleOutlined />,
    value: item => `${shortlistLabel(item.priority)} · ${shortlistLabel(item.status)}`,
    renderType: 'text',
  },
  {
    key: 'note',
    group: 'workflow',
    label: 'Ghi chú chiến dịch',
    icon: <InfoCircleOutlined />,
    value: item => item.note?.trim() || 'Chưa có ghi chú',
    renderType: 'text',
  },
];

type VisualMetricKey = 'engagementRate' | 'followers' | 'avgViews' | 'avgLikes' | 'avgShares' | 'dataConfidence';

const VISUAL_METRICS: { value: VisualMetricKey; label: string; format: (c: CompareItem) => string; getNum: (c: CompareItem) => number }[] = [
  {
    value: 'engagementRate',
    label: 'Tỷ lệ tương tác',
    format: c => formatEr(c.metrics?.engagementRate),
    getNum: c => c.metrics?.engagementRate ?? 0,
  },
  {
    value: 'followers',
    label: 'Người theo dõi',
    format: c => formatInt(c.metrics?.followers),
    getNum: c => c.metrics?.followers ?? 0,
  },
  {
    value: 'avgViews',
    label: 'Lượt xem TB',
    format: c => formatInt(c.metrics?.avgViews),
    getNum: c => c.metrics?.avgViews ?? 0,
  },
  {
    value: 'avgLikes',
    label: 'Lượt thích TB',
    format: c => formatInt(c.metrics?.avgLikes),
    getNum: c => c.metrics?.avgLikes ?? 0,
  },
  {
    value: 'avgShares',
    label: 'Chia sẻ TB',
    format: c => formatInt(c.metrics?.avgShares),
    getNum: c => c.metrics?.avgShares ?? 0,
  },
  {
    value: 'dataConfidence',
    label: 'Độ tin cậy dữ liệu',
    format: c => {
      const pct = confidencePct(c.metrics?.dataConfidence);
      return pct != null ? `${pct}%` : '—';
    },
    getNum: c => confidencePct(c.metrics?.dataConfidence) ?? 0,
  },
];

const formatPlatformLabel = (platform?: string | null) => {
  const u = String(platform || '').trim().toUpperCase();
  if (u === 'TIKTOK') return 'TikTok';
  if (u === 'INSTAGRAM') return 'Instagram';
  if (u === 'FACEBOOK') return 'Facebook';
  if (u === 'YOUTUBE') return 'YouTube';
  return platform ? platform.trim() : '';
};

const creatorDisplayName = (c: CompareItem) => c.displayName || c.userName || 'Nhà sáng tạo';

export default function ShortlistComparison({ data }: { data: Comparison }) {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en');
  const creators = data.creators;

  const [activeTab, setActiveTab] = useState<CompareTab>('overview');
  const [visualMetric, setVisualMetric] = useState<VisualMetricKey>('engagementRate');

  const bestByKey = (row: CompareRow) => {
    if (!row.numeric) return null;
    let maxVal = -Infinity;
    for (const item of creators) {
      const val = row.numeric(item);
      if (typeof val === 'number' && Number.isFinite(val) && val > maxVal) maxVal = val;
    }
    return Number.isFinite(maxVal) && maxVal > 0 ? maxVal : null;
  };

  const perfRows = fields.filter(r => r.group === 'performance' && r.numeric);
  const winCounts = new Map<string, number>();
  if (creators.length > 1) {
    for (const row of perfRows) {
      const best = bestByKey(row);
      if (best == null) continue;
      for (const item of creators) {
        if (row.numeric?.(item) === best) {
          winCounts.set(item.creatorId, (winCounts.get(item.creatorId) ?? 0) + 1);
        }
      }
    }
  }
  const maxWins = Math.max(0, ...winCounts.values());

  const visibleRows = useMemo(() => {
    if (activeTab === 'performance') return fields.filter(r => r.group === 'performance');
    if (activeTab === 'profile') return fields.filter(r => r.group === 'profile' || r.group === 'workflow');
    return fields;
  }, [activeTab]);

  // Deterministic insights directly from real comparison metrics
  const insights = useMemo(() => {
    if (!creators.length) return { reachLeader: null, erLeader: null, confidenceLeader: null };
    const topBy = (getter: (c: CompareItem) => number) =>
      creators.reduce((best, cur) => (getter(cur) > getter(best) ? cur : best), creators[0]);

    const reachLeader = topBy(c => c.metrics?.followers ?? 0);
    const erLeader = topBy(c => c.metrics?.engagementRate ?? 0);
    const confidenceLeader = topBy(c => confidencePct(c.metrics?.dataConfidence) ?? 0);
    return { reachLeader, erLeader, confidenceLeader };
  }, [creators]);

  const activeVisualSpec = VISUAL_METRICS.find(m => m.value === visualMetric) ?? VISUAL_METRICS[0];
  const sortedVisualCreators = useMemo(() => {
    const list = [...creators].sort((a, b) => activeVisualSpec.getNum(b) - activeVisualSpec.getNum(a));
    const maxVal = Math.max(0, ...list.map(c => activeVisualSpec.getNum(c)));
    return { list, maxVal };
  }, [creators, activeVisualSpec]);

  return (
    <div className="sl-compare-v2-root">
      <div className="sl-compare-tabs" role="tablist" aria-label="Nhóm tiêu chí so sánh">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'overview'}
          className={`sl-compare-tab-pill${activeTab === 'overview' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <BarChartOutlined /> Tổng quan
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'performance'}
          className={`sl-compare-tab-pill${activeTab === 'performance' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('performance')}
        >
          <RiseOutlined /> Hiệu suất chi tiết
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'profile'}
          className={`sl-compare-tab-pill${activeTab === 'profile' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('profile')}
        >
          <SafetyCertificateOutlined /> Hồ sơ & Tin cậy
        </button>
      </div>

      <div className={`sl-compare-v2-layout${creators.length >= 4 ? ' is-wide' : ''}`}>
        <section className="sl-panel sl-compare-board sl-compare-v2-main">
          <div className="sl-compare-matrix-scroll">
          <div
            className="sl-compare-matrix"
            style={{ ['--compare-cols' as string]: creators.length }}
          >
            <div className="sl-compare-matrix-head">
              <div className="sl-compare-cell sl-compare-label-col">Tiêu chí</div>
              {creators.map(item => {
                const wins = winCounts.get(item.creatorId) ?? 0;
                const isLeader = maxWins > 0 && wins === maxWins;
                const nicheText = formatCompareNiche(item.metrics?.niche, isEn);
                return (
                  <div key={item.creatorId} className={`sl-compare-cell sl-compare-creator-col${isLeader ? ' is-leader' : ''}`}>
                    <div className="sl-compare-creator-top">
                      <CreatorAvatar size={40} src={item.avatarUrl || undefined} name={creatorDisplayName(item)} />
                      <div className="sl-compare-creator-info">
                        <strong title={creatorDisplayName(item)}>{creatorDisplayName(item)}</strong>
                        <span>{item.userName ? '@' + item.userName.replace(/^@+/, '') : '—'}</span>
                        <span
                          className="sl-compare-creator-subline"
                          title={[formatPlatformLabel(item.platform), nicheText].filter(Boolean).join(' · ')}
                        >
                          {[formatPlatformLabel(item.platform), nicheText].filter(Boolean).join(' · ')}
                        </span>
                      </div>
                    </div>
                    <div className="sl-compare-creator-tags">
                      <span className={`sl-compare-leader-badge${isLeader ? ' is-top' : wins === 0 ? ' is-empty' : ''}`}>
                        {isLeader ? `Dẫn đầu ${wins}/${perfRows.length}` : `Dẫn ${wins}/${perfRows.length}`}
                      </span>
                    </div>
                    <div className="sl-compare-creator-actions">
                      <button
                        type="button"
                        className="sl-compare-profile-link"
                        onClick={() => navigate(`/creators/${item.creatorId}?campaignId=${encodeURIComponent(data.campaignId)}`, { state: { from: 'compare', returnTo: '/creators/shortlist/compare', campaignId: data.campaignId } })}
                      >
                        Xem hồ sơ
                      </button>
                      {item.profileUrl && /^https?:\/\//i.test(item.profileUrl) && (
                        <a className="sl-compare-profile-link is-secondary" href={item.profileUrl} target="_blank" rel="noopener noreferrer">
                          Kênh gốc ↗
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {visibleRows.map(row => {
              const best = bestByKey(row);
              return (
                <div key={row.key} className="sl-compare-matrix-row">
                  <div className="sl-compare-cell sl-compare-label-col sl-compare-label-with-icon">
                    <span className="sl-compare-row-icon" aria-hidden="true">{row.icon}</span>
                    <span>{row.label}</span>
                  </div>
                  {creators.map(item => {
                    const rawNum = row.numeric ? row.numeric(item) : null;
                    const isBest = best != null && rawNum === best && creators.length > 1;
                    const pct = best != null && typeof rawNum === 'number' && Number.isFinite(rawNum) && rawNum > 0
                      ? Math.max(6, Math.min(100, Math.round((rawNum / best) * 100)))
                      : 0;
                    const display = row.value(item);

                    if (row.renderType === 'confidence') {
                      return (
                        <div key={item.creatorId} className="sl-compare-cell">
                          <div className="sl-compare-confidence-pill">
                            <strong>{display}</strong>
                            {row.tooltip && (
                              <Tooltip title={row.tooltip(item)}>
                                <InfoCircleOutlined style={{ color: '#64748B', fontSize: 13 }} />
                              </Tooltip>
                            )}
                          </div>
                        </div>
                      );
                    }

                    if (row.renderType === 'pill') {
                      return (
                        <div key={item.creatorId} className="sl-compare-cell">
                          <span className="sl-compare-status-chip">{display}</span>
                        </div>
                      );
                    }

                    return (
                      <div key={item.creatorId} className={`sl-compare-cell${isBest ? ' is-best' : ''}`}>
                        <div className="sl-compare-val-row">
                          <span className="sl-compare-val-text">{display}</span>
                          {isBest && <span className="sl-compare-best-dot">Cao nhất</span>}
                        </div>
                        {row.numeric && (
                          <div className="sl-compare-bar-track" aria-hidden>
                            <div
                              className="sl-compare-bar-fill"
                              style={{ width: `${pct}%`, background: isBest ? '#6D28D9' : '#CBD5E1' }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
          </div>

          <div className="sl-compare-mobile-cards">
            {creators.map(item => (
              <article key={item.creatorId} className="sl-compare-mobile-card">
                <header className="sl-compare-mobile-head">
                  <CreatorAvatar size={40} src={item.avatarUrl || undefined} name={creatorDisplayName(item)} />
                  <div>
                    <strong>{creatorDisplayName(item)}</strong>
                    <span>{item.userName ? '@' + item.userName.replace(/^@+/, '') : '—'} · {text(item.platform)}</span>
                  </div>
                  <Tag color={item.verifiedByInfluencerMatch ? 'green' : 'default'} style={{ marginLeft: 'auto', marginInlineEnd: 0 }}>
                    {item.verifiedByInfluencerMatch ? 'Đã xác minh' : 'Chưa xác minh'}
                  </Tag>
                </header>
                <dl className="sl-compare-mobile-grid">
                  {visibleRows.map(row => {
                    const best = bestByKey(row);
                    const rawNum = row.numeric ? row.numeric(item) : null;
                    const isBest = best != null && rawNum === best && creators.length > 1;
                    return (
                      <div key={row.key} className={isBest ? 'is-best' : undefined}>
                        <dt>{row.label}</dt>
                        <dd>{row.value(item)}</dd>
                      </div>
                    );
                  })}
                </dl>
              </article>
            ))}
          </div>
        </section>

        <aside className="sl-compare-v2-sidebar" aria-label="Tóm tắt đối chiếu">
          <div className="sl-panel sl-compare-insight-card">
            <h3 className="sl-compare-side-title">
              <CrownOutlined style={{ color: '#7C3AED' }} /> Nhận định nhanh
            </h3>
            <div className="sl-compare-insight-list">
              {insights.reachLeader && (
                <div className="sl-compare-insight-item">
                  <span className="sl-compare-insight-icon is-amber"><CrownOutlined /></span>
                  <div>
                    <strong>Độ phủ tốt nhất:</strong>{' '}
                    <span>
                      {creatorDisplayName(insights.reachLeader)} ({formatInt(insights.reachLeader.metrics?.followers)} người theo dõi
                      {insights.reachLeader.metrics?.avgViews ? `, ${formatInt(insights.reachLeader.metrics.avgViews)} lượt xem TB` : ''}).
                    </span>
                  </div>
                </div>
              )}
              {insights.erLeader && (
                <div className="sl-compare-insight-item">
                  <span className="sl-compare-insight-icon is-emerald"><RiseOutlined /></span>
                  <div>
                    <strong>Tương tác nổi bật:</strong>{' '}
                    <span>
                      {creatorDisplayName(insights.erLeader)} ({formatEr(insights.erLeader.metrics?.engagementRate)}
                      {insights.erLeader.metrics?.avgShares ? `, chia sẻ TB ${formatInt(insights.erLeader.metrics.avgShares)}` : ''}).
                    </span>
                  </div>
                </div>
              )}
              {insights.confidenceLeader && (
                <div className="sl-compare-insight-item">
                  <span className="sl-compare-insight-icon is-blue"><SafetyCertificateOutlined /></span>
                  <div>
                    <strong>Dữ liệu tin cậy:</strong>{' '}
                    <span>
                      {creatorDisplayName(insights.confidenceLeader)} (
                      {confidencePct(insights.confidenceLeader.metrics?.dataConfidence) != null
                        ? `tin cậy ${confidencePct(insights.confidenceLeader.metrics?.dataConfidence)}%`
                        : shortlistLabel(insights.confidenceLeader.sourceType)}
                      ).
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="sl-panel sl-compare-visual-card">
            <div className="sl-compare-visual-head">
              <h3 className="sl-compare-side-title">
                <BarChartOutlined style={{ color: '#64748B' }} /> So sánh trực quan
              </h3>
              <Select
                size="small"
                placement="bottomRight"
                popupMatchSelectWidth={false}
                getPopupContainer={trigger => trigger.parentElement || document.body}
                value={visualMetric}
                onChange={setVisualMetric}
                options={VISUAL_METRICS.map(m => ({ value: m.value, label: m.label }))}
                style={{ minWidth: 140 }}
              />
            </div>
            <div className="sl-compare-visual-bars">
              {sortedVisualCreators.list.map((c, idx) => {
                const val = activeVisualSpec.getNum(c);
                const pct = sortedVisualCreators.maxVal > 0 && val > 0
                  ? Math.max(8, Math.round((val / sortedVisualCreators.maxVal) * 100))
                  : 0;
                return (
                  <div key={c.creatorId} className="sl-compare-visual-row">
                    <CreatorAvatar size={28} src={c.avatarUrl || undefined} name={creatorDisplayName(c)} />
                    <div className="sl-compare-visual-track-wrap">
                      <div className="sl-compare-visual-meta">
                        <span>{creatorDisplayName(c)}</span>
                        <strong>{activeVisualSpec.format(c)}</strong>
                      </div>
                      <div className="sl-compare-visual-track">
                        <div
                          className="sl-compare-visual-fill"
                          style={{
                            width: `${pct}%`,
                            background: idx === 0 ? '#6D28D9' : '#CBD5E1',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="sl-panel sl-compare-readiness-card">
            <h3 className="sl-compare-side-title">
              <SafetyCertificateOutlined style={{ color: '#64748B' }} /> Độ sẵn sàng dữ liệu
            </h3>
            <div className="sl-compare-readiness-list">
              <div className="sl-compare-readiness-row">
                <span>Đã xác minh kênh</span>
                <strong>{creators.filter(c => c.verifiedByInfluencerMatch).length}/{creators.length} kênh</strong>
              </div>
              <div className="sl-compare-readiness-row">
                <span>Dữ liệu mới cập nhật</span>
                <strong>{creators.filter(c => c.metrics?.freshnessStatus === 'FRESH').length}/{creators.length} kênh</strong>
              </div>
              <div className="sl-compare-readiness-row">
                <span>Đã có báo giá</span>
                <strong>
                  {creators.filter(c => {
                    const s = c.feeAssessmentStatus?.trim().toUpperCase();
                    return s === 'AVAILABLE' || s === 'READY' || s === 'RATE_CARD';
                  }).length}/{creators.length} kênh
                </strong>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
