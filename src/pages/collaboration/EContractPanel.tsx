import SignatureOtp, { type SignatureState } from './SignatureOtp';
import { useCopilotContext } from '../../features/copilot';
import { wf } from '../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import { CheckCircleFilled, FileProtectOutlined } from '@ant-design/icons';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Alert, Button, Modal, Space, Spin } from 'antd';
import { AxiosError, isAxiosError } from 'axios';
import DocumentPages from './DocumentPages';
import apiClient, { resolveStreamBaseUrl } from '../../services/apiClient';
import { getErrorMessage } from '../../i18n/workflowErrors';

type Status = SignatureState & {
  revision: number; state: string; editable: boolean; prepareReady: boolean; released: boolean;
  brandSigned: boolean; creatorSigned?: boolean; finalReady: boolean; attemptId?: string;
  missingParties?: ('BRAND' | 'CREATOR')[]; draftNeedsRefresh?: boolean;
};

export default function EContractPanel({ id, inspectOnly, brand, readOnly, onClose, onChange, onProfile, onDelivery }: {
  inspectOnly?: boolean; id: string; brand: boolean; readOnly?: boolean; onClose: () => void; onChange?: () => void;
  onProfile: () => void; onDelivery: () => void;
}) {
  const { i18n } = useTranslation('outreach');
  const en = i18n.language.startsWith('en');
  const [deferred, setDeferred] = useState<string>();
  const [notice,setNotice] = useState<'brand' | 'creator'>();
  const root = '/collaborations/' + id + '/econtract';
  const [state, setState] = useState<Status>();
  const [error, setError] = useState('');
  const [syncError, setSyncError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDecline, setConfirmDecline] = useState(false);
  const [preview, setPreview] = useState<{ key: string; url: string }>();
  const [displayed, setDisplayed] = useState('');
  const [retry, setRetry] = useState(0);
  const lock = useRef(false);
  const lastDraftRequest = useRef('');
  const signingTab = useRef<{ tab: Window; attempt: string; until: number } | null>(null);
  const stateRef = useRef<Status | undefined>(undefined);
  const change = useRef(onChange);
  useEffect(() => { change.current = onChange; }, [onChange]);

  function apply(next: Status) {
    const old = stateRef.current;
    if (old && (next.attemptId !== old.attemptId || ['DECLINED','VOIDED','FAILED'].includes(next.state))) setNotice(undefined);
    const opened = signingTab.current;
    if (opened && (opened.tab.closed || opened.attempt !== next.attemptId ||
        ['DECLINED','VOIDED','FAILED'].includes(next.state) || Date.now() > opened.until)) {
      signingTab.current = null;
    } else if (opened && next.otpStatus && (brand ? next.brandSigned : next.creatorSigned)) {
      signingTab.current = null;
      setDeferred(undefined);
      // SigningReturn closes its own tab after backend verification.
    }
    stateRef.current = next;
    setState(next);
    if (old && (old.released !== next.released || old.finalReady !== next.finalReady || next.state === 'DECLINED' && old.state !== next.state))
      change.current?.();
  }

  async function run(task: () => Promise<void>, fallback: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try { await task(); }
    catch (cause) { setError(getErrorMessage(cause, fallback)); }
    finally { lock.current = false; setBusy(false); }
  }

  useEffect(() => {
    let active = true;
    let pending = false;
    let failures = 0;
    let resumeAt = 0;
    const refresh = async (force: boolean | Event = false) => {
      const opened = signingTab.current;
      const waitingForSignature = opened && !opened.tab.closed && Date.now() < opened.until;
      if (pending || lock.current || (document.hidden && force !== true && !waitingForSignature)) return;
      if (force !== true && Date.now() < resumeAt) return;
      pending = true;
      const previous = stateRef.current;
      const sync = !inspectOnly && ['PREPARING','SIGNING','SUBMITTING'].includes(previous?.state ?? '');
      try {
        const response = sync ? await apiClient.post(root + '/refresh') : await apiClient.get(root);
        if (active && !lock.current && previous === stateRef.current && response.data.data) {
          failures = 0;
          resumeAt = 0;
          apply(response.data.data);
          setSyncError('');
        }
      } catch (cause) {
        if (cause instanceof AxiosError && cause.response?.status === 503) {
          failures++;
          resumeAt = failures >= 3 ? Infinity : Date.now() + failures * 15000;
        }
        if (active) setSyncError(getErrorMessage(cause, wf('cannotLoadContractStatusRetry')));
      } finally { pending = false; }
    };
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('contract-return') : null;
    if (channel) channel.onmessage = event => {
      if (event.data?.attempt === stateRef.current?.attemptId && event.data?.id === id) {
        setDeferred(undefined);
        void refresh(true);
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      channel?.close();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [id, root, retry, inspectOnly]);

  const canUpdate = !!state && brand && state.editable && state.prepareReady && !readOnly;
  const prepare = () => run(async () => {
    if (!state) return;
    const response = await apiClient.post(root + '/draft', { revision: state.revision });
    apply(response.data.data);
  }, wf('checkBothPartiesDetailsAndRetryCreating'));

  const needsDraft = canUpdate && (state.state === 'WAITING_DETAILS' || state.draftNeedsRefresh);
  const draftKey = needsDraft ? [state.attemptId, state.revision, retry].join(':') : '';
  useEffect(() => {
    if (!draftKey || busy || lock.current || lastDraftRequest.current === draftKey) return;
    lastDraftRequest.current = draftKey;
    void prepare();
  }, [draftKey, busy]);

  const match = useCopilotContext();
  const attempt = state?.attemptId;
  const signing = state?.state === 'SIGNING';
  const finalReady = state?.finalReady === true;
  const brandDone = state?.brandSigned && (!state.otpRequired || state.brandOtpVerified);
  const creatorDone = state?.creatorSigned && (!state.otpRequired || state.creatorOtpVerified);
  const progress = [finalReady || brandDone, finalReady || creatorDone, finalReady];
  const needsOtp = signing && !!state.otpStatus && !readOnly && !inspectOnly;
  const otpOpen = needsOtp && deferred !== attempt;
  async function submitOtp(code?: string): Promise<Status> {
    if (lock.current) throw new Error('Busy');
    lock.current = true;
    setBusy(true);
    try {
      const {data} = await apiClient.post(root + (code ? '/otp/verify' : '/otp/send'), {attemptId:attempt,code}, {
        validateStatus: status => status === 200 || status === 422 || status === 429,
      });
      if (!data?.data || data.data.attemptId !== attempt) throw new Error('Invalid verification response');
      const next: Status = data.data;
      apply(next);
      if (code && !next.otpStatus && (brand ? next.brandOtpVerified : next.creatorOtpVerified))
        setNotice(brand && next.released ? 'brand' : 'creator');
      return next;
    } finally { setBusy(false); lock.current = false; }
  }
  const brandWaiting = brand && signing && state.brandSigned && state.released;
  const finalizing = signing && creatorDone && !finalReady;
  const previewPath = finalReady || signing && (brand || state.released) ? root + '/document' :
    brand && state?.state === 'DRAFT' && state.prepareReady && !state.draftNeedsRefresh && attempt
      ? root + '/draft/' + attempt + '/file' : '';
  const previewKey = previewPath ? [attempt, previewPath, state?.finalReady, state?.revision, retry].join(':') : '';
  useEffect(() => {
    if (!previewKey) return;
    const controller = new AbortController();
    let url = '';
    void apiClient.get<Blob>(previewPath, {
      responseType: 'blob', baseURL: resolveStreamBaseUrl(), signal: controller.signal,
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(data);
      setPreview({ url, key: previewKey });
    }).catch(async cause => {
      if (controller.signal.aborted) return;
      if (isAxiosError(cause) && cause.response?.data instanceof Blob && cause.response.data.type.includes('json')) {
        const data = await cause.response.data.text().then(JSON.parse).catch(() => undefined);
        if (data !== undefined) {
          cause = new AxiosError(cause.message, cause.code, cause.config, cause.request, { ...cause.response, data });
        }
      }
      if (!controller.signal.aborted) setError(getErrorMessage(cause, wf('unableToLoadContractRetry')));
    });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [previewKey, previewPath, retry]);

  function sign() {
    if (!state || lock.current) return;
    const tab = window.open('about:blank', '_blank');
    if (!tab) { setError(wf('allowPopUpsAndRetrySigning')); return; }
    tab.opener = null;
    void run(async () => {
      let next = state;
      try {
        if (brand && state.state === 'DRAFT') {
          const response = await apiClient.post(root + '/submit', { revision: state.revision, attemptId: attempt });
          next = response.data.data;
          apply(next);
        }
        for (let i = 0; next.state === 'SUBMITTING' && i < 4; i++) {
          await new Promise(resolve => window.setTimeout(resolve, 1000));
          const response = await apiClient.post(root + '/refresh');
          next = response.data.data;
          apply(next);
        }
        const { data } = await apiClient.post(root + '/signing-link');
        const url = new URL(data.data.url);
        if (url.origin !== 'https://econtract.online' || !url.pathname.startsWith('/sign/'))
          throw new Error(wf('invalidSigningLinkReopenContract'));
        try {
          tab.sessionStorage.setItem('signing-return', JSON.stringify({id, attempt, brand}));
        } catch { /* The original tab still refreshes on focus. */ }
        tab.location.replace(url.href);
        if (attempt) signingTab.current = {tab, attempt, until: Date.now() + 10 * 60_000};
      } catch (cause) { tab.close(); throw cause; }
    }, wf('cannotOpenSigningPageCheckContractStatus'));
  }

  const missing = state?.missingParties ?? [];
  const missingMessage = missing.length === 2 ? wf('bothProfilesIncomplete') :
    missing[0] === 'BRAND' ? wf('brandDetailsIncomplete') : wf('creatorDetailsIncomplete');
  const canSign = !readOnly && !confirmDecline && displayed === previewKey && !!previewKey && !finalizing &&
    (signing ? (brand ? !state.brandSigned : state.released && !state.creatorSigned && brandDone) : brand && state?.state === 'DRAFT');
  const pending = ['PREPARING','SUBMITTING'].includes(state?.state ?? '') || needsDraft;
  const showDelivery = finalReady || (!state?.otpRequired && (brandWaiting || !brand && finalizing));
  const retryPreview = () => {
    setError('');
    setSyncError('');
    if (canUpdate && state.state === 'FAILED') void prepare();
    else setRetry(n => n + 1);
  };

  const canVoid = !readOnly && brand && state && ['DRAFT', 'SUBMITTING', 'SIGNING'].includes(state.state) && !finalReady;
  const canDecline = !readOnly && !brand && signing && state?.released && !state.creatorSigned;

  return <Modal open centered keyboard={!match?.open && !otpOpen} focusable={{ trap: !match?.open && !otpOpen }} rootClassName="contract-reader" width={1040}
    title={<span className="reader-title"><FileProtectOutlined /> {wf('collaborationContract')}{finalReady && <small>{wf('signedContract')}</small>}</span>}
    styles={{
      wrapper: { overflow: 'hidden' },
      body: {
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        paddingTop: 8,
        paddingBottom: 8,
        minHeight: 0,
        overflowY: previewPath ? 'hidden' : 'auto',
      },
    }}
    footer={
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div>
          {canVoid && (
            <Button danger disabled={busy} onClick={() => Modal.confirm({
              title: wf('cancelSigningRequest'),
              content: wf('thisClosesTheSigningAttemptSoYou'),
              okText: wf('cancelSigningRequestLabel1130'),
              okButtonProps: { danger: true },
              cancelText: wf('keep'),
              onOk: () => run(async () => {
                const { data } = await apiClient.post(root + '/void');
                apply(data.data);
              }, wf('cancellationFailedTryAgain')),
            })}>{wf('cancelSigningRequestLabel1130')}</Button>
          )}
          {canDecline && !confirmDecline && (
            <Button danger disabled={busy} onClick={() => setConfirmDecline(true)}>{wf('cancelContract')}</Button>
          )}
        </div>
        <Space wrap size={8}>
          <Button onClick={onClose}>{showDelivery ? wf('back') : wf('close')}</Button>
          {needsOtp && <Button type="primary" disabled={busy} onClick={() => setDeferred(undefined)}>{en ? 'Verify OTP' : 'Xác thực OTP'}</Button>}
          {canSign && <Button type="primary" loading={busy} disabled={busy} onClick={sign}>{wf('signContract')}</Button>}
          {showDelivery && (
            <Button type="primary" disabled={!brandWaiting && !finalReady} onClick={onDelivery}>{wf('deliverableManagement')}</Button>
          )}
        </Space>
      </div>
    }
    onCancel={onClose}>
    {otpOpen && <SignatureOtp key={attempt} state={state} en={en} busy={busy} close={() => setDeferred(attempt)} submit={submitOtp} />}
    {notice && <Alert type="success" title={finalReady ? en ? 'Contract complete. Delivery is available.' : 'Hợp đồng đã hoàn tất. Bạn có thể bắt đầu bàn giao.' :
      notice === 'brand' ? en ? 'Signature verified. Contract released to the creator.' : 'Xác thực chữ ký thành công. Đã chuyển hợp đồng đến Nhà sáng tạo.'
      : en ? 'Signature verified.' : 'Xác thực chữ ký thành công.'} />}
    {state && !['DECLINED', 'VOIDED', 'FAILED'].includes(state.state) && <div className="reader-steps">
      {[wf('brandLabel1133'), wf('creatorLabel504'), wf('complete')].map((label, i) => (
        <Fragment key={label}>
          {i > 0 && <i aria-hidden="true" className={progress[i] ? 'connected' : ''} />}
          <span className={progress[i] ? 'done' : ''}>
            {progress[i] ? <CheckCircleFilled /> : <b>{i + 1}</b>} {label}{i < 2 && state.otpRequired ? (en ? ' · Sign & OTP' : ' · Ký & OTP') : i < 2 && progress[i] ? wf('signed') : ''}
          </span>
        </Fragment>
      ))}
    </div>}
    {canSign && state?.otpRequired && <Alert type="info" showIcon title={en
      ? 'After signing, return here to enter the email code if the signing tab stays open.'
      : 'Sau khi ký thành công, nếu tab ký vẫn mở, hãy quay lại đây để nhập OTP gửi qua email.'} />}
    {(error || syncError) && <Alert showIcon type="error" title={error || syncError}
      action={<Button size="small" onClick={retryPreview}>{wf('retry')}</Button>} />}
    {state?.state === 'FAILED' && !error && <Alert type="error" title={wf('unableToCreateEContract')}
      description={wf('reloadOrContactSupportIfThisPersists')}
      action={canUpdate && <Button size="small" onClick={retryPreview}>{wf('retry')}</Button>} />}
    {state?.state === 'DECLINED' && <Alert type="warning" title={wf('contractDeclined')} />}
    {state?.state === 'VOIDED' && <Alert type="warning" title={wf('signingRequestClosed')}
      description={wf('budgetRemainsCommittedRecreateTheContractOr')}
      action={canUpdate && <Button size="small" loading={busy} onClick={() => void prepare()}>{wf('recreateContract')}</Button>} />}
    {state?.editable && !state.prepareReady && <Alert type="info" title={missing.length
      ? missingMessage : wf('awaitingContractDetails')}
      action={missing.includes(brand ? 'BRAND' : 'CREATOR') &&
        <Button size="small" onClick={onProfile}>{wf('goToProfile')}</Button>} />}
    {!brand && state?.prepareReady && !state.released && !state.brandSigned && (state.editable || signing || state.state === 'SUBMITTING')
      && <p>{wf('brandHasNotSentAContract')}</p>}
    {!state && !error && !syncError && <Spin />}
    {pending && !error && !syncError && <div role="status"><Spin size="small" /> {wf('updatingContract')}</div>}
    {signing && state.otpRequired && (state.brandSigned && !brandDone || state.creatorSigned && !creatorDone) &&
      <Alert type="warning" showIcon title={!brandDone
        ? en ? 'Waiting for brand OTP verification' : 'Chờ Thương hiệu xác thực OTP'
        : en ? 'Waiting for creator OTP verification' : 'Chờ Nhà sáng tạo xác thực OTP'} />}
    {brandWaiting && !notice && !state.creatorSigned && !finalizing && <Alert showIcon type="success" title={wf('brandSignedAwaitingCreator')}
      description={wf('previewShowsTheSubmittedPDFTheFully')} />}
    {finalizing && <Alert type="info" title={wf('updatingSignedCopy')} />}
    {!brand && signing && state.released && !state.creatorSigned && !finalizing && <p>{wf('brandSignedLabel1148')}</p>}
    {previewKey && preview?.key !== previewKey && !error && <div role="status"><Spin size="small" /> {wf('loadingPDF')}</div>}
    {previewKey && preview?.key === previewKey && (
      <DocumentPages
        key={previewKey}
        suspendEscape={otpOpen}
        src={preview.url}
        downloadName={finalReady ? 'hop-dong-da-ky.pdf' : 'hop-dong.pdf'}
        onReady={() => setDisplayed(previewKey)}
      />
    )}
    {canDecline && confirmDecline && (
      <Alert
        type="warning"
        title={wf('declineContractLabel1150')}
        description={wf('thisClosesTheCollaborationAndReleasesReserved')}
        action={
          <Space wrap>
            <Button size="small" disabled={busy} onClick={() => setConfirmDecline(false)}>{wf('keepContract')}</Button>
            <Button size="small" danger disabled={busy} onClick={() => void run(async () => {
              const { data } = await apiClient.post(root + '/decline');
              apply(data.data);
              setConfirmDecline(false);
            }, wf('declineUnconfirmedReloadBeforeRetrying'))}>{wf('declineContract')}</Button>
          </Space>
        }
      />
    )}
  </Modal>;
}
