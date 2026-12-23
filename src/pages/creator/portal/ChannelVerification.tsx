import { isAxiosError } from 'axios';
import { CreatorMatch } from './CreatorMatch';
import { wf, workflowLocale } from '../../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, Button, Empty, Modal, notification, Pagination, Radio, Space, Spin, Tag, Typography } from 'antd';
import { MailOutlined, CheckCircleFilled, ExportOutlined, ReloadOutlined } from '@ant-design/icons';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  forgetCooperation, cooperationPath, pendingCooperation, pendingCooperationTarget,
} from '../../../services/cooperationContinuation';
import { dealService } from '../../../services/api/dealService';
import { formatVietnamDate, formatVietnamDateTime } from '../../../utils/dateUtils';
import { claimService } from '../../../services/api/claimService';
import {
  creatorPortalService,
  type ChannelReachItem,
} from '../../../services/api/creatorPortalService';
import CreatorAvatar from '../components/discovery/CreatorAvatar';
import {
  channelVerificationService as verification,
  type ConnectionOption, type LinkedChannel, type OAuthFlow, type OAuthPlatform, type OAuthSession,
} from '../../../services/api/channelVerificationService';
import { getAuthSessionId } from '../../../services/apiClient';
import { getApiErrorCodeMessage, getErrorMessage } from '../../../i18n/workflowErrors';
import { getStoredUser, subscribeAuthSession } from '../../../services/authSession';
import { consentUrl } from '../../../services/channelOAuthContract';
import type { ClaimResponse, ClaimStatus } from '../../../types/api/claim.types';
import ManualChannelClaim, { httpUrl } from './ManualChannelClaim';
import { useChannelMetrics } from './useChannelMetrics';
import type { ChannelMetric } from '../../../services/api/channelMetricsService';

const storageKey = 'creator.channel-oauth';
const tiktokDemoEnabled = import.meta.env.VITE_TIKTOK_SANDBOX_DEMO_METRICS === 'true';
const tiktokDemoEmail = import.meta.env.VITE_TIKTOK_SANDBOX_DEMO_EMAIL?.trim().toLowerCase();
const tiktokDemoEmailHash = import.meta.env.VITE_TIKTOK_SANDBOX_DEMO_EMAIL_SHA256?.trim().toLowerCase();
const tiktokDemoMetrics = { followers: 12_500, averageViews: 8_400 };
const metricStatus = {
  AVAILABLE: '',
  get NO_DATA() { return wf('noDataAvailable'); },
  get PERMISSION_REQUIRED() { return wf('permissionRequired'); },
  get FAILED() { return wf('syncFailed'); },
};
const claimLabels: Record<ClaimStatus, { label: string; color: string }> = {
  PENDING: { get label() { return wf('pendingReview'); }, color: 'warning' },
  APPROVED: { get label() { return wf('approved'); }, color: 'success' },
  REJECTED: { get label() { return wf('decline'); }, color: 'error' },
  REVOKED: { get label() { return wf('revoked'); }, color: 'default' },
};
const matchLabels = {
  get AVAILABLE() { return wf('availableToLink'); },
  get CAN_CREATE() { return wf('authorizedANewProfileCanBeCreated'); },
  get ALREADY_LINKED() { return wf('linkedToYou'); },
  get UNMATCHED() { return wf('channelIDMismatch'); },
  get UNAVAILABLE() { return wf('ownershipOrEligibilityConflict'); },
  get INSUFFICIENT_EVIDENCE() { return wf('insufficientProofOfAccessSubmitEvidenceManually'); },
};
const linkActions: Partial<Record<keyof typeof matchLabels, string>> = {
  get AVAILABLE() { return wf('linkChannel'); },
  get CAN_CREATE() { return wf('createAndLink'); },
  get ALREADY_LINKED() { return wf('verifyAgain'); },
};
const matchReasons = {
  get CHANNEL_PLATFORM_ALREADY_LINKED() { return wf('unlinkTheCurrentChannelOnThisPlatform'); },
  get CHANNEL_NOT_FOUND() { return wf('channelIDDoesNotMatchTheProfile'); },
  get UNSTABLE_CHANNEL_ID() { return wf('noOfficialChannelIDAvailableForComparison'); },
  get MISSING_PAGE_MANAGEMENT() { return wf('facebookPageAccessRequired'); },
  get TARGET_MISMATCH() { return wf('wrongAccountSelectTheAccountManagingThe'); },
  get OWNERSHIP_CONFLICT() { return wf('alreadyLinkedOrAccessMismatchCheckThe'); },
};

function verificationLabel(channel: LinkedChannel) {
  const proof = channel.verification;
  if (proof?.status === 'SIMULATED') return wf('simulatedVerification');
  if (proof?.status === 'LEGACY_UNVERIFIED') return wf('insufficientEvidence');
  if (proof?.status !== 'VERIFIED') return channel.verifiedByInfluencerMatch
    ? wf('verifiedOnInfluencerMatch') : wf('unverified');
  if (proof.method === 'TIKTOK_OAUTH_PRODUCTION') return wf('verifiedTikTok');
  return proof.environment === 'SANDBOX' ? wf('verifiedTikTokSandbox')
    : proof.environment === 'MANUAL' ? wf('verifiedManualReview')
    : wf('verifiedPlatformAPI');
}

interface PendingOAuth {
  id: string;
  expiresAt: string;
  authSessionId: string;
  flow: OAuthFlow;
}

function readPendingOAuth(): PendingOAuth | null {
  try {
    const pending = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') as PendingOAuth | null;
    return pending?.authSessionId === getAuthSessionId() && typeof pending.id === 'string'
        && pending.id && Number.isFinite(Date.parse(pending.expiresAt))
        && ['FACEBOOK_LOGIN', 'INSTAGRAM_LOGIN', 'INSTAGRAM_UNIFIED_LOGIN', 'TIKTOK_LOGIN'].includes(pending.flow)
      ? pending : null;
  } catch {
    return null;
  }
}

function optionLabel(option: ConnectionOption) {
  if (option.platform === 'TIKTOK') return option.environment === 'PRODUCTION' ? 'TikTok' : 'TikTok Sandbox';
  return option.platform === 'FACEBOOK' ? 'Facebook' : 'Instagram';
}

function platformDisplayName(platform: string) {
  const upper = platform.toUpperCase();
  if (upper === 'TIKTOK') return 'TikTok';
  if (upper === 'FACEBOOK') return 'Facebook';
  if (upper === 'INSTAGRAM') return 'Instagram';
  return platform;
}

