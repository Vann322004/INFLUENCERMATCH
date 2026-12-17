import { useBookingFilters } from '../../collaboration/BookingFilters';
import HandSignedContract from '../../crm/HandSignedContract';
import EContractPanel from '../../collaboration/EContractPanel';
import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, App, Button, Card, Drawer, Empty, Form, Modal, Skeleton, Space, Tabs, Tag } from 'antd';
import { CarryOutOutlined, MailOutlined, ReloadOutlined } from '@ant-design/icons';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { dealService } from '../../../services/api/dealService';
import { budgetExpirationMessage, type Deal } from '../../../services/api/dealService';
import { getAuthSessionId, getStoredUser, subscribeAuthSession } from '../../../services/authSession';
import { getErrorMessage } from '../../../services/apiClient';
import { useAsyncResource } from '../../../hooks/useAsyncResource';
import { useRealtimePageSync } from '../../../hooks/useRealtimePageSync';
import { CreatorCollaborations } from '../../collaboration/CollaborationPage';
import ProposalFields from '../../crm/ProposalFields';
import { localDate, proposalPayload } from '../../crm/proposalForm';
import type { ProposalForm } from '../../crm/proposalForm';
import { writeKey } from '../../crm/cooperationWriteKey';
import { dealLabel } from '../../crm/cooperationDisplay';
import '../../crm/CampaignOutreachPage.css';
import './CreatorPortalPage.css';

const STATUS_TAG_COLORS: Record<string, string> = {
  CONTACTED: 'blue',
  NEGOTIATING: 'purple',
  ACCEPTED: 'success',
  CONVERTED: 'success',
  DECLINED: 'error',
  CANCELLED: 'default',
  EXPIRED: 'default',
};

export default function CreatorCooperationPage() {
  const [params, setParams] = useSearchParams();
  const active = params.get('view') === 'work' ? 'work' : 'offers';
  return (
    <div className="creator-studio-stack">
      <header className="creator-page-header-row">
        <div>
          <h2 className="creator-page-title">Quản lý Hợp tác &amp; Booking</h2>
          <p className="creator-page-subtitle">
            Xem lời mời từ Thương hiệu, trao đổi điều khoản và theo dõi tiến độ bàn giao sản phẩm
          </p>
        </div>
      </header>

      <Tabs
        activeKey={active}
        onChange={view => setParams(previous => { const next = new URLSearchParams(previous); next.set('view', view); return next; }, { replace: true })}
        items={[
          {
            key: 'offers',
            label: <span><MailOutlined style={{ marginRight: 6 }} />Lời mời hợp tác</span>,
            children: <CreatorOffers />,
          },
          {
            key: 'work',
            label: <span><CarryOutOutlined style={{ marginRight: 6 }} />Quản lý bàn giao</span>,
            children: <CreatorCollaborations />,
          },
        ]}
      />
    </div>
  );
}

