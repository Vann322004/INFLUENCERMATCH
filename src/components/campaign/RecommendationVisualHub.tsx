import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from 'antd';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip as ChartTooltip } from 'recharts';
import CreatorAvatar from '../../pages/creator/components/discovery/CreatorAvatar';
import type { CreatorRecommendationItemDto } from '../../types/api/aiRecommendation.types';

interface RecommendationVisualHubProps {
  main: CreatorRecommendationItemDto[];
  reference: CreatorRecommendationItemDto[];
  excludedCount: number;
  activeCreatorIds: string[];
  canSelectTop: boolean;
  onInspectCandidate: (item: CreatorRecommendationItemDto) => void;
  onQuickSelectTop?: (ids: string[]) => void;
}

const BAR_COLORS = ['#6D28D9', '#059669', '#D97706'];

const formatEngagement = (value?: number | null, isEn = false) =>
  typeof value === 'number' && Number.isFinite(value)
    ? `${(value * 100).toLocaleString(isEn ? 'en-US' : 'vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
    : '—';

const formatCompactFollowers = (value?: number | null, isEn = false) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const locale = isEn ? 'en-US' : 'vi-VN';
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString(locale, { maximumFractionDigits: 1 })}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000).toLocaleString(locale)}K`;
  return `${Math.round(value)}`;
};

