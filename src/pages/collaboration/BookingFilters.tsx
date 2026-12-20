import { wf } from '../../i18n/workflow';
import { Button, Input, Pagination, Select } from 'antd';
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import './BookingFilters.css';

// History entries retain their own list position when the browser goes back.
const offsets = new Map<string, number>();
const offers = {
  discussion: 'Đang trao đổi', accepted: 'Đã đồng ý', CONFIRMED: 'Đã xác nhận',
  DECLINED: 'Đã từ chối', CANCELLED: 'Đã hủy', EXPIRED: 'Hết hạn',
};
export const workStatuses = () => ({
  active: wf('bkRunning'), PLANNED: wf('bkPlanned'), IN_PROGRESS: wf('bkActive'),
  AWAITING_REVIEW: wf('bkReview'), COMPLETED: wf('bkDone'), CANCELLED: wf('bkCancelled'), TERMINATED: wf('bkTerminated'),
});
type Fields = {
  text: string; platforms: (string | undefined)[]; status: string; contract?: string;
  fee?: number | null; date?: string; quick?: string;
};
const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f@]/g, '').replace(/đ/g, 'd').trim();

export function useBookingFilters<T>(tab: 'offers' | 'work', rows: T[], fields: (row: T) => Fields) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const prefix = tab + '_';
  const value = (key: string) => params.get(prefix + key) || '';
  const change = (key: string, next = '') => {
    const updated = new URLSearchParams(params);
    updated.delete(prefix + 'page');
    if (key === 'reset' || key === 'quick') {
      for (const name of Array.from(updated.keys())) if (name.startsWith(prefix)) updated.delete(name);
    }
    if (key === 'quick') key = 'status';
    if (next) updated.set(prefix + key, next);
    else updated.delete(prefix + key);
    setParams(updated, { replace: true, preventScrollReset: true });
  };
  const term = normalize(value('query'));
  const sort = value('sort') || 'latest';
  const filtered = rows.map(row => ({ row, ...fields(row) })).filter(item =>
    (!term || normalize(item.text).includes(term)) &&
    (!value('status') || [item.status, item.quick].includes(value('status'))) &&
    (!value('platform') || item.platforms.includes(value('platform'))) &&
    (!value('contract') || item.contract === value('contract'))
  ).sort((a, b) => {
    if (sort === 'high' || sort === 'low') {
      if (a.fee == null || b.fee == null) return Number(a.fee == null) - Number(b.fee == null);
      return (a.fee - b.fee) * (sort === 'high' ? -1 : 1);
    }
    return ((Date.parse(b.date ?? '') || 0) - (Date.parse(a.date ?? '') || 0)) * (sort === 'old' ? -1 : 1);
  });
  const page = Math.min(Math.max(1, Math.floor(Number(value('page'))) || 1), Math.ceil(filtered.length / 10) || 1);
  const select = (key: string, label: string, options: Record<string,string>) =>
    <Select aria-label={label} placeholder={label} allowClear={key !== 'sort'}
      value={key === 'sort' ? sort : value(key) || undefined} onChange={v => change(key, v)}
      options={Object.entries(options).map(([value, label]) => ({ value, label }))} />;
  const anchor = useRef<HTMLDivElement>(null);
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || !rows.length || !anchor.current?.offsetWidth) return;
    const y = offsets.get(location.key + tab) ?? (location.state?.bookingTab === tab ? location.state.bookingOffset : undefined);
    if (typeof y !== 'number') return;
    const frame = requestAnimationFrame(() => {
      const node = anchor.current;
      if (!node) return;
      let parent = node.parentElement;
      while (parent && parent !== document.body) {
        if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) break;
        parent = parent.parentElement;
      }
      const container = parent && parent !== document.body ? parent : window;
      container.scrollBy(0, node.getBoundingClientRect().top - y);
      restored.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [rows.length, location.key, location.state, tab]);
  const open = (collaborationId: string) => {
    if (offsets.size >= 20) offsets.delete(Array.from(offsets.keys())[0]);
    if (anchor.current) offsets.set(location.key + tab, anchor.current.getBoundingClientRect().top);
    navigate('/creator/bookings/detail', { state: {
      collaborationId, bookingSearch: location.search, bookingTab: tab,
      bookingOffset: anchor.current?.getBoundingClientRect().top,
    } });
  };
  const quick = (status: string) => ({
    role: 'button', tabIndex: 0, 'aria-pressed': value('status') === status,
    onClick: () => change('quick', status),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); change('quick', status); }
    },
  });
  return {
    open, quick, rows: filtered.slice((page - 1) * 10, page * 10).map(item => item.row),
    toolbar: <div className="booking-tools" ref={anchor}>
      <Input prefix={<SearchOutlined />} allowClear aria-label={wf('bkSearch')} placeholder={wf('bkSearchHint')}
        value={value('query')} onChange={e => change('query', e.target.value)} />
      {select('status', wf('status'), tab === 'offers' ? offers : workStatuses())}
      {tab === 'offers' && select('contract', 'Hợp đồng', { none: 'Chưa có', waiting: 'Chờ ký', SIGNED: 'Đã ký', DECLINED: 'Bị từ chối' })}
      {select('platform', wf('bkPlatform'), { TIKTOK: 'TikTok', INSTAGRAM: 'Instagram', FACEBOOK: 'Facebook' })}
      {select('sort', wf('bkSort'), { latest: wf('bkNew'), ...(tab === 'offers' ? { old: wf('bkOld') } : {}), high: wf('bkHigh'), low: wf('bkLow') })}
      <Button type="text" icon={<ReloadOutlined />} onClick={() => change('reset')}>{wf('bkReset')}</Button>
      <small aria-live="polite">{wf('bkResults', { v0: filtered.length })}</small>
    </div>,
    pagination: <Pagination className="booking-pager" current={page} pageSize={10} hideOnSinglePage
      showSizeChanger={false} total={filtered.length} onChange={n => change('page', String(n))} />,
  };
}
