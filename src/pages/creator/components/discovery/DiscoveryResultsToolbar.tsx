import React, { useState } from 'react';
import { Button, Checkbox, Input, Popover, Tooltip } from 'antd';
import { ArrowRightOutlined, PlusOutlined, SearchOutlined, UnorderedListOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { Creator, BrandCampaignItem } from './types';

interface DiscoveryResultsToolbarProps {
  loading: boolean;
  isMatching: boolean;
  matchedCampaign: BrandCampaignItem | null;
  filteredCount: number;
  savedCount?: number;
  isPaginatedScope?: boolean;
  availableCreators: Creator[];
  selectedCreatorIds: Set<string>;
  onBulkAddToShortlist: () => void;
  onViewShortlist?: () => void;
  onRequestCollection?: () => void;
  onQuickSelect: (ids: string[], selected: boolean) => void;
}

export const DiscoveryResultsToolbar: React.FC<DiscoveryResultsToolbarProps> = ({
  loading,
  isMatching,
  matchedCampaign,
  filteredCount,
  savedCount = 0,
  isPaginatedScope = false,
  availableCreators,
  selectedCreatorIds,
  onBulkAddToShortlist,
  onViewShortlist,
  onRequestCollection,
  onQuickSelect,
}) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en');
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const busy = loading || isMatching;
  const selectable = availableCreators.filter(creator => !creator.saved);
  const allSelected = selectable.length > 0 && selectable.every(creator => selectedCreatorIds.has(creator.id));
  const someSelected = selectedCreatorIds.size > 0 && !allSelected;

  const normalizedQuery = quickQuery.trim().toLocaleLowerCase('vi-VN');
  const quickList = normalizedQuery
    ? availableCreators.filter(creator =>
        `${creator.name} ${creator.username}`.toLocaleLowerCase('vi-VN').includes(normalizedQuery)
      )
    : availableCreators;

  const quickPickContent = (
    <div style={{ width: 320, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Input
        allowClear
        size="small"
        prefix={<SearchOutlined />}
        placeholder={isEn ? 'Quick search across all pages...' : 'Tìm nhanh trong tất cả trang...'}
        value={quickQuery}
        onChange={event => setQuickQuery(event.target.value)}
      />
      <div style={{ maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {quickList.map(creator => (
          <Checkbox
            key={creator.id}
            disabled={creator.saved}
            checked={selectedCreatorIds.has(creator.id)}
            onChange={event => onQuickSelect([creator.id], event.target.checked)}
            style={{ marginInlineStart: 0 }}
          >
            <span style={{ fontWeight: 600 }}>{creator.name}</span>{' '}
            <small style={{ color: '#64748B' }}>
              {creator.saved ? (isEn ? '· Saved' : '· Đã lưu') : creator.isSimilarFallback ? (isEn ? '· Extended' : '· Mở rộng') : `@${creator.username}`}
            </small>
          </Checkbox>
        ))}
        {!quickList.length && (
          <span style={{ color: '#64748B', fontSize: 12 }}>{isEn ? 'No matching channels found.' : 'Không tìm thấy kênh phù hợp.'}</span>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #F1F5F9', paddingTop: 8 }}>
        <Button type="link" size="small" style={{ paddingInline: 0 }} disabled={!selectedCreatorIds.size}
          onClick={() => onQuickSelect([...selectedCreatorIds], false)}>
          {isEn ? 'Clear all' : 'Bỏ chọn hết'}
        </Button>
        <Button type="primary" size="small" onClick={() => setQuickOpen(false)}>{isEn ? 'Done' : 'Xong'}</Button>
      </div>
    </div>
  );

  return (
    <div className="cdiscovery-results-toolbar">
      <div className="cdiscovery-results-left">
        <span className="cdiscovery-results-heading">
          {loading || isMatching
            ? (isEn ? 'Loading...' : 'Đang tải...')
            : (isEn ? `${filteredCount.toLocaleString('en-US')} profiles` : `${filteredCount.toLocaleString('vi-VN')} hồ sơ`)}
        </span>
        {!busy && selectable.length > 0 && (
          <Tooltip
            title={
              isPaginatedScope
                ? (isEn ? 'Select unsaved channels on the current page only' : 'Chỉ chọn các kênh chưa lưu trên trang hiện tại')
                : (isEn ? 'Select all unsaved channels in the current list' : 'Chọn tất cả các kênh chưa lưu trong danh sách hiện tại')
            }
          >
            <Checkbox
              checked={allSelected}
              indeterminate={someSelected}
              onChange={event => onQuickSelect(selectable.map(creator => creator.id), event.target.checked)}
            >
              {isPaginatedScope
                ? (isEn ? `Select page (${selectable.length})` : `Chọn trang này (${selectable.length})`)
                : (isEn ? `Select all (${selectable.length})` : `Chọn tất cả (${selectable.length})`)}
            </Checkbox>
          </Tooltip>
        )}
        {!busy && !isPaginatedScope && availableCreators.length > 0 && (
          <Popover
            content={quickPickContent}
            title={
              isPaginatedScope
                ? (isEn ? `Quick select on current page (${availableCreators.length})` : `Chọn nhanh trên trang hiện tại (${availableCreators.length} kênh)`)
                : (isEn ? `Quick select across ${availableCreators.length} channels` : `Chọn nhanh trên cả ${availableCreators.length} kênh`)
            }
            trigger="click"
            open={quickOpen}
            onOpenChange={setQuickOpen}
            placement="bottomLeft"
            autoAdjustOverflow={false}
          >
            <Button size="small" type="text" icon={<UnorderedListOutlined />} style={{ color: '#6D28D9', fontWeight: 600 }}>
              {isEn ? 'Multi-page select' : 'Chọn nhiều trang'}
            </Button>
          </Popover>
        )}
      </div>

      <div className="cdiscovery-results-right">
        {matchedCampaign && onRequestCollection && (
          <Button size="small" icon={<PlusOutlined />} disabled={busy} onClick={onRequestCollection}>
            {isEn ? 'Add Creator' : 'Thêm Creator'}
          </Button>
        )}
        {onViewShortlist && (
          <Button
            size="small"
            disabled={!matchedCampaign}
            icon={<ArrowRightOutlined />}
            iconPlacement="end"
            onClick={onViewShortlist}
          >
            {matchedCampaign
              ? (isEn ? `Shortlist (${savedCount})` : `Danh sách chọn lọc (${savedCount})`)
              : (isEn ? 'Shortlist' : 'Danh sách chọn lọc')}
          </Button>
        )}
      </div>
    </div>
  );
};

export default DiscoveryResultsToolbar;

