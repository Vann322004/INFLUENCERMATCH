import { wf, workflowMoney } from '../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import NegotiationSummary from './NegotiationSummary';
import { useCallback, useEffect, useRef, useState } from 'react';
import { App, Button, Tooltip } from 'antd';
import { CheckCircleFilled, ClockCircleOutlined, EyeOutlined, MailOutlined, VideoCameraOutlined } from '@ant-design/icons';
import CreatorAvatar from '../creator/components/discovery/CreatorAvatar';
import { useWorkflowResource } from '../../hooks/useWorkflowResource';
import { dealService } from '../../services/api/dealService';
import type { Deal, Delivery } from '../../services/api/dealService';
import { invitationDisplay, emailResendState } from './invitationDisplay';
import { getErrorMessage } from '../../i18n/workflowErrors';

const deliveryCache = new Map<string, Delivery | null>();

export default function InvitationListItem({ deal, name, avatar, readOnly, onOpen, onOpenContract, analysisControl }: {
  analysisControl?: import("react").ReactNode;
  deal: Deal; name: string; avatar?: string; readOnly: boolean; onOpen: () => void;
  onOpenContract: (id: string, readOnly: boolean) => void;
}) {
  useTranslation('outreach');
  const { modal, message } = App.useApp();
  const [resending, setResending] = useState(false);
  const [copyingLink, setCopyingLink] = useState(false);
  const resendLock = useRef(false);
  const scope = `${deal.campaignId}/${deal.id}/${deal.proposal?.revision}`;
  const query = useCallback(async () => {
    if (!deal.proposal) return null;
    if (deliveryCache.has(scope)) return deliveryCache.get(scope) ?? null;
    const history = await dealService.history(deal.campaignId, deal.id);
    const invitation = history.events.filter(event => event.action === 'INVITATION_CREATED' && event.revision === deal.proposal!.revision && event.metadata?.invitationId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    const result = invitation?.metadata.invitationId ? await dealService.delivery(invitation.metadata.invitationId) : null;
    deliveryCache.set(scope, result);
    return result;
  }, [deal.campaignId, deal.id, deal.proposal, scope]);
  const status = useWorkflowResource(query);
  const lastDelivery = useRef<{ scope: string; value: Delivery } | null>(null);
  if (status.data) {
    lastDelivery.current = { scope, value: status.data };
    deliveryCache.set(scope, status.data);
  }
  const delivery = status.status === 'success' ? status.data
    : deliveryCache.has(scope) ? (deliveryCache.get(scope) ?? null)
    : lastDelivery.current?.scope === scope ? lastDelivery.current.value : null;
  const view = invitationDisplay(deal, delivery);
  const loaded = status.status === 'success';
  const resendState = emailResendState(deal, delivery, readOnly);
  useEffect(() => {
    if (!loaded || readOnly || !delivery || delivery.active !== true
        || !['SENT', 'QUEUED', 'PROCESSING'].includes(delivery.emailStatus)
        || ['CONFIRMED', 'DECLINED', 'CANCELLED'].includes(deal.status)
        || deal.acceptedRevision === deal.proposal?.revision
        || ['PAYLOAD_UNAVAILABLE', 'PROPOSAL_ACCEPTED', 'STATE_UNAVAILABLE'].includes(delivery.resendUnavailableReason ?? '')) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (!delivery.canResend) {
      const available = Date.parse(delivery.resendAvailableAt ?? '');
      const delay = Number.isFinite(available) ? Math.max(1000, available - Date.now() + 1000) : 60000;
      timer = setTimeout(() => { if (!document.hidden) void status.reload(); }, Math.min(delay, 2147483647));
    }
    const onFocus = () => { if (!document.hidden) void status.reload(); };
    window.addEventListener('focus', onFocus);
    return () => { if (timer) clearTimeout(timer); window.removeEventListener('focus', onFocus); };
  }, [loaded, delivery, deal.status, deal.acceptedRevision, deal.proposal?.revision, readOnly, status.reload]);
  const resend = () => modal.confirm({ title: wf('resendInvitationEmail'), content: wf('resendTheSameLinkWithTheOriginal'), okText: wf('resendEmail'), cancelText: wf('cancel'), onOk: async () => {
    if (resendLock.current || !status.data?.canResend) return;
    resendLock.current = true; setResending(true);
    try { await dealService.resendEmail(status.data.invitationId); message.success(wf('emailQueuedForResend')); }
    catch (error) { message.error(getErrorMessage(error, wf('couldNotResendEmail'))); }
    finally { deliveryCache.delete(scope); await status.reload(); resendLock.current = false; setResending(false); }
  } });
  const accepted = !!deal.proposal && deal.acceptedRevision === deal.proposal.revision;
  const final = ['CONFIRMED', 'ACTIVE', 'COMPLETED', 'DECLINED', 'CANCELLED'].includes(deal.status);
  const isCounteroffer = !final && deal.proposal?.kind === 'COUNTEROFFER';
  const budgetExpired = deal.invitationExpirationReason === 'BUDGET_EXCEEDED' || delivery?.expirationReason === 'BUDGET_EXCEEDED';
  const needsBrandConfirm = !final && accepted && !budgetExpired;
  const canCopyManualLink = !budgetExpired && loaded && delivery?.emailStatus === 'MANUAL_REQUIRED' && delivery.active !== false;

  const responseTagColor = final
    ? ['DECLINED', 'CANCELLED'].includes(deal.status) ? 'red' : 'purple'
    : isCounteroffer || budgetExpired ? 'orange'
    : needsBrandConfirm ? 'green'
    : 'default';

  const copyManualLink = async () => {
    if (!delivery?.invitationId || copyingLink) return;
    setCopyingLink(true);
    try {
      const result = await dealService.manualLink(delivery.invitationId);
      await navigator.clipboard.writeText(result.link);
      message.success(wf('invitationLinkCopied'));
    } catch (error) {
      message.error(getErrorMessage(error, wf('couldNotRetrieveLink')));
    } finally {
      setCopyingLink(false);
    }
  };

  const firstChannel = deal.channels?.[0];
  const subMeta = [
    firstChannel?.username ? `@${firstChannel.username.replace(/^@+/, '')}` : null,
    firstChannel?.platform,
  ].filter(Boolean).join(' · ');

  const connectStatus = deal.connectRequest?.status ?? 'NONE';
  const deliverablesText = deal.proposal
    ? wf('proposedItems', { v0: deal.proposal.deliverables.length })
    : connectStatus === 'SENT'
      ? wf('connectionRequestPending')
      : connectStatus === 'INTERESTED'
        ? wf('interestedReadyForProposal')
        : connectStatus === 'EXPIRED'
          ? wf('connectionExpired')
          : connectStatus === 'WITHDRAWN'
            ? wf('connectionWithdrawn')
            : wf('draftNoProposal');

  const statusTone = final
    ? ['DECLINED', 'CANCELLED'].includes(deal.status) ? 'is-danger' : 'is-success'
    : isCounteroffer || budgetExpired ? 'is-warning'
    : needsBrandConfirm || connectStatus === 'INTERESTED' ? 'is-success'
    : 'is-neutral';

  const step1Done = Boolean(delivery?.sentAt || ['SENT', 'QUEUED', 'PROCESSING'].includes(delivery?.emailStatus ?? '') || accepted || final);
  const step2Done = Boolean(accepted || isCounteroffer || final);
  const step3Done = Boolean(deal.status === 'CONFIRMED' || deal.status === 'ACTIVE' || deal.status === 'COMPLETED');

  return (
    <article id={'crm-deal-' + deal.id} className={`contact-deal contact-invitation-row${needsBrandConfirm ? ' is-needs-confirm' : ''}`}>
      {analysisControl}
      <div className="contact-inv-head">
        <div className="contact-inv-ident">
          <CreatorAvatar size={38} src={avatar} name={name} />
          <div style={{ minWidth: 0 }}>
            <strong>{name}</strong>
            {subMeta && <small>{subMeta}</small>}
          </div>
        </div>
        <span className={`contact-inv-status-pill ${statusTone}`}>
          <i />
          {deal.invitationExpirationReason === 'TIMEOUT' ? wf('responseExpired') : deal.contractStatus === 'DECLINED'
            ? wf('contractDeclined')
            : !deal.proposal && connectStatus === 'INTERESTED'
              ? wf('interestedComposeProposal')
              : !deal.proposal && connectStatus === 'SENT'
                ? wf('connectionPending')
                : view.response}
        </span>
      </div>

      <NegotiationSummary deal={deal} />
      <div className="contact-inv-proposal-box">
        <div className="contact-inv-proposal-left">
          <VideoCameraOutlined style={{ color: '#6d28d9', fontSize: 15, flexShrink: 0 }} />
          <div>
            <span>{wf('proposedItemsLabel490')}</span>
            <strong>{deliverablesText}</strong>
          </div>
        </div>
        <div className="contact-inv-proposal-fee">
          {deal.proposalDraft && wf('draftLabel491')}{deal.proposal ? workflowMoney((deal.lastSentProposal ?? deal.proposal).fee) : '—'}
        </div>
      </div>

      <div className="contact-inv-steps">
        <span className={step1Done ? 'is-done' : ''}>
          <CheckCircleFilled /> {loaded || budgetExpired ? view.dispatch : wf('checking')}
        </span>
        <span className="contact-inv-step-line" />
        <span className={step2Done ? 'is-active' : ''}>
          <ClockCircleOutlined /> {isCounteroffer ? wf('counteroffer') : accepted ? wf('acceptedLabel494') : wf('pending')}
        </span>
        <span className="contact-inv-step-line" />
        <span className={step3Done ? 'is-done' : ''}>
          {step3Done ? <CheckCircleFilled /> : <span className="contact-inv-dot" />} {wf('confirm')}
        </span>
      </div>

      <div className="contact-inv-footer">
        <span className="contact-inv-route-note">
          {loaded ? view.route : status.status === 'error' ? wf('deliveryOptionsUnavailable') : wf('checkingLabel498')}
        </span>
        <div className="contact-invitation-buttons">
          <Button size="small" icon={<EyeOutlined />} type={!readOnly && (needsBrandConfirm || isCounteroffer) ? 'primary' : 'default'} onClick={onOpen}>
            {readOnly ? 'Xem' : loaded || budgetExpired ? view.action : wf('details')}
          </Button>
          {deal.collaborationId && deal.econtractInvitation && deal.status === 'CONFIRMED' &&
            (!readOnly || deal.contractStatus === 'SIGNED') && deal.contractStatus !== 'DECLINED' && (
              <Button size="small" type="primary" onClick={() => onOpenContract(deal.collaborationId!, deal.contractStatus === 'SIGNED')}>
                {deal.contractStatus === 'SIGNED' ? wf('viewContract') :
                  deal.contractStatus === 'WAITING_CREATOR' ? wf('contractStatus') : wf('createContract')}
              </Button>
            )}
          {canCopyManualLink && (
            <Button size="small" loading={copyingLink} onClick={() => void copyManualLink()}>{wf('copyLinkLabel502')}</Button>
          )}
          {resendState.visible && (
            <Tooltip title={!loaded ? wf('loadingDeliveryStatus') : resendState.reason}><span className="contact-resend"><Button size="small" type="primary" icon={<MailOutlined />} loading={resending} disabled={resending || !loaded || !resendState.enabled} onClick={resend}>
              {wf('resendEmail')}
            </Button></span></Tooltip>
          )}
        </div>
      </div>
    </article>
  );
}
