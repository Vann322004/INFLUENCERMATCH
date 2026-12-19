import { wf } from '../../i18n/workflow.ts';
import type { Deal, Delivery } from '../../services/api/dealService';
export const deliveryMethodLabels: Record<string, string> = { get PORTAL_EMAIL() { return wf('inAppEmail'); }, get PORTAL_ONLY() { return wf('inAppNotification'); }, get EMAIL_ONLY() { return wf('contactEmail'); }, get MANUAL_LINK() { return wf('shareManuallyLabel422'); } };

export function emailResendState(deal: Deal, delivery: Delivery | null, readOnly = false) {
  if (deal.invitationExpirationReason === 'BUDGET_EXCEEDED' || delivery?.expirationReason === 'BUDGET_EXCEEDED')
    return { visible: false, reason: wf('expiredBudget'), enabled: false };
  const visible = !!delivery && !['MANUAL_REQUIRED', 'NOT_REQUESTED'].includes(delivery.emailStatus) && !['MANUAL_LINK', 'PORTAL_ONLY'].includes(delivery.deliveryMethod ?? '');
  let reason = '';
  if (['CONFIRMED', 'ACTIVE', 'COMPLETED'].includes(deal.status)) reason = wf('dealConfirmedResponseNoLongerPending');
  else if (readOnly || ['DECLINED', 'CANCELLED'].includes(deal.status)) reason = wf('campaignOrDealClosedResendingUnavailable');
  else if (deal.proposal && deal.acceptedRevision === deal.proposal.revision) reason = wf('alreadyAcceptedNoResendNeeded');
  else if (!delivery) reason = wf('noInvitationToResend');
  else if (delivery.active === false) reason = wf('expiredCancelledOrReplaced');
  else if (['QUEUED', 'PROCESSING'].includes(delivery.emailStatus)) reason = wf('emailQueuedOrSending');
  else if (delivery.emailStatus === 'FAILED') reason = wf('deliveryFailedRetryInInvitationDetails');
  else if (delivery.emailStatus !== 'SENT') reason = wf('noSentEmailToResend');
  else if (delivery.resendUnavailableReason === 'PAYLOAD_UNAVAILABLE') reason = wf('olderDeliveryDataUnavailableCreateANew');
  else if (delivery.resendUnavailableReason === 'PROPOSAL_ACCEPTED') reason = wf('alreadyAcceptedNoResendNeeded');
  else if (delivery.resendUnavailableReason === 'HOURLY_LIMIT') reason = wf('hourlyLimitOfRetriesReachedWillRecheck');
  else if (delivery.resendUnavailableReason === 'COOLDOWN') reason = wf('pleaseWaitEligibilityWillRefreshAutomatically');
  else if (delivery.active !== true || delivery.canResend === undefined) reason = wf('resendEligibilityUnknownRefreshStatus');
  else if (!delivery.canResend) reason = wf('resendUnavailableStatusWillRefreshAutomatically');
  const closed = readOnly || ['CONFIRMED', 'ACTIVE', 'COMPLETED', 'DECLINED', 'CANCELLED'].includes(deal.status)
    || (!!deal.proposal && deal.acceptedRevision === deal.proposal.revision) || delivery?.active === false
    || ['PAYLOAD_UNAVAILABLE', 'PROPOSAL_ACCEPTED', 'STATE_UNAVAILABLE'].includes(delivery?.resendUnavailableReason ?? '');
  return { visible: visible && !closed, reason, enabled: visible && !closed && !reason && delivery?.canResend === true };
}

