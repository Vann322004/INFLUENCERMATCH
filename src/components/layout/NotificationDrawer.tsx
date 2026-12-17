import { Button, Empty, Pagination, Skeleton } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../../hooks/useNotifications';
import { notificationStore } from '../../services/notificationStore';
import { getStoredUser } from '../../services/authSession';
import type { NotificationDto } from '../../services/api/notificationService';

function formatNotificationTime(raw: string): string {
  if (!raw) return '';
  const hasZone = /([Zz]|[+-]\d{2}:?\d{2})$/.test(raw);
  const date = new Date(hasZone ? raw : `${raw}Z`);
  if (!Number.isFinite(date.getTime())) return raw.replace('T', ' ');
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

// Retain existing Brand entity destinations; do not send other roles into Brand routes.
function relatedPath(item: NotificationDto): string | undefined {
  const role = String(getStoredUser()?.role).toUpperCase();
  const type = item.entityType?.toUpperCase();
  if (role === 'CREATOR' && type === 'COOPERATION_DEAL') return '/creator/bookings';
  if (role === 'CREATOR' && type === 'COLLABORATION') return item.entityId ? '/creator/bookings/detail' : '/creator/bookings?view=work';
  if (role === 'CREATOR' && type === 'CREATOR_CLAIM') return '/creator/social-accounts';
  if (role === 'DATA_MANAGER' && type === 'CREATOR_CLAIM') return '/data-manager/claims';
  if (role !== 'BRAND') return;
  if (type === 'CAMPAIGN' && item.entityId) return `/campaigns/${encodeURIComponent(item.entityId)}`;
  if (type === 'COLLABORATION') return item.entityId ? '/collaboration/detail' : '/collaboration';
  if (['RELATIONSHIP', 'DEAL', 'COOPERATION_INVITATION', 'COOPERATION_DEAL'].includes(type ?? '')) return '/crm';
  if (['SUBSCRIPTION', 'PAYMENT'].includes(type ?? '')) return '/subscription';
}

/** Shared compact popup content; the historic filename is kept for existing imports. */
export default function NotificationDrawer({ onClose }: { onClose: () => void }) {
  const state = useNotifications();
  const navigate = useNavigate();
  return <section className="notification-panel" role="dialog" aria-label="Thông báo">
    <header className="notification-panel-header"><h2>Thông báo</h2><Button type="text" onClick={onClose} aria-label="Đóng thông báo">Đóng</Button></header>
    {!state.canView ? <p className="notification-state">Bạn không có quyền xem thông báo.</p> : <>
      <div className="notification-toolbar">
        <span>{state.countStatus === 'success' && state.unreadCount !== null ? `${state.unreadCount.toLocaleString('vi-VN')} chưa đọc`
          : state.countStatus === 'error' ? 'Chưa tải được số chưa đọc' : 'Đang tải số chưa đọc…'}</span>
        {state.canManage && <Button type="link" loading={state.markingAll} disabled={state.unreadCount === null || state.unreadCount === 0 || state.pending.length > 0}
          onClick={() => void notificationStore.markAll()}>Đọc tất cả</Button>}
      </div>
      {state.stream !== 'live' && state.stream !== 'offline' && (
        <p className="notification-connection" role="status">{state.stream === 'denied'
          ? 'Chưa thể nhận thông báo mới do quyền truy cập.'
          : state.stream === 'connecting' ? 'Đang kết nối nhận thông báo mới…'
            : 'Đang kết nối lại để nhận thông báo mới…'}</p>
      )}
      {(state.countStatus === 'error' || state.stream === 'denied') && <Button className="notification-retry" onClick={() => notificationStore.retry()}>Thử lại kết nối</Button>}
      {state.mutationError && <p className="notification-state" role="alert">{state.mutationError}</p>}
      <div className="notification-list">
        {state.listStatus === 'loading' || state.listStatus === 'idle' ? <div className="notification-state" role="status" aria-label="Đang tải thông báo"><Skeleton active paragraph={{ rows: 3 }} /></div>
          : state.listStatus === 'error' ? <div className="notification-state" role="alert"><p>Không thể tải thông báo.</p><Button onClick={() => notificationStore.retry()}>Thử lại</Button></div>
          : state.items.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có thông báo" />
          : <ul>{state.items.map(item => <li key={item.id} className={item.read ? '' : 'is-unread'}>
              <div className="notification-item-title"><h3>{item.type === 'COOPERATION_COUNTEROFFER' ? 'Nhà sáng tạo gửi đề xuất thay đổi' : item.title}</h3>{!item.read && <span className="notification-unread-dot" aria-label="Chưa đọc" />}</div>
              <p>{item.message}</p><time>{formatNotificationTime(item.createdAt)}</time>
              {!item.read && state.canManage && <Button type="link" loading={state.pending.includes(item.id)} disabled={state.markingAll}
                onClick={() => void notificationStore.markRead(item.id)}>Đánh dấu đã đọc</Button>}
              {relatedPath(item) && <Button type="link" className="notification-related-link" disabled={state.pending.includes(item.id)}
                onClick={async () => {
                  const path = relatedPath(item), session = state.session;
                  if (!path) return;
                  if (!item.read && state.canManage) await notificationStore.markRead(item.id);
                  if (notificationStore.getSnapshot().session !== session) return;
                  onClose();
                  const entityType = item.entityType?.toUpperCase();
                  navigate(path, {
                    state: entityType === 'COOPERATION_DEAL'
                      ? { cooperationDealId: item.entityId }
                      : entityType === 'COLLABORATION' && item.entityId
                        ? { collaborationId: item.entityId }
                        : undefined,
                  });
                }}>Xem liên quan</Button>}
            </li>)}</ul>}
      </div>
      {state.listStatus === 'success' && state.total !== null && state.total > state.size && <footer className="notification-pagination">
        <Pagination simple current={state.page + 1} pageSize={state.size} total={state.total} onChange={page => notificationStore.setPage(page - 1)} />
      </footer>}
    </>}
  </section>;
}
