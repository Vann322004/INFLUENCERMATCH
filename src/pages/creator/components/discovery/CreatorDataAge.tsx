import type { Creator } from './types';
import { formatVietnamDateTime } from '../../../../utils/dateUtils';

export default function CreatorDataAge({ creator }: { creator: Creator }) {
  const value = creator.observedAt || creator.collectedAt;
  const label = formatVietnamDateTime(value);
  return <small style={{ display: 'block', color: '#64748b', marginTop: 8 }}>
    {creator.freshnessStatus === 'STALE' ? 'Dữ liệu cũ · ' : ''}Cập nhật: {label}
  </small>;
}
