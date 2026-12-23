import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Checkbox, Empty, Input, Modal, Skeleton } from 'antd';
import { shortlistService } from '../../services/api/shortlistService';
import { useAsyncResource } from '../../hooks/useAsyncResource';
import CreatorAvatar from '../../pages/creator/components/discovery/CreatorAvatar';
import '../../pages/creator/CreatorShortlistPage.css';

export default function ShortlistQuickPicker({ open, campaignId, selectedIds, onClose, onApply, confirmLabel, inline = false, excludedIds = [], addOnly = false, maxSelection = 100, allowedIds, title, emptyDescription }: {
  open: boolean; campaignId: string; selectedIds: string[]; onClose: () => void;
  onApply: (ids: string[]) => void; confirmLabel?: string; inline?: boolean; excludedIds?: string[]; addOnly?: boolean; maxSelection?: number; allowedIds?: string[]; title?: string; emptyDescription?: string;
}) {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en') ?? false;
  const resolvedConfirmLabel = confirmLabel ?? (isEn ? 'Apply' : 'Áp dụng');
  const resolvedTitle = title ?? (isEn ? 'Select saved channels' : 'Chọn kênh đã lưu');
  const fetcher = useCallback(() => shortlistService.all(campaignId), [campaignId]);
  const resource = useAsyncResource(fetcher, open && !!campaignId);
  const [ids, setIds] = useState<string[]>(selectedIds);
  const [search, setSearch] = useState('');
  const selectionKey = JSON.stringify(selectedIds);
  useEffect(() => { setIds(JSON.parse(selectionKey)); setSearch(''); }, [selectionKey, open, campaignId]);
  const rows = resource.data?.filter(item => item.status !== 'REMOVED' && !excludedIds.includes(item.creatorId) && (allowedIds === undefined || allowedIds.includes(item.creatorId))) ?? [];
  const stale = ids.some(id => !rows.some(item => item.creatorId === id));
  const visible = rows.filter(item => `${item.creatorName ?? ''} ${item.userName ?? ''}`.toLocaleLowerCase('vi-VN').includes(search.trim().toLocaleLowerCase('vi-VN')));
  const allSelected = rows.length > 0 && rows.every(item => ids.includes(item.creatorId));
  const content = <div className="sl-quick-picker" role="region" aria-label={isEn ? 'Quick select saved channels' : 'Chọn nhanh kênh đã lưu'}>
    <div className="sl-quick-picker-heading"><strong>{resolvedTitle}</strong><span>{isEn ? `Selected ${ids.length} / ${rows.length}` : `Đã chọn ${ids.length} / ${rows.length}`}</span></div>
    {resource.status === 'loading' ? <Skeleton active /> : resource.status === 'error'
      ? <Alert type="error" title={isEn ? 'Unable to load channels.' : 'Không thể tải danh sách kênh.'} action={<Button onClick={() => void resource.reload()}>{isEn ? 'Retry' : 'Thử lại'}</Button>} />
      : !rows.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyDescription ?? (addOnly ? (isEn ? 'All saved channels are already in the outreach list' : 'Tất cả kênh đang lưu đã có trong danh sách tiếp cận') : (isEn ? 'No saved channels yet' : 'Chưa có kênh đang lưu'))} /> : <>
        <div className="sl-quick-picker-tools"><Input allowClear placeholder={isEn ? 'Search name or handle' : 'Tìm tên hoặc tài khoản'} value={search} onChange={event => setSearch(event.target.value)} />
          <Button size="small" disabled={maxSelection === 0} onClick={() => setIds(allSelected ? [] : rows.slice(0, maxSelection).map(item => item.creatorId))}>{allSelected ? (isEn ? 'Deselect all' : 'Bỏ chọn tất cả') : rows.length > maxSelection ? (isEn ? `Select ${maxSelection}` : `Chọn ${maxSelection} kênh`) : (isEn ? 'Select all' : 'Chọn tất cả')}</Button>
        </div>
        {stale && <Alert type="warning" title={isEn ? 'Some channels are no longer in the list. Please select again.' : 'Có kênh không còn trong danh sách. Vui lòng chọn lại.'} />}
        <div className="sl-quick-picker-list">{visible.map(item => {
          const isChecked = ids.includes(item.creatorId);
          return <Checkbox className={`sl-quick-picker-row${isChecked ? ' is-checked' : ''}`} key={item.creatorId}
            checked={isChecked} disabled={!isChecked && ids.length >= maxSelection}
            onChange={event => setIds(previous => event.target.checked ? [...new Set([...previous, item.creatorId])] : previous.filter(id => id !== item.creatorId))}>
            <CreatorAvatar src={item.avatarUrl || undefined} name={item.creatorName || undefined} size={32} />
            <span><strong>{item.creatorName || (isEn ? 'Unnamed channel' : 'Kênh chưa có tên')}</strong><small>{[item.userName ? '@' + item.userName.replace(/^@+/, '') : null, item.platform].filter(Boolean).join(' · ')}</small></span>
          </Checkbox>;
        })}{!visible.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={isEn ? 'No channels match your keyword' : 'Không có kênh khớp từ khóa'} />}</div>
      </>}
    <div className="sl-quick-picker-footer">{ids.length > 0 ? <Button type="text" onClick={() => setIds([])}>{isEn ? 'Clear selection' : 'Bỏ chọn'}</Button> : <span />}
      <div><Button onClick={onClose}>{isEn ? 'Close' : 'Đóng'}</Button><Button type="primary" disabled={resource.status !== 'success' || !rows.length || stale || ids.length > maxSelection || (addOnly && !ids.length)} onClick={() => onApply(ids)}>{ids.length ? `${resolvedConfirmLabel} (${ids.length})` : addOnly ? resolvedConfirmLabel : (isEn ? 'Use full list' : 'Dùng toàn bộ danh sách')}</Button></div>
    </div>
  </div>;
  if (!open) return null;
  return inline ? content : <Modal title={null} open onCancel={onClose} footer={null} width={640} destroyOnHidden>{content}</Modal>;
}
