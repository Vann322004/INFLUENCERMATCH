import type { ReactNode } from 'react';
import type { HistoryBrief, HistoryChannel } from '../../types/api/campaignHistory.types';
import { historyDate, historyMoney, historyNumber } from './historyView';

export const briefFields: Record<keyof HistoryBrief, string> = {
  name: 'Tên chiến dịch',
  productService: 'Sản phẩm / Dịch vụ',
  objective: 'Mục tiêu',
  brief: 'Brief chiến dịch',
  targetAudiences: 'Đối tượng mục tiêu',
  contentType: 'Loại nội dung',
  startDate: 'Ngày bắt đầu',
  endDate: 'Ngày kết thúc',
  platforms: 'Nền tảng',
  niches: 'Ngành hàng',
  locations: 'Khu vực',
  followerMin: 'Lượt theo dõi tối thiểu',
  followerMax: 'Lượt theo dõi tối đa',
  totalBudget: 'Tổng ngân sách',
  currency: 'Đơn vị tiền tệ',
  creatorFeeMin: 'Phí tối thiểu mỗi Nhà sáng tạo',
  creatorFeeMax: 'Phí tối đa mỗi Nhà sáng tạo',
  creatorMode: 'Chế độ hợp tác',
  targetCreatorCount: 'Số Nhà sáng tạo dự kiến',
  deliverables: 'Ấn phẩm cấp chiến dịch',
};

const objectiveLabels: Record<string, string> = {
  AWARENESS: 'Nhận diện',
  ENGAGEMENT: 'Tương tác',
  TRAFFIC: 'Lượt truy cập',
  CONVERSION: 'Chuyển đổi',
};

export function Facts({ items }: { items: { label: string; value: ReactNode; wide?: boolean }[] }) {
  return (
    <dl className="history-facts">
      {items.map(({ label, value, wide }) => (
        <div key={label} className={wide ? 'history-wide' : undefined}>
          <dt>{label}</dt>
          <dd>{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function BriefFacts({ brief }: {
  brief: HistoryBrief;
  fields?: (keyof HistoryBrief)[];
}) {
  const followerRange = [
    brief.followerMin != null ? historyNumber(brief.followerMin, 0) : null,
    brief.followerMax != null ? historyNumber(brief.followerMax, 0) : null,
  ].filter(Boolean).join(' – ') || '—';

  const dateRange = [
    brief.startDate ? historyDate(brief.startDate) : null,
    brief.endDate ? historyDate(brief.endDate) : null,
  ].filter(Boolean).join(' – ') || '—';

  const feeRange = [
    brief.creatorFeeMin != null ? historyMoney(brief.creatorFeeMin, brief.currency) : null,
    brief.creatorFeeMax != null ? historyMoney(brief.creatorFeeMax, brief.currency) : null,
  ].filter(Boolean).join(' – ') || '—';

  const collabMode = brief.creatorMode === 'SINGLE'
    ? 'Một Nhà sáng tạo'
    : brief.creatorMode === 'MULTI'
      ? `Nhiều Nhà sáng tạo${brief.targetCreatorCount ? ` · Dự kiến ${brief.targetCreatorCount}` : ''}`
      : '—';

  const deliverablesText = brief.deliverables
    ?.map(item => [
      item.platform,
      item.contentType,
      item.quantity != null ? `× ${item.quantity}` : null,
    ].filter(Boolean).join(' · '))
    .filter(Boolean)
    .join('\n') || '—';

  const items: { label: string; value: ReactNode; wide?: boolean }[] = [
    { label: 'Tên chiến dịch', value: brief.name || '—' },
    { label: 'Mục tiêu', value: brief.objective ? (objectiveLabels[brief.objective] ?? brief.objective) : '—' },
    { label: 'Sản phẩm / Dịch vụ', value: brief.productService || '—', wide: true },
    { label: 'Brief chiến dịch', value: brief.brief || '—', wide: true },
    { label: 'Nền tảng', value: brief.platforms?.join(', ') || '—' },
    { label: 'Đối tượng mục tiêu', value: brief.targetAudiences?.join(', ') || '—' },
    { label: 'Ngành hàng', value: brief.niches?.join(', ') || '—' },
    { label: 'Khu vực', value: brief.locations?.join(', ') || '—' },
    { label: 'Lượt theo dõi (Follower)', value: followerRange },
    { label: 'Thời gian chiến dịch', value: dateRange },
    { label: 'Tổng ngân sách', value: historyMoney(brief.totalBudget, brief.currency) },
    { label: 'Thù lao / Nhà sáng tạo', value: feeRange },
    { label: 'Chế độ hợp tác', value: collabMode },
    { label: 'Ấn phẩm cấp chiến dịch', value: deliverablesText },
  ];

  return <Facts items={items} />;
}

export function ChannelNames({ channels }: { channels: HistoryChannel[] }) {
  return channels.length ? (
    <span className="history-channels">
      {channels.map(channel => (
        <span key={channel.creatorId}>
          {[channel.displayName, channel.username, channel.platform].filter(Boolean).join(' · ') || 'Kênh chưa có tên'}
        </span>
      ))}
    </span>
  ) : '—';
}
