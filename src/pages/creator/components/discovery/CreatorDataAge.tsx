import type { Creator } from './types';
import { formatVietnamDateTime } from '../../../../utils/dateUtils';

function formatRelativeAge(iso?: string | null): string {
  if (!iso) return 'Chưa rõ thời điểm';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return formatVietnamDateTime(iso);
  const diffDays = Math.floor((Date.now() - ts) / 86_400_000);
  if (diffDays <= 0) return 'Hôm nay';
  if (diffDays === 1) return '1 ngày trước';
  if (diffDays < 30) return `${diffDays} ngày trước`;
  const diffMonths = Math.floor(diffDays / 30);
  return diffMonths <= 1 ? '1 tháng trước' : `${diffMonths} tháng trước`;
}

export default function CreatorDataAge({ creator }: { creator: Creator }) {
  const value = creator.observedAt || creator.collectedAt;
  const fullLabel = formatVietnamDateTime(value);
  const relative = formatRelativeAge(value);
  return (
    <small
      title={`Cập nhật dữ liệu công khai: ${fullLabel}`}
      style={{ display: 'block', color: creator.freshnessStatus === 'STALE' ? '#B45309' : '#64748B', marginTop: 8 }}
    >
      {creator.freshnessStatus === 'STALE' ? 'Dữ liệu cũ · ' : ''}Cập nhật {relative}
    </small>
  );
}
