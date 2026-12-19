import { useEffect, useRef, useState } from 'react';
import DocumentPages from '../collaboration/DocumentPages';
import { Alert, Button, Card, Checkbox, Input, Modal, Select, Space } from 'antd';
import apiClient, { getErrorMessage, resolveStreamBaseUrl } from '../../services/apiClient';
import type { Deal } from '../../services/api/dealService';
import { writeKey } from './cooperationWriteKey';

interface ContractStatus {
  draftId: string | null;
  brandSignedId: string | null;
  bothSignedId: string | null;
  wordAvailable: boolean;
  extraTerms: string;
  sent: boolean;
  history: { id: string; revision: number; type: string; createdAt: string }[];
}

interface Props {
  deal: Deal;
  brand: boolean;
  disabled?: boolean;
  legacy?: boolean;
  canSend?: boolean;
  activeInvitation?: boolean;
  send?: (signedDocumentId: string) => Promise<void>;
  onConfirmed?: () => void;
  onRefresh?: () => void;
  onPresence?: (sent: boolean) => void;
}

export default function HandSignedContract({ deal, brand, disabled, legacy, canSend, activeInvitation, send, onConfirmed, onRefresh, onPresence }: Props) {
  const root = brand ? `/campaigns/${deal.campaignId}/deals/${deal.id}/contract`
    : `/creators/portal/cooperation-deals/${deal.id}/contract`;
  const editable = !disabled;
  const [state, setState] = useState<ContractStatus>();
  const [extra, setExtra] = useState('');
  const [editing, setEditing] = useState(false);
  const [checked, setChecked] = useState(false);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const editedInput = useRef<HTMLInputElement>(null);
  const signedInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    apiClient.get(root, { signal: controller.signal }).then(response => {
      const current: ContractStatus = response.data.data;
      setState(current);
      setExtra(current.extraTerms);
    }).catch(failure => {
      if (!controller.signal.aborted) setError(getErrorMessage(failure));
    });
    return () => controller.abort();
  }, [root, deal.revision]);
  useEffect(() => { if (state) onPresence?.(state.sent); }, [state, onPresence]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try { await action(); }
    catch (failure) { setError(getErrorMessage(failure)); }
    finally { setBusy(false); lock.current = false; }
  }

  async function file(id: string, asWord = false) {
    const { data } = await apiClient.get<Blob>(`${root}/files/${id}`, {
      baseURL: resolveStreamBaseUrl(), params: asWord ? { word: true } : undefined, responseType: 'blob',
    });
    return URL.createObjectURL(data);
  }

  function show(id: string) { return run(async () => setPreview(await file(id))); }
  function download(id: string, asWord = false) {
    return run(async () => {
      const url = await file(id, asWord);
      const link = document.createElement('a');
      link.href = url;
      link.download = asWord ? 'hop-dong.docx' : 'hop-dong.pdf';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    });
  }

  function applyStatus(next: ContractStatus) {
    setState(next);
    setExtra(next.extraTerms);
    setChecked(false);
  }

  function generate() {
    return run(async () => {
      const response = await apiClient.post(root + '/draft', {
        revision: deal.revision, previousDraftId: state?.draftId, extraTerms: extra,
      });
      applyStatus(response.data.data);
      setEditing(false);
      setPreview(await file(response.data.data.draftId));
    });
  }

  function upload(input: HTMLInputElement, id: string, draft: boolean) {
    const selected = input.files?.[0];
    input.value = '';
    if (!selected) return;
    if (selected.size > 15 * 1024 * 1024) {
      setError('Tệp vượt quá 15 MiB.');
      return;
    }
    return run(async () => {
      const form = new FormData();
      form.append('file', selected);
      form.append('revision', String(deal.revision));
      form.append(draft ? 'previousDraftId' : 'documentId', id);
      const response = await apiClient.post(root + (draft ? '/draft' : '/signed'), form,
        { baseURL: resolveStreamBaseUrl(), headers: { 'Content-Type': 'multipart/form-data' } });
      const next: ContractStatus = response.data.data;
      applyStatus(next);
      const document = draft ? next.draftId : brand ? next.brandSignedId : next.bothSignedId;
      if (document) setPreview(await file(document));
    });
  }

  if (!brand && !state?.brandSignedId) {
    if (error) return <Alert type="error" title={error} />;
    return legacy && state ? <Alert type="info" title="Chờ Brand tải bản ký tay." /> : null;
  }

  const inactive = disabled || busy || !state;
  const signed = state?.brandSignedId;
  const draft = state?.draftId;
  const final = state?.bothSignedId;
  const previous = state?.history?.filter(item => ![draft, signed, final].includes(item.id)) ?? [];
  const fileTypes: Record<string, string> = { DRAFT: 'Bản nháp', BRAND_SIGNED: 'Brand đã ký', BOTH_SIGNED: 'Hai bên đã ký' };

  return <Card title="Hợp đồng" size="small" style={{ marginBlock: 12 }}>
    <Space orientation="vertical" style={{ width: '100%' }}>
      {error && <Alert type="error" title={error} action={!brand && onRefresh
        ? <Button size="small" disabled={busy} onClick={onRefresh}>Tải lại lời mời</Button>
        : undefined} />}
      {legacy && brand && !signed && <Alert type="info" title="Chờ Brand tải bản ký tay." />}
      {brand && disabled && !state?.sent && <div>Lưu đề xuất hiện tại để chuẩn bị hợp đồng.</div>}
      {brand && !draft && !state?.sent && <Button disabled={inactive} onClick={() => void generate()}>Tạo và xem hợp đồng</Button>}
      {brand && draft && <Space wrap>
        <Button disabled={busy} onClick={() => void show(draft)}>Xem hợp đồng</Button>
        <Button disabled={inactive || state.sent} onClick={() => setEditing(true)}>Chỉnh sửa hợp đồng</Button>
        {state.wordAvailable && <Button disabled={busy} onClick={() => void download(draft, true)}>Tải bản Word để sửa</Button>}
        <Button disabled={inactive || state.sent} onClick={() => editedInput.current?.click()}>Tải lên bản đã chỉnh sửa</Button>
        <Button disabled={busy} onClick={() => void download(draft)}>Tải PDF để ký tay</Button>
        <Button disabled={inactive || state.sent} onClick={() => signedInput.current?.click()}>Tải lên bản Brand đã ký</Button>
        <input ref={editedInput} hidden type="file" accept=".docx,.pdf" onChange={event => void upload(event.currentTarget, draft, true)} />
        <input ref={signedInput} hidden type="file" accept=".pdf" onChange={event => void upload(event.currentTarget, draft, false)} />
      </Space>}
      {signed && <Space wrap>
        <Button disabled={busy} onClick={() => void show(signed)}>Xem hợp đồng Brand đã ký</Button>
        {!brand && <><Button disabled={busy} onClick={() => void download(signed)}>Tải hợp đồng để ký tay</Button>
          {editable && <Button disabled={busy} onClick={() => signedInput.current?.click()}>Tải lên hợp đồng đã ký hai bên</Button>}
          <input ref={signedInput} hidden type="file" accept=".pdf" onChange={event => void upload(event.currentTarget, signed, false)} />
        </>}
      </Space>}
      {final && <Space wrap>
        <Button disabled={busy} onClick={() => void show(final)}>Xem bản ký hai bên</Button>
        <Button disabled={busy} onClick={() => void download(final)}>Tải bản ký hai bên</Button>
      </Space>}
      {brand && signed && editable && canSend && (!state?.sent || (!legacy && !activeInvitation)) && <>
        <Checkbox checked={checked} onChange={event => setChecked(event.target.checked)}>Tôi đã kiểm tra bản ký khớp với lời mời.</Checkbox>
        <Button type="primary" disabled={busy || !checked} onClick={() => void run(async () => {
          if (legacy) {
            const response = await apiClient.post(root + '/send-legacy', { revision: deal.revision, documentId: signed });
            applyStatus(response.data.data);
          } else await send?.(signed);
        })}>{legacy ? 'Gửi hợp đồng cho nhà sáng tạo' : 'Gửi lời mời kèm hợp đồng'}</Button>
      </>}
      {brand && state?.sent && <div>Đã gửi bản hợp đồng thương hiệu ký cho nhà sáng tạo.</div>}
      {previous.length > 0 && <Select<string> placeholder="Xem lịch sử hợp đồng"
        aria-label="Xem lịch sử hợp đồng" style={{ minWidth: 220 }} disabled={busy}
        onChange={id => void show(id)} options={previous.map(item => ({
          value: item.id,
          label: `Đề xuất ${item.revision} · ${fileTypes[item.type]} · ${new Date(item.createdAt).toLocaleString('vi-VN')}`,
        }))} />}
      {!brand && final && editable && <>
        <Checkbox checked={checked} onChange={event => setChecked(event.target.checked)}>Tôi đã kiểm tra bản tải lên có đủ hai chữ ký.</Checkbox>
        <Button type="primary" disabled={!checked || busy} onClick={() => void run(async () => {
          const body = { revision: deal.revision, documentId: final };
          await apiClient.post(root + '/confirm', body, { headers: { 'Idempotency-Key': await writeKey(deal.id + ':hand-confirm', body) } });
          onConfirmed?.();
        })}>Xác nhận hợp tác</Button>
      </>}
    </Space>
    <Modal title="Chỉnh sửa điều khoản hợp đồng" open={editing} onCancel={() => { setEditing(false); setExtra(state?.extraTerms ?? ''); }}
      okText="Lưu và tạo lại bản nháp" cancelText="Hủy" confirmLoading={busy} onOk={() => void generate()}>
      <p>Để đổi phí, KPI, ấn phẩm hoặc thời hạn, quay lại phần đề xuất và lưu bản mới.</p>
      <Input.TextArea aria-label="Điều khoản bổ sung" value={extra} maxLength={10000} rows={5} onChange={event => setExtra(event.target.value)} />
    </Modal>
    <Modal title="Xem trước hợp đồng" open={!!preview} onCancel={() => setPreview('')} footer={null} width={850}>
      {preview && <><DocumentPages key={preview} src={preview} />
        <a href={preview} download="hop-dong.pdf">Tải bản gốc</a></>}
    </Modal>
  </Card>;
}
