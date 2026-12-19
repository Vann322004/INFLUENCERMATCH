import type { DataCompleteness } from '../pages/data-manager/quality/types';
import type { CrawledRecentPost } from '../types/api/crawler.types';

interface CompletenessSnapshot {
  avatarUrl?: string | null;
  bio?: string | null;
  followers?: number | null;
  category?: string | null;
  niche?: string | null;
  contact?: string | null;
  recentPosts?: CrawledRecentPost[] | null;
}

const hasText = (value?: string | null) => Boolean(value?.trim());
const usableLabel = (value?: string | null) => Boolean(value?.trim())
  && !['UNKNOWN', 'GENERAL', 'KHÁC'].includes(value!.trim().toLocaleUpperCase('vi-VN'));

export function calculateDataCompleteness(snapshot: CompletenessSnapshot): DataCompleteness {
  const posts = snapshot.recentPosts || [];
  const averageViews = posts.length ? posts.reduce((sum, post) => sum + (post.views || 0), 0) / posts.length : 0;
  const averageLikes = posts.length ? posts.reduce((sum, post) => sum + (post.likes || 0), 0) / posts.length : 0;
  const contactInBio = /booking|contact|zalo|liên hệ|work|hợp tác|[\w.-]+@[\w.-]+\.\w+|0\d{9,10}/iu.test(snapshot.bio || '');
  const fields = [
    { key: 'avatar', label: 'Ảnh đại diện', present: hasText(snapshot.avatarUrl), detail: hasText(snapshot.avatarUrl) ? 'Đã có ảnh đại diện' : 'Chưa có ảnh đại diện' },
    { key: 'bio', label: 'Tiểu sử kênh', present: hasText(snapshot.bio), detail: hasText(snapshot.bio) ? 'Đã có tiểu sử' : 'Chưa có tiểu sử' },
    { key: 'followers', label: 'Người theo dõi', present: (snapshot.followers || 0) > 0, detail: (snapshot.followers || 0) > 0 ? `${snapshot.followers!.toLocaleString('vi-VN')} người theo dõi` : 'Chưa có số người theo dõi' },
    { key: 'views', label: 'Lượt xem trung bình', present: averageViews > 0, detail: averageViews > 0 ? `${Math.round(averageViews).toLocaleString('vi-VN')} lượt xem` : 'Chưa có lượt xem' },
    { key: 'likes', label: 'Lượt thích trung bình', present: averageLikes > 0, detail: averageLikes > 0 ? `${Math.round(averageLikes).toLocaleString('vi-VN')} lượt thích` : 'Chưa có lượt thích' },
    { key: 'classification', label: 'Ngành hàng', present: usableLabel(snapshot.category) && usableLabel(snapshot.niche), detail: usableLabel(snapshot.niche) ? snapshot.niche!.trim() : 'Chưa phân loại ngành hàng' },
    { key: 'contact', label: 'Liên hệ công việc', present: hasText(snapshot.contact) || contactInBio, detail: hasText(snapshot.contact) ? 'Đã có thông tin liên hệ' : contactInBio ? 'Tìm thấy trong tiểu sử' : 'Chưa có thông tin liên hệ' },
  ];
  const presentCount = fields.filter(field => field.present).length;
  return { presentCount, totalCount: fields.length, percent: Math.round(presentCount * 100 / fields.length), fields };
}
