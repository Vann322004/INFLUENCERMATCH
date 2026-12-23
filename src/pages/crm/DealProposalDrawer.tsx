import { label as kpiLabel } from './kpis';
import { targets, label as kpiName } from './kpis';
import { useDealOwnership } from './useDealOwnership';
import { wf, workflowLocale, workflowMoney } from '../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import NegotiationSummary from './NegotiationSummary';
import HandSignedContract from './HandSignedContract';
import { writeKey } from './cooperationWriteKey';
import ProposalFields from './ProposalFields';
import { dealLabel } from './cooperationDisplay';
import { invitationTemplates, invitationTemplateValues, proposalPayload, localDate } from './proposalForm';
import type { InvitationTemplateId, ProposalForm } from './proposalForm';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, App, Button, Form, Input, Modal, Segmented, Select, Skeleton, Tag } from 'antd';
import { isAxiosError } from 'axios';
import { useWorkflowResource } from '../../hooks/useWorkflowResource';
import { dealService } from '../../services/api/dealService';
import type { Deal, Delivery } from '../../services/api/dealService';
import { getAuthSessionId, getStoredUser } from '../../services/authSession';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../../i18n/workflowErrors';
import ProposalHistory from './ProposalHistory';
import ProposalComparison from './ProposalComparison';
import { proposalEditState, useUnsavedProposal } from './proposalEditing';
import ContractPolicyNotice from './ContractPolicyNotice';
import { deliveryMethodLabels, emailResendState } from './invitationDisplay';
import type { DealHistory } from '../../services/api/dealService';
import dayjs from 'dayjs';
import { FormDateTimePicker } from '../../components/common/FormDatePickers';


const deliveryLabel = (status: string) => ({ QUEUED: wf('emailQueued'), PROCESSING: wf('sendingEmail'), SENT: wf('emailSent'), FAILED: wf('emailFailed'), MANUAL_REQUIRED: wf('shareInvitationDirectly'), CANCELLED: wf('emailCancelled') }[status] ?? wf('unknownDeliveryStatus'));

type BudgetProps = {
  remainingBudget?: number | null;
  availableToInvite: number | null;
  budgetLoading: boolean;
  budgetExpiredRevision?: number;
  onBudgetRefresh: () => void;
};

