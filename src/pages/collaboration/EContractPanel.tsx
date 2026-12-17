import { Fragment } from 'react';
import { FileProtectOutlined, CheckCircleFilled } from '@ant-design/icons';
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Modal, Space, Spin } from 'antd';
import { AxiosError, isAxiosError } from 'axios';
import DocumentPages from './DocumentPages';
import apiClient, { getErrorMessage, resolveStreamBaseUrl } from '../../services/apiClient';

type Status = {
  revision: number; state: string; editable: boolean; prepareReady: boolean; released: boolean;
  brandSigned: boolean; creatorSigned?: boolean; finalReady: boolean; attemptId?: string;
  missingParties?: ('BRAND' | 'CREATOR')[]; draftNeedsRefresh?: boolean;
};

export default function EContractPanel({ id, brand, readOnly, onClose, onChange, onProfile, onDelivery }: {
  id: string; brand: boolean; readOnly?: boolean; onClose: () => void; onChange?: () => void;
  onProfile: () => void; onDelivery: () => void;
}) {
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
      const sync = ['PREPARING','SIGNING','SUBMITTING'].includes(previous?.state ?? '');
      try {
        const response = sync ? await apiClient.post(root + '/refresh') : await apiClient.get(root);
        if (active && !lock.current && previous === stateRef.current && response.data.data) {
          apply(response.data.data);
          setSyncError('');
        }
      } catch (cause) {
        if (active) setSyncError(getErrorMessage(cause, 'Chưa tải được trạng thái hợp đồng. Hãy thử tải lại.'));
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
  }, [root, retry]);

  const canUpdate = !!state && brand && state.editable && state.prepareReady && !readOnly;
  const prepare = () => run(async () => {
    if (!state) return;
    const response = await apiClient.post(root + '/draft', { revision: state.revision });
    apply(response.data.data);
  }, 'Chưa tạo được bản nháp hợp đồng. Hãy kiểm tra thông tin hai bên rồi thử lại.');

  const needsDraft = canUpdate && (state.state === 'WAITING_DETAILS' || state.draftNeedsRefresh);
  const draftKey = needsDraft ? [state.attemptId, state.revision, retry].join(':') : '';
  useEffect(() => {
    if (!draftKey || busy || lock.current || lastDraftRequest.current === draftKey) return;
    lastDraftRequest.current = draftKey;
    void prepare();
  }, [draftKey, busy]);

  const attempt = state?.attemptId;
  const signing = state?.state === 'SIGNING';
  const finalReady = state?.finalReady === true;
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
      if (!controller.signal.aborted) setError(getErrorMessage(cause, 'Chưa tải được bản hợp đồng. Hãy thử tải lại.'));
    });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [previewKey, previewPath, retry]);

  function sign() {
    if (!state || lock.current) return;
    const tab = window.open('about:blank', '_blank');
    if (!tab) { setError('Cho phép trình duyệt mở tab ký hợp đồng rồi thử lại.'); return; }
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
          throw new Error('Đường dẫn ký hợp đồng không hợp lệ. Hãy mở lại hợp đồng để lấy đường dẫn mới.');
        tab.location.replace(url.href);
      } catch (cause) { tab.close(); throw cause; }
    }, 'Chưa mở được trang ký hợp đồng. Hãy kiểm tra trạng thái hợp đồng rồi thử lại.');
  }

  const missing = state?.missingParties ?? [];
  const missingMessage = missing.length === 2 ? 'Cả hai bên chưa đủ thông tin hợp đồng' :
    missing[0] === 'BRAND' ? 'Nhãn hàng chưa bổ sung đủ thông tin hợp đồng' : 'Nhà sáng tạo chưa bổ sung đủ thông tin hợp đồng';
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
  const progress = [state?.brandSigned || finalReady, state?.creatorSigned || finalReady, finalReady];

  return <Modal open centered width={920} title="Hợp đồng"
    styles={{
      wrapper: { overflow: 'hidden' },
      body: {
        maxHeight: 'calc(100dvh - 160px)',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        paddingTop: 10,
        paddingBottom: 10,
      },
    }}
    footer={
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div>
          {canVoid && (
            <Button danger disabled={busy} onClick={() => Modal.confirm({
              title: 'Hủy yêu cầu ký hợp đồng?',
              content: 'Hủy yêu cầu ký chỉ đóng lượt ký hiện tại để tạo lại nháp; thao tác này không tự động giải phóng ngân sách đã cam kết cho hợp tác.',
              okText: 'Hủy yêu cầu ký',
              okButtonProps: { danger: true },
              cancelText: 'Giữ lại',
              onOk: () => run(async () => {
                const { data } = await apiClient.post(root + '/void');
                apply(data.data);
              }, 'Chưa hủy được yêu cầu ký. Vui lòng thử lại.'),
            })}>Hủy yêu cầu ký</Button>
          )}
          {canDecline && !confirmDecline && (
            <Button danger disabled={busy} onClick={() => setConfirmDecline(true)}>Hủy hợp đồng</Button>
          )}
        </div>
        <Space wrap size={8}>
          <Button onClick={onClose}>{showDelivery ? 'Quay lại' : 'Đóng'}</Button>
          {canSign && <Button type="primary" loading={busy} disabled={busy} onClick={sign}>Ký hợp đồng</Button>}
          {showDelivery && (
            <Button type="primary" disabled={!brandWaiting && !finalReady} onClick={onDelivery}>Quản lý bàn giao</Button>
          )}
        </Space>
      </div>
    }
    onCancel={onClose}>
    {state && !['DECLINED', 'VOIDED', 'FAILED'].includes(state.state) && <div className="reader-steps">
      {['Nhãn hàng', 'Nhà sáng tạo', 'Hoàn tất'].map((label, i) =>
        <Fragment key={label}>
          {i > 0 && <i aria-hidden="true" className={progress[i] ? 'connected' : ''} />}
          <span className={progress[i] ? 'done' : ''}>
          {progress[i] ? <CheckCircleFilled /> : <b>{i + 1}</b>} {label}{i < 2 && progress[i] ? ' đã ký' : ''}
          </span>
        </Fragment>)}
    </div>}
    {(error || syncError) && <Alert showIcon type="error" title={error || syncError}
      action={<Button size="small" onClick={retryPreview}>Thử lại</Button>} />}
    {state?.state === 'FAILED' && !error && <Alert type="error" title="Chưa tạo được hợp đồng điện tử"
      description="Hãy thử tải lại. Nếu lỗi vẫn còn, hãy liên hệ bộ phận hỗ trợ."
      action={canUpdate && <Button size="small" onClick={retryPreview}>Thử lại</Button>} />}
    {state?.state === 'DECLINED' && <Alert type="warning" title="Hợp đồng bị từ chối" />}
    {state?.state === 'VOIDED' && <Alert type="warning" title="Yêu cầu ký đã đóng"
      description="Hủy yêu cầu ký không tự động giải phóng ngân sách đã cam kết. Bạn có thể tạo lại hợp đồng hoặc hủy hợp tác nếu muốn hoàn ngân sách."
      action={canUpdate && <Button size="small" loading={busy} onClick={() => void prepare()}>Tạo lại hợp đồng</Button>} />}
    {state?.editable && !state.prepareReady && <Alert type="info" title={missing.length
      ? missingMessage : 'Đang chờ thông tin hợp đồng'}
      action={missing.includes(brand ? 'BRAND' : 'CREATOR') &&
        <Button size="small" onClick={onProfile}>Đi đến hồ sơ</Button>} />}
    {!brand && state?.prepareReady && !state.released && (state.editable || signing || state.state === 'SUBMITTING')
      && <p>Nhãn hàng chưa gửi hợp đồng.</p>}
    {!state && !error && !syncError && <Spin />}
    {pending && !error && !syncError && <div role="status"><Spin size="small" /> Đang cập nhật hợp đồng</div>}
    {finalReady && (
      <Alert
        showIcon
        type="success"
        title="Hợp đồng đã ký"
        action={previewKey && preview?.key === previewKey ? (
          <Button size="small" href={preview.url} download="hop-dong-da-ky.pdf">Tải bản gốc</Button>
        ) : undefined}
      />
    )}
    {brandWaiting && !finalizing && <Alert showIcon type="success" title="Brand đã ký · Chờ Creator ký"
      description="Bản xem trước là PDF đã gửi ký. PDF đủ chữ ký sẽ xuất hiện tại đây sau khi Creator ký." />}
    {finalizing && <Alert type="info" title="Đang cập nhật bản đã ký" />}
    {!brand && signing && state.released && !finalizing && <p>Brand đã ký</p>}
    {previewKey && preview?.key !== previewKey && !error && <div role="status"><Spin size="small" /> Đang tải PDF</div>}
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
        title="Từ chối hợp đồng?"
        description="Hồ sơ hợp tác sẽ đóng và phần ngân sách đã giữ sẽ được giải phóng."
        action={
          <Space wrap>
            <Button size="small" disabled={busy} onClick={() => setConfirmDecline(false)}>Giữ hợp đồng</Button>
            <Button size="small" danger disabled={busy} onClick={() => void run(async () => {
              const { data } = await apiClient.post(root + '/decline');
              apply(data.data);
              setConfirmDecline(false);
            }, 'Chưa xác nhận được việc từ chối. Hãy tải lại hợp đồng để kiểm tra trước khi thử lại.')}>Từ chối hợp đồng</Button>
          </Space>
        }
      />
    )}
  </Modal>;
}
