import { wf, workflowLocale } from '../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import { FileTextOutlined, ReloadOutlined, InstagramOutlined, FacebookFilled, TikTokOutlined, MailOutlined, SafetyCertificateOutlined, SendOutlined } from '@ant-design/icons';
import './CooperationInvitationPage.css';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, Button, Form, Input, Skeleton, Space } from 'antd';
import { isAxiosError } from 'axios';
import { useLocation, useNavigate } from 'react-router-dom';
import { getAuthSessionId, getStoredUser, subscribeAuthSession } from '../../services/authSession';
import { dealService } from '../../services/api/dealService';
import { authService } from '../../services/api/authService';
import { getErrorMessage } from '../../i18n/workflowErrors';
import { useWorkflowResource } from '../../hooks/useWorkflowResource';
import { forgetCooperation, pendingCooperation, rememberCooperation, rememberCooperationTarget, validCooperationToken, type CooperationTarget } from '../../services/cooperationContinuation';
import ManualChannelClaim from '../creator/portal/ManualChannelClaim';
import './CampaignOutreachPage.css';

export default function CooperationInvitationPage() {
  useTranslation('outreach');
  const location = useLocation(), navigate = useNavigate();
  const session = useSyncExternalStore(subscribeAuthSession, getAuthSessionId);
  const incoming = new URLSearchParams(location.search).get('token');
  // An explicitly invalid link must never fall back to a previously opened invitation.
  const token = incoming !== null ? incoming : pendingCooperation() ?? '';
  const valid = validCooperationToken(token);
  useLayoutEffect(() => {
    if (incoming === null || !validCooperationToken(incoming)) return;
    rememberCooperation(incoming);
    const params = new URLSearchParams(location.search);
    params.delete('token');
    navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { replace: true });
  }, [incoming, location.pathname, location.search, location.hash, navigate]);
  const query = useCallback(async () => {
    try { return await dealService.preview(token); }
    catch (error) {
      if (isAxiosError(error) && error.response?.data?.code === 'INVITATION_BUDGET_EXPIRED') return null;
      throw error;
    }
  }, [token]);
  const resource = useWorkflowResource(query, valid, wf('couldNotLoadInvitationReopenTheBrand'));
  const user = getStoredUser();
  const creator = String(user?.role).toUpperCase() === 'CREATOR';
  const contextQuery = useCallback(() => dealService.invitationContext(token), [token, session]);
  const context = useWorkflowResource(contextQuery, valid && creator && !!resource.data, wf('couldNotVerifyInvitationAccessTryAgain'));
  const channelOAuthResult = location.state?.channelOAuthResult;
  const [register, setRegister] = useState(false), [sent, setSent] = useState<'EMAIL_SUBMITTED' | 'UNKNOWN' | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [manualChannel, setManualChannel] = useState<CooperationTarget | null>(null);
  const [manualSubmitted, setManualSubmitted] = useState(false);
  const lock = useRef(false);
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(value => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  const login = async () => {
    rememberCooperation(token);
    if (user) await authService.logout();
    navigate('/login', { state: { cooperationToken: token } });
  };
  const requestRegistration = async ({ email }: { email: string }) => {
    if (lock.current || cooldown > 0) return;
    lock.current = true; setBusy(true); setError(''); setSent(null);
    try {
      const result = await dealService.requestCreatorRegistration(token, email.trim());
      if (result.status === 'RECIPIENT_EMAIL_MISMATCH') {
        setError(wf('emailMismatchCheckTheRecipientAddressOr'));
        return;
      }
      rememberCooperation(token); setSent(result.status);
      setCooldown(Number.isFinite(result.retryAfterSeconds) ? Math.max(1, Math.ceil(result.retryAfterSeconds!)) : 60);
    } catch (e) {
      const problem = isAxiosError(e) ? e.response?.data : null;
      if (problem?.code === 'EMAIL_OTP_RATE_LIMITED' || isAxiosError(e) && e.response?.status === 429) {
        const wait = Number(problem?.retryAfterSeconds);
        setCooldown(Number.isFinite(wait) && wait > 0 ? Math.ceil(wait) : 60);
        setError(wf('waitForTheCountdownBeforeRequestingAnother'));
      } else if (problem?.code === 'EMAIL_DELIVERY_UNAVAILABLE') {
        setError(wf('emailServiceUnavailableTryLaterOrContact'));
      } else setError(getErrorMessage(e, wf('emailSendingUnconfirmedTryLater')));
    }
    finally { lock.current = false; setBusy(false); }
  };
  const proceed = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const result = await dealService.continueInvitation(token);
      if (getAuthSessionId() !== session) return;
      forgetCooperation();
      navigate('/creator/bookings', { state: { cooperationDealId: result.dealId } });
    } catch (e) { setError(getErrorMessage(e, wf('unableToOpenProposalCheckChannelAccess'))); }
    finally { lock.current = false; setBusy(false); }
  };
  const preview = valid && resource.status === 'success' ? resource.data : null;
  return <main className="invite-site">
    <header>
      <a href="/"><SendOutlined /> InfluencerMatch</a>
      {!user && preview && <Button type="text" onClick={() => void login()}>{wf('signIn')}</Button>}
    </header>
    <div className="invite-layout">
      <article>
        <div className="invite-banner">
          <span><MailOutlined /> {preview?.kind === 'CONNECT_REQUEST' ? wf('brandConnectionRequest') : wf('collaborationInvitation')}</span>
          <h1>{preview?.campaignName || wf('collaborationInvitation')}</h1>
          {preview && <p>{wf('sentBy')} <strong>{preview.brandName}</strong></p>}
          {preview?.kind === 'CONNECT_REQUEST' && preview.message && (
            <p style={{ marginTop: 8 }}>{preview.message}</p>
          )}
        </div>
        {preview && <section className="invite-guide">
          <h2>{wf('howItWorks')}</h2>
          <ol>
            <li><strong>{wf('signIn')}</strong>{wf('useYourCreatorAccount')}</li>
            <li><strong>{wf('checkChannel')}</strong>{wf('verifyTheInvitedChannelIfNeeded')}</li>
            {preview?.kind === 'CONNECT_REQUEST' ? <li><strong>{wf('respondToRequest')}</strong>{wf('expressInterestOrDeclineWithoutCommitting')}</li> : <li><strong>{wf('viewProposal')}</strong>{wf('reviewFeesKPIsAndDeliverablesBeforeResponding')}</li>}
          </ol>
        </section>}
      </article>
      <section className="invite-actions">
        <h2>{preview ? wf('respondToInvitation') : wf('invitationDetails')}</h2>
      {valid && resource.status === 'success' && !resource.data && <Alert type="warning" showIcon title={wf('expiredBudget')}
        description={wf('contactTheBrandIfYouAreStill')} />}
      {!valid ? <Alert type="warning" title={wf('invalidLinkReopenTheBrandSInvitation')} /> : resource.status === 'loading' ? <Skeleton active /> : resource.status === 'error' ? <Alert type="warning" title={wf('couldNotOpenInvitation')} description={resource.error} action={<Button onClick={() => void resource.reload()}>{wf('retry')}</Button>} /> : resource.data && <>
        {preview && Number.isFinite(Date.parse(preview.expiresAt)) && <p>{wf('respondBy')} {new Date(preview.expiresAt).toLocaleString(workflowLocale(), { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })} {wf('vietnamTime')}</p>}
        {error && <Alert showIcon type="error" title={error} />}
        {!creator ? <>
          <p>{wf('signInAsACreatorToView')}</p>
          <div className="invite-login"><Button size="large" type="primary" onClick={() => void login()}>{user ? wf('signInAsACreator') : wf('signInToViewInvitation')}</Button>{!user && <Button onClick={() => setRegister(value => !value)}>{wf('createCreatorAccount')}</Button>}</div>
          {register && !user && <Form layout="vertical" onFinish={requestRegistration}>
            <Form.Item name="email" label={wf('recipientEmail')} rules={[{ required: true, type: 'email', message: wf('enterAValidEmail') }]}><Input autoComplete="email" maxLength={255} /></Form.Item>
            {sent && <Alert type="info" title={sent === 'EMAIL_SUBMITTED' ? wf('instructionsSent') : wf('requestReceivedEmailSendingUnconfirmed')} description={sent === 'EMAIL_SUBMITTED'
              ? wf('checkYourInboxAndSpamFolderFor')
              : wf('deliveryStatusUnavailableSignInOrReset')} />}
            <Button htmlType="submit" loading={busy} disabled={cooldown > 0}>{cooldown ? wf('resendInS', { v0: cooldown }) : wf('sendRegistrationLink')}</Button>
          </Form>}
        </> : context.status === 'loading' ? <Skeleton active /> : context.status === 'error' ? <Alert type="warning" title={wf('couldNotCheckAccess')} description={context.error} action={<Button onClick={() => void context.reload()}>{wf('retry')}</Button>} /> : context.data?.status === 'READY' ? <>
          <Alert type="success" showIcon title={wf('channelVerified')} description={preview?.kind === 'CONNECT_REQUEST' ? wf('expressInterestOrDeclineConnectingDoesNot') : wf('reviewTheProposalBeforeAcceptingDecliningOr')} />
          <Button type="primary" size="large" loading={busy} onClick={() => void proceed()}>{preview?.kind === 'CONNECT_REQUEST' ? wf('respondToRequest') : wf('viewCollaborationProposal')}</Button>
        </> : context.data?.status === 'NEEDS_CHANNEL_VERIFICATION' ? <>
          <Alert type="info" showIcon icon={<SafetyCertificateOutlined />} title={wf('verifyChannelOwnership')} description={wf('linkTheInvitedChannelToViewAnd')} />
          {manualSubmitted && (
            <Alert
              type="success"
              showIcon
              title={wf('manualVerificationSubmitted')}
              description={wf('awaitingReviewOnceApprovedSelectIVerified')}
            />
          )}
          {channelOAuthResult === 'MANUAL_RESOLUTION' && !manualSubmitted && (
            <Alert
              type="warning"
              showIcon
              title={wf('tiktokAccessGrantedInvitedChannelNotIdentified')}
              description={wf('accountMismatchOrPermissionsNotUpdatedSubmit')}
            />
          )}
          {context.data.channels?.map(channel => {
            const cleanUsername = channel.username ? `@${channel.username.replace(/^@+/, '')}` : channel.creatorId;
            return (
              <div
                key={channel.creatorId}
                className="invite-channel"
              >
                <strong>{channel.platform === 'TIKTOK' ? <TikTokOutlined /> : channel.platform === 'INSTAGRAM' ? <InstagramOutlined /> : channel.platform === 'FACEBOOK' ? <FacebookFilled /> : null} {channel.platform} · {cleanUsername}</strong>
                  <Button type="primary" icon={<SafetyCertificateOutlined />} onClick={() => {
                    rememberCooperation(token);
                    rememberCooperationTarget(channel);
                    navigate('/creator/social-accounts');
                  }}>{wf('verifyViaPlatform')}</Button>
                  <Button icon={<FileTextOutlined />} onClick={() => setManualChannel(channel)}>{wf('submitEvidenceManually')}</Button>
              </div>
            );
          })}
          <Button className="invite-recheck" icon={<ReloadOutlined />} onClick={() => void context.reload()}>{wf('iVerifiedMyChannel')}</Button>
        </> : <Alert type="warning" title={context.data?.status === 'ACCOUNT_MISMATCH' ? wf('recipientAccountMismatch') : wf('channelLinkedToAnotherProfile')} description={wf('useTheCreatorAccountManagingThisChannel')} action={<Button onClick={() => void login()}>{wf('switchAccount')}</Button>} />}
        <small><SafetyCertificateOutlined /> {wf('openingAnInvitationOrRegisteringDoesNot')}</small>
      </>}
      <Button type="link" className="invite-later" onClick={() => { forgetCooperation(); navigate(creator ? '/creator/dashboard' : '/'); }}>{wf('later')}</Button>
      </section>
    </div>
    <footer>
      <span>© InfluencerMatch</span>
      <a href="/terms-of-service">{wf('termsOfService')}</a>
      <a href="/privacy-policy">{wf('privacyPolicy')}</a>
    </footer>
    {manualChannel && (
      <ManualChannelClaim
        key={manualChannel.creatorId}
        initialPlatform={manualChannel.platform}
        initialQuery={manualChannel.username.replace(/^@+/, '')}
        invitation={{ token, target: manualChannel }}
        onClose={() => setManualChannel(null)}
        onSubmitted={() => {
          setManualChannel(null);
          setManualSubmitted(true);
        }}
      />
    )}
  </main>;
}
