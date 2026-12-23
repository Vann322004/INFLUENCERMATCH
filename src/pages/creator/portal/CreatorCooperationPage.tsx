import { label as kpiLabel, targets } from '../../crm/kpis';
import { CreatorMatch } from './CreatorMatch';
import { useCopilotContext } from '../../../features/copilot';
import { wf, workflowLocale, workflowMoney } from '../../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import NegotiationSummary from '../../crm/NegotiationSummary';
import HandSignedContract from '../../crm/HandSignedContract';
import EContractPanel from '../../collaboration/EContractPanel';
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, App, Button, Drawer, Empty, Form, Input, Modal, Pagination, Skeleton, Tag } from 'antd';
import { BookingActions, BookingIdentity, BookingRow, BookingStatus, BookingTable } from '../../collaboration/BookingUi';
import { CarryOutOutlined, CheckCircleOutlined, MailOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { dealService } from '../../../services/api/dealService';
import { type Deal } from '../../../services/api/dealService';
import { getAuthSessionId, getStoredUser, subscribeAuthSession } from '../../../services/authSession';
import { getErrorMessage } from '../../../i18n/workflowErrors';
import { useWorkflowResource } from '../../../hooks/useWorkflowResource';
import { useRealtimePageSync } from '../../../hooks/useRealtimePageSync';
import { createCreatorQuery } from '../../../services/creatorCache';
import { CreatorCollaborations } from '../../collaboration/CollaborationPage';
import ProposalFields from '../../crm/ProposalFields';
import ProposalComparison from '../../crm/ProposalComparison';
import ProposalHistory from '../../crm/ProposalHistory';
import { ProposalGuard, useProposalClose, proposalEditState, useUnsavedProposal } from '../../crm/proposalEditing';
import { localDate, proposalPayload } from '../../crm/proposalForm';
import type { ProposalForm } from '../../crm/proposalForm';
import { writeKey } from '../../crm/cooperationWriteKey';
import { dealLabel } from '../../crm/cooperationDisplay';
import ContractPolicyNotice from '../../crm/ContractPolicyNotice';
import '../../crm/CampaignOutreachPage.css';
import './CreatorPortalPage.css';

function earliest(deal: Deal) {
  return deal.proposal?.deliverables.map(item => item.dueAt).filter(date => date && Number.isFinite(Date.parse(date)))
    .sort((left, right) => Date.parse(left) - Date.parse(right))[0];
}
function quantity(deal: Deal) {
  return deal.proposal?.deliverables.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
}

export default function CreatorCooperationPage() {
  useTranslation('outreach');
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
          <h2 className="creator-page-title">{wf('collaborationsBookings')}</h2>
          <p className="creator-page-subtitle">
            {wf('reviewInvitationsNegotiateTermsAndTrackDelivery')}
          </p>
        </div>
        <div className="cp-bookings-view-pills" role="tablist" aria-label={wf('bookingView')}>
          <button
            type="button"
            role="tab"
            aria-selected={active === 'offers'}
            className={`cp-view-pill${active === 'offers' ? ' is-active' : ''}`}
            onClick={() => switchView('offers')}
          >
            <MailOutlined /> {wf('invitationsCollaborations')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={active === 'work'}
            className={`cp-view-pill${active === 'work' ? ' is-active' : ''}`}
            onClick={() => switchView('work')}
          >
            <CarryOutOutlined /> {wf('deliveryCalendar')}
          </button>
        </div>
      </header>

      {active === 'offers' ? <CreatorOffers /> : <CreatorCollaborations />}
    </div>
  );
}

function CreatorOffers() {
  const match = useCopilotContext();
  useTranslation('outreach');
  const proposalClose = useProposalClose();
  const navigate = useNavigate();
  const session = useSyncExternalStore(subscribeAuthSession, getAuthSessionId);
  const location = useLocation();
  const canRespond = (getStoredUser()?.permissions ?? []).includes('RESPOND_OWN_COOPERATION');
  const query = useMemo(
    () => createCreatorQuery(
      'portal-deals',
      () => {
        if (getAuthSessionId() !== session) throw new Error(wf('sessionChanged'));
        return dealService.portalList();
      },
      { ttl: 120_000, tags: ['creator-deals'] },
    ),
    [session],
  );
  const resource = useWorkflowResource(query, canRespond, wf('unableToLoadInvitationsRetry'));
  useRealtimePageSync(() => { void resource.silentReload(); }, canRespond, { syncOnFocus: true, pollIntervalMs: 30_000 });
  const [contract, setContract] = useState<{ id: string; readOnly?: boolean }>();
  const [selected, setSelected] = useState<string | null>(null);
  const [dismissedLocation, setDismissedLocation] = useState('');
  const [params, setParams] = useSearchParams();
  const filterTab = params.get('offers_filter') ?? 'open';
  const search = params.get('offers_query') ?? '';
  const page = Math.max(1, Number.parseInt(params.get('offers_page') ?? '', 10) || 1);
  const size = Number(params.get('offers_size'));
  const pageSize = [10, 20].includes(size) ? size : 5;
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    next.delete('offers_page');
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set('offers_' + key, value);
      else next.delete('offers_' + key);
    }
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const [historyId, setHistoryId] = useState<string>();
  const historyQuery = useCallback(() => dealService.portalHistory(historyId!), [historyId]);
  const history = useWorkflowResource(historyQuery, !!historyId);
  const delivery = (collaborationId: string) => navigate('/creator/bookings/detail', {
    state: { collaborationId, bookingSearch: location.search, bookingTab: 'offers' },
  });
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

  const deals = useMemo(() => resource.data ?? [], [resource.data]);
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
  const actionable = pendingDeals.filter(deal => !deal.proposalDraft &&
    (deal.proposal ? deal.proposal.kind !== 'COUNTEROFFER' : deal.connectRequest?.status === 'SENT'))
    .sort((a, b) => (Date.parse(earliest(a) ?? '') || Infinity) - (Date.parse(earliest(b) ?? '') || Infinity));
  const spotlightDeal = actionable[0];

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
  }, [filteredDeals, page, pageSize]);

  if (!canRespond) return <Alert type="warning" showIcon title={wf('youCannotRespondToInvitations')} />;

  const formatShortDate = (iso?: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return '—';
    return d.toLocaleDateString(workflowLocale(), { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' });
  };

  const openDealAction = (deal: (typeof deals)[number]) => {
    if (deal.collaborationId && ['WAITING_CREATOR', 'SIGNED'].includes(deal.contractStatus ?? '')) {
      openContract(deal.collaborationId, deal.contractStatus === 'SIGNED');
    } else {
      setSelected(deal.id);
    }
  };

  const tabs = [
    { key: 'open', label: wf('bkOpen'), count: openDeals.length },
    { key: 'pending', label: wf('bkPending'), count: pendingDeals.length },
    { key: 'confirmed', label: wf('bkConfirmed'), count: confirmedDeals.length },
    { key: 'archived', label: wf('bkArchived'), count: archivedDeals.length },
  ];
  const activePct = totalOpenValue > 0 ? Math.round(activeValue / totalOpenValue * 100) : 0;
  const pendingPct = totalOpenValue > 0 ? 100 - activePct : 0;

  return (
    <div className="bk-stack">
      {canRespond && <CreatorMatch type={contract ? 'COLLABORATION' : id ? 'CREATOR_DEAL' : 'CREATOR_OFFERS'}
        id={contract?.id ?? id ?? undefined}
        title={deals.find(row => contract ? row.collaborationId === contract.id : row.id === id)?.campaignName ?? undefined} />}
      <div className="cp-bookings-hero-grid">
        <section className="cp-bookings-value-card">
          <div className="cp-bookings-value-label">{wf('totalOPENVALUE')}</div>
          <div className="cp-bookings-value-row">
            <strong>{workflowMoney(totalOpenValue)}</strong>
            <span className="cp-bookings-count-pill">· {openDeals.length} {wf('openInvitations')}</span>
          </div>
          <p className="cp-bookings-value-sub">
            {pendingDeals.length > 0
              ? wf('includesFromNewInvitationsAwaitingYourResponse', { v0: pendingValue.toLocaleString(workflowLocale()), v1: pendingDeals.length })
              : wf('allOpenInvitationsAnswered')}
          </p>
          <div className="cp-bookings-progress-bar" aria-hidden="true">
            <span className="is-confirmed" style={{ width: `${activePct}%` }} />
            <span className="is-pending" style={{ width: `${pendingPct}%` }} />
          </div>
          <div className="cp-bookings-breakdown">
            <div>
              <span><i className="cp-dot is-confirmed" /> {wf('acceptedLabel733')}{confirmedDeals.length})</span>
              <strong>{workflowMoney(activeValue)}</strong>
            </div>
            <div>
              <span><i className="cp-dot is-pending" /> {wf('pendingLabel734')}{pendingDeals.length})</span>
              <strong>{workflowMoney(pendingValue)}</strong>
            </div>
            <div>
              <span><i className="cp-dot is-archived" /> {wf('archived')}{archivedDeals.length})</span>
              <strong>{archivedDeals.length} {wf('proposals')}</strong>
            </div>
          </div>
        </section>

        <section className="cp-bookings-spotlight-card">
          {spotlightDeal ? (
            <>
              <div className="cp-spotlight-head">
                <span className="cp-spotlight-badge">{wf('newInvitationAwaitingResponse')}</span>
                <span className="cp-spotlight-meta">
                  {spotlightDeal.brandName ?? wf('brand')} {spotlightDeal.proposal && <>{wf('versionLabel738')} {spotlightDeal.proposal.displayVersion ?? spotlightDeal.proposal.revision}</>}
                </span>
                <span className="cp-spotlight-due">
                  {wf('due')} {formatShortDate(earliest(spotlightDeal))}
                </span>
              </div>
              <div className="cp-spotlight-body">
                <div>
                  <h3>{spotlightDeal.campaignName ?? wf('campaignLabel740')}</h3>
                  <p>
                    {spotlightDeal.proposal
                      ? wf('deliverablesLabel741', { v0: quantity(spotlightDeal), v1: spotlightDeal.channels.map(c => c.platform).join(', ') })
                      : wf('noDeliverableDetails')}
                  </p>
                </div>
                <strong className="cp-spotlight-fee">
                  {spotlightDeal.proposal ? workflowMoney(spotlightDeal.proposal.fee) : '—'}
                </strong>
              </div>
              <div className="cp-spotlight-actions">
                <Button type="primary" icon={<CheckCircleOutlined />} onClick={() => setSelected(spotlightDeal.id)}>
                  {wf('viewRespond')}
                </Button>
                <Button onClick={() => openDealAction(spotlightDeal)}>{wf('viewDetails')}</Button>
                <span className="cp-spotlight-hint">{wf('replyEarlyToSecurePostingDates')}</span>
              </div>
            </>
          ) : (
            <div className="cp-spotlight-empty">
              <span className="cp-spotlight-badge">{wf('responseStatus')}</span>
              <h3>{wf('allInvitationsAnswered')}</h3>
              <p>{wf('checkDeliveryProgressOrReviewConfirmedContracts')}</p>
              <Button size="small" icon={<ReloadOutlined />} onClick={() => void resource.reload()}>
                {wf('refreshList')}
              </Button>
            </div>
          )}
        </section>
      </div>

      <section className="bk-panel">
        <header><h3>{wf('bkList')}</h3>
          <Button icon={<ReloadOutlined />} onClick={() => void resource.reload()}>{wf('refreshLabel754')}</Button>
        </header>
        <div className="bk-tools">
          <div className="bk-tabs">{tabs.map(tab => <button type="button" key={tab.key}
            aria-pressed={filterTab === tab.key} onClick={() => update({ filter: tab.key })}>
            {tab.label}<span>{tab.count}</span>
          </button>)}</div>
          <Input allowClear prefix={<SearchOutlined />} aria-label={wf('bkSearch')} placeholder={wf('bkSearchHint')}
            value={search} onChange={e => update({ query: e.target.value })} />
        </div>
        {resource.status === 'loading' ? (
          <div style={{ padding: 20 }}><Skeleton active /></div>
        ) : resource.status === 'error' ? (
          <div style={{ padding: 20 }}>
            <Alert type="error" showIcon title={resource.error} action={<Button onClick={() => void resource.reload()}>{wf('retry')}</Button>} />
          </div>
        ) : !filteredDeals.length ? (
          <div style={{ padding: 28 }}>
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={wf('noMatchingInvitations')} />
          </div>
        ) : (
          <BookingTable>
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
              const needsSignature = !readOnlyOffer && !!deal.collaborationId && deal.contractStatus === 'WAITING_CREATOR';
              const needsResponse = !readOnlyOffer && !isConfirmed && (!isConnectOnly || connectStatus === 'SENT');
              const label = needsSignature ? wf('signContract')
                : needsResponse ? (isConnectOnly ? wf('respondToRequest') : wf('respondNow'))
                  : wf('collaborationDetails');
              const statusText = deal.invitationExpirationReason === 'TIMEOUT' ? wf('responseExpired') : budgetExpired ? wf('expiredDueToBudgetLabel758')
                : deal.contractStatus === 'WAITING_BRAND' && isConfirmed ? wf('noContract')
                  : deal.contractStatus === 'WAITING_CREATOR' ? wf('unsigned')
                    : deal.contractStatus === 'DECLINED' ? wf('contractDeclined')
                      : isConnectOnly && connectStatus === 'SENT' ? wf('connectionRequestLabel761')
                        : isConnectOnly && connectStatus === 'INTERESTED' ? wf('interestedAwaitingProposal')
                          : isConnectOnly && connectStatus === 'EXPIRED' ? wf('connectionExpiredLabel763')
                            : isConnectOnly && connectStatus === 'WITHDRAWN' ? wf('requestWithdrawn')
                              : dealLabel(deal.status);
              const totalQty = quantity(deal);
              const brandLabel = deal.brandName ?? wf('brand');
              const waiting = !isConfirmed && !acceptedThisRevision && deal.proposal?.kind === 'COUNTEROFFER'
                && !deal.invitationExpirationReason && deal.status === 'NEGOTIATING';
              const closed = archivedDeals.includes(deal);
              const more = [];
              if (needsSignature)
                more.push({ label: wf('bkAgreement'), onClick: () => setSelected(deal.id) });
              else if (isConnectOnly && connectStatus === 'SENT')
                more.push({ label: wf('viewDetails'), onClick: () => setSelected(deal.id) });
              if (deal.proposal) more.push({ label: wf('bkHistory'), onClick: () => setHistoryId(deal.id) });
              const tone = closed ? 'gray' : deal.contractStatus === 'DECLINED' ? 'red'
                : deal.contractStatus === 'WAITING_CREATOR' ? 'orange' : isConfirmed || acceptedThisRevision ? 'green'
                : waiting ? 'blue' : 'purple';
              return <BookingRow key={deal.id}
                identity={<BookingIdentity title={deal.campaignName || deal.channels.map(c => '@' + c.username).join(', ')}
                  brand={brandLabel} image={deal.campaignImageUrl} platform={deal.channels[0]?.platform}
                  meta={deal.proposal ? ' ' + wf('versionLabel738') + ' ' + (deal.proposal.displayVersion ?? deal.proposal.revision) : ''} />}
                second={<BookingStatus tone={tone}>{waiting ? wf('bkWatch')
                  : !closed && acceptedThisRevision && !isConfirmed ? wf('acceptedLabel494') : statusText}</BookingStatus>}
                third={<div className="bk-due"><span>{formatShortDate(earliest(deal))}</span>
                  {totalQty > 0 && <small>{wf('deliverablesLabel765', { v0: totalQty })}</small>}</div>}
                fee={deal.proposal ? workflowMoney(deal.proposal.fee) : '—'}
                actions={<BookingActions label={label} more={more}
                  onViewContract={isConfirmed && deal.collaborationId && deal.contractStatus === 'SIGNED' ? () => openDealAction(deal) : undefined}
                  primary={needsSignature || needsResponse}
                  onClick={() => {
                    if (canDeliver && deal.collaborationId) delivery(deal.collaborationId);
                    else if (needsSignature) openDealAction(deal);
                    else setSelected(deal.id);
                  }} />}
              />;
            })}
          </BookingTable>
        )}
        <footer>
          <span>{wf('showing')} {pagedDeals.length}/{filteredDeals.length} {wf('items')}</span>
          <Pagination size="small" responsive locale={{ items_per_page: wf('bkPerPage') }}
            current={Math.min(page, Math.ceil(filteredDeals.length / pageSize) || 1)}
            pageSize={pageSize} total={filteredDeals.length} pageSizeOptions={[5, 10, 20]} showSizeChanger
            onChange={(n, s) => update({ size: String(s), page: String(s === pageSize ? n : 1) })} />
        </footer>
      </section>
      <Modal title={wf('bkHistory')} open={!!historyId} onCancel={() => setHistoryId(undefined)} footer={null} destroyOnHidden>
        {history.status === 'error' ? <Alert type="error" title={history.error} /> :
          history.status === 'success' && history.data ? <ProposalHistory history={history.data} /> : <Skeleton active />}
      </Modal>

      {contract ? <EContractPanel key={contract.id} id={contract.id} brand={false} readOnly={contract.readOnly}
        onClose={() => setContract(undefined)} onChange={() => void resource.silentReload()}
        onProfile={() => navigate('/creator/profile')}
        onDelivery={() => delivery(contract.id)} />
        : <Drawer focusable={{ trap: !match?.open }} keyboard={!match?.open} title={wf('invitationDetailsLabel770')} open={!!id} onClose={() => proposalClose.close(closeInvitation)} destroyOnHidden size="min(700px, 100vw)" rootClassName="contact-proposal-drawer">
          <ProposalGuard.Provider value={proposalClose.pending}>{id && <CreatorOffer key={session + id} id={id} onResolved={() => {
            closeInvitation();
            void resource.reload();
          }} onSaved={() => void resource.reload()} onOpenContract={openContract} />}</ProposalGuard.Provider>
        </Drawer>}
    </div>
  );
}
function CreatorOffer({ id, onResolved, onSaved, onOpenContract }: {
  id: string; onResolved: () => void; onSaved: () => void; onOpenContract: (id: string, readOnly: boolean) => void;
}) {
  useTranslation('outreach');
  const query = useCallback(() => dealService.portalDetail(id), [id]);
  const resource = useWorkflowResource(query, true, wf('unableToLoadProposalReopenInvitation'));
  const [editing, setEditing] = useState<Deal>();
  useRealtimePageSync(() => { void resource.silentReload(); }, true, { syncOnFocus: true, pollIntervalMs: 30000 });
  if (resource.status === 'loading') return <Skeleton active />;
  const deal = editing ?? resource.data;
  const newer = editing && resource.data && (resource.data.revision > editing.revision ||
    resource.data.proposal?.revision !== editing.proposal?.revision ||
    resource.data.invitationExpirationReason !== editing.invitationExpirationReason) ? resource.data : undefined;
  if (!deal || (!editing && resource.status === 'error'))
    return <Alert type="error" title={resource.error} action={<Button onClick={() => void resource.reload()}>{wf('retry')}</Button>} />;
  const signed = deal.contractStatus === 'SIGNED';
  const collaborationId = deal.collaborationId;
  return <>
    {collaborationId && (signed || deal.contractStatus === 'WAITING_CREATOR') &&
      <Button type="primary" onClick={() => onOpenContract(collaborationId, signed)}>
        {signed ? wf('viewContract') : wf('signContract')}
      </Button>}
    {newer && <Alert type="warning" title={wf('proposalUpdatedYourEditsArePreserved')} description={<><NegotiationSummary deal={newer} />{newer.proposal && <ProposalComparison current={newer.proposal} previous={deal.proposal} />}</>} action={<Button onClick={() => setEditing(undefined)}>{wf('discardEditsAndReloadLabel773')}</Button>} />}
    <CreatorResponse stale={!!newer} onEditing={active => setEditing(active ? deal : undefined)} onResolved={onResolved} key={[deal.id, deal.revision, deal.proposal?.revision, deal.acceptedRevision].join(':')} deal={deal}
      onSaved={() => { setEditing(undefined); onSaved(); void resource.reload(); }} />
  </>;
}
function CreatorResponse({ deal, onSaved, onResolved, onEditing, stale }: { stale: boolean; onEditing: (active: boolean) => void; deal: Deal; onResolved: () => void; onSaved: () => void }) {
  useTranslation('outreach');
  const { message } = App.useApp();
  const [form] = Form.useForm<ProposalForm>();
  const [acceptRevision, setAcceptRevision] = useState<number>();
  const en = workflowLocale().startsWith('en');
  const [counter, setCounterState] = useState(false);
  const setCounter = (active: boolean) => { setCounterState(active); onEditing(active); };
  const values = Form.useWatch([], form) as ProposalForm | undefined;
  const changes = proposalEditState(deal, values);
  useUnsavedProposal(counter && changes.changed);
  const [handSignedFlow, setHandSignedFlow] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const session = getAuthSessionId();
  const lock = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const historyQuery = useCallback(() => dealService.portalHistory(deal.id), [deal.id]);
  const history = useWorkflowResource(historyQuery);
  const budgetExpired = deal.invitationExpirationReason === 'BUDGET_EXCEEDED';
  const mutable = !deal.proposalDraft && !deal.invitationExpirationReason && ['CONTACTED', 'NEGOTIATING'].includes(deal.status) && deal.proposal?.kind === 'OFFER' && !['COMPLETED', 'ARCHIVED', 'CLOSED'].includes(deal.campaignStatus ?? '');
  const accepted = !budgetExpired && deal.proposal != null && deal.acceptedRevision === deal.proposal.revision;
  const perform = async (action: 'accept' | 'decline' | 'counteroffers', values?: ProposalForm) => {
    if (lock.current || !mutable || stale || (action === 'counteroffers' && (!counter || !changes.changed))) return;
    lock.current = true;
    setBusy(true); setError('');
    try {
      const body = action === 'counteroffers' && values ? proposalPayload(values, deal) : { expectedRevision: deal.revision };
      await dealService.portalRespond(deal.id, action, body, action === 'counteroffers' ? await writeKey(deal.id + ':counteroffers', body) : undefined);
      if (getAuthSessionId() !== session) return;
      message.success(action === 'accept' ? (deal.econtractInvitation ? wf('collaborationConfirmedBothPartiesCanAddContract') : wf('acceptedAwaitingBrandConfirmation')) : action === 'decline' ? wf('invitationDeclined') : wf('revisedProposalSentAwaitingBrandResponse'));
      if (action === 'counteroffers') onSaved();
      else onResolved();
    } catch (error) {
      if (getAuthSessionId() === session) {
        const msg = getErrorMessage(error, wf('responseUnconfirmedReloadBeforeRetrying'));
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
          ? wf('interestRecordedAwaitingFormalProposal')
          : wf('connectionDeclined'),
      );
      onSaved();
    } catch (err) {
      if (getAuthSessionId() === session) {
        const msg = getErrorMessage(err, wf('couldNotRespondToRequest'));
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
      return <Empty description={wf('noProposalYet')} />;
    }
    return (
      <div className="contact-proposal">
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10,
          padding: '12px 14px', borderRadius: 10, background: 'var(--im-surface)', border: '1px solid #E2E8F0',
        }}>
          <strong style={{ fontSize: 15, color: 'var(--im-text)' }}>
            {deal.brandName ?? wf('brand')}{deal.campaignName ? ' · ' + deal.campaignName : ''}
          </strong>
          <Tag color="blue" style={{ margin: 0, fontWeight: 600 }}>{wf('connectionRequestLabel761')}</Tag>
        </div>
        <Alert
          type="info"
          showIcon
          title={wf('initialConnectionRequest')}
          description={wf('expressingInterestDoesNotCommitYouReserve')}
        />
        <div style={{ padding: '12px 14px', borderRadius: 10, border: '1px solid #E2E8F0', background: '#FFFFFF' }}>
          <div style={{ fontSize: 12, color: '#64748B', marginBottom: 4 }}>
            {wf('proposedChannel')} {deal.channels.map(c => `${c.platform} · @${c.username.replace(/^@+/, '')}`).join(', ')}
            {cr.expiresAt ? wf('respondByLabel786', { v0: new Date(cr.expiresAt).toLocaleDateString(workflowLocale(), { day: '2-digit', month: workflowLocale() === 'en-US' ? 'short' : '2-digit', year: 'numeric' }) }) : ''}
          </div>
          <div style={{ fontSize: 13.5, color: '#0F172A', whiteSpace: 'pre-wrap' }}>
            {cr.message || wf('theBrandWantsToDiscussThisCampaign')}
          </div>
        </div>
        {error && <Alert type="error" showIcon title={error} action={<Button onClick={onSaved}>{wf('reload')}</Button>} />}
        {cr.status === 'INTERESTED' && (
          <Alert
            type="success"
            showIcon
            title={wf('interestRecorded')}
            description={wf('awaitingFormalBrandProposal')}
          />
        )}
        {cr.status === 'DECLINED' && <Alert type="warning" showIcon title={wf('youDeclinedThisRequest')} />}
        {cr.status === 'EXPIRED' && <Alert type="warning" showIcon title={wf('connectionRequestExpired')} />}
        {cr.status === 'WITHDRAWN' && <Alert type="warning" showIcon title={wf('requestWithdrawnByBrand')} />}
        {cr.status === 'SENT' && deal.status === 'CONTACTED' && (
          <>
            <Input.TextArea
              rows={2}
              maxLength={1000}
              showCount
              disabled={busy}
              value={connectNote}
              onChange={e => setConnectNote(e.target.value)}
              placeholder={wf('optionalNoteToBrandEGPlease')}
            />
            <div className="contact-proposal-footer">
              <Button
                danger
                disabled={busy}
                onClick={() => Modal.confirm({
                  title: wf('declineThisRequest'),
                  content: wf('theBrandWillBeNotifiedThatThis'),
                  okText: wf('notAFit'),
                  okButtonProps: { danger: true },
                  cancelText: wf('back'),
                  onOk: () => respondConnect('DECLINED'),
                })}
              >
                {wf('notAFit')}
              </Button>
              <Button type="primary" loading={busy} onClick={() => void respondConnect('INTERESTED')}>
                {wf('interestedSendMeAProposal')}
              </Button>
            </div>
          </>
        )}
      </div>
    );
  }
  const proposal = deal.proposal;
  return <div className="contact-proposal">
    <Modal centered width={490} open={acceptRevision === proposal.revision && !!mutable && !accepted && !counter}
      title={<span><CheckCircleOutlined style={{color:'#10b981',marginRight:10}} />{wf('acceptProposalVersion')}{proposal.displayVersion ?? proposal.revision}?</span>}
      okText={wf('acceptProposalLabel583')} cancelText={wf('review')}
      okButtonProps={{disabled:stale || busy,style:{background:'#6d28d9',color:'white'}}}
      onCancel={() => setAcceptRevision(undefined)}
      onOk={() => {setAcceptRevision(undefined); void perform('accept');}}>
      <div style={{padding:16,background:'rgba(124,58,237,.07)',borderRadius:14,marginBlock:18,overflowWrap:'anywhere'}}>
        <strong>{deal.brandName ?? wf('brand')}</strong>
        <div style={{opacity:.8}}>{deal.campaignName}</div>
        <div style={{fontSize:24,fontWeight:700,marginBlock:8,fontVariantNumeric:'tabular-nums'}}>{workflowMoney(proposal.fee)}</div>
        {proposal.deliverables.map((unit,index) => <div key={index} style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap',paddingBlock:4}}>
          <b>{unit.quantity} × {unit.contentType}</b>
          <span>{new Date(unit.dueAt).toLocaleString(workflowLocale(),{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'})}</span>
        </div>)}
        <div style={{display:'flex',flexWrap:'wrap',gap:6,borderTop:'1px solid rgba(124,58,237,.16)',paddingTop:12,marginTop:10}}>
          {targets(proposal).map(k => <Tag color="purple" key={k.type} style={{padding:'3px 8px',borderRadius:8,margin:0}}>
            {kpiLabel(k.type)} · <b>{k.target.toLocaleString(workflowLocale())}</b>
          </Tag>)}
          {!targets(proposal).length && (en ? 'No KPI commitment' : 'Không cam kết KPI')}
        </div>
      </div>
      <p>{deal.econtractInvitation ? wf('acceptTheDisplayedFeeTasksDeadlinesAnd') : wf('acceptTheDisplayedFeeTasksDeadlinesAndLabel809')}</p>
    </Modal>
    {!deal.proposalDraft && !deal.invitationExpirationReason && !deal.econtractInvitation && !deal.collaborationId && !counter && deal.proposal.kind === 'OFFER' && <HandSignedContract deal={deal} brand={false} disabled={!mutable || busy}
      onPresence={setHandSignedFlow} onRefresh={onSaved} onConfirmed={() => { message.success(wf('collaborationConfirmedLabel800')); onResolved(); }} />}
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
        {deal.brandName ?? wf('brand')}{deal.campaignName ? ' · ' + deal.campaignName : ''}
      </strong>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <Tag color="purple" style={{ margin: 0, fontWeight: 600 }}>{wf('proposalVersion')} {deal.proposal.displayVersion ?? deal.proposal.revision}</Tag>
        {counter && <Tag color="purple">{wf('editing')}</Tag>}
        {deal.invitationExpirationReason && <Tag>{wf('expired')}</Tag>}
        {deal.proposalDraft && <Tag>{wf('updatingProposal')}</Tag>}
        {deal.status === 'DECLINED' && <Tag color="red">{wf('declined')}</Tag>}
        {deal.status === 'CONFIRMED' ? <Tag color="green">{wf('confirmed')}</Tag> : accepted && <Tag color="cyan">{wf('acceptedLabel494')}</Tag>}
        {!counter && deal.status === 'NEGOTIATING' && !accepted && !deal.proposalDraft && !deal.invitationExpirationReason && (
          <Tag color="gold" style={{ margin: 0, fontWeight: 600 }}>
            {deal.proposal.kind === 'COUNTEROFFER' ? wf('awaitingBrandResponse') : wf('awaitingYourResponseLabel804')}
          </Tag>
        )}
      </div>
    </div>
    <NegotiationSummary deal={deal} />
    {deal.invitationExpirationReason === 'TIMEOUT' && <Alert type="warning" title={wf('deadlinePassedContactBrandForANew')} />}
    {budgetExpired && <Alert type="warning" showIcon title={wf('expiredBudget')} description={wf('contactTheBrandIfYouAreStill')} />}
    {history.data && (() => {
      const prior = history.data.proposals.filter(p => p.revision < deal.proposal!.revision);
      const prev = deal.previousSentProposal ?? (prior.length ? prior[prior.length - 1] : null);
      return prev ? <ProposalComparison current={deal.proposal!} previous={prev} /> : null;
    })()}
    {error && <div ref={errorRef}><Alert type="error" showIcon title={error} action={<Button onClick={onSaved}>{wf('reload')}</Button>} /></div>}
      <ProposalFields form={form} deal={deal} initialValues={{ fee: deal.proposal.fee, terms: deal.proposal.terms, kpis: targets(deal.proposal), units: deal.proposal.deliverables.map(unit => ({ ...unit, dueAt: localDate(unit.dueAt), checklist: unit.acceptanceChecklist.join('\n') })) }} mutable={counter && !!mutable && !accepted} busy={busy} onDirty={() => { }} onFinish={values => void perform('counteroffers', values)} />
    <ContractPolicyNotice />
    {history.data && <ProposalHistory history={history.data} />}
    {mutable && !accepted && <div className="contact-proposal-footer">{counter ? <>
      {!changes.changed && <small>{wf('noProposalChangesYet')}</small>}
      {changes.changed && !changes.valid && <small role="status">{wf('checkFeeKPITermsAndDeliverablesBefore')}</small>}
      <Button disabled={busy} onClick={() => { form.resetFields(); setCounter(false); setError(''); message.info(wf('previousProposalRestored')); }}>{wf('cancelEditing')}</Button>
      <Button type="primary" loading={busy} disabled={stale || !changes.changed || !changes.valid} onClick={() => form.submit()}>{wf('sendRevisedProposalLabel363')}</Button>
    </> : <>
      <Button disabled={busy} onClick={() => Modal.confirm({ title: wf('declineInvitation'), okText: wf('decline'), cancelText: wf('later'), onOk: () => perform('decline') })}>{wf('decline')}</Button><Button disabled={busy} onClick={() => setCounter(true)}>{wf('editProposal')}</Button>
      {(deal.econtractInvitation || handSignedFlow === false) && !deal.handSignatureRequired && <Button type="primary" disabled={busy} onClick={() => setAcceptRevision(deal.proposal!.revision)}>{wf('acceptProposalLabel583')}</Button>}
    </>}</div>}
  </div>;
}
