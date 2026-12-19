import { wf, workflowLocale } from '../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import DocumentPages from '../collaboration/DocumentPages';
import { Alert, Button, Card, Checkbox, Input, Modal, Select, Space } from 'antd';
import apiClient, { resolveStreamBaseUrl } from '../../services/apiClient';
import { getErrorMessage } from '../../i18n/workflowErrors';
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
  useTranslation('outreach');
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
      setError(wf('fileExceedsMiB'));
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
    return legacy && state ? <Alert type="info" title={wf('awaitingSignedCopyFromBrand')} /> : null;
  }

  const inactive = disabled || busy || !state;
  const signed = state?.brandSignedId;
  const draft = state?.draftId;
  const final = state?.bothSignedId;
  const previous = state?.history?.filter(item => ![draft, signed, final].includes(item.id)) ?? [];
  const fileTypes: Record<string, string> = { DRAFT: wf('draft'), BRAND_SIGNED: wf('brandSigned'), BOTH_SIGNED: wf('bothPartiesSigned') };

  return <Card title={wf('contract')} size="small" style={{ marginBlock: 12 }}>
    <Space orientation="vertical" style={{ width: '100%' }}>
      {error && <Alert type="error" title={error} action={!brand && onRefresh
        ? <Button size="small" disabled={busy} onClick={onRefresh}>{wf('reloadInvitation')}</Button>
        : undefined} />}
      {legacy && brand && !signed && <Alert type="info" title={wf('awaitingSignedCopyFromBrand')} />}
      {brand && disabled && !state?.sent && <div>{wf('saveProposalToPrepareContract')}</div>}
      {brand && !draft && !state?.sent && <Button disabled={inactive} onClick={() => void generate()}>{wf('createAndPreviewContract')}</Button>}
      {brand && draft && <Space wrap>
        <Button disabled={busy} onClick={() => void show(draft)}>{wf('viewContract')}</Button>
        <Button disabled={inactive || state.sent} onClick={() => setEditing(true)}>{wf('editContract')}</Button>
        {state.wordAvailable && <Button disabled={busy} onClick={() => void download(draft, true)}>{wf('downloadWordCopy')}</Button>}
        <Button disabled={inactive || state.sent} onClick={() => editedInput.current?.click()}>{wf('uploadEditedCopy')}</Button>
        <Button disabled={busy} onClick={() => void download(draft)}>{wf('downloadPDFToSign')}</Button>
        <Button disabled={inactive || state.sent} onClick={() => signedInput.current?.click()}>{wf('uploadBrandSignedCopy')}</Button>
        <input ref={editedInput} hidden type="file" accept=".docx,.pdf" onChange={event => void upload(event.currentTarget, draft, true)} />
        <input ref={signedInput} hidden type="file" accept=".pdf" onChange={event => void upload(event.currentTarget, draft, false)} />
      </Space>}
      {signed && <Space wrap>
        <Button disabled={busy} onClick={() => void show(signed)}>{wf('viewBrandSignedContract')}</Button>
        {!brand && <><Button disabled={busy} onClick={() => void download(signed)}>{wf('downloadForSigning')}</Button>
          {editable && <Button disabled={busy} onClick={() => signedInput.current?.click()}>{wf('uploadFullySignedContract')}</Button>}
          <input ref={signedInput} hidden type="file" accept=".pdf" onChange={event => void upload(event.currentTarget, signed, false)} />
        </>}
      </Space>}
      {final && <Space wrap>
        <Button disabled={busy} onClick={() => void show(final)}>{wf('viewSignedCopy')}</Button>
        <Button disabled={busy} onClick={() => void download(final)}>{wf('downloadSignedCopy')}</Button>
      </Space>}
      {brand && signed && editable && canSend && (!state?.sent || (!legacy && !activeInvitation)) && <>
        <Checkbox checked={checked} onChange={event => setChecked(event.target.checked)}>{wf('iVerifiedTheSignedCopyMatchesThe')}</Checkbox>
        <Button type="primary" disabled={busy || !checked} onClick={() => void run(async () => {
          if (legacy) {
            const response = await apiClient.post(root + '/send-legacy', { revision: deal.revision, documentId: signed });
            applyStatus(response.data.data);
          } else await send?.(signed);
        })}>{legacy ? wf('sendContractToCreator') : wf('sendInvitationWithContract')}</Button>
      </>}
      {brand && state?.sent && <div>{wf('brandSignedContractSentToCreator')}</div>}
      {previous.length > 0 && <Select<string> placeholder={wf('contractHistory')}
        aria-label={wf('contractHistory')} style={{ minWidth: 220 }} disabled={busy}
        onChange={id => void show(id)} options={previous.map(item => ({
          value: item.id,
          label: wf('proposal', { v0: item.revision, v1: fileTypes[item.type], v2: new Date(item.createdAt).toLocaleString(workflowLocale()) }),
        }))} />}
      {!brand && final && editable && <>
        <Checkbox checked={checked} onChange={event => setChecked(event.target.checked)}>{wf('iVerifiedBothSignaturesArePresent')}</Checkbox>
        <Button type="primary" disabled={!checked || busy} onClick={() => void run(async () => {
          const body = { revision: deal.revision, documentId: final };
          await apiClient.post(root + '/confirm', body, { headers: { 'Idempotency-Key': await writeKey(deal.id + ':hand-confirm', body) } });
          onConfirmed?.();
        })}>{wf('confirmCollaboration')}</Button>
      </>}
    </Space>
    <Modal title={wf('editContractTerms')} open={editing} onCancel={() => { setEditing(false); setExtra(state?.extraTerms ?? ''); }}
      okText={wf('saveAndRegenerateDraft')} cancelText={wf('cancel')} confirmLoading={busy} onOk={() => void generate()}>
      <p>{wf('toChangeFeesKPIsDeliverablesOrDeadlines')}</p>
      <Input.TextArea aria-label={wf('additionalTerms')} value={extra} maxLength={10000} rows={5} onChange={event => setExtra(event.target.value)} />
    </Modal>
    <Modal title={wf('contractPreview')} open={!!preview} onCancel={() => setPreview('')} footer={null} width={850}>
      {preview && <><DocumentPages key={preview} src={preview} />
        <a href={preview} download="hop-dong.pdf">{wf('downloadOriginal')}</a></>}
    </Modal>
  </Card>;
}
