import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Select, Tag, Tooltip } from 'antd';
import {
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
import type { Comparison, CompareItem } from '../../../types/api/shortlist.types';
import CreatorAvatar from './discovery/CreatorAvatar';
import { shortlistLabel } from './shortlistDisplay';

const text = (value: string | null | undefined, isEn = false) => (value == null || value === '' ? (isEn ? 'N/A' : 'Chưa có') : value);

function formatInt(value: number | null | undefined, isEn = false) {
  if (value == null || !Number.isFinite(value)) return '—';
  return Math.round(value).toLocaleString(isEn ? 'en-US' : 'vi-VN');
}

function formatEr(value: number | null | undefined, isEn = false) {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${(value * 100).toLocaleString(isEn ? 'en-US' : 'vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

function formatCollectedAt(value: string | null | undefined, isEn = false) {
  if (!value) return isEn ? 'N/A' : 'Chưa có';
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return isEn ? 'N/A' : 'Chưa có';
  return new Date(ts).toLocaleDateString(isEn ? 'en-US' : 'vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function confidencePct(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return value <= 1 ? Math.round(value * 100) : Math.round(value);
}

type CompareTab = 'overview' | 'detail';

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

const buildFields = (isEn: boolean): CompareRow[] => [
  {
    key: 'followers',
    group: 'performance',
    label: isEn ? 'Followers' : 'Người theo dõi',
    icon: <TeamOutlined />,
    numeric: item => item.metrics?.followers,
    value: item => formatInt(item.metrics?.followers, isEn),
    renderType: 'metric',
  },
  {
    key: 'engagementRate',
    group: 'performance',
    label: isEn ? 'Engagement rate' : 'Tỷ lệ tương tác',
    icon: <ThunderboltOutlined />,
    numeric: item => item.metrics?.engagementRate,
    value: item => formatEr(item.metrics?.engagementRate, isEn),
    renderType: 'metric',
  },
  {
    key: 'avgViews',
    group: 'performance',
    label: isEn ? 'Avg views / post' : 'Lượt xem TB / nội dung',
    icon: <EyeOutlined />,
    numeric: item => item.metrics?.avgViews,
    value: item => formatInt(item.metrics?.avgViews, isEn),
    renderType: 'metric',
  },
  {
    key: 'avgLikes',
    group: 'performance',
    label: isEn ? 'Avg likes' : 'Lượt thích TB',
    icon: <HeartOutlined />,
    numeric: item => item.metrics?.avgLikes,
    value: item => formatInt(item.metrics?.avgLikes, isEn),
    renderType: 'metric',
  },
  {
    key: 'avgComments',
    group: 'performance',
    label: isEn ? 'Avg comments' : 'Bình luận TB',
    icon: <CommentOutlined />,
    numeric: item => item.metrics?.avgComments,
    value: item => formatInt(item.metrics?.avgComments, isEn),
    renderType: 'metric',
  },
  {
    key: 'avgShares',
    group: 'performance',
    label: isEn ? 'Avg shares' : 'Chia sẻ TB',
    icon: <ShareAltOutlined />,
    numeric: item => item.metrics?.avgShares,
    value: item => formatInt(item.metrics?.avgShares, isEn),
    renderType: 'metric',
  },
  {
    key: 'dataConfidence',
    group: 'profile',
    label: isEn ? 'Data confidence' : 'Độ tin cậy dữ liệu',
    icon: <SafetyCertificateOutlined />,
    value: item => {
      const pct = confidencePct(item.metrics?.dataConfidence);
      return pct != null ? `${pct}%` : (isEn ? 'Unknown' : 'Chưa xác định');
    },
    renderType: 'confidence',
    tooltip: item => {
      const source = item.sourceType ? shortlistLabel(item.sourceType) : (isEn ? 'Public data' : 'Dữ liệu công khai');
      const verified = item.verifiedByInfluencerMatch ? (isEn ? 'Verified' : 'Đã xác minh') : (isEn ? 'Unverified' : 'Chưa xác minh');
      return `${isEn ? 'Source:' : 'Nguồn:'} ${source} · ${verified}`;
    },
  },
  {
    key: 'freshness',
    group: 'profile',
    label: isEn ? 'Data updated' : 'Cập nhật dữ liệu',
    icon: <CalendarOutlined />,
    value: item => formatCollectedAt(item.metrics?.collectedAt, isEn),
    renderType: 'text',
  },
  {
    key: 'feeStatus',
    group: 'profile',
    label: isEn ? 'Quote status' : 'Trạng thái báo giá',
    icon: <TagOutlined />,
    value: item => {
      const status = item.feeAssessmentStatus?.trim().toUpperCase();
      if (!status || status === 'MISSING' || status === 'UNAVAILABLE' || status === 'UNKNOWN') return isEn ? 'No quote yet' : 'Chưa có báo giá';
      if (status === 'AVAILABLE' || status === 'READY' || status === 'RATE_CARD') return isEn ? 'Quote available' : 'Đã có báo giá';
      if (status === 'ESTIMATED') return isEn ? 'Estimated fee' : 'Giá tham khảo';
      return shortlistLabel(status, isEn ? 'No quote yet' : 'Chưa có báo giá');
    },
    renderType: 'pill',
  },
  {
    key: 'triage',
    group: 'workflow',
    label: isEn ? 'Priority & Status' : 'Ưu tiên & Trạng thái',
    icon: <InfoCircleOutlined />,
    value: item => `${shortlistLabel(item.priority)} · ${shortlistLabel(item.status)}`,
    renderType: 'text',
  },
  {
    key: 'note',
    group: 'workflow',
    label: isEn ? 'Campaign note' : 'Ghi chú chiến dịch',
    icon: <InfoCircleOutlined />,
    value: item => item.note?.trim() || (isEn ? 'No note yet' : 'Chưa có ghi chú'),
    renderType: 'text',
  },
];

const formatPlatformLabel = (platform?: string | null) => {
  const u = String(platform || '').trim().toUpperCase();
  if (u === 'TIKTOK') return 'TikTok';
  if (u === 'INSTAGRAM') return 'Instagram';
  if (u === 'FACEBOOK') return 'Facebook';
  return platform ? platform.trim() : '';
};

const creatorDisplayName = (c: CompareItem, isEn = false) => c.displayName || c.userName || (isEn ? 'Creator' : 'Nhà sáng tạo');

type VisualMetricKey = 'engagementRate' | 'followers' | 'avgViews' | 'avgLikes' | 'avgShares' | 'dataConfidence';

const getVisualMetrics = (isEn: boolean): { value: VisualMetricKey; label: string; format: (c: CompareItem) => string; getNum: (c: CompareItem) => number }[] => [
  { value: 'engagementRate', label: isEn ? 'Engagement rate' : 'Tỷ lệ tương tác', format: c => formatEr(c.metrics?.engagementRate, isEn), getNum: c => c.metrics?.engagementRate ?? 0 },
  { value: 'followers', label: isEn ? 'Followers' : 'Người theo dõi', format: c => formatInt(c.metrics?.followers, isEn), getNum: c => c.metrics?.followers ?? 0 },
  { value: 'avgViews', label: isEn ? 'Avg views' : 'Lượt xem TB', format: c => formatInt(c.metrics?.avgViews, isEn), getNum: c => c.metrics?.avgViews ?? 0 },
  { value: 'avgLikes', label: isEn ? 'Avg likes' : 'Lượt thích TB', format: c => formatInt(c.metrics?.avgLikes, isEn), getNum: c => c.metrics?.avgLikes ?? 0 },
  { value: 'avgShares', label: isEn ? 'Avg shares' : 'Chia sẻ TB', format: c => formatInt(c.metrics?.avgShares, isEn), getNum: c => c.metrics?.avgShares ?? 0 },
  { value: 'dataConfidence', label: isEn ? 'Data confidence' : 'Độ tin cậy dữ liệu', format: c => { const pct = confidencePct(c.metrics?.dataConfidence); return pct != null ? `${pct}%` : '—'; }, getNum: c => confidencePct(c.metrics?.dataConfidence) ?? 0 },
];

export default function ShortlistComparison({ data }: { data: Comparison }) {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en') ?? false;
  const navigate = useNavigate();
  const creators = data.creators.slice(0, 5);
  const fields = useMemo(() => buildFields(isEn), [isEn]);
  const VISUAL_METRICS = useMemo(() => getVisualMetrics(isEn), [isEn]);

  const [activeTab, setActiveTab] = useState<CompareTab>('overview');
  const [focusedRadarId, setFocusedRadarId] = useState<string | null>(null);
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

  const visibleRows = useMemo(
    () => activeTab === 'detail' ? fields : fields,
    [activeTab]
  );

  const overviewRadarData = useMemo(() => {
    const maxFollowers = Math.max(1, ...creators.map(c => c.metrics?.followers ?? 0));
    const maxViews = Math.max(1, ...creators.map(c => c.metrics?.avgViews ?? 0));
    const maxLikes = Math.max(1, ...creators.map(c => c.metrics?.avgLikes ?? 0));
    const maxComments = Math.max(1, ...creators.map(c => c.metrics?.avgComments ?? 0));
    const maxEngagement = Math.max(0.0001, ...creators.map(c => c.metrics?.engagementRate ?? 0));
    const normalize = (value: number, maxValue: number) =>
      Math.round(Math.max(0, Math.min(100, (value / maxValue) * 100)));
    return [
      {
        metric: isEn ? 'Engagement' : 'Tương tác',
        ...Object.fromEntries(creators.map(c => [c.creatorId, normalize(c.metrics?.engagementRate ?? 0, maxEngagement)])),
      },
      {
        metric: isEn ? 'Reach' : 'Độ phủ',
        ...Object.fromEntries(creators.map(c => [c.creatorId, Math.round(((c.metrics?.followers ?? 0) / maxFollowers) * 100)])),
      },
      {
        metric: isEn ? 'Views' : 'Lượt xem',
        ...Object.fromEntries(creators.map(c => [c.creatorId, Math.round(((c.metrics?.avgViews ?? 0) / maxViews) * 100)])),
      },
      {
        metric: isEn ? 'Likes' : 'Lượt thích',
        ...Object.fromEntries(creators.map(c => [c.creatorId, Math.round(((c.metrics?.avgLikes ?? 0) / maxLikes) * 100)])),
      },
      {
        metric: isEn ? 'Comments' : 'Bình luận',
        ...Object.fromEntries(creators.map(c => [c.creatorId, Math.round(((c.metrics?.avgComments ?? 0) / maxComments) * 100)])),
      },
    ];
  }, [creators, isEn]);

  const overviewMetricData = useMemo(() => {
    const maxFollowers = Math.max(1, ...creators.map(c => c.metrics?.followers ?? 0));
    const maxViews = Math.max(1, ...creators.map(c => c.metrics?.avgViews ?? 0));
    const maxLikes = Math.max(1, ...creators.map(c => c.metrics?.avgLikes ?? 0));
    const maxShares = Math.max(1, ...creators.map(c => c.metrics?.avgShares ?? 0));
    const maxEngagement = Math.max(0.0001, ...creators.map(c => c.metrics?.engagementRate ?? 0));
    const normalize = (value: number, maxValue: number) =>
      Math.round(Math.max(0, Math.min(100, (value / maxValue) * 100)));
    return [
      {
        metric: isEn ? 'Followers' : 'Theo dõi',
        ...Object.fromEntries(creators.map(c => [c.creatorId, normalize(c.metrics?.followers ?? 0, maxFollowers)])),
      },
      {
        metric: isEn ? 'Engagement' : 'Tương tác',
        ...Object.fromEntries(creators.map(c => [c.creatorId, normalize(c.metrics?.engagementRate ?? 0, maxEngagement)])),
      },
      {
        metric: isEn ? 'Views' : 'Lượt xem',
        ...Object.fromEntries(creators.map(c => [c.creatorId, Math.round(((c.metrics?.avgViews ?? 0) / maxViews) * 100)])),
      },
      {
        metric: isEn ? 'Likes' : 'Lượt thích',
        ...Object.fromEntries(creators.map(c => [c.creatorId, Math.round(((c.metrics?.avgLikes ?? 0) / maxLikes) * 100)])),
      },
      {
        metric: isEn ? 'Shares' : 'Chia sẻ',
        ...Object.fromEntries(creators.map(c => [c.creatorId, Math.round(((c.metrics?.avgShares ?? 0) / maxShares) * 100)])),
      },
    ];
  }, [creators, isEn]);

  const overviewScatterData = useMemo(
    () => creators.map(c => ({
      name: creatorDisplayName(c, isEn),
      x: Number(((c.metrics?.engagementRate ?? 0) * 100).toFixed(2)),
      y: c.metrics?.followers ?? 0,
      z: c.metrics?.avgViews ?? 0,
    })),
    [creators, isEn]
  );

  const chartColors = ['#7C3AED', '#2563EB', '#059669', '#D97706', '#64748B'];

  const insights = useMemo(() => {
    if (!creators.length) return { reachLeader: null, erLeader: null, confidenceLeader: null };
    const topBy = (getter: (c: CompareItem) => number) =>
      creators.reduce((best, cur) => getter(cur) > getter(best) ? cur : best, creators[0]);
    return {
      reachLeader: topBy(c => c.metrics?.followers ?? 0),
      erLeader: topBy(c => c.metrics?.engagementRate ?? 0),
      confidenceLeader: topBy(c => confidencePct(c.metrics?.dataConfidence) ?? 0),
    };
  }, [creators]);

  const activeVisualSpec = VISUAL_METRICS.find(m => m.value === visualMetric) ?? VISUAL_METRICS[0];
  const sortedVisualCreators = useMemo(() => {
    const list = [...creators].sort((a, b) => activeVisualSpec.getNum(b) - activeVisualSpec.getNum(a));
    const maxVal = Math.max(0, ...list.map(c => activeVisualSpec.getNum(c)));
    return { list, maxVal };
  }, [creators, activeVisualSpec]);

  return (
    <div className="sl-compare-v2-root">
      <div className="sl-compare-tabs" role="tablist" aria-label={isEn ? 'Comparison sections' : 'Nhóm tiêu chí so sánh'}>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'overview'}
          className={`sl-compare-tab-pill${activeTab === 'overview' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          {isEn ? 'Overview' : 'Tổng quan'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'detail'}
          className={`sl-compare-tab-pill${activeTab === 'detail' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('detail')}
        >
          {isEn ? 'Performance & Profile' : 'Hiệu suất & Hồ sơ'}
        </button>
      </div>

      <div className="sl-compare-v2-layout">
        <section className="sl-panel sl-compare-board sl-compare-v2-main">
          {activeTab === 'overview' ? (
            <div className="sl-overview-dashboard">
              <section className="sl-overview-radar-card">
                <div className="sl-overview-card-head">
                  <div>
                    <span className="sl-overview-kicker">{isEn ? 'Capability Overview' : 'Tổng quan năng lực'}</span>
                    <h3>{isEn ? 'Performance Comparison Map' : 'Bản đồ đối sánh hiệu suất'}</h3>
                  </div>
                  <span className="sl-overview-count">{creators.length} {isEn ? 'channels' : 'kênh'}</span>
                </div>
                <div className="sl-overview-radar-layout">
                  <div className="sl-overview-radar-chart">
                    <ResponsiveContainer width="100%" height="100%" debounce={80}>
                      <RadarChart data={overviewRadarData} outerRadius="76%">
                        <PolarGrid stroke="#E2E8F0" />
                        <PolarAngleAxis dataKey="metric" tick={{ fill: '#475569', fontSize: 11.5, fontWeight: 600 }} />
                        <PolarRadiusAxis domain={[0, 100]} tickCount={5} tick={{ fontSize: 8.5, fill: '#94A3B8' }} axisLine={false} />
                        <ChartTooltip
                          formatter={(value, name) => [`${value}/100`, String(name)]}
                          wrapperStyle={{ zIndex: 30, pointerEvents: 'none' }}
                          contentStyle={{
                            padding: '6px 9px',
                            borderRadius: 8,
                            border: '1px solid #E2E8F0',
                            background: 'rgba(255, 255, 255, 0.94)',
                            boxShadow: '0 6px 16px rgba(15,23,42,0.10)',
                            fontSize: 11.5,
                          }}
                          labelStyle={{ fontWeight: 700, fontSize: 11.5, marginBottom: 2, color: '#0F172A' }}
                          itemStyle={{ padding: '1px 0', fontSize: 11.5, lineHeight: 1.3 }}
                        />
                        {creators.map((c, index) => {
                          const isFocused = focusedRadarId === c.creatorId;
                          const dimmed = !!focusedRadarId && !isFocused;
                          return (
                            <Radar
                              key={c.creatorId}
                              name={creatorDisplayName(c, isEn)}
                              dataKey={c.creatorId}
                              stroke={chartColors[index % chartColors.length]}
                              fill={chartColors[index % chartColors.length]}
                              fillOpacity={isFocused ? 0.16 : dimmed ? 0.01 : 0.06}
                              strokeOpacity={dimmed ? 0.18 : 1}
                              strokeWidth={isFocused ? 2.8 : 2}
                              isAnimationActive={false}
                              dot={dimmed ? false : { r: 3, strokeWidth: 1.5, fill: '#FFFFFF' }}
                            />
                          );
                        })}
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="sl-overview-radar-list">
                    {creators.slice(0, 5).map((c, index) => {
                      const isFocused = focusedRadarId === c.creatorId;
                      return (
                        <div
                          key={c.creatorId}
                          className="sl-overview-radar-person"
                          onMouseEnter={() => setFocusedRadarId(c.creatorId)}
                          onMouseLeave={() => setFocusedRadarId(null)}
                          style={{
                            cursor: 'pointer',
                            borderColor: isFocused ? chartColors[index % chartColors.length] : undefined,
                            background: isFocused ? '#FAF5FF' : undefined,
                          }}
                        >
                          <span className="sl-overview-person-dot" style={{ background: chartColors[index % chartColors.length] }} />
                          <CreatorAvatar size={28} src={c.avatarUrl || undefined} name={creatorDisplayName(c, isEn)} />
                          <strong>{creatorDisplayName(c, isEn)}</strong>
                          <span>{formatInt(c.metrics?.followers, isEn)} {isEn ? 'followers' : 'người theo dõi'}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>

              <div className="sl-overview-charts">
                <section className="sl-overview-chart-card">
                  <div className="sl-overview-card-head compact">
                    <div>
                      <span className="sl-overview-kicker">{isEn ? 'Performance & Engagement Rate' : 'Hiệu suất & Tỷ lệ tương tác'}</span>
                      <h3>{isEn ? '2D Relationship' : 'Mối quan hệ hai chiều'}</h3>
                    </div>
                  </div>
                  <div className="sl-overview-scatter-chart">
                    <ResponsiveContainer width="100%" height="100%" debounce={80}>
                      <ScatterChart margin={{ top: 10, right: 12, bottom: 18, left: 0 }}>
                        <CartesianGrid stroke="#E2E8F0" />
                        <XAxis type="number" dataKey="x" name={isEn ? 'Engagement' : 'Tương tác'} unit="%" tick={{ fill: '#64748B', fontSize: 10 }} />
                        <YAxis type="number" dataKey="y" name={isEn ? 'Followers' : 'Người theo dõi'} tick={{ fill: '#64748B', fontSize: 10 }} tickFormatter={value => formatInt(value, isEn)} />
                        <ChartTooltip
                          cursor={{ strokeDasharray: '3 3' }}
                          formatter={(value, name, item) => {
                            const isEr = item?.dataKey === 'x' || name === 'Tương tác' || name === 'Engagement';
                            return [
                              isEr ? `${value}%` : formatInt(Number(value), isEn),
                              isEr ? (isEn ? 'Engagement rate' : 'Tỷ lệ tương tác') : (isEn ? 'Followers' : 'Người theo dõi'),
                            ];
                          }}
                          wrapperStyle={{ zIndex: 30, pointerEvents: 'none' }}
                          contentStyle={{
                            padding: '6px 9px',
                            borderRadius: 8,
                            border: '1px solid #E2E8F0',
                            background: 'rgba(255, 255, 255, 0.94)',
                            boxShadow: '0 6px 16px rgba(15,23,42,0.10)',
                            fontSize: 11.5,
                          }}
                          labelStyle={{ fontWeight: 700, fontSize: 11.5, marginBottom: 2, color: '#0F172A' }}
                          itemStyle={{ padding: '1px 0', fontSize: 11.5, lineHeight: 1.3 }}
                        />
                        {overviewScatterData.map((point, index) => (
                          <Scatter key={point.name} name={point.name} data={[point]} fill={chartColors[index % chartColors.length]} isAnimationActive={false} />
                        ))}
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="sl-overview-custom-legend">
                    {creators.map((c, index) => (
                      <span key={c.creatorId} title={creatorDisplayName(c, isEn)}>
                        <i style={{ background: chartColors[index % chartColors.length] }} />
                        <b>{creatorDisplayName(c, isEn)}</b>
                      </span>
                    ))}
                  </div>
                </section>

                <section className="sl-overview-chart-card">
                  <div className="sl-overview-card-head compact">
                    <div>
                      <span className="sl-overview-kicker">{isEn ? 'Grouped Bar Chart' : 'Biểu đồ cột nhóm'}</span>
                      <h3>{isEn ? 'Relative Metrics' : 'Chỉ số thực tế tương đối'}</h3>
                    </div>
                  </div>
                  <div className="sl-overview-bar-chart">
                    <ResponsiveContainer width="100%" height="100%" debounce={80}>
                      <BarChart data={overviewMetricData} margin={{ top: 8, right: 4, bottom: 0, left: -18 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                        <XAxis dataKey="metric" interval={0} tick={{ fill: '#64748B', fontSize: 9 }} />
                        <YAxis tick={{ fill: '#64748B', fontSize: 9 }} />
                        {creators.map((c, index) => (
                          <Bar
                            key={c.creatorId}
                            dataKey={c.creatorId}
                            name={creatorDisplayName(c, isEn)}
                            fill={chartColors[index % chartColors.length]}
                            radius={[3, 3, 0, 0]}
                            maxBarSize={18}
                            isAnimationActive={false}
                          />
                        ))}
                        <ChartTooltip
                          cursor={{ fill: 'rgba(109, 40, 217, 0.06)' }}
                          wrapperStyle={{ zIndex: 30, pointerEvents: 'none' }}
                          contentStyle={{
                            padding: '6px 9px',
                            borderRadius: 8,
                            border: '1px solid #E2E8F0',
                            background: 'rgba(255, 255, 255, 0.94)',
                            boxShadow: '0 6px 16px rgba(15,23,42,0.10)',
                            fontSize: 11.5,
                          }}
                          labelStyle={{ fontWeight: 700, fontSize: 11.5, marginBottom: 2, color: '#0F172A' }}
                          itemStyle={{ padding: '1px 0', fontSize: 11.5, lineHeight: 1.3 }}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="sl-overview-custom-legend">
                    {creators.map((c, index) => (
                      <span key={c.creatorId} title={creatorDisplayName(c, isEn)}>
                        <i style={{ background: chartColors[index % chartColors.length] }} />
                        <b>{creatorDisplayName(c, isEn)}</b>
                      </span>
                    ))}
                  </div>
                </section>
              </div>
              <div className="sl-overview-widgets">
                <section className="sl-panel sl-compare-insight-card">
                  <h3 className="sl-compare-side-title"><CrownOutlined style={{ color: '#7C3AED' }} /> {isEn ? 'Quick Insights' : 'Nhận định nhanh'}</h3>
                  <div className="sl-compare-insight-list">
                    {insights.reachLeader && <div className="sl-compare-insight-item"><span className="sl-compare-insight-icon is-amber"><CrownOutlined /></span><div><strong>{isEn ? 'Reach:' : 'Độ phủ:'}</strong>{' '}<span>{creatorDisplayName(insights.reachLeader, isEn)} ({formatInt(insights.reachLeader.metrics?.followers, isEn)})</span></div></div>}
                    {insights.erLeader && <div className="sl-compare-insight-item"><span className="sl-compare-insight-icon is-emerald"><RiseOutlined /></span><div><strong>{isEn ? 'Engagement:' : 'Tương tác:'}</strong>{' '}<span>{creatorDisplayName(insights.erLeader, isEn)} ({formatEr(insights.erLeader.metrics?.engagementRate, isEn)})</span></div></div>}
                    {insights.confidenceLeader && <div className="sl-compare-insight-item"><span className="sl-compare-insight-icon is-blue"><SafetyCertificateOutlined /></span><div><strong>{isEn ? 'Confidence:' : 'Tin cậy:'}</strong>{' '}<span>{creatorDisplayName(insights.confidenceLeader, isEn)} ({confidencePct(insights.confidenceLeader.metrics?.dataConfidence) ?? 0}%)</span></div></div>}
                  </div>
                </section>

                <section className="sl-panel sl-compare-visual-card">
                  <div className="sl-compare-visual-head">
                    <h3 className="sl-compare-side-title"><BarChartOutlined style={{ color: '#64748B' }} /> {isEn ? 'Visual Comparison' : 'So sánh trực quan'}</h3>
                    <Select size="small" placement="bottomRight" popupMatchSelectWidth={false} value={visualMetric} onChange={setVisualMetric} options={VISUAL_METRICS.map(m => ({ value: m.value, label: m.label }))} style={{ minWidth: 140 }} />
                  </div>
                  <div className="sl-compare-visual-bars">
                    {sortedVisualCreators.list.map((c, idx) => {
                      const val = activeVisualSpec.getNum(c);
                      const pct = sortedVisualCreators.maxVal > 0 && val > 0 ? Math.max(8, Math.round((val / sortedVisualCreators.maxVal) * 100)) : 0;
                      return <div key={c.creatorId} className="sl-compare-visual-row">
                        <CreatorAvatar size={28} src={c.avatarUrl || undefined} name={creatorDisplayName(c, isEn)} />
                        <div className="sl-compare-visual-track-wrap">
                          <div className="sl-compare-visual-meta"><span>{creatorDisplayName(c, isEn)}</span><strong>{activeVisualSpec.format(c)}</strong></div>
                          <div className="sl-compare-visual-track"><div className="sl-compare-visual-fill" style={{ width: `${pct}%`, background: idx === 0 ? '#6D28D9' : '#CBD5E1' }} /></div>
                        </div>
                      </div>;
                    })}
                  </div>
                </section>

                <section className="sl-panel sl-compare-readiness-card">
                  <h3 className="sl-compare-side-title"><SafetyCertificateOutlined style={{ color: '#64748B' }} /> {isEn ? 'Data Readiness' : 'Độ sẵn sàng dữ liệu'}</h3>
                  <div className="sl-compare-readiness-list">
                    <div className="sl-compare-readiness-row"><span>{isEn ? 'Verified channels' : 'Đã xác minh kênh'}</span><strong>{creators.filter(c => c.verifiedByInfluencerMatch).length}/{creators.length} {isEn ? 'channels' : 'kênh'}</strong></div>
                    <div className="sl-compare-readiness-row"><span>{isEn ? 'Freshly updated data' : 'Dữ liệu mới cập nhật'}</span><strong>{creators.filter(c => c.metrics?.freshnessStatus === 'FRESH').length}/{creators.length} {isEn ? 'channels' : 'kênh'}</strong></div>
                    <div className="sl-compare-readiness-row"><span>{isEn ? 'Quote available' : 'Đã có báo giá'}</span><strong>{creators.filter(c => ['AVAILABLE', 'READY', 'RATE_CARD'].includes(c.feeAssessmentStatus?.trim().toUpperCase() ?? '')).length}/{creators.length} {isEn ? 'channels' : 'kênh'}</strong></div>
                  </div>
                </section>
              </div>
            </div>
          ) : (
            <>
          <div className="sl-compare-matrix-scroll">
          <div
            className="sl-compare-matrix"
            style={{ ['--compare-cols' as string]: creators.length }}
          >
            <div className="sl-compare-matrix-head">
              <div className="sl-compare-cell sl-compare-label-col">{isEn ? 'Criteria' : 'Tiêu chí'}</div>
              {creators.map(item => {
                const wins = winCounts.get(item.creatorId) ?? 0;
                const isLeader = maxWins > 0 && wins === maxWins;
                return (
                  <div key={item.creatorId} className={`sl-compare-cell sl-compare-creator-col${isLeader ? ' is-leader' : ''}`}>
                    <div className="sl-compare-creator-top">
                      <CreatorAvatar size={40} src={item.avatarUrl || undefined} name={creatorDisplayName(item, isEn)} />
                      <div className="sl-compare-creator-info">
                        <strong title={creatorDisplayName(item, isEn)}>{creatorDisplayName(item, isEn)}</strong>
                        <span>{item.userName ? '@' + item.userName.replace(/^@+/, '') : '—'}</span>
                        <span className="sl-compare-creator-subline">
                          {formatPlatformLabel(item.platform) || (isEn ? 'Unknown platform' : 'Nền tảng chưa rõ')}
                        </span>
                      </div>
                    </div>
                    <div className="sl-compare-creator-actions">
                      <button
                        type="button"
                        className="sl-compare-profile-link"
                        onClick={() => navigate(`/creators/${item.creatorId}?campaignId=${encodeURIComponent(data.campaignId)}`, { state: { from: 'compare', returnTo: '/creators/shortlist/compare', campaignId: data.campaignId } })}
                      >
                        {isEn ? 'View profile' : 'Xem hồ sơ'}
                      </button>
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
                          {isBest && <span className="sl-compare-best-dot">{isEn ? 'Highest' : 'Cao nhất'}</span>}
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
                  <CreatorAvatar size={40} src={item.avatarUrl || undefined} name={creatorDisplayName(item, isEn)} />
                  <div>
                    <strong>{creatorDisplayName(item, isEn)}</strong>
                    <span>{item.userName ? '@' + item.userName.replace(/^@+/, '') : '—'} · {text(item.platform, isEn)}</span>
                  </div>
                  <Tag color={item.verifiedByInfluencerMatch ? 'green' : 'default'} style={{ marginLeft: 'auto', marginInlineEnd: 0 }}>
                    {item.verifiedByInfluencerMatch ? (isEn ? 'Verified' : 'Đã xác minh') : (isEn ? 'Unverified' : 'Chưa xác minh')}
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
            </>
          )}
        </section>

      </div>
    </div>
  );
}
