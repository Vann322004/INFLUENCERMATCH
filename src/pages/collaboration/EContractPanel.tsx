import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Form, Input, Modal, Space, Tag } from 'antd';
import apiClient, { getErrorMessage, resolveStreamBaseUrl } from '../../services/apiClient';

interface Status {
  revision: number;
  state: string;
  editable: boolean;
  prepareReady: boolean;
  released: boolean;
  brandSigned: boolean;
  finalReady: boolean;
  fields: Record<string, string>;
  email: string;
  attemptId?: string;
}

const brandFields = {
  client_name: 'Tên doanh nghiệp', client_address: 'Địa chỉ doanh nghiệp', client_tax_code: 'Mã số thuế',
  client_rep: 'Người đại diện', client_rep_title: 'Chức vụ người đại diện', sign_place: 'Địa điểm ký',
};
const creatorFields = {
  contractor_name: 'Họ và tên', contractor_birth_date: 'Ngày sinh', contractor_id_no: 'Số giấy tờ định danh',
  contractor_id_issue: 'Ngày và nơi cấp', contractor_address: 'Địa chỉ', contractor_bank_account: 'Số tài khoản và ngân hàng',
  contractor_tax_code: 'Mã số thuế cá nhân',
};
const labels: Record<string, string> = {
  WAITING_DETAILS: 'Chờ bổ sung thông tin hai bên', PREPARING: 'Đang tạo bản nháp', DRAFT: 'Bản nháp',
  SUBMITTING: 'Đang gửi ký', SIGNING: 'Đang chờ ký', COMPLETED: 'Đã ký điện tử hai bên',
  VOIDED: 'Yêu cầu ký đã đóng', FAILED: 'Tạo hợp đồng thất bại',
};

