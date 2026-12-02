import { Tag } from 'antd';
import type { Comparison, CompareItem } from '../../../types/api/shortlist.types';
import CreatorAvatar from './discovery/CreatorAvatar';
import { shortlistLabel } from './shortlistDisplay';

const text = (value: string | null | undefined) => (value == null || value === '' ? 'Chưa có' : value);

function formatInt(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return '—';
  return Math.round(value).toLocaleString('vi-VN');
}

function formatEr(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${(value * 100).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

function formatCollectedAt(value: string | null | undefined) {
  if (!value) return '';
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function formatConfidence(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return null;
  const pct = value <= 1 ? Math.round(value * 100) : Math.round(value);
  return `${pct}%`;
}

interface CompareRow {
  key: string;
  group: 'performance' | 'profile' | 'workflow';
  label: string;
  numeric?: (item: CompareItem) => number | null | undefined;
  value: (item: CompareItem) => string;
}

const groupTitles: { key: CompareRow['group']; label: string }[] = [
  { key: 'performance', label: 'Hiệu suất & Độ phủ' },
  { key: 'profile', label: 'Hồ sơ & Độ tin cậy dữ liệu' },
  { key: 'workflow', label: 'Quản lý danh sách' },
];

const fields: CompareRow[] = [
  {
    key: 'followers',
    group: 'performance',
    label: 'Người theo dõi',
    numeric: item => item.metrics?.followers,
    value: item => formatInt(item.metrics?.followers),
  },
  {
    key: 'engagementRate',
    group: 'performance',
    label: 'Tỷ lệ tương tác',
    numeric: item => item.metrics?.engagementRate,
    value: item => formatEr(item.metrics?.engagementRate),
  },
  {
    key: 'avgViews',
    group: 'performance',
    label: 'Lượt xem TB / nội dung',
    numeric: item => item.metrics?.avgViews,
    value: item => formatInt(item.metrics?.avgViews),
  },
  {
    key: 'avgLikes',
    group: 'performance',
    label: 'Lượt thích TB',
    numeric: item => item.metrics?.avgLikes,
    value: item => formatInt(item.metrics?.avgLikes),
  },
  {
    key: 'avgComments',
    group: 'performance',
    label: 'Bình luận TB',
    numeric: item => item.metrics?.avgComments,
    value: item => formatInt(item.metrics?.avgComments),
  },
  {
    key: 'avgShares',
    group: 'performance',
    label: 'Chia sẻ TB',
    numeric: item => item.metrics?.avgShares,
    value: item => formatInt(item.metrics?.avgShares),
  },
  {
    key: 'profileMeta',
    group: 'profile',
    label: 'Loại kênh & Khu vực',
    value: item => {
      const parts = [item.creatorType?.trim(), item.location?.trim()].filter(Boolean);
      return parts.length ? parts.join(' · ') : 'Chưa cập nhật';
    },
  },
  {
    key: 'sourceConfidence',
    group: 'profile',
    label: 'Nguồn & Độ tin cậy dữ liệu',
    value: item => {
      const source = item.sourceType ? shortlistLabel(item.sourceType) : 'Chưa rõ nguồn';
      const conf = formatConfidence(item.metrics?.dataConfidence);
      return conf ? `${source} · Tin cậy ${conf}` : source;
    },
  },
  {
    key: 'freshness',
    group: 'profile',
    label: 'Độ mới & Lần thu thập cuối',
    value: item => {
      const freshness = shortlistLabel(item.metrics?.freshnessStatus);
      const dateStr = formatCollectedAt(item.metrics?.collectedAt);
      return dateStr ? `${freshness} · ${dateStr}` : freshness;
    },
  },
  {
    key: 'triage',
    group: 'workflow',
    label: 'Ưu tiên & Trạng thái',
    value: item => `${shortlistLabel(item.priority)} · ${shortlistLabel(item.status)}`,
  },
  {
    key: 'note',
    group: 'workflow',
    label: 'Ghi chú chiến dịch',
    value: item => item.note?.trim() || 'Chưa có ghi chú',
  },
];

export default function ShortlistComparison({ data }: { data: Comparison }) {
  const creators = data.creators;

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

  return (
    <>
      <div
        className="sl-compare-matrix"
        style={{ ['--compare-cols' as string]: creators.length }}
      >
        <div className="sl-compare-matrix-head">
          <div className="sl-compare-cell sl-compare-label-col">Tiêu chí</div>
          {creators.map(item => {
            const wins = winCounts.get(item.creatorId) ?? 0;
            const isLeader = maxWins > 0 && wins === maxWins;
            return (
            <div key={item.creatorId} className={`sl-compare-cell sl-compare-creator-col${isLeader ? ' is-leader' : ''}`}>
              <div className="sl-compare-creator-top">
                <CreatorAvatar size={40} src={item.avatarUrl || undefined} name={item.displayName || item.userName || undefined} />
                <div className="sl-compare-creator-info">
                  <strong>{item.displayName || item.userName || 'Nhà sáng tạo'}</strong>
                  <span>{item.userName ? '@' + item.userName.replace(/^@+/, '') : '—'}</span>
                </div>
              </div>
              <div className="sl-compare-creator-tags">
                {wins > 0 && (
                  <span className={`sl-compare-leader-badge${isLeader ? ' is-top' : ''}`}>
                    {isLeader ? `Dẫn đầu ${wins}/${perfRows.length}` : `Thắng ${wins}/${perfRows.length}`}
                  </span>
                )}
                {item.platform && <span className="sl-channel-platform">{item.platform}</span>}
                {item.metrics?.niche && <span className="sl-compare-niche">{text(item.metrics.niche)}</span>}
                <span className={`sl-compare-verify${item.verifiedByInfluencerMatch ? ' is-verified' : ''}`}>
                  {item.verifiedByInfluencerMatch ? 'Đã xác minh' : 'Chưa xác minh'}
                </span>
              </div>
              {item.profileUrl && /^https?:\/\//i.test(item.profileUrl) && (
                <a className="sl-compare-profile-link" href={item.profileUrl} target="_blank" rel="noopener noreferrer">
                  Xem kênh gốc ↗
                </a>
              )}
            </div>
            );
          })}
        </div>

        {groupTitles.map(group => {
          const groupRows = fields.filter(r => r.group === group.key);
          return (
            <div key={group.key} className="sl-compare-group">
              <div className="sl-compare-group-row">{group.label}</div>
              {groupRows.map(row => {
                const best = bestByKey(row);
                return (
                  <div key={row.key} className="sl-compare-matrix-row">
                    <div className="sl-compare-cell sl-compare-label-col">{row.label}</div>
                    {creators.map(item => {
                      const rawNum = row.numeric ? row.numeric(item) : null;
                      const isBest = best != null && rawNum === best && creators.length > 1;
                      const pct = best != null && typeof rawNum === 'number' && Number.isFinite(rawNum) && rawNum > 0
                        ? Math.max(6, Math.min(100, Math.round((rawNum / best) * 100)))
                        : 0;
                      const display = row.value(item);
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
                                style={{ width: `${pct}%`, background: isBest ? '#10B981' : '#CBD5E1' }}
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
          );
        })}
      </div>

      <div className="sl-compare-mobile-cards">
        {creators.map(item => (
          <article key={item.creatorId} className="sl-compare-mobile-card">
            <header className="sl-compare-mobile-head">
              <CreatorAvatar size={40} src={item.avatarUrl || undefined} name={item.displayName || item.userName || undefined} />
              <div>
                <strong>{item.displayName || item.userName || 'Creator'}</strong>
                <span>{item.userName ? '@' + item.userName.replace(/^@+/, '') : '—'} · {text(item.platform)}</span>
              </div>
              <Tag color={item.verifiedByInfluencerMatch ? 'green' : 'default'} style={{ marginLeft: 'auto', marginInlineEnd: 0 }}>
                {item.verifiedByInfluencerMatch ? 'Đã xác minh' : 'Chưa xác minh'}
              </Tag>
            </header>
            <dl className="sl-compare-mobile-grid">
              {fields.map(row => {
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
  );
}
