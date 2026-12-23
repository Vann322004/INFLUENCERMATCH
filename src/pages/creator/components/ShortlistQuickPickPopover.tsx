import { memo, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, Input, Popover, message } from 'antd';
import { SearchOutlined, UnorderedListOutlined } from '@ant-design/icons';
import type { ShortlistRecord } from '../../../types/api/shortlist.types';

interface ShortlistQuickPickProps {
  pool: ShortlistRecord[];
  selectedIds: Set<string>;
  onSelectAll: (items: ShortlistRecord[]) => void;
  onToggleOne: (item: ShortlistRecord, checked: boolean) => void;
  onClearAll: () => void;
}

const QuickPickBody = memo(function QuickPickBody({
  pool,
  selectedIds,
  onSelectAll,
  onToggleOne,
  onClearAll,
  onClose,
}: ShortlistQuickPickProps & { onClose: () => void }) {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en') ?? false;
  const [query, setQuery] = useState('');

  const quickList = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = needle
      ? pool.filter(r => `${r.creatorName ?? ''} ${r.userName ?? ''} ${r.note ?? ''}`.toLowerCase().includes(needle))
      : pool;
    return filtered.slice(0, 80);
  }, [pool, query]);

  return (
    <div style={{ width: 344, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Input
        size="small"
        allowClear
        prefix={<SearchOutlined />}
        placeholder={isEn ? 'Quick search across all pages...' : 'Tìm nhanh trong tất cả trang...'}
        value={query}
        onChange={e => setQuery(e.target.value)}
      />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
        <Button size="small" onClick={() => onSelectAll(pool)}>
          {isEn ? `All (${pool.length})` : `Chọn hết (${pool.length})`}
        </Button>
        <Button
          size="small"
          onClick={() => {
            const picked = pool.filter(r => r.priority === 'HIGH');
            if (!picked.length) message.info(isEn ? 'No High priority channels yet.' : 'Chưa có kênh ưu tiên Cao.');
            else onSelectAll(picked);
          }}
        >
          {isEn ? 'High priority' : 'Ưu tiên Cao'}
        </Button>
        <Button
          size="small"
          onClick={() => {
            const picked = pool.filter(r => Boolean(r.verifiedByInfluencerMatch));
            if (!picked.length) message.info(isEn ? 'No verified channels yet.' : 'Chưa có kênh đã xác minh.');
            else onSelectAll(picked);
          }}
        >
          {isEn ? 'Verified' : 'Đã xác minh'}
        </Button>
      </div>
      <div style={{ maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4, paddingRight: 2 }}>
        {quickList.map(rec => (
          <Checkbox
            key={rec.creatorId}
            checked={selectedIds.has(rec.creatorId)}
            onChange={e => onToggleOne(rec, e.target.checked)}
            style={{ marginInlineStart: 0, display: 'flex', alignItems: 'center', padding: '3px 4px' }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6, maxWidth: 280, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', verticalAlign: 'bottom' }}>
              <strong style={{ fontWeight: 600, color: '#0F172A' }}>{rec.creatorName || rec.userName || (isEn ? 'Channel' : 'Kênh')}</strong>
              {rec.userName && (
                <small style={{ color: '#64748B' }}>@{rec.userName.replace(/^@+/, '')}</small>
              )}
            </span>
          </Checkbox>
        ))}
        {!quickList.length && (
          <span style={{ color: '#64748B', fontSize: 12 }}>{isEn ? 'No matching channels found.' : 'Không tìm thấy kênh phù hợp.'}</span>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #F1F5F9', paddingTop: 8 }}>
        <Button type="link" size="small" style={{ paddingInline: 0 }} disabled={!selectedIds.size} onClick={onClearAll}>
          {isEn ? 'Clear all' : 'Bỏ chọn hết'}
        </Button>
        <Button type="primary" size="small" onClick={onClose}>
          {isEn ? 'Done' : 'Xong'}
        </Button>
      </div>
    </div>
  );
});

export default function ShortlistQuickPickPopover(props: ShortlistQuickPickProps) {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en') ?? false;
  const [open, setOpen] = useState(false);
  return (
    <Popover
      content={open ? <QuickPickBody {...props} onClose={() => setOpen(false)} /> : null}
      title={isEn ? `Quick select across ${props.pool.length} channels` : `Chọn nhanh trên cả ${props.pool.length} kênh`}
      trigger="click"
      open={open}
      onOpenChange={setOpen}
      placement="bottomRight"
      autoAdjustOverflow={false}
      getPopupContainer={trigger => trigger.parentElement || document.body}
      destroyOnHidden
    >
      <Button size="small" type="text" icon={<UnorderedListOutlined />} style={{ color: '#6D28D9', fontWeight: 600 }}>
        {isEn ? 'Select across pages' : 'Chọn qua các trang'}
      </Button>
    </Popover>
  );
}