export default function RecommendationVisualHub({
  main,
  reference,
  excludedCount,
  activeCreatorIds,
  canSelectTop,
  onInspectCandidate,
  onQuickSelectTop,
}: RecommendationVisualHubProps) {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en') ?? false;
  const allScored = useMemo(() => [...main, ...reference], [main, reference]);
  const totalAnalyzed = allScored.length + excludedCount;
  const hasOfficialMain = main.length > 0;

  const pieData = useMemo(
    () =>
      [
        { name: isEn ? 'Primary' : 'Đề xuất chính', value: main.length, color: '#6D28D9' },
        { name: isEn ? 'Provisional' : 'Tham khảo', value: reference.length, color: '#0EA5E9' },
        { name: isEn ? 'Excluded' : 'Loại', value: excludedCount, color: '#CBD5E1' },
      ].filter(d => d.value > 0),
    [main.length, reference.length, excludedCount, isEn]
  );

  const topList = useMemo(() => {
    const source = hasOfficialMain ? main : reference;
    return source.slice(0, 3);
  }, [hasOfficialMain, main, reference]);

  const topOne = topList[0] ?? null;
  const topOneScore =
    hasOfficialMain &&
    topOne &&
    topOne.isScoreReady !== false &&
    typeof topOne.finalScore === 'number' &&
    Number.isFinite(topOne.finalScore)
      ? topOne.finalScore
      : null;

  const maxErInTop = useMemo(
    () => Math.max(0.01, ...topList.map(item => (typeof item.engagementRate === 'number' ? item.engagementRate * 100 : 0))),
    [topList]
  );

  const budgetCovered = useMemo(
    () =>
      allScored.filter(
        c => c.priceStatus === 'CONFIRMED_WITHIN_BUDGET' || c.priceStatus === 'DECLARED_ESTIMATE'
      ).length,
    [allScored]
  );
  const budgetPct = allScored.length > 0 ? Math.round((budgetCovered / allScored.length) * 100) : 0;

  const selectableTopIds = useMemo(
    () => topList.map(c => c.creatorId).filter(id => activeCreatorIds.includes(id)),
    [topList, activeCreatorIds]
  );

  return (
    <section className="rec-visual-strip" aria-label={isEn ? 'AI Recommendation Overview' : 'Tổng quan trực quan kết quả AI'}>
      {/* Ô 1: Biểu đồ tròn phễu lọc */}
      <article className="rec-vis-cell rec-vis-donut-cell">
        <div className="rec-vis-donut-wrap">
          <ResponsiveContainer width={86} height={86}>
            <PieChart>
              <Pie
                data={pieData.length > 0 ? pieData : [{ name: isEn ? 'Empty' : 'Trống', value: 1, color: '#E2E8F0' }]}
                dataKey="value"
                cx="50%"
                cy="50%"
                innerRadius={26}
                outerRadius={38}
                paddingAngle={pieData.length > 1 ? 3 : 0}
                stroke="none"
                isAnimationActive={false}
              >
                {(pieData.length > 0 ? pieData : [{ name: isEn ? 'Empty' : 'Trống', value: 1, color: '#E2E8F0' }]).map((entry, idx) => (
                  <Cell key={idx} fill={entry.color} />
                ))}
              </Pie>
              <ChartTooltip
                formatter={(value, name) => [`${value} ${isEn ? 'channels' : 'kênh'}`, String(name)]}
                contentStyle={{
                  borderRadius: 8,
                  border: '1px solid #DDD6FE',
                  fontSize: 11,
                  padding: '4px 8px',
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="rec-vis-donut-center">
            <strong>{totalAnalyzed}</strong>
            <span>{isEn ? 'channels' : 'kênh'}</span>
          </div>
        </div>
        <div className="rec-vis-donut-legend">
          <span className="rec-vis-label">{isEn ? 'AI Funnel' : 'Phễu lọc AI'}</span>
          <ul>
            <li><i style={{ background: '#6D28D9' }} /><span>{isEn ? 'Primary' : 'Chính'}</span><b>{main.length}</b></li>
            <li><i style={{ background: '#0EA5E9' }} /><span>{isEn ? 'Provisional' : 'Tham khảo'}</span><b>{reference.length}</b></li>
            <li><i style={{ background: '#CBD5E1' }} /><span>{isEn ? 'Excluded' : 'Loại'}</span><b>{excludedCount}</b></li>
          </ul>
        </div>
      </article>

      {/* Ô 2: Spotlight #1 có Avatar thật */}
      <article
        className={`rec-vis-cell rec-vis-top1-cell${topOne ? ' is-clickable' : ''}`}
        onClick={() => topOne && onInspectCandidate(topOne)}
        title={topOne ? (isEn ? 'Click to view details' : 'Bấm để xem chi tiết') : undefined}
      >
        <div className="rec-vis-cell-head">
          <span className="rec-vis-label">{hasOfficialMain ? (isEn ? 'Best Match' : 'Phù hợp nhất') : (isEn ? 'Featured' : 'Nổi bật')}</span>
          {topOne && (
            <span className="rec-vis-pill-top">
              {hasOfficialMain ? 'Top #1' : (isEn ? 'Provisional' : 'Tham khảo')}
            </span>
          )}
        </div>
        {topOne ? (
          <div className="rec-vis-top1-body">
            <CreatorAvatar
              size={44}
              src={topOne.avatarUrl}
              name={topOne.displayName || topOne.userName}
            />
            <div className="rec-vis-top1-info">
              <strong title={topOne.displayName || topOne.userName}>
                {topOne.displayName || topOne.userName}
              </strong>
              <div className="rec-vis-top1-metrics">
                {topOneScore != null ? (
                  <>
                    <span className="is-score">{topOneScore.toLocaleString(isEn ? 'en-US' : 'vi-VN', { maximumFractionDigits: 1 })}/100</span>
                    <span>·</span>
                    <span className="is-er">ER {formatEngagement(topOne.engagementRate, isEn)}</span>
                  </>
                ) : (
                  <>
                    <span className="is-er">ER {formatEngagement(topOne.engagementRate, isEn)}</span>
                    <span>·</span>
                    <span>{formatCompactFollowers(topOne.followers, isEn)} {isEn ? 'followers' : 'theo dõi'}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : (
          <p className="rec-vis-empty-note">{isEn ? 'No candidates yet' : 'Chưa có ứng viên'}</p>
        )}
      </article>

      {/* Ô 3: Thanh ngang so sánh Top 3 (Điểm chính thức hoặc ER% khi chỉ có Tham khảo) */}
      <article className="rec-vis-cell rec-vis-bars-cell">
        <div className="rec-vis-cell-head">
          <span className="rec-vis-label">
            {hasOfficialMain
              ? (isEn ? `Top ${topList.length || 3} Scores` : `Điểm Top ${topList.length || 3}`)
              : (isEn ? `Top ${topList.length || 3} Engagement` : `Tương tác Top ${topList.length || 3}`)}
          </span>
          <span className="rec-vis-sub-hint">{isEn ? 'Click to view' : 'Bấm để xem'}</span>
        </div>
        {topList.length > 0 ? (
          <div className="rec-vis-bars-list">
            {topList.map((item, idx) => {
              const officialVal =
                hasOfficialMain && item.isScoreReady !== false && typeof item.finalScore === 'number' && Number.isFinite(item.finalScore)
                  ? item.finalScore
                  : null;
              const erPct = typeof item.engagementRate === 'number' && Number.isFinite(item.engagementRate)
                ? item.engagementRate * 100
                : 0;
              const pct = officialVal != null
                ? Math.max(8, Math.min(100, officialVal))
                : Math.max(8, Math.min(100, (erPct / maxErInTop) * 100));
              const color = BAR_COLORS[idx] ?? '#6D28D9';
              return (
                <button
                  key={item.creatorId}
                  type="button"
                  className="rec-vis-bar-row"
                  onClick={() => onInspectCandidate(item)}
                >
                  <span className="rec-vis-bar-name" title={item.displayName || item.userName}>
                    #{idx + 1} {item.displayName || item.userName}
                  </span>
                  <span className="rec-vis-bar-track">
                    <span className="rec-vis-bar-fill" style={{ width: `${pct}%`, background: color }} />
                  </span>
                  <strong className="rec-vis-bar-val" style={{ color }}>
                    {officialVal != null
                      ? officialVal.toLocaleString(isEn ? 'en-US' : 'vi-VN', { maximumFractionDigits: 1 })
                      : `${erPct.toLocaleString(isEn ? 'en-US' : 'vi-VN', { maximumFractionDigits: 2 })}%`}
                  </strong>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="rec-vis-empty-note">{isEn ? 'No data yet' : 'Chưa có dữ liệu'}</p>
        )}
      </article>

      {/* Ô 4: Sẵn sàng mời & Chọn nhanh */}
      <article className="rec-vis-cell rec-vis-ready-cell">
        <div className="rec-vis-cell-head">
          <span className="rec-vis-label">{isEn ? 'Ready to invite' : 'Sẵn sàng mời'}</span>
          <strong className="rec-vis-ready-count">{budgetCovered}/{allScored.length} {isEn ? 'priced' : 'có giá'}</strong>
        </div>
        <div className="rec-vis-ready-bar">
          <div style={{ width: `${budgetPct}%` }} />
        </div>
        <div className="rec-vis-ready-foot">
          <span style={{ whiteSpace: 'nowrap' }}>
            {main.length > 0 ? main.length : 0} {isEn ? 'eligible' : 'đạt chuẩn'}
          </span>
          {onQuickSelectTop && selectableTopIds.length > 0 && (
            <Button
              size="small"
              type="link"
              disabled={!canSelectTop}
              style={{ padding: 0, height: 'auto', fontSize: 12, fontWeight: 700, color: '#6D28D9', whiteSpace: 'nowrap' }}
              onClick={() => onQuickSelectTop(selectableTopIds)}
            >
              {isEn ? `Select Top ${selectableTopIds.length}` : `Chọn Top ${selectableTopIds.length}`}
            </Button>
          )}
        </div>
      </article>
    </section>
  );
}
