import type { QualityItem } from '../pages/data-manager/quality/types';
import type { LiveCrawlResult } from '../types/api/crawler.types';
import { calculateDataCompleteness } from './dataCompleteness';

const identity = (platform: string, username: string) =>
  `${platform.trim().toUpperCase()}:${username.trim().replace(/^@+/, '').toLowerCase()}`;

/** Keep persisted review actions when identities overlap, and surface manual submissions first. */
export function mergeQualityQueue(stored: QualityItem[], queued: LiveCrawlResult[]): QualityItem[] {
  const rows = new Map(stored.map(item => [identity(item.platform, item.userName), item]));
  const manual = new Map<string, number>();
  for (const row of queued) {
    const key = identity(row.platform, row.username);
    if (row.reason_codes?.includes('MANUAL_REVIEW_REQUESTED')) {
      manual.set(key, Date.parse(row.collected_at || '') || 0);
    }
    if (rows.has(key)) continue;
    const recentPosts = row.recent_posts || [];
    rows.set(key, {
      metricId: `staging:${key}`, creatorId: '', staging: true, candidateId: row.candidate_id,
      platform: row.platform, userName: row.username, displayName: row.display_name || row.username,
      profileUrl: row.profile_url || '', avatarUrl: row.avatar_url || row.avatarUrl, niche: '', dataConfidence: null,
      followers: row.followers ?? null, bio: row.bio || '',
      dataCompleteness: calculateDataCompleteness({
        avatarUrl: row.avatar_url || row.avatarUrl,
        bio: row.bio,
        followers: row.followers,
        recentPosts,
      }),
      contentSummary: row.bio || recentPosts.map(post => post.caption).filter(Boolean).join(' | '),
      collectedAt: row.collected_at || '', creatorType: row.primary_type,
    });
  }
  return [...rows.values()].sort((a, b) => {
    const aKey = identity(a.platform, a.userName), bKey = identity(b.platform, b.userName);
    const priority = Number(manual.has(bKey)) - Number(manual.has(aKey));
    if (priority) return priority;
    const aTime = manual.get(aKey) ?? (Date.parse(a.collectedAt) || 0);
    const bTime = manual.get(bKey) ?? (Date.parse(b.collectedAt) || 0);
    return bTime - aTime || aKey.localeCompare(bKey);
  });
}
