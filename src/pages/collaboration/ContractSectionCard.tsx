import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Input, Modal, Space, Tag } from 'antd';
import { contractService as api, type Contract } from '../../services/api/contractService';
import apiClient, { getErrorMessage } from '../../services/apiClient';
import type { Deal } from '../../services/api/dealService';
import EContractPanel from './EContractPanel';
import HandSignedContract from '../crm/HandSignedContract';

export default function ContractSectionCard({ id, brand, completed, onAvailability }: { id: string; brand: boolean; completed: boolean;
  onAvailability?: (available: boolean, ready: boolean) => void }) {
  const [contract, setContract] = useState<Contract | null>();
  const [legacyDeal, setLegacyDeal] = useState<Deal>();
  const [error, setError] = useState('');
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [reason, setReason] = useState('');

  useEffect(() => {
    let active = true;
    setLegacyDeal(undefined);
    api.current(id).then(async current => {
      if (!active) return;
      setContract(current);
      if (current) return;
      const response = await apiClient.get(`/collaborations/${id}/hand-signature-deal`);
      if (active && response.data.data?.id) setLegacyDeal(response.data.data);
    }).catch(failure => { if (active) setError(getErrorMessage(failure)); });
    return () => { active = false; };
  }, [id, reload]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function open(certificate: boolean) {
    setBusy(true);
    setError('');
    try {
      const path = certificate ? '/acceptance-certificate' : '/' + contract?.id + '/file';
      setPreview(URL.createObjectURL(await api.pdf(api.root(id) + path, certificate ? 'post' : 'get')));
    } catch (failure) { setError(getErrorMessage(failure)); }
    finally { setBusy(false); }
  }

  async function terminate() {
    if (!contract || !reason.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.write(api.root(id) + '/' + contract.id + '/termination',
        { expectedVersion: contract.stateVersion, reason: reason.trim() });
      setReason('');
      setReload(value => value + 1);
    } catch (failure) { setError(getErrorMessage(failure)); }
    finally { setBusy(false); }
  }

  const reloadFinal = useCallback(() => setReload(value => value + 1), []);
  const workflow = <EContractPanel key={id} id={id} brand={brand} onAvailability={onAvailability} onCompleted={reloadFinal} />;
  if (!contract && !legacyDeal && !(brand && completed) && !error) return workflow;
  return <>{workflow}<Card size="small" title="Hợp đồng và biên bản" style={{ marginBlock: 16 }}>
    {error && <Alert type="error" title={error} />}
    {legacyDeal && <HandSignedContract deal={legacyDeal} brand={brand} legacy canSend
      onRefresh={() => setReload(value => value + 1)} onConfirmed={() => setReload(value => value + 1)} />}
    <Space wrap>
      {contract && <>
        <Tag>{contract.signingMethod === 'HAND_SIGNED' ? 'Đã ký tay hai bên' : contract.signingMethod === 'ECONTRACT' ? 'Đã ký điện tử hai bên' : 'Hợp đồng đã lưu'}</Tag>
        <Button disabled={busy} onClick={() => void open(false)}>Xem PDF hợp đồng</Button>
      </>}
      {brand && completed && <Button disabled={busy} onClick={() => void open(true)}>Xuất biên bản nghiệm thu PDF</Button>}
    </Space>
    {brand && contract && ['SIGNED', 'EXTERNAL_UPLOADED'].includes(contract.status) &&
      <Space wrap style={{ marginTop: 12 }}>
        <Input aria-label="Lý do chấm dứt" placeholder="Lý do chấm dứt" value={reason} maxLength={2000} onChange={event => setReason(event.target.value)} />
        <Button danger loading={busy} disabled={!reason.trim()} onClick={() => void terminate()}>Ghi nhận chấm dứt</Button>
      </Space>}
    <Modal title="Hồ sơ hợp đồng" open={!!preview} width={760} footer={null} onCancel={() => setPreview('')}>
      {preview && <><iframe title="Xem trước PDF" src={preview} style={{ width: '100%', height: '60vh', border: 0 }} />
        <a href={preview} download="tai-lieu-hop-tac.pdf">Tải PDF</a></>}
    </Modal>
  </Card></>;
}
