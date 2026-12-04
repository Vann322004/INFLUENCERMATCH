import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Form, Modal, Space, Spin } from 'antd';
import apiClient, { getErrorMessage, resolveStreamBaseUrl } from '../../services/apiClient';
import ContractProfileFields from './ContractProfileFields';

type Status = {
  revision: number; state: string; editable: boolean; prepareReady: boolean; released: boolean;
  brandSigned: boolean; creatorSigned?: boolean; finalReady: boolean; attemptId?: string;
  fields: Record<string, string>; email: string;
};

export default function EContractPanel({ id, brand, readOnly, onClose, onChange }: {
  id: string; brand: boolean; readOnly?: boolean; onClose: () => void; onChange?: () => void;
}) {
  const root = '/collaborations/' + id + '/econtract';
  const [state, setState] = useState<Status>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form] = Form.useForm<Record<string,string>>();
  const [preview, setPreview] = useState<{ key: string; url: string }>();
  const [displayed, setDisplayed] = useState('');
  const [retry, setRetry] = useState(0);
  const lock = useRef(false);
  const autoDraft = useRef(false);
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

  async function run(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try { await task(); }
    catch (cause) { setError(getErrorMessage(cause)); }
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
        if (active && !lock.current && previous === stateRef.current && response.data.data) apply(response.data.data);
      } catch (cause) {
        if (active && !stateRef.current) setError(getErrorMessage(cause));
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
  });

  useEffect(() => {
    if (!state || !canUpdate || autoDraft.current || state.state !== 'WAITING_DETAILS') return;
    autoDraft.current = true;
    void prepare();
  }, [canUpdate, state]);

  const attempt = state?.attemptId;
  const signing = state?.state === 'SIGNING';
  const showBrandSuccess = !readOnly && brand && state?.brandSigned && state.released && state.state !== 'DECLINED';
  const showCreatorSuccess = !readOnly && !brand && state?.finalReady;
  const showSuccess = showBrandSuccess || showCreatorSuccess;
  const previewPath = state?.finalReady ? root + '/document' :
    signing && (brand ? !showSuccess : state?.released) ? root + '/document' :
    brand && state?.state === 'DRAFT' && attempt ? root + '/draft/' + attempt + '/file' : '';
  const previewKey = previewPath ? [attempt, previewPath, state?.finalReady, state?.revision].join(':') : '';
  useEffect(() => {
    if (!previewKey || showSuccess) return;
    const controller = new AbortController();
    let url = '';
    void apiClient.get<Blob>(previewPath, {
      responseType: 'blob', baseURL: resolveStreamBaseUrl(), signal: controller.signal,
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(data);
      setPreview({ url, key: previewKey });
    }).catch(cause => { if (!controller.signal.aborted) setError(getErrorMessage(cause)); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [previewKey, previewPath, retry, showSuccess]);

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
          throw new Error('Đường dẫn ký hợp đồng không hợp lệ.');
        tab.location.replace(url.href);
      } catch (cause) { tab.close(); throw cause; }
    });
  }

  function editProfile() {
    form.setFieldsValue(state?.fields ?? {});
    setError('');
    setEditing(true);
  }

  const canSign = displayed === previewKey && !!previewKey && !state?.creatorSigned
    && (signing && (brand ? !state?.brandSigned : state?.released) || brand && state?.state === 'DRAFT');
  const pending = ['PREPARING','SUBMITTING'].includes(state?.state ?? '');
  return <Modal open width={920} title={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingRight: 32 }}>
    <span>Hợp đồng</span>
    {!showSuccess && canUpdate && <Button size="small" loading={busy} onClick={() => void prepare()}>Cập nhật hợp đồng</Button>}
  </div>} footer={showSuccess ? <Button type="primary" onClick={onClose}>Quay lại</Button> : null}
    closable={!showSuccess} keyboard={!showSuccess} mask={{ closable: !showSuccess }} onCancel={onClose}>
    {showSuccess ? <Alert showIcon type="success" title={brand
      ? 'Bạn đã ký. Hợp đồng đã được gửi cho Creator' : 'Hợp đồng đã được ký'} /> : <>
      {error && <Alert showIcon type="error" title={error} action={<Button size="small" onClick={() => {
        setError(''); setRetry(n => n + 1);
      }}>Tải lại</Button>} />}
      {notice && <Alert showIcon type="info" title={notice} />}
      {state?.state === 'DECLINED' && <Alert type="warning" title="Hợp đồng bị từ chối" />}
      {state?.state === 'VOIDED' && <Alert type="warning" title="Yêu cầu ký đã đóng" />}
      {state?.state === 'FAILED' && <Alert type="error" title="Tạo hợp đồng thất bại. Hãy cập nhật để thử lại." />}
      {!brand && state?.state === 'WAITING_DETAILS' && <p>Brand chưa gửi hợp đồng.</p>}
      {(!state && !error || pending) && <Spin />}
      {!brand && !readOnly && state?.brandSigned && state.released && state.state !== 'DECLINED' && <p>Brand đã ký</p>}
      {!brand && !readOnly && state?.creatorSigned && !state.finalReady && <Alert type="info" title="Đang cập nhật bản đã ký" />}
      {brand && state?.editable && !state.prepareReady && <Alert type="info" title="Cần bổ sung thông tin hợp đồng của hai bên." />}
      {previewKey && preview?.key === previewKey && <iframe title="Nội dung hợp đồng PDF" src={preview.url}
        onLoad={() => setDisplayed(previewKey)} style={{ width: '100%', height: '62vh', border: 0, marginBlock: 12 }} />}
      {!readOnly && state && <Space wrap>
        {(state.editable || !brand && signing && state.released && !state.creatorSigned) &&
          <Button disabled={busy} onClick={editProfile}>Chỉnh sửa thông tin</Button>}
        {!brand && signing && state.released && !state.creatorSigned && <Button danger disabled={busy} onClick={() => Modal.confirm({
          title: 'Từ chối hợp đồng?', content: 'Hồ sơ hợp tác sẽ đóng và phần ngân sách đã giữ sẽ được giải phóng.',
          okText: 'Từ chối hợp đồng', cancelText: 'Quay lại',
          onOk: () => run(async () => {
            const { data } = await apiClient.post(root + '/decline');
            apply(data.data);
          }),
        })}>Hủy hợp đồng</Button>}
        {canSign && <Button type="primary" loading={busy} disabled={busy} onClick={sign}>Ký hợp đồng</Button>}
      </Space>}
      {editing && state && <Modal open title="Chỉnh sửa thông tin của tôi" onCancel={() => setEditing(false)}
        okText="Lưu thông tin" cancelText="Quay lại" confirmLoading={busy} onOk={() => form.submit()}>
        {error && <Alert type="error" title={error} />}
        <p>Email ký hợp đồng {state.email}</p>
        {!brand && signing && <p>Thông tin mới được lưu cho lần sau. Bản hợp đồng đang chờ ký giữ nguyên.</p>}
        <Form form={form} layout="vertical" onFinish={fields => void run(async () => {
          const { data } = await apiClient.put(root + '/party', { revision: state.revision, fields });
          apply(data.data);
          if (!brand && signing) setNotice('Đã lưu thông tin cho hợp đồng sau. Bản hiện tại giữ nguyên.');
          setEditing(false);
        })}><ContractProfileFields brand={brand} /></Form>
      </Modal>}
    </>}
  </Modal>;
}
