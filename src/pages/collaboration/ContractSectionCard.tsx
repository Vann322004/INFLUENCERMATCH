import { useEffect, useState } from 'react';
import { Alert, Button, Card, Modal, Space, Tag } from 'antd';
import DocumentPages from './DocumentPages';
import { contractService as api, type Contract } from '../../services/api/contractService';
import apiClient, { getErrorMessage } from '../../services/apiClient';
import type { Deal } from '../../services/api/dealService';
import HandSignedContract from '../crm/HandSignedContract';
import { useRealtimePageSync } from '../../hooks/useRealtimePageSync';

export default function ContractSectionCard({ id, brand, completed, onAvailability }: { id: string; brand: boolean; completed: boolean;
  onAvailability?: (available: boolean, ready: boolean) => void }) {
  const [contract, setContract] = useState<Contract | null>();
  const [legacyDeal, setLegacyDeal] = useState<Deal>();
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<{ url: string; certificate: boolean }>();
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    api.current(id).then(async current => {
      if (!active) return;
      setContract(current);
      if (current) {
        setLegacyDeal(undefined);
        return;
      }
      const response = await apiClient.get(`/collaborations/${id}/hand-signature-deal`);
      if (active) setLegacyDeal(response.data.data?.id ? response.data.data : undefined);
    }).catch(failure => { if (active && reload === 0) setError(getErrorMessage(failure)); });
    return () => { active = false; };
  }, [id, reload]);

  const contractFinalized = contract?.status === 'SIGNED' || contract?.status === 'EXTERNAL_UPLOADED';
  useRealtimePageSync(
    () => setReload(value => value + 1),
    !completed && !contractFinalized && !busy,
    { pollIntervalMs: 5000, syncOnFocus: true },
  );
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  async function open(certificate: boolean) {
    setBusy(true);
    setError('');
    try {
      const path = certificate ? '/acceptance-certificate' : '/' + contract?.id + '/file';
      const url = URL.createObjectURL(await api.pdf(api.root(id) + path, certificate ? 'post' : 'get'));
      setPreview({ url, certificate });
    } catch (failure) { setError(getErrorMessage(failure)); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (contract !== undefined) onAvailability?.(!!contract || !!legacyDeal, contract?.status === 'SIGNED'
      || contract?.status === 'EXTERNAL_UPLOADED');
  }, [contract, legacyDeal, onAvailability]);
  if (!contract && !legacyDeal && !(brand && completed) && !error) return null;
  return <><Card size="small" title="Hợp đồng và biên bản" style={{ marginBlock: 16 }}>
    {error && <Alert type="error" title={error} />}
    {legacyDeal && <HandSignedContract deal={legacyDeal} brand={brand} legacy canSend
      onRefresh={() => setReload(value => value + 1)} onConfirmed={() => setReload(value => value + 1)} />}
    <Space wrap>
      {contract && <>
        <Tag>{contract.status === 'TERMINATED_RECORDED' ? 'Đã ghi nhận chấm dứt' : contract.signingMethod === 'HAND_SIGNED' ? 'Đã ký tay hai bên' : contract.signingMethod === 'ECONTRACT' ? 'Đã ký điện tử hai bên' : 'Hợp đồng đã lưu'}</Tag>
        <Button disabled={busy} onClick={() => void open(false)}>Xem hợp đồng</Button>
      </>}
      {brand && completed && <Button disabled={busy} onClick={() => void open(true)}>Xem biên bản nghiệm thu</Button>}
    </Space>
    <Modal title={preview?.certificate ? 'Biên bản nghiệm thu' : 'Hợp đồng'} open={!!preview} width={920}
      footer={null} onCancel={() => setPreview(undefined)}>
      {preview && <>
        <DocumentPages key={preview.url} src={preview.url} />
        <a href={preview.url} download={preview.certificate ? 'bien-ban-nghiem-thu.pdf' : 'hop-dong.pdf'}>Tải bản gốc</a>
      </>}
    </Modal>
  </Card></>;
}
