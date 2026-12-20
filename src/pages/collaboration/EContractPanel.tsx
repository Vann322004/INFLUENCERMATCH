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

type Status = {
  revision: number; state: string; editable: boolean; prepareReady: boolean; released: boolean;
  brandSigned: boolean; creatorSigned?: boolean; finalReady: boolean; attemptId?: string;
  missingParties?: ('BRAND' | 'CREATOR')[]; draftNeedsRefresh?: boolean;
};

export default function EContractPanel({ id, titleAction, inspectOnly, brand, readOnly, onClose, onChange, onProfile, onDelivery }: {
  titleAction?: React.ReactNode; inspectOnly?: boolean; id: string; brand: boolean; readOnly?: boolean; onClose: () => void; onChange?: () => void;
  onProfile: () => void; onDelivery: () => void;
}) {
  useTranslation('outreach');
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
  const stateRef = useRef<Status | undefined>(undefined);
  const change = useRef(onChange);
  change.current = onChange;

  function apply(next: Status) {
    const old = stateRef.current;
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
    const refresh = async () => {
      if (pending || lock.current || document.hidden) return;
      pending = true;
      const previous = stateRef.current;
      const sync = !inspectOnly && ['PREPARING','SIGNING','SUBMITTING'].includes(previous?.state ?? '');
      try {
        const response = sync ? await apiClient.post(root + '/refresh') : await apiClient.get(root);
        if (active && !lock.current && previous === stateRef.current && response.data.data) {
          apply(response.data.data);
          setSyncError('');
        }
      } catch (cause) {
        if (active) setSyncError(getErrorMessage(cause, wf('cannotLoadContractStatusRetry')));
      } finally { pending = false; }
    };
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [root, retry, inspectOnly]);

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
  const progress = [finalReady || state?.brandSigned, finalReady || state?.creatorSigned, finalReady];
  const brandWaiting = brand && signing && state.brandSigned && state.released;
  const finalizing = signing && state.creatorSigned && !finalReady;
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
        tab.location.replace(url.href);
      } catch (cause) { tab.close(); throw cause; }
    }, wf('cannotOpenSigningPageCheckContractStatus'));
  }

  const missing = state?.missingParties ?? [];
  const missingMessage = missing.length === 2 ? wf('bothProfilesIncomplete') :
    missing[0] === 'BRAND' ? wf('brandDetailsIncomplete') : wf('creatorDetailsIncomplete');
  const canSign = !readOnly && !confirmDecline && displayed === previewKey && !!previewKey && !finalizing &&
    (signing ? (brand ? !state.brandSigned : state.released) : brand && state?.state === 'DRAFT');
  const pending = ['PREPARING','SUBMITTING'].includes(state?.state ?? '') || needsDraft;
  const showDelivery = finalReady || brandWaiting || !brand && finalizing;
  const retryPreview = () => {
    setError('');
    setSyncError('');
    if (canUpdate && state.state === 'FAILED') void prepare();
    else setRetry(n => n + 1);
  };

  const canVoid = !readOnly && brand && state && ['DRAFT', 'SUBMITTING', 'SIGNING'].includes(state.state) && !finalReady;
  const canDecline = !readOnly && !brand && signing && state?.released && !state.creatorSigned;

  return <Modal open centered keyboard={!match?.open} focusable={{ trap: !match?.open }} rootClassName="contract-reader" width={1040}
    title={<span className="reader-title"><FileProtectOutlined /> {wf('collaborationContract')}{finalReady && <small>{wf('signedContract')}</small>}{titleAction}</span>}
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
          {canSign && <Button type="primary" loading={busy} disabled={busy} onClick={sign}>{wf('signContract')}</Button>}
          {showDelivery && (
            <Button type="primary" disabled={!brandWaiting && !finalReady} onClick={onDelivery}>{wf('deliverableManagement')}</Button>
          )}
        </Space>
      </div>
    }
    onCancel={onClose}>
    {state && !['DECLINED', 'VOIDED', 'FAILED'].includes(state.state) && <div className="reader-steps">
      {[wf('brandLabel1133'), wf('creatorLabel504'), wf('complete')].map((label, i) => (
        <Fragment key={label}>
          {i > 0 && <i aria-hidden="true" className={progress[i] ? 'connected' : ''} />}
          <span className={progress[i] ? 'done' : ''}>
            {progress[i] ? <CheckCircleFilled /> : <b>{i + 1}</b>} {label}{i < 2 && progress[i] ? wf('signed') : ''}
          </span>
        </Fragment>
      ))}
    </div>}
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
    {!brand && state?.prepareReady && !state.released && (state.editable || signing || state.state === 'SUBMITTING')
      && <p>{wf('brandHasNotSentAContract')}</p>}
    {!state && !error && !syncError && <Spin />}
    {pending && !error && !syncError && <div role="status"><Spin size="small" /> {wf('updatingContract')}</div>}
    {brandWaiting && !finalizing && <Alert showIcon type="success" title={wf('brandSignedAwaitingCreator')}
      description={wf('previewShowsTheSubmittedPDFTheFully')} />}
    {finalizing && <Alert type="info" title={wf('updatingSignedCopy')} />}
    {!brand && signing && state.released && !finalizing && <p>{wf('brandSignedLabel1148')}</p>}
    {previewKey && preview?.key !== previewKey && !error && <div role="status"><Spin size="small" /> {wf('loadingPDF')}</div>}
    {previewKey && preview?.key === previewKey && (
      <DocumentPages
        key={previewKey}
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