export default function EContractPanel({ id, brand, onAvailability, onCompleted }: {
  id: string; brand: boolean; onAvailability?: (available: boolean, ready: boolean) => void; onCompleted?: () => void;
}) {
  const root = `/collaborations/${id}/econtract`;
  const [state, setState] = useState<Status | null>();
  const [editing, setEditing] = useState<Status>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pdf, setPdf] = useState<{ url: string; attempt: string }>();
  const [viewedAttempt, setViewedAttempt] = useState<string>();
  const [signUrl, setSignUrl] = useState('');
  const lock = useRef(false);

  useEffect(() => {
    const request = new AbortController();
    setState(undefined);
    setError('');
    apiClient.get(root, { signal: request.signal }).then(({ data }) => setState(data.data ?? null))
      .catch(failure => { if (!request.signal.aborted) setError(getErrorMessage(failure)); });
    return () => request.abort();
  }, [root]);

  const available = state === undefined ? undefined : state !== null;
  const finalReady = state?.finalReady === true;
  useEffect(() => {
    if (available !== undefined) onAvailability?.(available, finalReady);
  }, [available, finalReady, onAvailability]);

  useEffect(() => () => { if (pdf) URL.revokeObjectURL(pdf.url); }, [pdf]);

  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    setBusy(true);
    setError('');
    lock.current = true;
    try { await action(); }
    catch (failure) { setError(getErrorMessage(failure)); }
    finally { lock.current = false; setBusy(false); }
  }

  function apply(next: Status) {
    setState(next);
    if (next.finalReady && !state?.finalReady) onCompleted?.();
  }

  function action(path: string, body?: object) {
    return run(async () => {
      const { data } = await apiClient.post(root + path, body);
      apply(data.data);
      setSignUrl('');
    });
  }

  const activeState = state?.state;
  useEffect(() => {
    if (!activeState || !['PREPARING', 'SUBMITTING', 'SIGNING', 'DRAFT', 'WAITING_DETAILS', 'VOIDED', 'FAILED'].includes(activeState)) return;
    const timer = window.setInterval(() => {
      if (lock.current) return;
      const needsSync = ['PREPARING', 'SUBMITTING', 'SIGNING'].includes(activeState);
      const request = needsSync ? apiClient.post(root + '/refresh') : apiClient.get(root);
      void request.then(({ data }) => {
        if (!lock.current && data.data) apply(data.data);
      }).catch(() => {});
    }, ['PREPARING', 'SUBMITTING'].includes(activeState) ? 4500 : 15000);
    return () => window.clearInterval(timer);
  }, [activeState, root, onCompleted]);

  if (!state) return error ? <Alert type="error" title={error} /> : null;
  if (state.state === 'COMPLETED') return null;
  const attempt = state.attemptId;
  const partyFields = Object.entries(brand ? brandFields : creatorFields);
  const canSign = state.state === 'SIGNING'
    && (brand ? !state.brandSigned : state.brandSigned && state.released);
  const canCreate = brand && state.editable && ['WAITING_DETAILS', 'FAILED', 'VOIDED', 'PREPARING'].includes(state.state);

  return <Card size="small" title="Hợp đồng điện tử" style={{ marginBlock: 16 }}>
    <Space wrap>
      <Tag>{state.state === 'SIGNING' && state.brandSigned ? (state.released ? 'Chờ Creator ký' : 'Brand đã ký') : labels[state.state]}</Tag>
      {state.editable && <Button disabled={busy} onClick={() => setEditing(state)}>Sửa thông tin của tôi</Button>}
      {canCreate && <Button type="primary" loading={busy} disabled={!state.prepareReady}
        onClick={() => void action('/draft', { revision: state.revision })}>Tạo hợp đồng</Button>}
      {brand && attempt && state.state === 'DRAFT' && <>
        <Button loading={busy} onClick={() => void run(async () => {
          const { data } = await apiClient.get<Blob>(`${root}/draft/${attempt}/file`, { responseType: 'blob', baseURL: resolveStreamBaseUrl() });
          setPdf({ url: URL.createObjectURL(data), attempt });
          setViewedAttempt(attempt);
        })}>Xem hợp đồng</Button>
        <Button type="primary" loading={busy} disabled={viewedAttempt !== attempt}
          onClick={() => void action('/submit', { revision: state.revision, attemptId: attempt })}>Gửi ký điện tử</Button>
      </>}
      {canSign && <Button type="primary" loading={busy} onClick={() => void run(async () => {
        const { data } = await apiClient.post(root + '/signing-link');
        setSignUrl(data.data.url);
      })}>Lấy link ký hợp đồng</Button>}
      {canSign && signUrl && <Button type="link" href={signUrl} target="_blank" rel="noreferrer">Ký trên eContract.online</Button>}
      {brand && state.state === 'SIGNING' && state.brandSigned && !state.released &&
        <Button type="primary" loading={busy} onClick={() => void action('/release')}>Gửi hợp đồng cho Creator</Button>}
      <Button loading={busy} onClick={() => void action('/refresh')}>Cập nhật trạng thái</Button>
      {brand && attempt && ['DRAFT', 'SUBMITTING', 'SIGNING'].includes(state.state) &&
        <Button danger disabled={busy} onClick={() => Modal.confirm({
          title: 'Hủy yêu cầu ký hiện tại?', okText: 'Hủy yêu cầu ký', cancelText: 'Giữ lại',
          onOk: () => action('/void'),
        })}>Hủy yêu cầu ký</Button>}
    </Space>
    {state.editable && !state.prepareReady && <p>Cần đủ thông tin của cả hai bên để tạo hợp đồng.</p>}
    {error && <Alert type="error" title={error} style={{ marginTop: 12 }} />}
    <Modal open={!!editing} title="Thông tin của tôi trên hợp đồng" onCancel={() => setEditing(undefined)}
      okText="Lưu thông tin" cancelText="Đóng" confirmLoading={busy} onOk={() => void run(async () => {
        if (!editing) return;
        const missing = partyFields.find(([name]) => !editing.fields[name]?.trim());
        if (missing) {
          setError('Vui lòng điền ' + missing[1].toLowerCase() + '.');
          return;
        }
        const { data } = await apiClient.put(root + '/party', { revision: editing.revision, fields: editing.fields });
        apply(data.data);
        setEditing(undefined);
      })}>
      {error && <Alert type="error" title={error} />}
      <p>Email ký hợp đồng {state.email}</p>
      {editing && <Form layout="vertical">
        {partyFields.map(([name, label]) =>
          <Form.Item key={name} label={label} htmlFor={name + id} required>
            <Input id={name + id} maxLength={500} type={name === 'contractor_birth_date' ? 'date' : 'text'}
              value={editing.fields[name] ?? ''} onChange={event => {
                const value = event.target.value;
                setEditing(current => current && ({ ...current, fields: { ...current.fields, [name]: value } }));
              }} />
          </Form.Item>)}
      </Form>}
    </Modal>
    <Modal open={!!pdf && pdf.attempt === attempt} title="Xem trước hợp đồng eContract" onCancel={() => setPdf(undefined)} footer={null} width={860}>
      {pdf && <iframe title="Bản nháp hợp đồng" src={pdf.url} style={{ width: '100%', height: '65vh', border: 0 }} />}
    </Modal>
  </Card>;
}