export default function DealProposalDrawer({ campaignId, dealId, readOnly, onSaved, contactChannel, ...budget }: {
  campaignId: string; dealId: string; readOnly: boolean; onSaved: () => void; onSent: (manualId?: string, feedback?: string) => void; onResolved: () => void; onConfirmed: (id: string) => void; contactChannel?: string;
} & BudgetProps) {
  useTranslation('outreach');
  const query = useCallback(async () => {
    const [deal, history] = await Promise.all([dealService.detail(campaignId, dealId), dealService.history(campaignId, dealId)]);
    const invitation = history.events.filter(event => event.action === 'INVITATION_CREATED' && event.revision === deal.proposal?.revision && event.metadata?.invitationId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    const delivery = invitation?.metadata.invitationId ? await dealService.delivery(invitation.metadata.invitationId) : null;
    return { deal, delivery, history };
  }, [campaignId, dealId]);
  const resource = useWorkflowResource(query, true, wf('couldNotLoadProposalAndHistoryRetry'));
  return resource.status === 'loading' ? <Skeleton active /> : resource.status === 'error' || !resource.data ? <Alert type="error" title={wf('couldNotLoadDeal')} description={resource.error} action={<Button onClick={() => void resource.reload()}>{wf('retry')}</Button>} /> : <ProposalEditor key={[campaignId, dealId, resource.data.deal.revision].join(':')} campaignId={campaignId} deal={resource.data.deal} initialDelivery={resource.data.delivery} history={resource.data.history} readOnly={readOnly} contactChannel={contactChannel} {...budget} onSaved={() => { onSaved(); void resource.reload(); }} />;
}

function ProposalEditor({ campaignId, deal, initialDelivery, history, readOnly, onSaved, onSent, onResolved, onConfirmed, availableToInvite,
  remainingBudget, budgetLoading, budgetExpiredRevision, onBudgetRefresh }: {
  campaignId: string; deal: Deal; initialDelivery: Delivery | null; history: DealHistory; readOnly: boolean;
  onSaved: () => void; onSent: (manualId?: string, feedback?: string) => void; onResolved: () => void; onConfirmed: (id: string) => void; contactChannel?: string;
} & BudgetProps) {
  useTranslation('outreach');
  const { message, modal } = App.useApp();
  const [form] = Form.useForm<ProposalForm>();
  const [confirmForm] = Form.useForm();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelForm] = Form.useForm<{ reason: string }>();
  const agreementSource = Form.useWatch('agreementSource', confirmForm);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [newer, setNewer] = useState<Deal>();
  useEffect(() => {
    let live = true;
    const check = async () => {
      if (document.hidden) return;
      try {
        const latest = await dealService.detail(campaignId, deal.id);
        if (live && (latest.revision > deal.revision || latest.proposalDraft !== deal.proposalDraft || latest.invitationExpirationReason !== deal.invitationExpirationReason)) setNewer(latest);
      } catch { /* The server still checks expectedRevision on submit. */ }
    };
    const timer = window.setInterval(check, 30000);
    window.addEventListener('focus', check);
    return () => { live = false; clearInterval(timer); window.removeEventListener('focus', check); };
  }, [campaignId, deal.id, deal.revision, deal.proposalDraft, deal.invitationExpirationReason]);
  const [dirty, setDirty] = useState(false);
  const [delivery, setDelivery] = useState(initialDelivery);
  const fee = Form.useWatch('fee', form);
  const budgetExpired = deal.invitationExpirationReason === 'BUDGET_EXCEEDED'
    || delivery?.expirationReason === 'BUDGET_EXCEEDED'
    || (budgetExpiredRevision !== undefined && budgetExpiredRevision === deal.proposal?.revision);
  const overBudget = availableToInvite !== null && typeof fee === 'number' && fee > availableToInvite;
  const sendBlocked = availableToInvite === null || overBudget || (budgetExpired && !dirty);
  const [manualLink, setManualLink] = useState('');
  const [error, setError] = useState('');
  const lock = useRef(false);
  const sessionId = getAuthSessionId();
  const mutable = !readOnly && ['CONTACTED', 'NEGOTIATING'].includes(deal.status);
  const owner = useDealOwnership(deal.id, mutable);
  const recipientVersion = owner.current?.recipientVersion;
  const availableMethods = ((mutable ? owner.current : deal)?.availableDeliveryMethods ?? [])
    .filter(method => Object.prototype.hasOwnProperty.call(deliveryMethodLabels, method));
  const [preferredMethod, setDeliveryMethod] = useState<string | undefined>(initialDelivery?.deliveryMethod);
  const deliveryMethod = preferredMethod && availableMethods.includes(preferredMethod) ? preferredMethod : availableMethods[0];
  const connectStatus = deal.connectRequest?.status ?? 'NONE';
  const showConnectChoice = mutable && !deal.proposal && deal.status === 'CONTACTED';
  const [outreachMode, setOutreachMode] = useState<'connect' | 'offer'>(
    connectStatus === 'INTERESTED' ? 'offer' : 'connect',
  );
  const [connectMessage, setConnectMessage] = useState(deal.connectRequest?.message ?? '');
  const published = !!deal.lastSentProposal || deal.proposal?.kind === 'COUNTEROFFER' || (!!deal.proposal && !deal.proposalDraft);
  const [editing, setEditing] = useState(false);
  const editable = mutable && (!published || editing);
  const values = Form.useWatch([], form) as ProposalForm | undefined;
  const changes = published && editing ? proposalEditState(deal, values, deal.lastSentProposal ?? deal.proposal) : { changed: false, valid: false };
  const changed = published ? changes.changed : dirty;
  const preparing = published && !deal.econtractAvailable;
  const connectMode = showConnectChoice && outreachMode === 'connect';
  useUnsavedProposal((dirty && (!published || proposalEditState(deal, values).changed))
    || (connectMode && connectMessage !== (deal.connectRequest?.message ?? '')));
  const cancelEdit = () => {
    form.resetFields();
    setDeliveryMethod(initialDelivery?.deliveryMethod ?? availableMethods[0]);
    setDirty(false);
    setEditing(false);
    setError('');
    message.info(wf('previousProposalRestored'));
  };
  const accepted = !budgetExpired && !!deal.proposal && deal.acceptedRevision === deal.proposal.revision;
  const counteroffer = deal.proposal?.kind === 'COUNTEROFFER' ? deal.proposal : null;
  const canConfirm = (getStoredUser()?.permissions ?? []).includes('MANAGE_OWN_COLLABORATION');
  const canCancel = !readOnly && canConfirm && !deal.hasFinalContract && deal.contractStatus !== 'SIGNED' && (mutable || (deal.status === 'CONFIRMED' && deal.collaborationStatus === 'PLANNED'));
  const [cancelOpen, setCancelOpen] = useState(false);
  const cancelLabel = deal.collaborationId ? wf('cancelBeforeStarting') : delivery ? wf('withdrawInvitation') : wf('cancelOutreach');
  const resendState = emailResendState(deal, delivery, readOnly || budgetExpired);
  const manual = deliveryMethod === 'MANUAL_LINK';
  const channelDescription = manual ? wf('shareTheLinkYourselfNoEmailOr')
    : deliveryMethod === 'PORTAL_ONLY' ? wf('inAppNotificationOnlyNoEmail')
    : deliveryMethod === 'PORTAL_EMAIL' ? wf('inAppNotificationAndEmailWithInvitation')
    : deliveryMethod === 'EMAIL_ONLY' ? wf('emailWithInvitationLinkOnlyNoIn')
    : wf('couldNotLoadDeliveryOptions');
  const initialValues: Partial<ProposalForm> = {
    fee: deal.proposal?.fee, terms: deal.proposal?.terms ?? '',
    kpis: targets(deal.proposal),
    units: deal.proposal?.deliverables.map(unit => ({ ...unit, dueAt: localDate(unit.dueAt), checklist: unit.acceptanceChecklist?.join('\n') ?? '' }))
      ?? deal.channels.map(channel => ({ creatorId: channel.creatorId, contentType: '', quantity: 1, dueAt: '', checklist: '', maxRevisionRounds: 1 })),
  };
  const reportError = (reason: string) => {
    setError(reason);
    message.error(reason);
  };
  const deliveryFeedback = (result: Delivery, label: string) => {
    if (!result?.invitationId || (result.dealId && result.dealId !== deal.id)) {
      throw new Error(wf('deliveryUnconfirmedRefreshBeforeRetrying'));
    }
    const portal = result.portalNotificationCreated ? wf('inAppNotificationSent') : '';
    const email = result.emailStatus && result.emailStatus !== 'NOT_REQUESTED' ? ' ' + deliveryLabel(result.emailStatus) : '';
    return (result.portalNotificationCreated || result.emailStatus === 'SENT' ? wf('sent') : wf('created')) + label + '.' + portal + email;
  };
  const perform = async (action: () => Promise<void>, sending = false) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await action(); }
    catch (error) {
      if (getAuthSessionId() === sessionId) {
        if (isAxiosError(error) && error.response?.data?.code === 'DEAL_OWNERSHIP_CHANGED') {
          void owner.refresh(true);
          return;
        }
        const reason = getErrorMessage(error, wf('actionIncompleteCheckStatusBeforeRetrying'));
        reportError(sending ? wf('deliveryUnconfirmed') + reason : reason);
        if (isAxiosError(error) && ['DEAL_BUDGET_EXCEEDED', 'DEAL_BUDGET_UNAVAILABLE'].includes(error.response?.data?.code)) {
          onBudgetRefresh();
        }
      }
    }
    finally { lock.current = false; if (getAuthSessionId() === sessionId) setBusy(false); }
  };
  const save = (values: ProposalForm) => perform(async () => {
    if (!editable || newer || (published && (!preparing || !changes.changed))) return;
    if (!await owner.preflight()) return;
    const body = { ...proposalPayload(values, deal), recipientVersion };
    const action = preparing ? 'proposals/prepare-signature' : 'proposals';
    await dealService.write(campaignId, deal.id, action, body, await writeKey(deal.id + ':' + action, body));
    if (getAuthSessionId() !== sessionId) return;
    message.success(preparing ? wf('proposalReadyForHandwrittenSignature') : wf('draftSavedTheCreatorHasNotReceived')); onSaved();
  });
  const applyTemplate = (templateId: InvitationTemplateId) => {
    const apply = () => {
      if (lock.current || getAuthSessionId() !== sessionId) return;
      form.setFieldsValue(invitationTemplateValues(templateId, deal.channels));
      setDirty(true);
    };
    if (dirty || deal.proposal) {
      modal.confirm({
        title: wf('applyInvitationTemplate'),
        content: wf('thisReplacesTheCurrentFeeKPITerms'),
        okText: wf('apply'), cancelText: wf('cancel'), onOk: apply,
      });
    } else apply();
  };
  const reviewAndSend = async (signedDocumentId?: string) => {
    try {
      if (newer || (published && !signedDocumentId && (!editing || !changes.changed || !changes.valid))) return;
      if (!deliveryMethod || !availableMethods.includes(deliveryMethod)) { setError(wf('selectAnAvailableDeliveryMethod')); return; }
      const values = await form.validateFields();
      const proposal = { ...proposalPayload(values, deal), recipientVersion };
      if (availableToInvite == null || proposal.fee > availableToInvite || (budgetExpired && !dirty)) return;
      modal.confirm({ title: manual ? wf('createInvitationLink') : published ? wf('sendRevisedProposal') : wf('sendCollaborationInvitation'), content: <><p>{deal.channels.map(channel => '@' + channel.username).join(', ')}</p><p>{workflowMoney(proposal.fee)} · {proposal.deliverables.reduce((sum, item) => sum + item.quantity, 0)} {wf('deliverables')}</p><p>{channelDescription}</p><p>{wf('theInvitationShowsFeesTermsAndDeliverables')}</p></>, okText: manual ? wf('createInvitationLabel273') : wf('confirmSend'), cancelText: wf('review'), onOk: () => perform(async () => {
        if (!await owner.preflight()) return;
        let result: Delivery;
        if (dirty || deal.proposal?.kind !== 'OFFER') {
          if (signedDocumentId || !deal.econtractAvailable) throw new Error(wf('saveAndSignTheCurrentProposalBefore'));
          const payload = { proposal, deliveryMethod };
          result = (await dealService.proposeAndSend(campaignId, deal.id, payload,
            await writeKey(deal.id + ':propose-send:' + deal.revision, payload))).delivery;
        } else {
          const body = { expectedRevision: deal.revision, deliveryMethod, signedDocumentId, recipientVersion };
          result = await dealService.write(campaignId, deal.id, 'invitations', body, await writeKey(deal.id + ':invitations:' + (delivery?.invitationId ?? 'first'), body)) as Delivery;
        }
        if (getAuthSessionId() !== sessionId) return;
        const feedback = deliveryFeedback(result, deal.lastSentProposal ? wf('revisedProposal') : wf('collaborationInvitationLabel278'));
        if (!published) onSent(manual ? result.invitationId : undefined, feedback);
        else {
          message.success(manual ? wf('newLinkCreatedCopyAndShareIt') : feedback + wf('pleaseWaitForAResponse'));
          onSaved();
        }
      }, true) });
    } catch (error) {
      const first = (error as { errorFields?: { name: (string | number)[]; errors: string[] }[] }).errorFields?.[0];
      if (first) {
        form.scrollToField(first.name, { block: 'center', focus: true });
        message.warning(first.errors[0] || wf('checkTheHighlightedFields'));
      } else reportError(getErrorMessage(error));
    }
  };
  const confirm = (values: { agreementSource: string; agreedAt?: string; evidenceSource?: string; evidenceUrl?: string; evidenceDescription?: string }) => perform(async () => {
    const body = { ...values, expectedRevision: deal.revision, agreedAt: values.agreementSource === 'EXTERNAL' && values.agreedAt ? new Date(values.agreedAt + ':00+07:00').toISOString() : undefined };
    const result = await dealService.write(campaignId, deal.id, 'confirm', body, await writeKey(deal.id + ':confirm', body)) as Deal;
    if (result.status !== 'CONFIRMED' || !result.collaborationId) throw new Error(wf('collaborationConfirmationNotReceived'));
    if (getAuthSessionId() !== sessionId) return;
    setConfirmOpen(false); message.success(wf('confirmedForSigning')); onConfirmed(deal.id);
  });

  const acceptCounteroffer = () => perform(async () => {
    const body = { expectedRevision: deal.revision };
    const result = await dealService.write(
      campaignId,
      deal.id,
      'accept-counteroffer',
      body,
      await writeKey(`${deal.id}:accept-counteroffer:${deal.revision}`, body),
    ) as Deal;
    if (result.status !== 'CONFIRMED' || !result.collaborationId) {
      throw new Error(wf('proposalAcceptanceNotConfirmed'));
    }
    if (getAuthSessionId() !== sessionId) return;
    message.success(wf('confirmedForSigning'));
    onConfirmed(deal.id);
  });

  const sendConnect = () => perform(async () => {
    if (!await owner.preflight()) return;
    const body = {
      recipientVersion,
      expectedRevision: deal.revision,
      deliveryMethod: deliveryMethod || undefined,
      message: connectMessage.trim() || undefined,
    };
    const result = await dealService.sendConnectRequest(
      campaignId,
      deal.id,
      body,
      await writeKey(`${deal.id}:connect:${deal.revision}`, body),
    );
    if (getAuthSessionId() !== sessionId) return;
    onSent(manual ? result.invitationId : undefined, deliveryFeedback(result, wf('connectionRequest')));
  }, true);

  const withdrawConnect = () => perform(async () => {
    const body = { expectedRevision: deal.revision };
    await dealService.withdrawConnectRequest(
      campaignId,
      deal.id,
      body,
      await writeKey(`${deal.id}:connect-withdraw:${deal.revision}`, body),
    );
    if (getAuthSessionId() !== sessionId) return;
    message.success(wf('connectionRequestWithdrawn'));
    onSaved();
  });

  const cancel = (values: { reason: string }) => perform(async () => {
    const body = { expectedRevision: deal.revision, reason: values.reason.trim() };
    const result = await dealService.write(campaignId, deal.id, 'cancel', body, await writeKey(deal.id + ':cancel', body)) as Deal;
    if (result.status !== 'CANCELLED') throw new Error(wf('cancellationUnconfirmed'));
    if (getAuthSessionId() !== sessionId) return;
    setCancelOpen(false); message.success(wf('outreachCancelledAndRelatedInvitationsDisabled')); onResolved();
  });

  return <div className="contact-proposal">
    <div className="contact-section-heading">
      <strong>{deal.channels.map(channel => `${channel.platform} · @${channel.username.replace(/^@+/, '')}`).join(' / ')}</strong>
      <div className="contact-section-heading-tags">
        {deal.proposal && (
          <span className="contact-source">
            {deal.proposalDraft ? wf('draft') : wf('versionLabel290') + ' ' + (deal.proposal.displayVersion ?? deal.proposal.revision)}
            {editing ? '' : deal.proposalDraft ? (published ? wf('unsent') : '') : accepted
              ? wf('accepted')
              : counteroffer
                ? wf('awaitingYourResponse')
                : deal.status === 'NEGOTIATING'
                  ? wf('awaitingCreatorResponse')
                  : ''}
          </span>
        )}
        <Tag color={editing ? 'purple' : deal.status === 'DECLINED' ? 'red' : deal.status === 'CONFIRMED' ? 'green' : accepted ? 'cyan' : published && !deal.invitationExpirationReason ? 'gold' : 'default'}>
          {editing ? wf('editing') : deal.invitationExpirationReason ? wf('expired') : dealLabel(deal.status)}
        </Tag>
      </div>
    </div>
    {mutable && (owner.failed
      ? <Alert type="error" showIcon title={wf('recipientFailed')} action={<Button onClick={() => void owner.refresh(true)}>{wf('retry')}</Button>} />
      : owner.current?.blocked
        ? <Alert type="warning" showIcon title={wf('recipientBlocked')} action={<Button onClick={() => void owner.refresh(true)}>{wf('retry')}</Button>} />
        : owner.needsConfirmation && <Alert type="warning" showIcon title={wf('recipientChanged')}
            description={deal.channels.map(c => '@' + c.username).join(', ') + ' · ' + wf(owner.current?.linked ? 'recipientLinked' : 'recipientUnlinked')}
            action={<Button disabled={busy} onClick={owner.accept}>{wf('recipientConfirm')}</Button>} />)}
    {budgetExpired && <Alert type="warning" showIcon title={wf('expiredBudget')}
      description={mutable ? wf('updateTheFeeAndResendWhenBudget') : undefined} />}
    {deal.invitationExpirationReason === 'TIMEOUT' && <Alert type="warning" title={wf('responseDeadlinePassedSendANewInvitation')} />}
    {newer && <Alert type="warning" title={wf('aNewerVersionIsAvailableYourEdits')} description={<><NegotiationSummary deal={newer} />{newer.lastSentProposal && <ProposalComparison current={newer.lastSentProposal} previous={deal.lastSentProposal} />}</>} action={<Button onClick={onSaved}>{wf('discardEditsAndReload')}</Button>} />}
    <NegotiationSummary deal={deal} />
    {deal.lastSentProposal && deal.previousSentProposal && <ProposalComparison current={deal.lastSentProposal} previous={deal.previousSentProposal} brandBudgetRemaining={availableToInvite} />}
    {deal.connectRequest?.status === 'INTERESTED' && !deal.proposal && (
      <Alert
        type="success"
        showIcon
        title={wf('creatorIsInterested')}
        description={deal.connectRequest.responseNote
          ? wf('creatorNoteSendAFormalProposalTo', { v0: deal.connectRequest.responseNote })
          : wf('sendAFormalProposalWithFeesDeliverables')}
      />
    )}
    {showConnectChoice && (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <Segmented
          value={outreachMode}
          disabled={busy}
          onChange={v => { setError(''); setOutreachMode(v as 'connect' | 'offer'); }}
          options={[
            { label: wf('sendConnectionRequest'), value: 'connect' },
            { label: wf('sendCollaborationProposal'), value: 'offer' },
          ]}
        />
      </div>
    )}
    {error && <Alert showIcon type="error" title={error} action={<Button onClick={onSaved}>{wf('refreshStatus')}</Button>} />}
    {showConnectChoice && outreachMode === 'connect' ? (
      <>
      <div className="contact-proposal-grid contact-connect-grid">
        <div className="contact-proposal-left" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {connectStatus === 'SENT' && (
            <Alert
              type="info"
              showIcon
              title={wf('requestSentAwaitingCreatorResponse')}
              description={wf('noBudgetReservedOrContractCreatedWithdraw')}
              action={
                <Button size="small" danger loading={busy} onClick={() => void withdrawConnect()}>
                  {wf('withdrawRequest')}
                </Button>
              }
            />
          )}
          {(connectStatus === 'WITHDRAWN' || connectStatus === 'EXPIRED') && (
            <Alert
              type="warning"
              showIcon
              title={connectStatus === 'EXPIRED' ? wf('previousConnectionRequestExpired') : wf('previousConnectionRequestWithdrawn')}
              description={wf('sendAnotherConnectionRequestOrPrepareA')}
            />
          )}
          <div className="contact-message-field">
            <strong>{wf('introductionOptional')}</strong>
            <Input.TextArea
              rows={5}
              maxLength={1000}
              aria-label={wf('connectionMessage')}
              disabled={busy || connectStatus === 'SENT'}
              value={connectMessage}
              onChange={e => setConnectMessage(e.target.value)}
              placeholder={wf('hiYourChannelLooksLikeAGreat')}
            />
            <small className="contact-message-count">{connectMessage.length} / 1000</small>
          </div>
        </div>
        <aside className="contact-proposal-right">
          <div className="contact-delivery-section">
            <h3 className="contact-section-title">{wf('deliveryMethod')}</h3>
            {availableMethods.length > 0 ? (
              <Select
                value={deliveryMethod}
                disabled={busy || connectStatus === 'SENT'}
                onChange={setDeliveryMethod}
                options={availableMethods.map(m => ({ value: m, label: deliveryMethodLabels[m] ?? m }))}
                style={{ width: '100%' }}
              />
            ) : <Alert type="warning" showIcon title={wf('noDeliveryMethodAvailable')} />}
            <p className="contact-field-help">{channelDescription}</p>
          </div>
          <ProposalHistory history={history} />
        </aside>
      </div>
          {connectStatus !== 'SENT' && (
            <div className="contact-proposal-footer">
              {canCancel && <Button className="contact-proposal-footer-left" danger disabled={busy} onClick={() => setCancelOpen(true)}>{cancelLabel}</Button>}
              <Button
                type="primary"
                loading={busy}
                disabled={busy || !owner.ready || !deliveryMethod || !availableMethods.includes(deliveryMethod)}
                onClick={() => void sendConnect()}
              >
                {busy ? wf('sending') : manual ? wf('createInvitationLinkLabel320') : wf('sendConnectionRequest')}
              </Button>
            </div>
          )}
      </>
    ) : (
      <>
    <div className="contact-proposal-grid">
      <div className="contact-proposal-left">
        {editable && !published && !deal.proposal && (
          <div className="contact-proposal-presets">
              <div className="contact-reuse-proposal">
                <span>{wf('invitationTemplate')}</span>
                <Select<InvitationTemplateId>
                  aria-label={wf('invitationTemplate')}
                  placeholder={wf('selectTemplate')}
                  virtual={false}
                  value={null}
                  disabled={busy}
                  onChange={applyTemplate}
                  options={Object.entries(invitationTemplates).map(([value, template]) => ({ value, label: template.label + ' · ' + workflowMoney(template.fee) }))}
                  optionRender={option => {
                    const preset = invitationTemplates[option.value as InvitationTemplateId];
                    return <div style={{whiteSpace:'normal',paddingBlock:4}}>
                      <strong>{option.label}</strong>
                      <div style={{fontSize:12,opacity:.8}}>{preset.kpis.map(k => k.target.toLocaleString(workflowLocale()) + ' ' + kpiLabel(k.type).toLocaleLowerCase(workflowLocale())).join(' · ')}</div>
                    </div>;
                  }}
                />
                <small className="contact-template-note">{wf('sampleValuesEditBeforeSending')}</small>
              </div>
          </div>
        )}
        <ProposalFields feeWarning={overBudget ? wf('feeOver', {
          amount: workflowMoney(fee - availableToInvite), limit: workflowMoney(availableToInvite),
        }) : undefined} form={form} deal={deal} initialValues={initialValues} mutable={editable} busy={busy} onDirty={() => setDirty(true)} onFinish={values => { if (editable && (!published || preparing)) void save(values); }} />
      </div>

      <aside className="contact-proposal-right">
        {(deal.proposal || values) && (
          <div className="contact-summary-card">
            <div className="contact-summary-head">
              <span>{wf('proposalSUMMARY')}</span>
              <span className="contact-summary-platform">{deal.channels.map(c => c.platform).join(', ')}</span>
            </div>
            <small>{wf('negotiationRoundsBrand')} {deal.brandResponseCount ?? '—'} {wf('creator')} {deal.creatorResponseCount ?? '—'}</small>
            <div className="contact-summary-main">
              <strong>{(values?.units ?? deal.proposal?.deliverables ?? []).reduce((sum, item) => sum + (item.quantity ?? 0), 0)} {wf('deliverablesLabel330')}</strong>
              <span className="contact-summary-fee">{typeof fee === 'number' ? workflowMoney(fee) : '—'}</span>
            </div>
            <div className="contact-summary-divider" />
            <div className="contact-summary-meta">
              <span>{wf('kpiCommitment')}</span>
              <strong>{(values?.kpis ?? targets(deal.proposal)).length || wf('notApplicable')}</strong>
            </div>
            {(values?.kpis ?? targets(deal.proposal)).map((k,i) => <div key={i} className="contact-summary-meta">
              <span>{kpiName(k?.type) || 'KPI'}</span><strong>{k?.target?.toLocaleString(workflowLocale()) ?? '—'}</strong>
            </div>)}
            {(values ? values.units?.[0]?.dueAt : deal.proposal?.deliverables[0]?.dueAt) && (
              <div className="contact-summary-meta">
                <span>{wf('deliveryDeadline')}</span>
                <strong>{new Date(values ? values.units[0].dueAt + ':00+07:00' : deal.proposal?.deliverables[0]?.dueAt ?? '').toLocaleString(workflowLocale(), { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: workflowLocale() === 'en-US' ? 'short' : '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</strong>
              </div>
            )}
          </div>
        )}

        {mutable && <div className="contact-route-summary" aria-live="polite">
          <strong>{availableToInvite !== null ? wf('availableInvitationBudget', { v0: Math.max(0, availableToInvite).toLocaleString(workflowLocale()) })
            : budgetLoading ? wf('loadingCampaignBudget') : wf('invitationBudgetUnavailable')}</strong>
          {typeof fee === 'number' && <p>{wf('proposedAmount')} · {workflowMoney(fee)}</p>}
          {overBudget ? <p style={{ color: 'var(--ant-color-error, #cf3949)' }}>{wf('excess')} · {workflowMoney(fee - availableToInvite)}</p>
            : remainingBudget != null && typeof fee === 'number' && <p>{fee > remainingBudget ? wf('shortfall') : wf('estimatedAfterConfirmation')} {workflowMoney(Math.abs(remainingBudget - fee))}</p>}
          {availableToInvite === null && !budgetLoading && <Button type="link" size="small" onClick={onBudgetRefresh}>{wf('refreshBudget')}</Button>}
        </div>}

        <div className="contact-route-summary">
          <strong>{wf('deliveryMethod')}</strong>
          {mutable && <Select aria-label={wf('deliveryMethod')} value={deliveryMethod} placeholder={wf('selectDeliveryMethod')} disabled={busy || !editable} onChange={setDeliveryMethod} options={availableMethods.map(value => ({ value, label: deliveryMethodLabels[value] }))} style={{ width: '100%', marginTop: 8 }} />}
          <p>{channelDescription}</p>
        </div>

        {!editing && delivery && <section className="contact-delivery"><strong>{delivery.emailStatus === 'NOT_REQUESTED' ? wf('inAppNotificationCreatedNoEmail') : deliveryLabel(delivery.emailStatus)}</strong>{delivery.portalNotificationCreated && <p>{wf('inAppInvitationCreated')}</p>}{delivery.sentAt && <p>{wf('sentAt')} {new Date(delivery.sentAt).toLocaleString(workflowLocale(), { timeZone: 'Asia/Ho_Chi_Minh' })} {wf('vietnamTime')}</p>}
          {delivery.emailStatus === 'SENT' && <p>{wf('emailSentReadingAndAcceptanceUnconfirmed')}</p>}
          {delivery.active === false && <p>{wf('invitationInactiveEmailStatusDoesNotIndicate')}</p>}
          <div className="contact-actions">
            {!budgetExpired && ['QUEUED', 'PROCESSING'].includes(delivery.emailStatus) && (
              <Button disabled={busy} onClick={() => void perform(async () => { const next = await dealService.delivery(delivery.invitationId); if (getAuthSessionId() === sessionId) setDelivery(next); })}>{wf('checkDelivery')}</Button>
            )}
            {!budgetExpired && delivery.emailStatus === 'MANUAL_REQUIRED' && delivery.active !== false && <Button disabled={busy} onClick={() => void perform(async () => { const result = await dealService.manualLink(delivery.invitationId); if (getAuthSessionId() !== sessionId) return; setManualLink(result.link); })}>{wf('getInvitationLink')}</Button>}
            {!budgetExpired && delivery.emailStatus === 'FAILED' && delivery.canRetry && <Button disabled={busy} onClick={() => void perform(async () => { const result = await dealService.retryEmail(delivery.invitationId); if (getAuthSessionId() === sessionId) setDelivery(result); })}>{wf('retryEmail')}</Button>}
            {delivery.emailStatus !== 'FAILED' && resendState.visible && (
              <Button title={resendState.reason} disabled={busy || !resendState.enabled} onClick={() => Modal.confirm({ title: wf('resendInvitationEmail'), content: wf('sameLinkAndDeadlineNoNewDeal'), okText: wf('resendEmail'), cancelText: wf('cancel'), onOk: () => perform(async () => { await dealService.resendEmail(delivery.invitationId); const next = await dealService.delivery(delivery.invitationId); if (getAuthSessionId() === sessionId) { setDelivery(next); message.success(wf('emailQueuedForResend')); } }) })}>{wf('resendEmail')}</Button>
            )}
          </div>
          {delivery.emailStatus !== 'FAILED' && resendState.visible && resendState.reason && (
            <small className="contact-resend-note">
              {resendState.reason}
              {delivery.resendAvailableAt && !resendState.enabled ? wf('resendAvailableAt', { v0: new Date(delivery.resendAvailableAt).toLocaleTimeString(workflowLocale(), { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit' }) }) : ''}
            </small>
          )}
          {!budgetExpired && manualLink && delivery.active !== false && <Input.TextArea readOnly value={manualLink} aria-label={wf('shareableInvitationLink')} autoSize onFocus={event => event.target.select()} />}
          {delivery.emailStatus === 'MANUAL_REQUIRED' && <p>{wf('shareViaAPublicContactMethodReceipt')}</p>}
        </section>}
        <ContractPolicyNotice />
        <ProposalHistory history={history} />
        {deal.collaborationId && (!deal.econtractInvitation || deal.contractStatus === 'SIGNED') && (
          <button type="button" className="contact-handover-link-btn" onClick={() => navigate('/collaboration')}>
            <span className="contact-handover-link-left">
              <span className="contact-handover-icon">✓</span>
              <span>{wf('manageDeliverables')}</span>
            </span>
            <span aria-hidden="true">↗</span>
          </button>
        )}
      </aside>
    </div>
    {deal.contractStatus === 'DECLINED' && <Alert type="warning" title={wf('contractDeclined')} />}
    {(mutable || canCancel) && <div className="contact-proposal-footer">
      {!editing && canCancel && <span className="contact-proposal-footer-left"><Button danger disabled={busy} onClick={() => setCancelOpen(true)}>{cancelLabel}</Button></span>}
      {editing && <Button disabled={busy} onClick={cancelEdit}>{wf('cancelEditing')}</Button>}
      {editable && !published && <Button loading={busy} disabled={!owner.ready || !!newer || (!dirty && !!deal.proposal)} onClick={() => form.submit()}>{wf('saveDraft')}</Button>}
      {editing && !changed && <small>{wf('noProposalChangesYet')}</small>}
      {editing && changed && !changes.valid && <small role="status">{wf('checkFeeKPITermsAndDeliverablesBefore')}</small>}
      {editable && (deal.econtractAvailable || preparing) && <Button type="primary" loading={busy}
        disabled={!owner.ready || !!newer || sendBlocked || !deliveryMethod || !availableMethods.includes(deliveryMethod) || (published && (!changed || !changes.valid))}
        onClick={() => preparing ? form.submit() : void reviewAndSend()}>
        {preparing ? wf('preparePaperContract') : published ? wf('sendRevisedProposalLabel363') : wf('sendInvitation')}
      </Button>}
      {mutable && published && !editing && !accepted && <Button type={counteroffer ? 'default' : 'primary'}
        disabled={busy || !!newer} onClick={() => { setEditing(true); setError(''); }}>{wf('editProposal')}</Button>}
      {!editing && mutable && counteroffer && canConfirm && deal.econtractAvailable && !deal.handSignatureRequired && !deal.invitationExpirationReason &&
        <Button type="primary" loading={busy} disabled={!!newer} onClick={() => void acceptCounteroffer()}>{wf('acceptProposal')}</Button>}
      {!editing && mutable && canConfirm && accepted && !deal.econtractInvitation && !deal.handSignatureRequired && deal.proposal && <Button type="primary" disabled={busy || !!newer} onClick={() => setConfirmOpen(true)}>{wf('confirmCollaboration')}</Button>}
    </div>}
    {!editing && !deal.econtractAvailable && deal.proposal?.kind === 'OFFER' && (mutable || !!deal.collaborationId) &&
      <HandSignedContract deal={deal} brand disabled={!mutable || busy || dirty || !!newer}
        canSend={owner.ready && !sendBlocked && !!deliveryMethod && availableMethods.includes(deliveryMethod)}
        activeInvitation={!budgetExpired && !!delivery && delivery.active !== false}
        send={reviewAndSend} />}
    <Modal title={wf('confirmCollaboration')} open={confirmOpen} onCancel={() => { if (!busy) setConfirmOpen(false); }} okText={wf('confirmCollaboration')} cancelText={wf('later')} confirmLoading={busy} onOk={() => confirmForm.submit()} destroyOnHidden>
      <Form form={confirmForm} layout="vertical" onFinish={values => void confirm(values)} disabled={busy}>
        <Form.Item name="contractPolicy" hidden initialValue="NONE"><Input /></Form.Item>
        <Form.Item name="agreementSource" label={wf('howDidBothPartiesAgree')} rules={[{ required: true }]}><Select options={[{ value: 'PORTAL', label: wf('creatorAcceptedOnInfluencerMatch'), disabled: !accepted }, { value: 'EXTERNAL', label: wf('agreedOutsideThePlatform') }]} /></Form.Item>
        {agreementSource === 'PORTAL' && <p>{wf('confirmVersion')} {deal.proposal?.displayVersion ?? deal.proposal?.revision} {wf('acceptedByTheCreatorWorkAndPayment')}</p>}
        {agreementSource === 'EXTERNAL' && <><Form.Item
          name="agreedAt"
          label={wf('acceptanceTimeVietnam')}
          rules={[
            { required: true, message: wf('selectTheAcceptanceTime') },
            {
              validator: (_, value: string | undefined) => {
                if (!value) return Promise.resolve();
                const parsed = dayjs(value);
                if (!parsed.isValid()) return Promise.reject(new Error(wf('invalidTime')));
                if (parsed.isAfter(dayjs())) {
                  return Promise.reject(new Error(wf('acceptanceTimeCannotBeInTheFuture')));
                }
                return Promise.resolve();
              },
            },
          ]}
        >
          <FormDateTimePicker
            mode="past"
            floorIso={history.events.reduce((min, ev) => (!min || ev.createdAt < min ? ev.createdAt : min), '') || undefined}
            placeholder={wf('selectDateAndTime')}
          />
        </Form.Item>
          <Form.Item name="evidenceSource" label={wf('agreementSource')} rules={[{ required: true, whitespace: true }]}><Input maxLength={100} placeholder={wf('emailMessageContract')} /></Form.Item>
          <Form.Item name="evidenceUrl" label={wf('httpsEvidenceLink')} rules={[{ required: true }, { validator: (_, value) => { try { const url = new URL(value); return url.protocol === 'https:' && !url.username ? Promise.resolve() : Promise.reject(new Error(wf('enterAValidHTTPSLink'))); } catch { return Promise.reject(new Error(wf('enterAValidHTTPSLink'))); } } }]}><Input maxLength={2000} /></Form.Item>
          <Form.Item name="evidenceDescription" label={wf('agreedTerms')} rules={[{ required: true, whitespace: true }]}><Input.TextArea rows={3} maxLength={2000} /></Form.Item></>}
      </Form>
    </Modal>
    </>)}
    <Modal title={cancelLabel} open={cancelOpen} onCancel={() => { if (!busy) setCancelOpen(false); }} okText={wf('confirmCancellation')} cancelText={wf('keep')} okButtonProps={{ danger: true }} confirmLoading={busy} onOk={() => cancelForm.submit()} destroyOnHidden>
      <p>{wf('relatedInvitationsWillExpireHistoryIsRetained')}</p>
      {dirty && <Alert type="warning" title={wf('unsavedEditsWillNotBeSent')} />}
      {error && <Alert type="error" title={error} />}
      <Form form={cancelForm} layout="vertical" disabled={busy} onFinish={values => void cancel(values)}><Form.Item name="reason" label={wf('reasonForCancellation')} rules={[{ required: true, whitespace: true, message: wf('enterCancellationReason') }]}><Input.TextArea rows={3} maxLength={1000} showCount /></Form.Item></Form>
    </Modal>
  </div>;
}
