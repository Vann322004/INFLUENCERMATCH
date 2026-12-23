import { useTranslation } from 'react-i18next';
import { ArrowRightOutlined, BellFilled, CheckOutlined, CheckCircleFilled, CloseOutlined, FileProtectOutlined, MailOutlined, MessageOutlined, SafetyCertificateOutlined, WalletOutlined } from '@ant-design/icons';
import { Button, Empty, Pagination, Skeleton, Tooltip, theme } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../../hooks/useNotifications';
import { notificationStore } from '../../services/notificationStore';
import { getStoredUser } from '../../services/authSession';
import type { NotificationDto } from '../../services/api/notificationService';

function formatNotificationTime(raw: string, locale: string): string {
  if (!raw) return '';
  const hasZone = /([Zz]|[+-]\d{2}:?\d{2})$/.test(raw);
  const date = new Date(hasZone ? raw : `${raw}Z`);
  if (!Number.isFinite(date.getTime())) return raw.replace('T', ' ');
  return new Intl.DateTimeFormat(locale, {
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

function notificationIcon(item: NotificationDto) {
  const type = item.type ?? '';
  if (/DECLIN|REJECT|CANCEL|EXPIRED/.test(type)) return <MailOutlined style={{color:'var(--notice-warning)'}} />;
  if (/CONTRACT/.test(type)) return <FileProtectOutlined />;
  if (/CONFIRM|ACCEPT|APPROV|COMPLETE/.test(type)) return <CheckCircleFilled style={{color:'var(--notice-success)'}} />;
  if (/COUNTER|PROPOSAL|MESSAGE/.test(type)) return <MessageOutlined />;
  if (item.entityType === 'CREATOR_CLAIM') return <SafetyCertificateOutlined />;
  if (/PAYMENT|SUBSCRIPTION/.test(type)) return <WalletOutlined />;
  return <MailOutlined />;
}

/** Shared compact popup content; the historic filename is kept for existing imports. */
export default function NotificationDrawer({ onClose }: { onClose: () => void }) {
  const state = useNotifications();
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const { i18n } = useTranslation();
  const en = i18n.language?.startsWith('en');
  const locale = en ? 'en-GB' : 'vi-VN';
  const title = en ? 'Notifications' : 'Thông báo';
  const markRead = en ? 'Mark as read' : 'Đánh dấu đã đọc';
  const close = en ? 'Close notifications' : 'Đóng thông báo';
  return <section className="notification-panel" role="dialog" aria-label={title} style={{
    '--notice-bg':token.colorBgElevated, '--notice-text':token.colorText, '--notice-sub':token.colorTextSecondary,
    '--notice-line':token.colorBorderSecondary, '--notice-success':token.colorSuccess,
    '--notice-warning':token.colorWarning, '--notice-accent': token.colorPrimaryText,
  } as React.CSSProperties}>
    <header className="notification-panel-header">
      <span className="notice-logo"><BellFilled /></span>
      <h2>{title}</h2>
      <Button type="text" shape="circle" icon={<CloseOutlined />} onClick={onClose} aria-label={close} />
    </header>
    {!state.canView ? <p className="notification-state">{en ? 'You cannot view notifications.' : 'Bạn không có quyền xem thông báo.'}</p> : <>
      <div className="notification-toolbar">
        <span aria-live="polite">{state.countStatus === 'success' && state.unreadCount !== null
          ? <><b>{state.unreadCount.toLocaleString(locale)}</b> {en ? 'unread' : 'chưa đọc'}</>
          : state.countStatus === 'error' ? (en ? 'Count unavailable' : 'Chưa tải được số chưa đọc') : (en ? 'Loading…' : 'Đang tải…')}</span>
        {state.canManage && <Button type="link" size="small" icon={<CheckOutlined />} loading={state.markingAll} disabled={state.unreadCount === null || state.unreadCount === 0 || state.pending.length > 0}
          onClick={() => void notificationStore.markAll()}>{en ? 'Mark all as read' : 'Đọc tất cả'}</Button>}
      </div>
      {state.stream !== 'live' && state.stream !== 'offline' && (
        <p className="notification-connection" role="status">{state.stream === 'denied'
          ? (en ? 'Access to new notifications is restricted.' : 'Chưa thể nhận thông báo mới do quyền truy cập.')
          : state.stream === 'connecting' ? (en ? 'Connecting…' : 'Đang kết nối nhận thông báo mới…')
            : (en ? 'Reconnecting…' : 'Đang kết nối lại để nhận thông báo mới…')}</p>
      )}
      {(state.countStatus === 'error' || state.stream === 'denied') && <Button className="notification-retry" onClick={() => notificationStore.retry()}>{en ? "Reconnect" : "Thử lại kết nối"}</Button>}
      {state.mutationError && <p className="notification-state" role="alert">{state.mutationError}</p>}
      <div className="notification-list" key={state.page}>
        {state.listStatus === 'loading' || state.listStatus === 'idle' ? <div className="notification-state" role="status" aria-label={en ? "Loading notifications" : "Đang tải thông báo"}><Skeleton active paragraph={{ rows: 3 }} /></div>
          : state.listStatus === 'error' ? <div className="notification-state" role="alert"><p>{en ? "Unable to load notifications." : "Không thể tải thông báo."}</p><Button onClick={() => notificationStore.retry()}>{en ? "Retry" : "Thử lại"}</Button></div>
          : state.items.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={en ? "No notifications yet" : "Chưa có thông báo"} />
          : <ul>{state.items.map(item => <li key={item.id} className={item.read ? '' : 'is-unread'}>
              <span className="notice-symbol" aria-hidden="true">{notificationIcon(item)}</span>
              <div className="notice-body"><div className="notification-item-title"><h3>{item.type === 'COOPERATION_COUNTEROFFER' ? (en ? 'Creator sent a counteroffer' : 'Nhà sáng tạo gửi đề xuất thay đổi') : item.title}</h3>{!item.read && <span className="notification-unread-dot" aria-label={en ? "Unread" : "Chưa đọc"} />}</div>
              <p>{item.message}</p><div className="notice-meta"><time>{formatNotificationTime(item.createdAt, locale)}</time>
              {!item.read && state.canManage && <Tooltip title={markRead}><Button aria-label={markRead} type="text" shape="circle" size="small" icon={<CheckOutlined />} loading={state.pending.includes(item.id)} disabled={state.markingAll}
                onClick={() => void notificationStore.markRead(item.id)} /></Tooltip>}
              {relatedPath(item) && <Button type="link" size="small" className="notification-related-link" disabled={state.pending.includes(item.id)}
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
                }}>{en ? "View details" : "Xem chi tiết"} <ArrowRightOutlined /></Button>}
              </div></div>
            </li>)}</ul>}
      </div>
      {state.listStatus === 'success' && state.total !== null && state.total > state.size && <footer className="notification-pagination">
        <span>{state.page * state.size + 1}–{Math.min((state.page + 1) * state.size, state.total)} {en ? 'of' : 'trong'} {state.total}</span>
        <Pagination simple size="small" showSizeChanger={false} current={state.page + 1} pageSize={state.size} total={state.total} onChange={page => notificationStore.setPage(page - 1)} />
      </footer>}
    </>}
  </section>;
}
