import NegotiationSummary from '../../crm/NegotiationSummary';
import HandSignedContract from '../../crm/HandSignedContract';
import EContractPanel from '../../collaboration/EContractPanel';
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, App, Button, Drawer, Empty, Form, Input, Modal, Pagination, Skeleton, Tag } from 'antd';
import { CarryOutOutlined, CheckCircleOutlined, MailOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { dealService } from '../../../services/api/dealService';
import { budgetExpirationMessage, type Deal } from '../../../services/api/dealService';
import { getAuthSessionId, getStoredUser, subscribeAuthSession } from '../../../services/authSession';
import { getErrorMessage } from '../../../services/apiClient';
import { useAsyncResource } from '../../../hooks/useAsyncResource';
import { useRealtimePageSync } from '../../../hooks/useRealtimePageSync';
import { createCreatorQuery } from '../../../services/creatorCache';
import { CreatorCollaborations } from '../../collaboration/CollaborationPage';
import ProposalFields from '../../crm/ProposalFields';
import ProposalComparison from '../../crm/ProposalComparison';
import ProposalHistory from '../../crm/ProposalHistory';
import QuickAdjustmentPanel from '../../crm/QuickAdjustmentPanel';
import { localDate, proposalPayload } from '../../crm/proposalForm';
import type { ProposalForm } from '../../crm/proposalForm';
import { writeKey } from '../../crm/cooperationWriteKey';
import { dealLabel } from '../../crm/cooperationDisplay';
import ContractPolicyNotice from '../../crm/ContractPolicyNotice';
import '../../crm/CampaignOutreachPage.css';
import './CreatorPortalPage.css';

const STATUS_TAG_COLORS: Record<string, string> = {
  CONTACTED: 'blue',
  NEGOTIATING: 'purple',
  CONFIRMED: 'success',
  DECLINED: 'error',
  CANCELLED: 'default',
};

export default function CreatorCooperationPage() {
  const [params, setParams] = useSearchParams();
  const active = params.get('view') === 'work' ? 'work' : 'offers';
  const switchView = (view: 'offers' | 'work') =>
    setParams(previous => {
      const next = new URLSearchParams(previous);
      next.set('view', view);
      return next;
    }, { replace: true });

  return (
    <div className="creator-studio-stack cp-bookings-shell">
      <header className="cp-bookings-topbar">
        <div>
          <h2 className="creator-page-title">Quản lý Hợp tác &amp; Booking</h2>
          <p className="creator-page-subtitle">
            Xem lời mời từ Thương hiệu, trao đổi điều khoản và theo dõi tiến độ bàn giao sản phẩm
          </p>
        </div>
        <div className="cp-bookings-view-pills" role="tablist" aria-label="Chế độ xem booking">
          <button
            type="button"
            role="tab"
            aria-selected={active === 'offers'}
            className={`cp-view-pill${active === 'offers' ? ' is-active' : ''}`}
            onClick={() => switchView('offers')}
          >
            <MailOutlined /> Lời mời &amp; Hợp tác
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={active === 'work'}
            className={`cp-view-pill${active === 'work' ? ' is-active' : ''}`}
            onClick={() => switchView('work')}
          >
            <CarryOutOutlined /> Lịch bàn giao
          </button>
        </div>
      </header>

      {active === 'offers' ? <CreatorOffers /> : <CreatorCollaborations />}
    </div>
  );
}

function CreatorOffers() {
  const navigate = useNavigate();
  const session = useSyncExternalStore(subscribeAuthSession, getAuthSessionId);
  const location = useLocation();
  const canRespond = (getStoredUser()?.permissions ?? []).includes('RESPOND_OWN_COOPERATION');
  const query = useMemo(
    () => createCreatorQuery(
      'portal-deals',
      () => {
        if (getAuthSessionId() !== session) throw new Error('Phiên đã thay đổi.');
        return dealService.portalList();
      },
      { ttl: 120_000, tags: ['creator-deals'] },
    ),
    [session],
  );
  const resource = useAsyncResource(query, canRespond, 'Chưa tải được danh sách lời mời hợp tác. Hãy thử lại.');
  useRealtimePageSync(() => { void resource.silentReload(); }, canRespond, { syncOnFocus: true, pollIntervalMs: 30_000 });
  const [contract, setContract] = useState<{ id: string; readOnly?: boolean }>();
  const [selected, setSelected] = useState<string | null>(null);
  const [dismissedLocation, setDismissedLocation] = useState('');
  const [filterTab, setFilterTab] = useState<'open' | 'pending' | 'confirmed' | 'archived'>('open');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 5;
  const requested = typeof location.state?.cooperationDealId === 'string' ? location.state.cooperationDealId : null;
  function closeInvitation() {
    setSelected(null);
    setDismissedLocation(location.key);
  }
  function openContract(id: string, readOnly: boolean) {
    closeInvitation();
    setContract({ id, readOnly });
  }
  // The detail API verifies ownership, including invitations beyond the first list page.
  const id = selected ?? (dismissedLocation !== location.key && requested && /^[a-f0-9-]{36}$/i.test(requested) ? requested : null);

  const deals = resource.data ?? [];
  const openDeals = useMemo(
    () => deals.filter(d => !['DECLINED', 'CANCELLED'].includes(d.status) && !d.invitationExpirationReason),
    [deals],
  );
  const pendingDeals = useMemo(
    () => openDeals.filter(d => ['CONTACTED', 'NEGOTIATING'].includes(d.status) && d.acceptedRevision !== d.proposal?.revision),
    [openDeals],
  );
  const confirmedDeals = useMemo(
    () => openDeals.filter(d => d.status === 'CONFIRMED' || (d.proposal != null && d.acceptedRevision === d.proposal.revision)),
    [openDeals],
  );
  const archivedDeals = useMemo(
    () => deals.filter(d => ['DECLINED', 'CANCELLED'].includes(d.status) || !!d.invitationExpirationReason),
    [deals],
  );

  const activeValue = confirmedDeals.reduce((sum, d) => sum + (d.proposal?.fee ?? 0), 0);
  const pendingValue = pendingDeals.reduce((sum, d) => sum + (d.proposal?.fee ?? 0), 0);
  const totalOpenValue = activeValue + pendingValue;
  const activePct = totalOpenValue > 0 ? Math.round((activeValue / totalOpenValue) * 100) : 0;
  const pendingPct = totalOpenValue > 0 ? Math.max(0, 100 - activePct) : 0;
  const spotlightDeal = pendingDeals[0] ?? null;

  const filteredDeals = useMemo(() => {
    const base =
      filterTab === 'pending' ? pendingDeals
        : filterTab === 'confirmed' ? confirmedDeals
          : filterTab === 'archived' ? archivedDeals
            : openDeals;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(d =>
      `${d.brandName ?? ''} ${d.campaignName ?? ''} ${d.channels.map(c => c.username).join(' ')}`.toLowerCase().includes(q),
    );
  }, [filterTab, pendingDeals, confirmedDeals, archivedDeals, openDeals, search]);

  const pagedDeals = useMemo(() => {
    const safePage = Math.min(page, Math.max(1, Math.ceil(filteredDeals.length / pageSize)));
    return filteredDeals.slice((safePage - 1) * pageSize, safePage * pageSize);
  }, [filteredDeals, page]);

  if (!canRespond) return <Alert type="warning" showIcon title="Bạn chưa có quyền phản hồi lời mời hợp tác." />;

  const formatShortDate = (iso?: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return '—';
    return d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' });
  };

  const openDealAction = (deal: (typeof deals)[number]) => {
    if (deal.collaborationId && ['WAITING_CREATOR', 'SIGNED'].includes(deal.contractStatus ?? '')) {
      openContract(deal.collaborationId, deal.contractStatus === 'SIGNED');
    } else {
      setSelected(deal.id);
    }
  };

  return (
    <div className="creator-studio-stack">
      <div className="cp-bookings-hero-grid">
        <section className="cp-bookings-value-card">
          <div className="cp-bookings-value-label">TỔNG GIÁ TRỊ ĐANG MỞ</div>
          <div className="cp-bookings-value-row">
            <strong>{totalOpenValue.toLocaleString('vi-VN')} ₫</strong>
            <span className="cp-bookings-count-pill">· {openDeals.length} lời mời đang mở</span>
          </div>
          <p className="cp-bookings-value-sub">
            {pendingDeals.length > 0
              ? `Bao gồm ${pendingValue.toLocaleString('vi-VN')} ₫ từ ${pendingDeals.length} lời mời mới đang chờ bạn phản hồi`
              : 'Tất cả lời mời đang mở đã được bạn phản hồi'}
          </p>
          <div className="cp-bookings-progress-bar" aria-hidden="true">
            <span className="is-confirmed" style={{ width: `${activePct}%` }} />
            <span className="is-pending" style={{ width: `${pendingPct}%` }} />
          </div>
          <div className="cp-bookings-breakdown">
            <div>
              <span><i className="cp-dot is-confirmed" /> Đã đồng ý ({confirmedDeals.length})</span>
              <strong>{activeValue.toLocaleString('vi-VN')} ₫</strong>
            </div>
            <div>
              <span><i className="cp-dot is-pending" /> Chờ phản hồi ({pendingDeals.length})</span>
              <strong>{pendingValue.toLocaleString('vi-VN')} ₫</strong>
            </div>
            <div>
              <span><i className="cp-dot is-archived" /> Đã lưu trữ ({archivedDeals.length})</span>
              <strong>{archivedDeals.length} đề xuất</strong>
            </div>
          </div>
        </section>

        <section className="cp-bookings-spotlight-card">
          {spotlightDeal ? (
            <>
              <div className="cp-spotlight-head">
                <span className="cp-spotlight-badge">Lời mời mới cần phản hồi</span>
                <span className="cp-spotlight-meta">
                  {spotlightDeal.brandName ?? 'Thương hiệu'} · Bản {spotlightDeal.proposal?.revision ?? spotlightDeal.revision}
                </span>
                <span className="cp-spotlight-due">
                  Hạn {formatShortDate(spotlightDeal.proposal?.deliverables[0]?.dueAt)}
                </span>
              </div>
              <div className="cp-spotlight-body">
                <div>
                  <h3>{spotlightDeal.campaignName ?? 'Chiến dịch hợp tác'}</h3>
                  <p>
                    {spotlightDeal.proposal
                      ? `${spotlightDeal.proposal.deliverables.reduce((s, u) => s + u.quantity, 0)} ấn phẩm · ${spotlightDeal.channels.map(c => c.platform).join(', ')}`
                      : 'Chưa có thông tin ấn phẩm'}
                  </p>
                </div>
                <strong className="cp-spotlight-fee">
                  {(spotlightDeal.proposal?.fee ?? 0).toLocaleString('vi-VN')} ₫
                </strong>
              </div>
              <div className="cp-spotlight-actions">
                <Button type="primary" icon={<CheckCircleOutlined />} onClick={() => setSelected(spotlightDeal.id)}>
                  Xem &amp; Phản hồi
                </Button>
                <Button onClick={() => openDealAction(spotlightDeal)}>Xem chi tiết</Button>
                <span className="cp-spotlight-hint">Phản hồi nhanh giúp giữ lịch đăng ưu tiên</span>
              </div>
            </>
          ) : (
            <div className="cp-spotlight-empty">
              <span className="cp-spotlight-badge">Trạng thái phản hồi</span>
              <h3>Bạn đã xử lý hết lời mời cần phản hồi</h3>
              <p>Kiểm tra tiến độ bàn giao sản phẩm hoặc xem lại các hợp đồng đã xác nhận bên dưới.</p>
              <Button size="small" icon={<ReloadOutlined />} onClick={() => void resource.reload()}>
                Làm mới danh sách
              </Button>
            </div>
          )}
        </section>
      </div>

      <div className="cp-bookings-toolbar">
        <div className="cp-filter-pills">
          <button type="button" className={`cp-filter-pill${filterTab === 'open' ? ' is-active' : ''}`} onClick={() => { setFilterTab('open'); setPage(1); }}>
            Đang mở ({openDeals.length})
          </button>
          <button type="button" className={`cp-filter-pill${filterTab === 'pending' ? ' is-active' : ''}`} onClick={() => { setFilterTab('pending'); setPage(1); }}>
            Cần phản hồi ({pendingDeals.length})
          </button>
          <button type="button" className={`cp-filter-pill${filterTab === 'confirmed' ? ' is-active' : ''}`} onClick={() => { setFilterTab('confirmed'); setPage(1); }}>
            Đã xác nhận ({confirmedDeals.length})
          </button>
          <button type="button" className={`cp-filter-pill${filterTab === 'archived' ? ' is-active' : ''}`} onClick={() => { setFilterTab('archived'); setPage(1); }}>
            Lưu trữ ({archivedDeals.length})
          </button>
        </div>
        <div className="cp-bookings-search-wrap">
          <Input
            allowClear
            prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
            placeholder="Tìm thương hiệu, chiến dịch..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            style={{ width: 220 }}
          />
          <Button icon={<ReloadOutlined />} onClick={() => void resource.reload()}>Làm mới</Button>
        </div>
      </div>

      <section className="cp-bookings-list-card">
        {resource.status === 'loading' ? (
          <div style={{ padding: 20 }}><Skeleton active /></div>
        ) : resource.status === 'error' ? (
          <div style={{ padding: 20 }}>
            <Alert type="error" showIcon title={resource.error} action={<Button onClick={() => void resource.reload()}>Thử lại</Button>} />
          </div>
        ) : !filteredDeals.length ? (
          <div style={{ padding: 28 }}>
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có lời mời phù hợp bộ lọc hiện tại." />
          </div>
        ) : (
          <div className="cp-bookings-rows">
            {pagedDeals.map(deal => {
              const budgetExpired = deal.invitationExpirationReason === 'BUDGET_EXCEEDED';
              const acceptedThisRevision = !budgetExpired && deal.acceptedRevision === deal.proposal?.revision && !!deal.proposal;
              const isConfirmed = deal.status === 'CONFIRMED';
              const connectStatus = deal.connectRequest?.status ?? 'NONE';
              const isConnectOnly = !deal.proposal && deal.status === 'CONTACTED' && connectStatus !== 'NONE';
              const readOnlyOffer = !!deal.invitationExpirationReason || deal.proposalDraft ||
                (!isConfirmed && !isConnectOnly && (deal.proposal?.kind === 'COUNTEROFFER' ||
                  acceptedThisRevision || ['DECLINED', 'CANCELLED'].includes(deal.status)));
              const canDeliver = isConfirmed && deal.collaborationId && deal.hasFinalContract && deal.contractStatus === 'SIGNED';
              const actionLabel = readOnlyOffer ? 'Xem chi tiết' : deal.collaborationId && ['WAITING_CREATOR', 'SIGNED'].includes(deal.contractStatus ?? '')
                ? (deal.contractStatus === 'SIGNED' ? 'Xem hợp đồng' : 'Ký hợp đồng')
                : isConfirmed || (isConnectOnly && connectStatus !== 'SENT')
                  ? 'Xem chi tiết'
                  : isConnectOnly && connectStatus === 'SENT'
                    ? 'Phản hồi kết nối'
                    : 'Phản hồi ngay';
              const statusText = deal.invitationExpirationReason === 'TIMEOUT' ? 'Hết hạn phản hồi' : budgetExpired ? 'Hết hạn ngân sách'
                : deal.contractStatus === 'WAITING_BRAND' && isConfirmed ? 'Chưa có hợp đồng'
                  : deal.contractStatus === 'WAITING_CREATOR' ? 'Chưa ký hợp đồng'
                    : deal.contractStatus === 'DECLINED' ? 'Hợp đồng bị từ chối'
                      : isConnectOnly && connectStatus === 'SENT' ? 'Lời mời kết nối'
                        : isConnectOnly && connectStatus === 'INTERESTED' ? 'Đã quan tâm · Chờ đề xuất'
                          : isConnectOnly && connectStatus === 'EXPIRED' ? 'Kết nối hết hạn'
                            : isConnectOnly && connectStatus === 'WITHDRAWN' ? 'Đã thu hồi kết nối'
                              : dealLabel(deal.status);
              const totalQty = deal.proposal?.deliverables.reduce((s, u) => s + u.quantity, 0) ?? 0;
              const brandLabel = deal.brandName ?? 'Thương hiệu';
              const monogram = brandLabel
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map(w => w[0]?.toUpperCase() ?? '')
                .join('') || 'TH';
              const toneIndex = Array.from(brandLabel).reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 4;
              const platformLabel = deal.channels[0]?.platform ?? 'Campaign';
              return (
                <div key={deal.id} className="cp-booking-row">
                  <div className="cp-booking-row-left">
                    <div className={`cp-booking-thumb is-tone-${toneIndex}`} aria-hidden="true">
                      {deal.campaignImageUrl ? (
                        <img
                          className="cp-booking-thumb-img"
                          src={deal.campaignImageUrl}
                          alt=""
                          onError={e => { e.currentTarget.style.display = 'none'; }}
                        />
                      ) : null}
                      <span className="cp-booking-thumb-mono">{monogram}</span>
                      <span className="cp-booking-thumb-plat">{platformLabel.slice(0, 2).toUpperCase()}</span>
                    </div>
                    <div className="cp-booking-row-info">
                      <div className="cp-booking-row-head">
                        <strong className="cp-booking-row-title">{deal.campaignName ?? deal.channels.map(c => `@${c.username}`).join(', ')}</strong>
                        <Tag color={budgetExpired ? 'orange' : STATUS_TAG_COLORS[deal.status] ?? 'default'} style={{ margin: 0, fontWeight: 600 }}>
                          {statusText}
                        </Tag>
                        {acceptedThisRevision && !isConfirmed && <Tag color="success" style={{ margin: 0 }}>Đã đồng ý</Tag>}
                      </div>
                      <div className="cp-booking-row-meta">
                        <span>{brandLabel} · Bản {deal.proposal?.revision ?? deal.revision}</span>
                      </div>
                    </div>
                  </div>

                  <div className="cp-booking-row-mid">
                    <span className="cp-booking-due">Hạn {formatShortDate(deal.proposal?.deliverables[0]?.dueAt)}</span>
                    <span className="cp-booking-qty">{totalQty > 0 ? `${totalQty} ấn phẩm` : '—'}</span>
                  </div>

                  <div className="cp-booking-row-right">
                    <strong className="cp-booking-fee">
                      {deal.proposal ? `${deal.proposal.fee.toLocaleString('vi-VN')} ₫` : '—'}
                    </strong>
                    {canDeliver && <Button type="primary" onClick={() => navigate('/creator/bookings/detail', { state: { collaborationId: deal.collaborationId } })}>
                      {deal.collaborationStatus === 'COMPLETED' ? 'Chi tiết hợp tác' : 'Quản lý bàn giao'}
                    </Button>}
                    <Button type={actionLabel === 'Ký hợp đồng' || actionLabel === 'Phản hồi ngay' ? 'primary' : 'default'} onClick={() => openDealAction(deal)}>
                      {actionLabel}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div className="cp-bookings-footer">
          <span>Hiển thị {pagedDeals.length}/{filteredDeals.length} mục</span>
          <Pagination
            size="small"
            current={Math.min(page, Math.max(1, Math.ceil(filteredDeals.length / pageSize)))}
            pageSize={pageSize}
            total={filteredDeals.length}
            onChange={setPage}
            showSizeChanger={false}
          />
        </div>
      </section>

      {contract ? <EContractPanel key={contract.id} id={contract.id} brand={false} readOnly={contract.readOnly}
        onClose={() => { setContract(undefined); void resource.reload(); }} onChange={() => void resource.reload()}
        onProfile={() => navigate('/creator/profile')}
        onDelivery={() => navigate('/creator/bookings/detail', { state: { collaborationId: contract.id } })} />
        : <Drawer title="Chi tiết lời mời" open={!!id} onClose={closeInvitation} destroyOnHidden size="min(700px, 100vw)" rootClassName="contact-proposal-drawer">
          {id && <CreatorOffer key={session + id} id={id} onResolved={() => {
            closeInvitation();
            void resource.reload();
          }} onSaved={() => void resource.reload()} onOpenContract={openContract} />}
        </Drawer>}
    </div>
  );
}
function CreatorOffer({ id, onResolved, onSaved, onOpenContract }: {
  id: string; onResolved: () => void; onSaved: () => void; onOpenContract: (id: string, readOnly: boolean) => void;
}) {
  const query = useCallback(() => dealService.portalDetail(id), [id]);
  const resource = useAsyncResource(query, true, 'Chưa tải được chi tiết đề xuất. Hãy mở lại lời mời.');
  const [editing, setEditing] = useState<Deal>();
  useRealtimePageSync(() => { void resource.silentReload(); }, true, { syncOnFocus: true, pollIntervalMs: 30000 });
  if (resource.status === 'loading') return <Skeleton active />;
  const deal = editing ?? resource.data;
  const newer = editing && resource.data && (resource.data.revision > editing.revision ||
    resource.data.proposal?.revision !== editing.proposal?.revision ||
    resource.data.invitationExpirationReason !== editing.invitationExpirationReason) ? resource.data : undefined;
  if (!deal || (!editing && resource.status === 'error'))
    return <Alert type="error" title={resource.error} action={<Button onClick={() => void resource.reload()}>Thử lại</Button>} />;
  const signed = deal.contractStatus === 'SIGNED';
  const collaborationId = deal.collaborationId;
  return <>
    {collaborationId && (signed || deal.contractStatus === 'WAITING_CREATOR') &&
      <Button type="primary" onClick={() => onOpenContract(collaborationId, signed)}>
        {signed ? 'Xem hợp đồng' : 'Ký hợp đồng'}
      </Button>}
    {newer && <Alert type="warning" title="Đề xuất đã thay đổi. Nội dung bạn đang nhập vẫn được giữ lại." description={<><NegotiationSummary deal={newer} />{newer.proposal && <ProposalComparison current={newer.proposal} previous={deal.proposal} />}</>} action={<Button onClick={() => setEditing(undefined)}>Bỏ chỉnh sửa và tải bản mới</Button>} />}
    <CreatorResponse onEditing={active => setEditing(active ? deal : undefined)} onResolved={onResolved} key={[deal.id, deal.revision, deal.proposal?.revision, deal.acceptedRevision].join(':')} deal={deal}
      onSaved={() => { setEditing(undefined); onSaved(); void resource.reload(); }} />
  </>;
}
function CreatorResponse({ deal, onSaved, onResolved, onEditing }: { onEditing: (active: boolean) => void; deal: Deal; onResolved: () => void; onSaved: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<ProposalForm>();
  const [counter, setCounterState] = useState(false);
  const setCounter = (active: boolean) => { setCounterState(active); onEditing(active); };
  const [fullEdit, setFullEdit] = useState(false);
  const [handSignedFlow, setHandSignedFlow] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const session = getAuthSessionId();
  const lock = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const historyQuery = useCallback(() => dealService.portalHistory(deal.id), [deal.id]);
  const history = useAsyncResource(historyQuery);
  const budgetExpired = deal.invitationExpirationReason === 'BUDGET_EXCEEDED';
  const mutable = !deal.proposalDraft && !deal.invitationExpirationReason && ['CONTACTED', 'NEGOTIATING'].includes(deal.status) && deal.proposal?.kind === 'OFFER' && !['COMPLETED', 'ARCHIVED', 'CLOSED'].includes(deal.campaignStatus ?? '');
  const accepted = !budgetExpired && deal.proposal != null && deal.acceptedRevision === deal.proposal.revision;
  const perform = async (action: 'accept' | 'decline' | 'counteroffers', values?: ProposalForm) => {
    if (lock.current || !mutable) return;
    lock.current = true;
    setBusy(true); setError('');
    try {
      const body = action === 'counteroffers' && values ? proposalPayload(values, deal) : { expectedRevision: deal.revision };
      await dealService.portalRespond(deal.id, action, body, action === 'counteroffers' ? await writeKey(deal.id + ':counteroffers', body) : undefined);
      if (getAuthSessionId() !== session) return;
      message.success(action === 'accept' ? (deal.econtractInvitation ? 'Đã xác nhận hợp tác. Hai bên có thể bổ sung thông tin hợp đồng.' : 'Đã ghi nhận đồng ý. Chờ thương hiệu xác nhận hợp tác.') : action === 'decline' ? 'Đã từ chối lời mời.' : 'Đã gửi đề xuất thay đổi.');
      if (action === 'counteroffers') onSaved();
      else onResolved();
    } catch (error) {
      if (getAuthSessionId() === session) {
        const msg = getErrorMessage(error, 'Chưa xác nhận được phản hồi của bạn. Hãy tải lại lời mời để kiểm tra trước khi thử lại.');
        setError(msg);
        message.error(msg);
        requestAnimationFrame(() => errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      }
    }
    finally { lock.current = false; if (getAuthSessionId() === session) setBusy(false); }
  };
  const [connectNote, setConnectNote] = useState('');
  const respondConnect = async (response: 'INTERESTED' | 'DECLINED') => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await dealService.respondConnectRequest(deal.id, {
        expectedRevision: deal.revision,
        response,
        note: connectNote.trim() || undefined,
      });
      if (getAuthSessionId() !== session) return;
      message.success(
        response === 'INTERESTED'
          ? 'Đã phản hồi quan tâm. Thương hiệu sẽ gửi đề xuất hợp tác chính thức cho bạn.'
          : 'Đã từ chối lời mời kết nối.',
      );
      onSaved();
    } catch (err) {
      if (getAuthSessionId() === session) {
        const msg = getErrorMessage(err, 'Không thể gửi phản hồi kết nối.');
        setError(msg);
        message.error(msg);
      }
    } finally {
      lock.current = false;
      if (getAuthSessionId() === session) setBusy(false);
    }
  };
  if (!deal.proposal) {
    const cr = deal.connectRequest;
    if (!cr || cr.status === 'NONE') {
      return <Empty description="Thương hiệu chưa phát hành đề xuất" />;
    }
    return (
      <div className="contact-proposal">
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10,
          padding: '12px 14px', borderRadius: 10, background: '#F8FAFC', border: '1px solid #E2E8F0',
        }}>
          <strong style={{ fontSize: 15, color: '#0F172A' }}>
            {deal.brandName ?? 'Thương hiệu'}{deal.campaignName ? ' · ' + deal.campaignName : ''}
          </strong>
          <Tag color="blue" style={{ margin: 0, fontWeight: 600 }}>Lời mời kết nối</Tag>
        </div>
        <Alert
          type="info"
          showIcon
          title="Đây là lời mời kết nối ban đầu (chưa phải đề xuất hợp tác chính thức)"
          description="Việc bày tỏ quan tâm chưa phải cam kết hợp tác, chưa giữ ngân sách và chưa mở hợp đồng. Sau khi bạn quan tâm, Thương hiệu sẽ gửi đề xuất thù lao & hạng mục chi tiết."
        />
        <div style={{ padding: '12px 14px', borderRadius: 10, border: '1px solid #E2E8F0', background: '#FFFFFF' }}>
          <div style={{ fontSize: 12, color: '#64748B', marginBottom: 4 }}>
            Kênh dự kiến: {deal.channels.map(c => `${c.platform} · @${c.username.replace(/^@+/, '')}`).join(', ')}
            {cr.expiresAt ? ` · Hạn phản hồi ${new Date(cr.expiresAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}` : ''}
          </div>
          <div style={{ fontSize: 13.5, color: '#0F172A', whiteSpace: 'pre-wrap' }}>
            {cr.message || 'Thương hiệu muốn kết nối trao đổi về cơ hội hợp tác cho chiến dịch này.'}
          </div>
        </div>
        {error && <Alert type="error" showIcon title={error} action={<Button onClick={onSaved}>Tải lại</Button>} />}
        {cr.status === 'INTERESTED' && (
          <Alert
            type="success"
            showIcon
            title="Bạn đã bày tỏ quan tâm lời mời kết nối này"
            description="Đang chờ Thương hiệu gửi đề xuất hợp tác chính thức (OFFER)."
          />
        )}
        {cr.status === 'DECLINED' && <Alert type="warning" showIcon title="Bạn đã từ chối lời mời kết nối này." />}
        {cr.status === 'EXPIRED' && <Alert type="warning" showIcon title="Lời mời kết nối đã hết hạn phản hồi." />}
        {cr.status === 'WITHDRAWN' && <Alert type="warning" showIcon title="Thương hiệu đã thu hồi lời mời kết nối này." />}
        {cr.status === 'SENT' && deal.status === 'CONTACTED' && (
          <>
            <Input.TextArea
              rows={2}
              maxLength={1000}
              showCount
              disabled={busy}
              value={connectNote}
              onChange={e => setConnectNote(e.target.value)}
              placeholder="Ghi chú ngắn cho Thương hiệu (tuỳ chọn, VD: Mình quan tâm, vui lòng gửi thêm thông tin sản phẩm)..."
            />
            <div className="contact-proposal-footer">
              <Button
                danger
                disabled={busy}
                onClick={() => Modal.confirm({
                  title: 'Từ chối lời mời kết nối này?',
                  content: 'Thương hiệu sẽ nhận thông báo rằng bạn không phù hợp cho chiến dịch này.',
                  okText: 'Không phù hợp',
                  okButtonProps: { danger: true },
                  cancelText: 'Quay lại',
                  onOk: () => respondConnect('DECLINED'),
                })}
              >
                Không phù hợp
              </Button>
              <Button type="primary" loading={busy} onClick={() => void respondConnect('INTERESTED')}>
                Quan tâm, gửi đề xuất cho tôi
              </Button>
            </div>
          </>
        )}
      </div>
    );
  }
  return <div className="contact-proposal">
    {!deal.proposalDraft && !deal.invitationExpirationReason && !deal.econtractInvitation && !deal.collaborationId && !counter && deal.proposal.kind === 'OFFER' && <HandSignedContract deal={deal} brand={false} disabled={!mutable || busy}
      onPresence={setHandSignedFlow} onRefresh={onSaved} onConfirmed={() => { message.success('Đã xác nhận hợp tác.'); onResolved(); }} />}
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 10,
      padding: '12px 14px',
      borderRadius: 10,
      background: '#F8FAFC',
      border: '1px solid #E2E8F0',
    }}>
      <strong style={{ fontSize: 15, color: '#0F172A' }}>
        {deal.brandName ?? 'Thương hiệu'}{deal.campaignName ? ' · ' + deal.campaignName : ''}
      </strong>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <Tag color="purple" style={{ margin: 0, fontWeight: 600 }}>Bản đề xuất {deal.proposal.revision}</Tag>
        {deal.status === 'NEGOTIATING' && !accepted && !deal.proposalDraft && !deal.invitationExpirationReason && (
          <Tag color={deal.proposal.kind === 'COUNTEROFFER' ? 'blue' : 'gold'} style={{ margin: 0, fontWeight: 600 }}>
            {deal.proposal.kind === 'COUNTEROFFER' ? 'Chờ Thương hiệu phản hồi' : 'Chờ bạn phản hồi'}
          </Tag>
        )}
      </div>
    </div>
    <NegotiationSummary deal={deal} />
    {deal.invitationExpirationReason === 'TIMEOUT' && <Alert type="warning" title="Đã hết hạn phản hồi. Hãy liên hệ thương hiệu để nhận lời mời mới." />}
    {deal.proposalDraft && <Alert type="info" title="Thương hiệu đang cập nhật đề xuất. Bạn đang xem bản đã gửi gần nhất." />}
    {budgetExpired && <Alert type="warning" showIcon title={budgetExpirationMessage} description="Hãy liên hệ nhãn hàng nếu bạn vẫn muốn hợp tác." />}
    {deal.status === 'CONFIRMED' ? <Alert type="success" showIcon title="Hợp tác đã được xác nhận." />
      : accepted && <Alert type="success" showIcon title="Bạn đã đồng ý. Hợp tác chỉ được tạo sau khi thương hiệu xác nhận." />}
    {mutable && counter && !accepted && <Alert type="info" showIcon title="Chế độ đề xuất thay đổi" description="Chỉnh sửa ngân sách, KPI, điều khoản hoặc ấn phẩm bên dưới rồi bấm Gửi đề xuất thay đổi." />}
    {deal.proposal.kind === 'COUNTEROFFER' && <Alert type="info" showIcon title="Đang chờ thương hiệu phản hồi đề xuất thay đổi của bạn." description={<>Phí bạn đã đề xuất <strong>{deal.proposal.fee.toLocaleString('vi-VN')} ₫</strong></>} />}
    {history.data && (() => {
      const prior = history.data.proposals.filter(p => p.revision < deal.proposal!.revision);
      const prev = deal.previousSentProposal ?? (prior.length ? prior[prior.length - 1] : null);
      return prev ? <ProposalComparison current={deal.proposal!} previous={prev} /> : null;
    })()}
    {error && <div ref={errorRef}><Alert type="error" showIcon title={error} action={<Button onClick={onSaved}>Tải lại</Button>} /></div>}
    {mutable && counter && !accepted && !fullEdit ? (
      <QuickAdjustmentPanel
        proposal={deal.proposal}
        busy={busy}
        submitLabel="Gửi điều chỉnh"
        onCancel={() => { setCounter(false); setFullEdit(false); }}
        onOpenFullEditor={() => setFullEdit(true)}
        onSubmit={values => void perform('counteroffers', values)}
      />
    ) : (
      <ProposalFields form={form} deal={deal} initialValues={{ fee: deal.proposal.fee, terms: deal.proposal.terms, kpiType: deal.proposal.kpiType ?? undefined, kpiTarget: deal.proposal.kpiTarget ?? null, units: deal.proposal.deliverables.map(unit => ({ ...unit, dueAt: localDate(unit.dueAt), checklist: unit.acceptanceChecklist.join('\n') })) }} mutable={counter && fullEdit && !!mutable && !accepted} busy={busy} onDirty={() => { }} onFinish={values => void perform('counteroffers', values)} />
    )}
    <ContractPolicyNotice />
    {history.data && <ProposalHistory history={history.data} />}
    {mutable && !accepted && (!counter || fullEdit) && <div className="contact-proposal-footer">{counter ? <><Button disabled={busy} onClick={() => { form.resetFields(); setFullEdit(false); }}>Điều chỉnh nhanh</Button><Button disabled={busy} onClick={() => { form.resetFields(); setCounter(false); setFullEdit(false); }}>Quay lại</Button><Button type="primary" loading={busy} onClick={() => form.submit()}>Gửi đề xuất thay đổi</Button></> : <>
      <Button disabled={busy} onClick={() => Modal.confirm({ title: 'Từ chối lời mời này?', okText: 'Từ chối', cancelText: 'Để sau', onOk: () => perform('decline') })}>Từ chối</Button><Button disabled={busy} onClick={() => setCounter(true)}>Đề xuất thay đổi</Button>
      {(deal.econtractInvitation || handSignedFlow === false) && !deal.handSignatureRequired && <Button type="primary" disabled={busy} onClick={() => Modal.confirm({ title: 'Đồng ý với bản đề xuất ' + deal.proposal!.revision + '?', content: deal.econtractInvitation ? 'Bạn đồng ý phí, công việc, hạn bàn giao và điều khoản của bản đang xem để mở bước ký hợp đồng điện tử.' : 'Bạn đồng ý phí, công việc, hạn bàn giao và điều khoản của bản đang xem.', okText: 'Đồng ý đề xuất', cancelText: 'Kiểm tra lại', onOk: () => perform('accept') })}>Đồng ý đề xuất</Button>}
    </>}</div>}
  </div>;
}
