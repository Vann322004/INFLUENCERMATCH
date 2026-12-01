import type { Creator } from './types';

export default function CreatorDataAge({ creator }: { creator: Creator }) {
  const value = creator.observedAt || creator.collectedAt;
  const date = value ? new Date(value) : null;
  const label = date && Number.isFinite(date.getTime()) ? date.toLocaleString('vi-VN') : 'Chưa rõ ngày';
  return <small style={{ display: 'block', color: '#64748b', marginTop: 8 }}>
    {creator.freshnessStatus === 'STALE' ? 'Dữ liệu cũ · ' : ''}Cập nhật: {label}
  </small>;
}