function PlatformGlyph({ platform }: { platform: OAuthPlatform }) {
  if (platform === 'FACEBOOK') {
    return (
      <span className="cv-plat-icon is-facebook" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22">
          <circle cx="12" cy="12" r="12" fill="#1877F2" />
          <path
            d="M16.671 15.469l.531-3.469h-3.328V9.75c0-.949.465-1.875 1.956-1.875h1.514V4.922s-1.374-.234-2.688-.234c-2.742 0-4.535 1.662-4.535 4.672V12H7.078v3.469h3.043V23.86a12.1 12.1 0 0 0 3.753 0v-8.391h2.797z"
            fill="#FFFFFF"
          />
        </svg>
      </span>
    );
  }
  if (platform === 'INSTAGRAM') {
    return (
      <span className="cv-plat-icon is-instagram" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22">
          <defs>
            <radialGradient id="igGrad" cx="30%" cy="107%" r="150%">
              <stop offset="0%" stopColor="#fdf497" />
              <stop offset="5%" stopColor="#fdf497" />
              <stop offset="45%" stopColor="#fd5949" />
              <stop offset="60%" stopColor="#d6249f" />
              <stop offset="90%" stopColor="#285AEB" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="24" height="24" rx="6.5" fill="url(#igGrad)" />
          <rect x="4.8" y="4.8" width="14.4" height="14.4" rx="4.2" fill="none" stroke="#FFFFFF" strokeWidth="1.7" />
          <circle cx="12" cy="12" r="3.4" fill="none" stroke="#FFFFFF" strokeWidth="1.7" />
          <circle cx="16.3" cy="7.7" r="1.05" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }
  return (
    <span className="cv-plat-icon is-tiktok" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="22" height="22">
        <rect x="0" y="0" width="24" height="24" rx="6.5" fill="#010101" />
        <path
          d="M16.95 8.15a3.7 3.7 0 0 1-2.22-.74v4.92a3.93 3.93 0 1 1-3.39-3.9v2.07a1.9 1.9 0 1 0 1.36 1.82V4.5h2.03c.17 1.36 1.24 2.46 2.62 2.65v1z"
          transform="translate(-0.55 -0.45)"
          fill="#25F4EE"
        />
        <path
          d="M16.95 8.15a3.7 3.7 0 0 1-2.22-.74v4.92a3.93 3.93 0 1 1-3.39-3.9v2.07a1.9 1.9 0 1 0 1.36 1.82V4.5h2.03c.17 1.36 1.24 2.46 2.62 2.65v1z"
          transform="translate(0.55 0.45)"
          fill="#FE2C55"
        />
        <path
          d="M16.95 8.15a3.7 3.7 0 0 1-2.22-.74v4.92a3.93 3.93 0 1 1-3.39-3.9v2.07a1.9 1.9 0 1 0 1.36 1.82V4.5h2.03c.17 1.36 1.24 2.46 2.62 2.65v1z"
          fill="#FFFFFF"
        />
      </svg>
    </span>
  );
}

function ClaimHistory() {
  useTranslation('outreach');
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<{ items: ClaimResponse[]; totalElements: number } | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setError('');
    claimService.getMyClaims(page, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(cause => {
        if (!controller.signal.aborted) setError(getErrorMessage(cause, wf('couldNotLoadClaims')));
      });
    return () => controller.abort();
  }, [page, retry]);

  return (
    <section className="cv-claims-section">
      <div className="cv-section-head">
        <div className="cv-section-title-wrap">
          <h2>{wf('channelClaims')}</h2>
          {result && <span className="cv-count-pill">{result.totalElements}</span>}
        </div>
        <button type="button" className="cv-text-refresh" onClick={() => setRetry(value => value + 1)}>
          {wf('reloadList')}
        </button>
      </div>
      <div className="cv-claims-card">
        {error ? (
          <div style={{ padding: 16 }}><Alert type="error" showIcon title={error} /></div>
        ) : !result ? (
          <div style={{ padding: 24, textAlign: 'center' }}><Spin /></div>
        ) : result.items.length === 0 ? (
          <div style={{ padding: 24 }}><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={wf('noClaimsSubmitted')} /></div>
        ) : (
          <>
            <div className="cv-claims-rows">
              {result.items.map(claim => (
                <div key={claim.id} className="cv-claim-row">
                  <div className="cv-claim-left">
                    <strong className="cv-claim-name">
                      {claim.creatorName || claim.creatorHandle || wf('channelID') + claim.creatorId}
                    </strong>
                    {claim.submittedAt && (
                      <span className="cv-claim-time">{formatVietnamDateTime(claim.submittedAt)}</span>
                    )}
                  </div>
                  <div className="cv-claim-reason">
                    {(claim.revokeReason || claim.reason) ? wf('reason', { v0: claim.revokeReason ?? claim.reason }) : '—'}
                  </div>
                  <div className="cv-claim-status">
                    <Tag color={claimLabels[claim.status].color} style={{ margin: 0, borderRadius: 999, fontWeight: 600 }}>
                      {claimLabels[claim.status].label}
                    </Tag>
                  </div>
                </div>
              ))}
            </div>
            {result.totalElements > 10 && (
              <div className="cv-claims-pagination">
                <Pagination current={page + 1} total={result.totalElements} pageSize={10} showSizeChanger={false}
                  hideOnSinglePage onChange={value => setPage(value - 1)} />
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

interface Props {
  canVerify: boolean;
  canViewClaims: boolean;
  linked: LinkedChannel[] | null;
  linkedError: string;
  reloadLinked: (signal?: AbortSignal) => Promise<LinkedChannel[] | null>;
}

export default function ChannelVerification({ canVerify, canViewClaims, linked, linkedError, reloadLinked }: Props) {
  const { i18n } = useTranslation('outreach');
  const en = i18n.language.startsWith('en');
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const signedInEmail = useSyncExternalStore(subscribeAuthSession, getStoredUser)?.email;
  const email = typeof signedInEmail === 'string' ? signedInEmail.trim().toLowerCase() : '';
  const [matchedDemoEmail, setMatchedDemoEmail] = useState<string | null>(null);
  const canShowDemoMetrics = tiktokDemoEnabled && !!email
    && (tiktokDemoEmailHash ? email === matchedDemoEmail : email === tiktokDemoEmail);

  useEffect(() => {
    if (!tiktokDemoEnabled || !tiktokDemoEmailHash || !email || !globalThis.crypto?.subtle) return;
    let current = true;
    void crypto.subtle.digest('SHA-256', new TextEncoder().encode(email))
      .then(digest => {
        if (!current) return;
        const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
        setMatchedDemoEmail(hash === tiktokDemoEmailHash ? email : null);
      })
      .catch(() => { if (current) setMatchedDemoEmail(null); });
    return () => { current = false; };
  }, [email]);
  const [dismissed, setDismissed] = useState(false);
  const invitationToken = dismissed ? null : pendingCooperation();
  const [contextRefresh, refreshContext] = useState(0);
  const [opening, setOpening] = useState(false);
  const [highlight, setHighlight] = useState<string>();
  const [reviewing, setReviewing] = useState(false);
  const [expired, setExpired] = useState(false);
  const [openError, setOpenError] = useState('');

  const invitationTarget = pendingCooperationTarget();
  const [options, setOptions] = useState<ConnectionOption[] | null>(null);
  const [optionsError, setOptionsError] = useState('');
  const [optionsRetry, setOptionsRetry] = useState(0);
  const [pending, setPending] = useState(readPendingOAuth);
  const [returnHint, setReturnHint] = useState(() => params.get('oauth'));
  const [session, setSession] = useState<OAuthSession | null>(null);
  const [selection, setSelection] = useState<{ sessionId: string; accountId: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [statusRetry, setStatusRetry] = useState(0);
  const [working, setWorking] = useState('');
  const busy = useRef(false);
  const [error, setError] = useState('');
  const [notifications, notificationHolder] = notification.useNotification();
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!notice) return;
    notifications.success({
      key: 'channel-verification',
      title: notice,
      placement: 'topRight',
      duration: 5,
      role: 'status',
    });
    setNotice('');
  }, [notice, notifications]);
  const [unlinkTarget, setUnlinkTarget] = useState<LinkedChannel | null>(null);
  const [unlinkError, setUnlinkError] = useState('');
  const [manual, setManual] = useState<{ platform?: OAuthPlatform; query?: string } | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [reachMap, setReachMap] = useState<Record<string, ChannelReachItem>>({});
  const channelMetrics = useChannelMetrics(canVerify, linked);
  useEffect(() => {
    if (!canVerify) return;
    const controller = new AbortController();
    void creatorPortalService.fetchAggregatedReach(controller.signal).then((data) => {
      if (controller.signal.aborted || !data?.platformBreakdown) return;
      const next: Record<string, ChannelReachItem> = {};
      for (const item of data.platformBreakdown) {
        if (item.channelId) next[item.channelId] = item;
      }
      setReachMap(next);
    });
    return () => controller.abort();
  }, [canVerify, linked]);
  const [invitationContext, setInvitationContext] = useState<{
    status: string;
    channels?: { creatorId: string; platform: string; username: string }[];
  } | null>(null);
  const [invitationContextError, setInvitationContextError] = useState('');
  const targetChannel = invitationContext?.channels?.find(
    channel => channel.creatorId === invitationTarget?.creatorId
      && channel.platform === invitationTarget?.platform,
  );
  const invitationTargetId = invitationTarget?.creatorId;
  const targetId = targetChannel?.creatorId;
  const targetLinked = linked?.find(channel => channel.id === targetId &&
    (channel.verifiedByInfluencerMatch || channel.verification?.status === 'VERIFIED'));
  const pendingOAuth = !!pending;
  const hasTarget = !!targetLinked;
  const ready = invitationContext?.status === 'READY' && !!targetChannel && !invitationContextError;
  const needsLink = invitationContext?.status === 'NEEDS_CHANNEL_VERIFICATION' && !!targetChannel && !targetLinked;
  const linkedIds = linked?.map(channel => channel.id).join(',');
  const manualInvitation = invitationToken && targetChannel && invitationContext?.status === 'NEEDS_CHANNEL_VERIFICATION'
    ? { token: invitationToken, target: targetChannel } : undefined;
  const canOpenManual = !invitationToken || !!manualInvitation;

  useEffect(() => {
    const returned = ['return', 'cancelled', 'conflict'].includes(params.get('oauth') ?? '');
    const openClaim = params.get('claim') === 'new';
    if (!returned && !openClaim) return;
    if (returned && !readPendingOAuth()) setError(wf('sessionNotFoundForThisAccountStart'));
    if (openClaim && canVerify && canOpenManual) setManual({});
    if (openClaim && invitationToken && !invitationContext && !invitationContextError && !returned) return;
    const nextParams = new URLSearchParams(params);
    if (returned) nextParams.delete('oauth');
    if (openClaim) nextParams.delete('claim');
    setParams(nextParams, { replace: true });
  }, [canVerify, canOpenManual, invitationContext, invitationContextError, invitationToken, params, setParams]);

  useEffect(() => {
    if (!canVerify) return;
    const controller = new AbortController();
    setOptionsError('');
    verification.options(controller.signal)
      .then(items => { if (!controller.signal.aborted) setOptions(items); })
      .catch(cause => {
        if (!controller.signal.aborted) setOptionsError(getErrorMessage(cause, wf('couldNotLoadVerificationMethods')));
      });
    return () => controller.abort();
  }, [canVerify, optionsRetry]);

  useEffect(() => {
    if (!canVerify || !invitationToken) {
      setInvitationContext(null);
      setInvitationContextError('');
      return;
    }
    let active = true;
    const auth = getAuthSessionId();
    const current = () => active && pendingCooperation() === invitationToken && auth === getAuthSessionId();
    async function check() {
      if (!invitationToken) return;
      try {
        const result = await dealService.invitationContext(invitationToken);
        if (!current()) return;
        setInvitationContext(result);
        setInvitationContextError('');
        if (result.status === 'READY') {
          if (reviewing) {
            setReviewing(false);
            setHistoryVersion(value => value + 1);
            setHighlight(invitationTargetId);
          }
          if (!hasTarget && !pendingOAuth) await reloadLinked();
        }
        if (result.status === 'NEEDS_CHANNEL_VERIFICATION' && canViewClaims && invitationTargetId) {
          const claims = await claimService.getMyClaims(0).catch(() => null);
          if (current() && claims) setReviewing(claims.items.some(item =>
            item.creatorId === invitationTargetId && item.status === 'PENDING'));
        }
      } catch (cause) {
        if (!current()) return;
        setInvitationContext(null);
        if (isAxiosError(cause) && (cause.response?.status === 410 ||
            ['INVITATION_BUDGET_EXPIRED', 'INVITATION_EXPIRED', 'INVITATION_ALREADY_PROCESSED'].includes(cause.response?.data?.code) ||
            cause.response?.data?.message === 'Invitation expired, replaced or no longer open')) {
          setExpired(true);
          forgetCooperation();
        } else setInvitationContextError(getErrorMessage(cause, wf('couldNotCheckChannelReopenInvitation')));
      }
    }
    void check();
    const again = () => { if (!document.hidden) refreshContext(value => value + 1); };
    window.addEventListener('focus', again);
    document.addEventListener('visibilitychange', again);
    const timer = reviewing && !ready ? window.setInterval(again, 15000) : undefined;
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', again);
      document.removeEventListener('visibilitychange', again);
    };
  }, [canVerify, canViewClaims, invitationToken, invitationTargetId, linkedIds, contextRefresh, reviewing, ready, reloadLinked, hasTarget, pendingOAuth]);

  useEffect(() => {
    if (!highlight) return;
    const timer = window.setTimeout(() => setHighlight(undefined), 3000);
    return () => clearTimeout(timer);
  }, [highlight]);

  const openInvitation = async () => {
    if (!invitationToken || !ready || busy.current) return;
    const auth = getAuthSessionId();
    busy.current = true;
    setOpening(true);
    setOpenError('');
    try {
      const result = await dealService.continueInvitation(invitationToken);
      if (auth !== getAuthSessionId() || pendingCooperation() !== invitationToken) return;
      if (!result.dealId) throw new Error(wf('unableToOpenProposalCheckChannelAccess'));
      forgetCooperation();
      navigate('/creator/bookings', { state: { cooperationDealId: result.dealId } });
    } catch (cause) {
      setOpenError(getErrorMessage(cause, wf('unableToOpenProposalCheckChannelAccess')));
      refreshContext(value => value + 1);
    } finally {
      busy.current = false;
      setOpening(false);
    }
  };

  function clearPending() {
    sessionStorage.removeItem(storageKey);
    setPending(null);
    setReturnHint(null);
    setSession(null);
    setSelection(null);
    setChecking(false);
  }

  useEffect(() => {
    if (!canVerify || !pending) return;
    const controller = new AbortController();
    setChecking(true);
    // Let the BE report COMPLETED even if the initial consent window has since expired.
    verification.readSession(pending.id, pending.flow, controller.signal)
      .then(async result => {
        if (controller.signal.aborted || pending.authSessionId !== getAuthSessionId()) return;
        if (result.status === 'COMPLETED') {
          const updated = await reloadLinked(controller.signal);
          if (controller.signal.aborted || pending.authSessionId !== getAuthSessionId()) return;
          if (!updated
              || (pending.flow === 'TIKTOK_LOGIN' && !result.creatorId)
              || (result.creatorId && !updated.some(channel => channel.id === result.creatorId))) {
            setError(wf('verificationCompleteReloadToSeeLinkedChannels'));
            return;
          }
          clearPending();
          setError('');
          setNotice(wf('channelLinkedSuccessfully'));
          setHighlight(result.creatorId);

          refreshContext(value => value + 1);
        } else {
          setSession(result);
          setSelection(current => result.status === 'READY' && current?.sessionId === result.sessionId
            && result.accounts.some(account => account.accountId === current.accountId
              && !!linkActions[account.matchStatus]) ? current : null);
        }
      })
      .catch(cause => {
        if (!controller.signal.aborted && pending.authSessionId === getAuthSessionId()) {
          setSession(null);
          setSelection(null);
          setError(getErrorMessage(cause, wf('unableToReadSessionReloadOrStart')));
        }
      })
      .finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, [canVerify, pending, reloadLinked, statusRetry]);

  const canUsePlatform = (platform: OAuthPlatform) => !invitationToken
    || (targetChannel?.platform === platform && invitationContext?.status === 'NEEDS_CHANNEL_VERIFICATION');
  const checkingInvitation = !!invitationToken && !invitationContext && !invitationContextError;
  const selectableAccounts = canVerify && pending && pending.flow !== 'TIKTOK_LOGIN'
    && session?.status === 'READY' && session.sessionId === pending.id
    ? session.accounts.filter(account => !!linkActions[account.matchStatus]
      && canUsePlatform(session.platform) && (!invitationToken || account.creatorId === targetChannel?.creatorId))
    : [];
  const selectedAccount = selection && selection.sessionId === session?.sessionId
    ? selectableAccounts.find(account => account.accountId === selection.accountId) : undefined;

  function reauthorizationTarget(option: ConnectionOption) {
    if (invitationToken) return undefined;
    const channels = (linked ?? []).filter(channel => channel.platform.toUpperCase() === option.platform);
    if (channels.length !== 1) return undefined;
    const channel = channels[0];
    if (option.platform === 'TIKTOK' && option.environment === 'PRODUCTION') return channel.id;
    const snapshot = channelMetrics.byChannel[channel.id];
    return snapshot?.syncAvailable && ['NOT_AUTHORIZED', 'REAUTH_REQUIRED'].includes(snapshot.syncStatus)
      ? channels[0].id : undefined;
  }

  async function start(option: ConnectionOption, existingChannelId?: string) {
    const flow = option.oauthFlow;
    if (busy.current || !option.available || !flow || !canUsePlatform(option.platform)) return;
    busy.current = true;
    setWorking(optionLabel(option));
    setNotice('');
    setError('');
    const authSessionId = getAuthSessionId();
    try {
      if (invitationToken && (!invitationTarget || !targetChannel
          || targetChannel.platform !== option.platform)) {
        throw new Error(wf('selectTheTargetChannelFromTheInvitation'));
      }
      const startContext = invitationToken && targetChannel
        ? { creatorId: targetChannel.creatorId, cooperationInvitationToken: invitationToken }
        : { creatorId: existingChannelId };
      const result = await verification.start({ ...option, oauthFlow: flow }, startContext);
      if (getAuthSessionId() !== authSessionId) return;
      const url = consentUrl(result.authorizationUrl, flow, window.location.origin);
      if (!result.sessionId || !Number.isFinite(Date.parse(result.expiresAt))) {
        throw new Error(wf('invalidNewSession'));
      }
      sessionStorage.setItem(storageKey, JSON.stringify({ id: result.sessionId, expiresAt: result.expiresAt,
        authSessionId, flow, targetCreatorId: startContext.creatorId ?? null }));
      window.location.assign(url);
    } catch (cause) {
      setError(getErrorMessage(cause, wf('cannotStartVerificationRetryOrSubmitEvidence')));
    } finally {
      busy.current = false;
      setWorking('');
    }
  }

  async function confirm() {
    if (!pending || !selectedAccount || checking || busy.current
        || pending.authSessionId !== getAuthSessionId()) return;
    const accountId = selectedAccount.accountId;
    busy.current = true;
    setWorking(accountId);
    setNotice('');
    setError('');
    try {
      const channelId = await verification.confirm(pending.id, accountId);
      if (pending.authSessionId !== getAuthSessionId()) return;
      const updated = await reloadLinked();
      if (pending.authSessionId !== getAuthSessionId()) return;
      if (!updated?.some(channel => channel.id === channelId)) {
        setSession(null);
        setError(wf('verificationCompleteReloadToSeeLinkedChannels'));
        return;
      }
      clearPending();
      setNotice(wf('channelLinkedSuccessfully'));
      setHighlight(channelId);

      refreshContext(value => value + 1);
    } catch (cause) {
      if (pending.authSessionId === getAuthSessionId()) {
        setError(getErrorMessage(cause, wf('linkUnconfirmedRefreshChannelsBeforeRetrying')));
        setStatusRetry(value => value + 1);
      }
    } finally {
      busy.current = false;
      setWorking('');
    }
  }

  async function unlinkChannel() {
    if (!unlinkTarget || busy.current) return;
    const accountSession = getAuthSessionId();
    const channel = unlinkTarget;
    busy.current = true;
    setWorking('unlink');
    setUnlinkError('');
    setNotice('');
    try {
      await verification.unlink(channel.id);
      if (accountSession !== getAuthSessionId()) return;
      if (pending && (pending.flow === 'TIKTOK_LOGIN' ? 'TIKTOK' : session?.platform) === channel.platform) {
        clearPending();
      } else if (pending) {
        setStatusRetry(value => value + 1);
      }
      setUnlinkTarget(null);
      setHistoryVersion(value => value + 1);

      setNotice(wf('channelUnlinked'));
      await reloadLinked();
    } catch (cause) {
      if (accountSession === getAuthSessionId())
        setUnlinkError(getErrorMessage(cause, wf('unlinkingUnconfirmedRefreshChannelsBeforeRetrying')));
    } finally {
      busy.current = false;
      setWorking('');
    }
  }

  async function cancelSession() {
    if (!pending || busy.current) return;
    const current = pending;
    busy.current = true;
    setWorking('cancel');
    setError('');
    try {
      const result = await verification.cancel(current.id, current.flow);
      if (current.authSessionId !== getAuthSessionId()) return;
      if (result.status === 'COMPLETED') {
        const updated = await reloadLinked();
        if (current.authSessionId !== getAuthSessionId()) return;
        if (!updated) throw new Error(wf('sessionCompleteReloadChannels'));
        setNotice(wf('sessionCompletedBeforeCancellationChannelRemainsLinked'));
      } else setNotice(wf('verificationCancelled'));
      clearPending();
    } catch (cause) {
      if (current.authSessionId === getAuthSessionId())
        setError(getErrorMessage(cause, wf('cancellationFailedCheckSessionBeforeRestarting')));
    } finally {
      busy.current = false;
      setWorking('');
    }
  }

  const verifiedChannels = (linked ?? []).filter(c => c.verifiedByInfluencerMatch || c.verification?.status === 'VERIFIED');
  const verifiedPlatforms = [...new Set(verifiedChannels.map(c => c.platform))];
  const fmtMetric = (n?: number | null) => {
    if (n == null || !Number.isFinite(n)) return '—';
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return n.toLocaleString(workflowLocale());
  };
  const renderMetric = (metric?: ChannelMetric, previous?: number | null, emptyLabel = metricStatus.NO_DATA) => {
    const fallback = previous != null && previous > 0 ? previous : null;
    const value = metric?.value ?? fallback;
    const state = !metric || metric.status === 'NO_DATA' ? emptyLabel : metricStatus[metric.status];
    const source = metric?.source === 'CRAWLER' ? wf('dataCollectionService')
      : metric?.source === 'PLATFORM_API' ? wf('platformAPI') : wf('savedData');
    const collected = metric?.updatedAt ? formatVietnamDateTime(metric.updatedAt) : '';
    return value == null ? <strong>{state || emptyLabel}</strong> : <>
      <strong>{fmtMetric(value)}</strong>
      <small style={{ display: 'block', color: '#667085' }}>
        {[source, collected].filter(Boolean).join(' · ')}
      </small>
      {metric && metric.status !== 'AVAILABLE' && (metric.status !== 'NO_DATA' || emptyLabel === metricStatus.NO_DATA)
        && state && <small style={{ display: 'block' }}>{state}</small>}
    </>;
  };

  const verificationHint = session?.status === 'FAILED' && returnHint === 'cancelled'
    ? (en ? 'I cancelled authorization. What now?' : 'Tôi đã hủy cấp quyền, cần làm gì tiếp?')
    : session?.status === 'EXPIRED'
      ? (en ? 'My session expired. How do I retry?' : 'Phiên xác minh hết hạn, tôi cần làm gì?')
      : targetChannel ? (en ? 'How can I verify the invited channel?' : 'Tôi cần xác minh kênh được mời thế nào?') : undefined;
  return (
    <div className="cv-page">
      {notificationHolder}
      {canVerify && <CreatorMatch type="CHANNEL"
        id={session?.sessionId}
        title={targetChannel?.username ?? session?.platform}
        hint={verificationHint} />}
      {expired && <Alert type="warning" showIcon closable title={wf('invUnavailable')} />}
      {canVerify && invitationToken && <section role="status" className={'cv-invite-banner' +
        (ready ? ' is-ready' : reviewing || invitationContextError ? ' is-warning' : '')}>
        {targetLinked ? <CreatorAvatar size={48} src={targetLinked.avatarUrl ?? undefined} name={targetLinked.displayName ?? undefined} />
          : ready ? <CheckCircleFilled /> : <MailOutlined />}
        <div className="cv-invite-copy">
          <strong>{ready ? wf('channelLinkedSuccessfully') : wf('verifyingAChannelForAnInvitation')}</strong>
          {invitationTarget && <b>{invitationTarget.platform} · @{(targetChannel?.username || invitationTarget.username).replace(/^@+/, '')}</b>}
          <span>{invitationContextError || (ready ? wf('invReady') : checkingInvitation ? wf('checking')
            : invitationContext?.status === 'ACCOUNT_MISMATCH' ? wf('recipientAccountMismatch')
            : invitationContext?.status === 'OWNERSHIP_CONFLICT' ? wf('channelLinkedToAnotherProfile')
            : !invitationTarget ? wf('selectAChannelOnTheInvitationFirst') : !targetChannel ? wf('channelNoLongerIncludedCheckInvitation')
            : targetLinked ? wf('invMore') : reviewing ? wf('invPending') : wf('linkTheInvitedChannelToViewAnd'))}</span>
          {openError && <span role="alert">{openError}</span>}
        </div>
        <div className="cv-invite-buttons">
          {ready ? <Button type="primary" loading={opening} onClick={() => void openInvitation()}>{wf('invOpen')} →</Button>
            : needsLink && !pending && !reviewing ? <>
              {options?.filter(o => o.platform === targetChannel.platform).map(o =>
                <Button key={o.platform} type="primary" loading={working === optionLabel(o)}
                  disabled={!o.available || !!working} onClick={() => void start(o)}>
                  {wf('verifyPlatform', { name: platformDisplayName(o.platform) })}
                </Button>)}
              <Button disabled={!!working} onClick={() => setManual({})}>{wf('manualVerification')}</Button>
            </> : !pending && !checkingInvitation && <Button onClick={() => navigate(cooperationPath())}>{wf('backToInvitation')}</Button>}
          {!ready && !pending && <Button type="text" icon={<ReloadOutlined />} onClick={() => {
            refreshContext(value => value + 1); void reloadLinked();
          }}>{wf('invCheck')}</Button>}
          <Button type="text" disabled={opening || !!pending || !!working} aria-label={wf('invDismiss')}
            onClick={() => { forgetCooperation(); setDismissed(true); }}>×</Button>
        </div>
      </section>}

      <section className="cv-hero-card">
        <div className="cv-hero-left">
          <div className="cv-hero-title-row">
            <h1>{wf('linkedChannelsOwnershipVerification')}</h1>
            <span className={`cv-ready-pill${verifiedChannels.length > 0 ? ' is-ready' : ''}`}>
              <i /> {verifiedChannels.length > 0 ? wf('profileReady') : wf('awaitingVerification')}
            </span>
          </div>
          <p>{wf('verifyChannelAccessToSyncMetricsAnd')}</p>
        </div>

        {canVerify && (
          <div className="cv-hero-right">
            <div className="cv-hero-stat">
              <span>{wf('verifiedChannels')}</span>
              <strong>{verifiedChannels.length} {wf('channels')}</strong>
            </div>
            <div className="cv-hero-stat">
              <span>{wf('activePlatforms')}</span>
              <strong className="is-purple">
                {verifiedPlatforms.length ? verifiedPlatforms.map(platformDisplayName).join(', ') : wf('none')}
              </strong>
            </div>
            <div className="cv-hero-stat">
              <span>{wf('profileStatus')}</span>
              <strong className={verifiedChannels.length > 0 ? 'is-green' : ''}>
                {verifiedChannels.length > 0 ? wf('eligible') : wf('awaitingVerification')}
              </strong>
            </div>
          </div>
        )}
      </section>

      {canVerify && (!invitationToken || pending || error || optionsError) && (
        <section className="cv-connect-card">
          {!invitationToken && <div className="cv-connect-head">
            <div>
              <h2>{wf('linkVerifyAnotherChannel')}</h2>
              <p>{wf('authorizeAccessViaThePlatformOrSubmit')}</p>
            </div>
            <div className="cv-connect-head-actions">
              <Button disabled={!!working || !canOpenManual} onClick={() => setManual({})}>
                {wf('manualVerification')}
              </Button>
              <Button icon={<ReloadOutlined />} onClick={() => void reloadLinked()}>
                {wf('refreshChannels')}
              </Button>
            </div>
          </div>}

          {error && <Alert showIcon type="error" title={error} />}
          {optionsError && <Alert showIcon type="error" title={optionsError} action={
            <Button onClick={() => setOptionsRetry(value => value + 1)}>{wf('retry')}</Button>
          } />}
          {!pending && !invitationToken && (
            options ? (
              <div className="cv-platform-grid">
                {options.filter(option => !invitationToken || option.platform === targetChannel?.platform).map(option => {
                  const alreadyVerified = verifiedPlatforms.includes(option.platform);
                  const existingChannel = reauthorizationTarget(option);
                  const linkedChannel = (linked ?? []).find(c => c.platform.toUpperCase() === option.platform);
                  const label = optionLabel(option);
                  const tileTitle = platformDisplayName(option.platform);
                  const subText = linkedChannel
                    ? `@${(linkedChannel.userName || linkedChannel.externalId).replace(/^@+/, '')}`
                    : alreadyVerified
                      ? wf('verifiedLinkMore')
                      : wf('notLinked');
                  const btnLabel = existingChannel
                    ? wf('verifyAgain')
                    : alreadyVerified
                      ? wf('linkMore')
                      : wf('verifyPlatform', { name: label });

                  return (
                    <div key={option.platform} className={`cv-platform-tile${alreadyVerified ? ' is-verified' : ''}`}>
                      <PlatformGlyph platform={option.platform} />
                      <div className="cv-platform-meta">
                        <div className="cv-platform-name">
                          <strong>{tileTitle}</strong>
                          {alreadyVerified && <CheckCircleFilled style={{ color: '#10b981', fontSize: 13 }} />}
                        </div>
                        <span>{subText}</span>
                      </div>
                      <Button
                        type={alreadyVerified ? 'default' : 'primary'}
                        shape="round"
                        loading={working === label}
                        disabled={!option.available || !!working || !canUsePlatform(option.platform)}
                        title={option.available ? undefined
                          : option.unavailableReason === 'NOT_CONFIGURED' ? wf('setupIncomplete')
                          : wf('disabledInThisEnvironment')}
                        onClick={() => void start(option, existingChannel)}
                      >
                        {btnLabel}
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : !optionsError ? (
              <div style={{ padding: '12px 0' }}><Spin size="small" /></div>
            ) : null
          )}

          {!pending && options && !options.some(option => option.available) && (
            <Typography.Text type="secondary">{wf('platformVerificationUnavailable')}</Typography.Text>
          )}
          {pending && <>
            {checking && <Spin size="small" />}
            {(session?.status === 'NEW' || session?.status === 'EXCHANGING') && <Alert type="info" showIcon title={wf('waitingForAuthorization')} />}
            {session?.status === 'FAILED' && (
              <Alert
                type="warning"
                showIcon
                title={
                  getApiErrorCodeMessage(session.failureCode) ?? (
                    returnHint === 'cancelled' ? wf('authorizationCancelledRestartWhenReady')
                    : returnHint === 'conflict' ? wf('channelOrSessionMismatchCheckAccountAnd')
                    : wf('authorizationIncompleteRetryOrSubmitEvidenceManually')
                  )
                }
                action={canOpenManual ? (
                  <Button size="small" disabled={!!working} onClick={() => setManual({
                    platform: pending.flow === 'TIKTOK_LOGIN' ? 'TIKTOK' : session.platform,
                    query: targetChannel?.username?.replace(/^@+/, '') ?? '',
                  })}>{wf('manualVerification')}</Button>
                ) : undefined}
              />
            )}
            {session?.status === 'EXPIRED' && (
              <Alert
                type="warning"
                showIcon
                title={wf('sessionExpiredRestartVerification')}
                action={canOpenManual ? (
                  <Button size="small" disabled={!!working} onClick={() => setManual({
                    platform: pending.flow === 'TIKTOK_LOGIN' ? 'TIKTOK' : session.platform,
                    query: targetChannel?.username?.replace(/^@+/, '') ?? '',
                  })}>{wf('manualVerification')}</Button>
                ) : undefined}
              />
            )}
            {session?.status === 'READY' && pending.flow === 'TIKTOK_LOGIN' && <>
              <Alert type="warning" showIcon
                title={invitationToken
                  ? wf('tiktokCouldNotMatchThisAccountTo')
                  : wf('tiktokAuthorizedButChannelIDUnmatchedCancel')}
                description={session.account?.username || session.account?.displayName} />
              <Button disabled={!!working || !canOpenManual} onClick={() => setManual({
                platform: 'TIKTOK', query: session.account?.username ?? '',
              })}>{wf('continueManually')}</Button>
            </>}
            {session?.status === 'READY' && pending.flow !== 'TIKTOK_LOGIN' && (
              session.accounts.length ? <Space orientation="vertical" style={{ width: '100%' }}>
                <Typography.Text strong id="oauth-channel-choice">{wf('selectAuthorizedChannel')}</Typography.Text>
                <Radio.Group name="oauth-account" aria-labelledby="oauth-channel-choice"
                  value={selectedAccount?.accountId ?? ''} disabled={checking || !!working}
                  style={{ width: '100%' }}
                  onChange={event => {
                    const accountId = event.target.value;
                    if (selectableAccounts.some(account => account.accountId === accountId)) {
                      setSelection({ sessionId: session.sessionId, accountId });
                    }
                  }}>
                  <Space orientation="vertical" style={{ width: '100%' }}>
                    {session.accounts.map(account => {
                      const canSelect = selectableAccounts.includes(account);
                      const canSubmitEvidence = account.matchStatus === 'INSUFFICIENT_EVIDENCE'
                        && (!!account.creatorId || account.matchReason === 'UNSTABLE_CHANNEL_ID');
                      const wrongTarget = !!invitationToken && !!targetChannel && !!linkActions[account.matchStatus]
                        && account.creatorId !== targetChannel.creatorId;
                      const reason = wrongTarget ? matchReasons.TARGET_MISMATCH
                        : (account.matchReason && matchReasons[account.matchReason]) || matchLabels[account.matchStatus];
                      return <div className="creator-mini-row" key={account.accountId}
                        style={{ flexWrap: 'wrap', gap: 8 }}>
                        <Radio value={account.accountId} disabled={canSelect ? undefined : true}
                          style={{ flex: '1 1 180px', minWidth: 0, marginInlineEnd: 0 }}>
                          <span style={{ display: 'flex', flexDirection: 'column', gap: 2, overflowWrap: 'anywhere' }}>
                            <Typography.Text strong>{account.name || account.username || account.accountId}</Typography.Text>
                            <Typography.Text>
                              {account.username && account.name ? '@' + account.username.replace(/^@/, '') + ' · ' : ''}
                              {account.accountId}
                            </Typography.Text>
                            <Typography.Text type="secondary">{reason}</Typography.Text>
                          </span>
                        </Radio>
                        {canSubmitEvidence && <Button disabled={checking || !!working || !canOpenManual} onClick={() => setManual({
                          platform: session.platform, query: account.username ?? account.accountId,
                        })}>{wf('submitEvidence')}</Button>}
                      </div>;
                    })}
                  </Space>
                </Radio.Group>
                {!checking && !checkingInvitation && !selectableAccounts.length && (
                  <Alert
                    type="info"
                    showIcon
                    title={wf('noEligibleChannels')}
                    description={wf('checkEachReasonRefreshSessionRestartAuthorization')}
                    action={canOpenManual ? (
                      <Button size="small" disabled={!!working} onClick={() => setManual({
                        platform: session.platform,
                        query: targetChannel?.username?.replace(/^@+/, '') || session.accounts[0]?.username || '',
                      })}>{wf('continueManually')}</Button>
                    ) : undefined}
                  />
                )}
                <Button type="primary" disabled={!selectedAccount || checking || !!working}
                  loading={!!selectedAccount && working === selectedAccount.accountId} onClick={() => void confirm()}>
                  {selectedAccount ? linkActions[selectedAccount.matchStatus] : wf('linkChannel')}
                </Button>
              </Space> : (
                <Alert
                  showIcon
                  type="warning"
                  title={pending.flow === 'INSTAGRAM_UNIFIED_LOGIN'
                    ? wf('noAuthorizedInstagramAccounts')
                    : session.platform === 'FACEBOOK' ? wf('noFacebookPagesReturned') : wf('noEligibleChannelsReturned')}
                  description={pending.flow === 'INSTAGRAM_UNIFIED_LOGIN'
                    ? wf('cancelAndAuthorizeTheCorrectProfessionalAccount')
                    : session.platform === 'FACEBOOK'
                      ? wf('restartWithPageAccessOrVerifyManually')
                      : undefined}
                  action={canOpenManual ? (
                    <Button size="small" disabled={!!working} onClick={() => setManual({
                      platform: session.platform,
                      query: targetChannel?.username?.replace(/^@+/, '') ?? '',
                    })}>{wf('continueManually')}</Button>
                  ) : undefined}
                />
              )
            )}
            <Space wrap>
              <Button disabled={checking || !!working} onClick={() => {
                setError('');
                setStatusRetry(value => value + 1);
              }}>{wf('refreshSession')}</Button>
              <Button disabled={checking || !!working} loading={working === 'cancel'} onClick={() => void cancelSession()}>
                {wf('cancelVerification')}
              </Button>
            </Space>
          </>}
        </section>
      )}
      {!canVerify && <Alert type="info" showIcon title={wf('youCannotVerifyChannelsWithThisAccount')} />}
      {canVerify && (
        <section className="cv-linked-section">
          <div className="cv-section-head">
            <div className="cv-section-title-wrap">
              <h2>{wf('linkedChannels')}</h2>
              {linked && <span className="cv-count-pill">{linked.length}</span>}
            </div>
            <button
              type="button"
              className="cv-text-refresh"
              onClick={() => {
                refreshContext(value => value + 1);
                channelMetrics.reload();
                void reloadLinked();
              }}
            >
              <ReloadOutlined /> {wf('reloadMetrics')}
            </button>
          </div>

          {linkedError && <Alert type="error" showIcon title={linkedError}
            action={<Button onClick={() => void reloadLinked()}>{wf('retry')}</Button>} />}
          {!linked ? linkedError ? null : (
            <div className="cv-linked-card cv-linked-placeholder"><Spin /></div>
          ) : linked.length === 0 ? (
            <div className="cv-linked-card cv-linked-placeholder">
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={wf('noLinkedChannels')} />
            </div>
          ) : (
            <div className="cv-linked-list">
              {new Set(linked.map(channel => channel.platform.toUpperCase())).size < linked.length
                && <Alert showIcon type="warning" title={wf('removeDuplicatesToKeepOneChannelPer')} />}
              {linked.map(channel => {
                const profile = httpUrl(channel.profileUrl);
                const metrics = reachMap[channel.id];
                const synced = channelMetrics.byChannel[channel.id];
                const showDemoMetrics = canShowDemoMetrics
                  && options?.some(option => option.platform === 'TIKTOK' && option.environment === 'SANDBOX')
                  && channel.platform === 'TIKTOK'
                  && channel.verification?.status === 'VERIFIED'
                  && channel.verification.environment === 'SANDBOX';
                const views = synced?.views;
                const hasViews = views?.status === 'AVAILABLE' && typeof views.value === 'number'
                  && Number.isFinite(views.value) && views.value >= 0
                  && (views.source === 'CRAWLER'
                    || (views.source === 'PLATFORM_API' && views.value === 0 && synced?.videoCount === 0));
                const displayedVideoCount = !showDemoMetrics && hasViews ? synced?.videoCount : null;
                const syncState = synced?.syncAvailable ? synced.syncStatus : null;
                const verifiedAt = channel.verification?.verifiedAt;
                const isChannelVerified = channel.verifiedByInfluencerMatch || channel.verification?.status === 'VERIFIED';
                return (
                  <div key={channel.id} className={highlight === channel.id ? 'cv-linked-card is-new-link' : 'cv-linked-card'}>
                    <div className="cv-linked-identity">
                      <CreatorAvatar
                        size={44}
                        src={(channel.avatarUrl || metrics?.avatarUrl) ?? undefined}
                        name={(channel.displayName || channel.userName) ?? undefined}
                      />
                      <div className="cv-linked-info">
                        <div className="cv-linked-name-row">
                          <strong>{channel.displayName || channel.userName || channel.externalId}</strong>
                          <span className="cv-plat-badge">{platformDisplayName(channel.platform)}</span>
                        </div>
                        <div className="cv-linked-sub">
                          {channel.userName ? `@${channel.userName.replace(/^@+/, '')}` : channel.externalId}
                          {verifiedAt && wf('verified', { v0: formatVietnamDate(verifiedAt) ?? verifiedAt })}
                        </div>
                      </div>
                    </div>

                    <div className="cv-linked-metrics">
                      <div className="cv-metric-col">
                        <span>{wf('followers')}</span>
                        {showDemoMetrics ? <strong>{fmtMetric(tiktokDemoMetrics.followers)}</strong>
                          : renderMetric(synced?.followers,
                            synced?.syncAvailable && channel.platform === 'TIKTOK' ? undefined : metrics?.followers)}
                      </div>
                      <div className="cv-metric-col">
                        <span>{wf('average')}{displayedVideoCount ? ` · ${displayedVideoCount} video` : ''}</span>
                        {showDemoMetrics ? <strong>{fmtMetric(tiktokDemoMetrics.averageViews)}</strong>
                          : hasViews ? renderMetric(views) : <strong>{metricStatus.NO_DATA}</strong>}
                      </div>
                      {showDemoMetrics && <Tag color="purple" style={{ margin: 0 }}>{wf('demoData')}</Tag>}
                      {syncState === 'PENDING' && <Tag color="processing" style={{ margin: 0 }}>{wf('updating')}</Tag>}
                      {(syncState === 'NOT_AUTHORIZED' || syncState === 'REAUTH_REQUIRED')
                        && <Tag color="warning" style={{ margin: 0 }}>{wf('reauthorize')}</Tag>}
                    </div>

                    <div className="cv-linked-actions">
                      <Tag
                        color={channel.verification?.environment === 'SANDBOX' ? 'warning'
                          : isChannelVerified ? 'success' : 'default'}
                        style={{ margin: 0, borderRadius: 999, fontWeight: 600 }}
                      >
                        {isChannelVerified && channel.verification?.environment !== 'SANDBOX'
                          ? `✓ ${verificationLabel(channel)}`
                          : verificationLabel(channel)}
                      </Tag>
                      {profile && (
                        <Button size="small" icon={<ExportOutlined />} href={profile} target="_blank" rel="noreferrer">
                          {wf('openChannel')}
                        </Button>
                      )}
                      <Button type="text" size="small" danger disabled={!!working} onClick={() => { setUnlinkError(''); setUnlinkTarget(channel); }}>
                        {wf('unlinkChannel')}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
      {canViewClaims && <ClaimHistory key={historyVersion} />}
      <Modal title={wf('unlinkChannelLabel716')} open={!!unlinkTarget && canVerify}
        okText={wf('unlinkChannel')} cancelText={wf('keepLinked')} okButtonProps={{ danger: true }}
        confirmLoading={working === 'unlink'} closable={working !== 'unlink'}
        mask={{ closable: working !== 'unlink' }} keyboard={working !== 'unlink'}
        onCancel={() => { if (!busy.current) setUnlinkTarget(null); }} onOk={() => void unlinkChannel()}>
        <p>{wf('unlink')} <strong>{unlinkTarget?.displayName || unlinkTarget?.userName || unlinkTarget?.externalId}</strong>{wf('verificationWillBeRequiredToLinkAgain')}</p>
        {unlinkError && <Alert showIcon type="error" title={unlinkError} />}
      </Modal>
      {manual && canVerify && canOpenManual && <ManualChannelClaim
        key={manualInvitation?.target.creatorId ?? 'portal-claim'}
        initialPlatform={manual.platform} initialQuery={manual.query} invitation={manualInvitation}
        onClose={() => setManual(null)} onSubmitted={() => {
          setManual(null);
          if (invitationToken) setReviewing(true);
          else setNotice(wf('evidenceSubmittedAwaitingReview'));
          setHistoryVersion(value => value + 1);
        }} />}
    </div>
  );
}