function CreatorOffers() {
  const navigate = useNavigate();
  const session = useSyncExternalStore(subscribeAuthSession, getAuthSessionId);
  const location = useLocation();
  const canRespond = (getStoredUser()?.permissions ?? []).includes('RESPOND_OWN_COOPERATION');
  const query = useCallback(() => { if (getAuthSessionId() !== session) throw new Error('Phiên đã thay đổi.'); return dealService.portalList(); }, [session]);
  const resource = useAsyncResource(query, canRespond, 'Chưa tải được danh sách lời mời hợp tác. Hãy thử lại.');
  useRealtimePageSync(() => { void resource.silentReload(); }, canRespond);
  const [contract, setContract] = useState<{ id: string; readOnly?: boolean }>();
  const [selected, setSelected] = useState<string | null>(null);
  const [dismissedLocation, setDismissedLocation] = useState('');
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
  const list = useBookingFilters('offers', resource.data ?? [], deal => ({
    text: [deal.brandName, deal.campaignName, ...deal.channels.map(c => c.username)].join(' '),
    platforms: deal.channels.map(c => c.platform),
    fee: deal.agreedFee ?? deal.proposal?.fee, date: deal.proposal?.createdAt,
    status: deal.invitationExpirationReason ? 'EXPIRED' : ['CONTACTED', 'NEGOTIATING'].includes(deal.status) ? 'discussion' : deal.status,
    quick: !deal.invitationExpirationReason && (deal.status === 'ACCEPTED' || (deal.proposal && deal.acceptedRevision === deal.proposal.revision)) ? 'accepted' : undefined,
    contract: deal.contractStatus === 'WAITING_CREATOR' ? 'waiting' : deal.contractStatus === 'WAITING_BRAND' ? 'none' :
      deal.contractStatus ?? (deal.hasFinalContract ? 'SIGNED' : 'none'),
  }));
  if (!canRespond) return <Alert type="warning" showIcon title="Bạn chưa có quyền phản hồi lời mời hợp tác." />;

  const deals = resource.data ?? [];
  const negotiatingCount = deals.filter(d => !d.invitationExpirationReason && ['CONTACTED', 'NEGOTIATING'].includes(d.status)).length;
  const acceptedCount = deals.filter(d => !d.invitationExpirationReason
    && (d.status === 'ACCEPTED' || (d.proposal != null && d.acceptedRevision === d.proposal.revision))).length;

  return (
    <div className="creator-studio-stack">
      <div className="creator-admin-rate-stats" style={{ marginBottom: 0 }}>
        <section {...list.quick('')}>
          <span>Tổng lời mời</span>
          <strong>{deals.length} đề xuất</strong>
          <small>Gửi tới các kênh bạn đang quản lý</small>
        </section>
        <section {...list.quick('discussion')}>
          <span>Đang trao đổi</span>
          <strong>{negotiatingCount} lời mời</strong>
          <small>Cần xem xét hoặc phản hồi đề xuất</small>
        </section>
        <section {...list.quick('accepted')}>
          <span>Đã đồng ý</span>
          <strong>{acceptedCount} hợp tác</strong>
          <small>Sẵn sàng hoặc đang chờ Brand xác nhận</small>
        </section>
      </div>

      <Card
        className="creator-admin-rate-table"
        styles={{ header: { background: 'var(--im-surface)', borderBottom: '1px solid var(--im-border)' } }}
        title="Danh sách lời mời hợp tác"
        extra={
          <Button size="small" icon={<ReloadOutlined />} onClick={() => void resource.reload()}>
            Cập nhật
          </Button>
        }
      >
        {list.toolbar}
        {resource.status === 'loading' ? (
          <Skeleton active />
        ) : resource.status === 'error' ? (
          <Alert type="error" showIcon title={resource.error} action={<Button onClick={() => void resource.reload()}>Thử lại</Button>} />
        ) : !list.rows.length ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={deals.length ? "Không có lời mời phù hợp với bộ lọc." : "Chưa có lời mời thuộc các kênh bạn quản lý."} />
        ) : (
          <Space orientation="vertical" size={12} style={{ width: '100%' }}>
            {list.rows.map(deal => {
              const signed = deal.contractStatus === 'SIGNED';
              const ready = !!deal.collaborationId && !!deal.hasFinalContract && (signed || !deal.contractStatus)
                && !['CANCELLED', 'TERMINATED'].includes(deal.collaborationStatus ?? '') && deal.status !== 'CANCELLED';
              const completed = deal.collaborationStatus === 'COMPLETED';
              const stage = ready ? 4 : deal.contractStatus === 'WAITING_CREATOR' || signed ? 3 : deal.collaborationId ? 2 : 1;
              const budgetExpired = deal.invitationExpirationReason === 'BUDGET_EXCEEDED';
              const acceptedThisRevision = !budgetExpired && deal.acceptedRevision === deal.proposal?.revision && !!deal.proposal;
              const headline = deal.brandName
                ? `${deal.brandName}${deal.campaignName ? ` · ${deal.campaignName}` : ''}`
                : deal.channels.map(c => `${c.platform} · @${c.username.replace(/^@+/, '')}`).join(' / ');
              return (
                <div
                  key={deal.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 14,
                    padding: '14px 16px',
                    borderRadius: 10,
                    border: '1px solid var(--im-border)',
                    background: 'var(--im-surface)',
                  }}
                >
                  <div style={{ minWidth: 'min(220px, 100%)', flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ color: 'var(--im-text)', fontSize: 14.5 }}>{headline}</strong>
                      <Tag color={budgetExpired ? 'orange' : STATUS_TAG_COLORS[deal.status] ?? 'default'} style={{ margin: 0, fontWeight: 600 }}>
                        {budgetExpired ? 'Hết hạn do ngân sách' : deal.contractStatus === 'WAITING_BRAND' && deal.status === 'CONFIRMED' ? 'Chưa có hợp đồng' :
                          deal.contractStatus === 'WAITING_CREATOR' ? 'Chưa ký hợp đồng' :
                          deal.contractStatus === 'DECLINED' ? 'Hợp đồng bị từ chối' : dealLabel(deal.status)}
                      </Tag>
                      {acceptedThisRevision && (
                        <Tag color="success" style={{ margin: 0 }}>Bạn đã đồng ý bản này</Tag>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                      {deal.channels.map(channel => (
                        <Tag key={channel.creatorId} color="geekblue" style={{ margin: 0 }}>
                          {channel.platform} · @{channel.username.replace(/^@+/, '')}
                        </Tag>
                      ))}
                      {deal.proposal ? (
                        <span style={{ fontSize: 13, color: 'var(--im-text-2)' }}>
                          Ngân sách: <strong style={{ color: '#7C3AED' }}>{deal.proposal.fee.toLocaleString('vi-VN')} ₫</strong>
                          {' · '}Bản đề xuất {deal.proposal.revision}
                        </span>
                      ) : (
                        <span style={{ fontSize: 13, color: '#64748b' }}>Chưa có đề xuất</span>
                      )}
                    </div>
                    <div className="booking-progress">
                      {['Lời mời', 'Thỏa thuận', 'Hợp đồng', 'Bàn giao'].map((step, index) =>
                        <span key={step} className={index < stage ? 'reached' : ''}>{step}</span>)}
                    </div>
                  </div>
                  <Space wrap>
                    {ready && <Button type="primary" onClick={() => list.open(deal.collaborationId!)}>
                      {completed ? 'Chi tiết hợp tác' : 'Quản lý bàn giao →'}
                    </Button>}
                    {signed && !ready && deal.hasFinalContract === false && <Tag>Đang hoàn tất hợp đồng</Tag>}
                    <Button type={ready ? 'default' : 'primary'} onClick={() => {
                      if (deal.collaborationId && (signed || deal.contractStatus === 'WAITING_CREATOR'))
                        openContract(deal.collaborationId, signed);
                      else setSelected(deal.id);
                    }}>
                      {signed ? 'Xem hợp đồng' : deal.contractStatus === 'WAITING_CREATOR'
                        ? 'Ký hợp đồng' : deal.status === 'CONFIRMED' ? 'Xem thỏa thuận' : 'Xem lời mời'}
                    </Button>
                  </Space>
                </div>
              );
            })}
          </Space>
        )}
        {list.pagination}
      </Card>

      {contract ? <EContractPanel key={contract.id} id={contract.id} brand={false} readOnly={contract.readOnly}
        onClose={() => { setContract(undefined); void resource.reload(); }} onChange={() => void resource.reload()}
        onProfile={() => navigate('/creator/profile')}
        onDelivery={() => list.open(contract.id)} />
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
  useRealtimePageSync(() => { void resource.silentReload(); });
  if (resource.status === 'loading') return <Skeleton active />;
  const deal = resource.data;
  if (resource.status === 'error' || !deal)
    return <Alert type="error" title={resource.error} action={<Button onClick={() => void resource.reload()}>Thử lại</Button>} />;
  const signed = deal.contractStatus === 'SIGNED';
  const collaborationId = deal.collaborationId;
  return <>
    {collaborationId && (signed || deal.contractStatus === 'WAITING_CREATOR') &&
      <Button type="primary" onClick={() => onOpenContract(collaborationId, signed)}>
        {signed ? 'Xem hợp đồng' : 'Ký hợp đồng'}
      </Button>}
    <CreatorResponse onResolved={onResolved} key={deal.revision + ':' + deal.acceptedRevision} deal={deal}
      onSaved={() => { onSaved(); void resource.reload(); }} />
  </>;
}
function CreatorResponse({ deal, onSaved, onResolved }: { deal: Deal; onResolved: () => void; onSaved: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<ProposalForm>();
  const [counter, setCounter] = useState(false);
  const [handSignedFlow, setHandSignedFlow] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const session = getAuthSessionId();
  const lock = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const budgetExpired = deal.invitationExpirationReason === 'BUDGET_EXCEEDED';
  const mutable = !budgetExpired && ['CONTACTED', 'NEGOTIATING'].includes(deal.status) && deal.proposal?.kind === 'OFFER' && !['COMPLETED','ARCHIVED','CLOSED'].includes(deal.campaignStatus ?? '');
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
  if (!deal.proposal) return <Empty description="Thương hiệu chưa phát hành đề xuất" />;
  return <div className="contact-proposal">
    {!budgetExpired && !deal.econtractInvitation && !deal.collaborationId && !counter && deal.proposal.kind === 'OFFER' && <HandSignedContract deal={deal} brand={false} disabled={!mutable || busy}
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
      <Tag color="purple" style={{ margin: 0, fontWeight: 600 }}>Bản đề xuất {deal.proposal.revision}</Tag>
    </div>
    {budgetExpired && <Alert type="warning" showIcon title={budgetExpirationMessage} description="Hãy liên hệ nhãn hàng nếu bạn vẫn muốn hợp tác." />}
    {deal.status === 'CONFIRMED' ? <Alert type="success" showIcon title="Hợp tác đã được xác nhận." />
      : accepted && <Alert type="success" showIcon title="Bạn đã đồng ý. Hợp tác chỉ được tạo sau khi thương hiệu xác nhận." />}
    {mutable && counter && !accepted && <Alert type="info" showIcon title="Chế độ đề xuất thay đổi" description="Chỉnh sửa ngân sách, KPI, điều khoản hoặc ấn phẩm bên dưới rồi bấm Gửi đề xuất thay đổi." />}
    {deal.proposal.kind === 'COUNTEROFFER' && <Alert type="info" showIcon title="Đang chờ thương hiệu phản hồi đề xuất thay đổi của bạn." description={<>Phí bạn đã đề xuất <strong>{deal.proposal.fee.toLocaleString('vi-VN')} ₫</strong></>} />}
    {error && <div ref={errorRef}><Alert type="error" showIcon title={error} action={<Button onClick={onSaved}>Tải lại</Button>} /></div>}
    <ProposalFields form={form} deal={deal} initialValues={{ fee: deal.proposal.fee, terms: deal.proposal.terms, kpiType: deal.proposal.kpiType ?? undefined, kpiTarget: deal.proposal.kpiTarget ?? null, units: deal.proposal.deliverables.map(unit => ({ ...unit, dueAt: localDate(unit.dueAt), checklist: unit.acceptanceChecklist.join('\n') })) }} mutable={counter && !!mutable && !accepted} busy={busy} onDirty={() => {}} onFinish={values => void perform('counteroffers', values)} />
    {mutable && !accepted && <div className="contact-proposal-footer">{counter ? <><Button disabled={busy} onClick={() => { form.resetFields(); setCounter(false); }}>Quay lại</Button><Button type="primary" loading={busy} onClick={() => form.submit()}>Gửi đề xuất thay đổi</Button></> : <>
      <Button disabled={busy} onClick={() => Modal.confirm({ title: 'Từ chối lời mời này?', okText: 'Từ chối', cancelText: 'Để sau', onOk: () => perform('decline') })}>Từ chối</Button><Button disabled={busy} onClick={() => setCounter(true)}>Đề xuất thay đổi</Button>
      {(deal.econtractInvitation || handSignedFlow === false) && !deal.handSignatureRequired && <Button type="primary" disabled={busy} onClick={() => Modal.confirm({ title: 'Đồng ý với bản đề xuất ' + deal.proposal!.revision + '?', content: 'Bạn đồng ý phí, công việc, hạn bàn giao và điều khoản của bản đang xem.', okText: 'Đồng ý', cancelText: 'Kiểm tra lại', onOk: () => perform('accept') })}>{deal.econtractInvitation ? 'Xác nhận hợp tác' : 'Đồng ý đề xuất'}</Button>}
    </>}</div>}
  </div>;
}