export function invitationDisplay(deal: Deal, delivery: Delivery | null) {
  const accepted = !!deal.proposal && deal.acceptedRevision === deal.proposal.revision;
  const final = ['CONFIRMED', 'ACTIVE', 'COMPLETED', 'DECLINED', 'CANCELLED'].includes(deal.status);
  const route = !delivery && deal.availableDeliveryMethods?.length ? deal.availableDeliveryMethods.length > 1 ? wf('brandSelectsOnSendOptions', { v0: deal.availableDeliveryMethods.length }) : deliveryMethodLabels[deal.availableDeliveryMethods[0]] ?? wf('checkDeliveryMethod')
    : delivery?.deliveryMethod && deliveryMethodLabels[delivery.deliveryMethod] ? deliveryMethodLabels[delivery.deliveryMethod] : delivery?.emailStatus === 'MANUAL_REQUIRED' ? wf('shareManually')
    : delivery && !['CANCELLED'].includes(delivery.emailStatus) ? deal.masterId ? wf('inAppEmail') : wf('contactEmail')
    : deal.plannedContactChannel === 'IN_APP_PORTAL' || deal.masterId ? wf('inAppEmail')
    : deal.plannedContactChannel === 'SYSTEM_EMAIL_OUTBOX' ? wf('contactEmail')
    : deal.plannedContactChannel === 'MANUAL_SOCIAL_LINK' ? wf('shareManually') : wf('checkDeliveryMethod');
  if (!final && (deal.invitationExpirationReason === 'BUDGET_EXCEEDED' || delivery?.expirationReason === 'BUDGET_EXCEEDED'))
    return { route, dispatch: wf('invitationExpired'), hint: wf('expiredBudget'), response: wf('expiredDueToBudget'), action: wf('reviewAndEdit') };
  let dispatch = !deal.proposal ? wf('noContentYet') : wf('proposalNotSent');
  let hint = !deal.proposal ? wf('completeFeeTermsAndDeliverablesFirst') : wf('savedButNotSent');
  let action = deal.proposal ? wf('reviewSend') : wf('createInvitation');
  if (delivery) {
    switch (delivery.emailStatus) {
      case 'QUEUED': dispatch = wf('emailQueued'); hint = wf('requestReceivedEmailSendingUnconfirmedLabel446'); break;
      case 'PROCESSING': dispatch = wf('sendingEmail'); hint = wf('checkAgainShortly'); break;
      case 'SENT': dispatch = wf('emailSent'); hint = wf('readingAndAcceptanceUnconfirmed'); break;
      case 'FAILED': dispatch = wf('emailFailedLabel449'); hint = delivery.canRetry ? wf('retryAvailable') : wf('openInvitationToCheckRetryOptions'); break;
      case 'MANUAL_REQUIRED': dispatch = wf('shareLinkRequired'); hint = wf('copyAndSendTheLinkYourselfNo'); break;
      case 'NOT_REQUESTED': dispatch = wf('notificationCreated'); hint = wf('brandOptedOutOfEmailReadingAnd'); break;
      case 'CANCELLED': dispatch = wf('emailStopped'); hint = wf('checkCurrentProposalBeforeResending'); break;
      default: dispatch = wf('unknownDeliveryStatus'); hint = wf('openInvitationForCurrentStatus');
    }
    action = delivery.emailStatus === 'MANUAL_REQUIRED' ? wf('shareInvitation') : delivery.emailStatus === 'FAILED' ? wf('resolveDeliveryError') : wf('viewDeliveryStatus');
    if (delivery.active === false && !final && !accepted) { dispatch = wf('inactiveInvitation'); hint = wf('checkCurrentVersionAndReinviteIfNeeded'); action = wf('checkInvitation'); }
  }
  const response = final ? ({ CONFIRMED: wf('collaborationConfirmed'), ACTIVE: wf('inProgress'), COMPLETED: wf('completedLabel466'), DECLINED: wf('creatorDeclined'), CANCELLED: wf('dealCancelled') }[deal.status] ?? wf('checkStatus'))
    : deal.proposal?.kind === 'COUNTEROFFER' ? wf('creatorProposedChanges') : accepted ? wf('creatorAcceptedAwaitingBrandConfirmation')
    : delivery ? wf('creatorAcceptancePending') : wf('noResponseRequested');
  if (final) { action = wf('viewDeal'); hint = deal.status === 'CONFIRMED' ? wf('deliveryStatusDoesNotAffectConfirmation') : wf('negotiationsClosedViewDetailsForReference'); }
  else if (deal.proposal?.kind === 'COUNTEROFFER') action = wf('viewChanges');
  else if (accepted) action = wf('confirmCollaboration');
  return { route, dispatch, hint, response, action };
}
