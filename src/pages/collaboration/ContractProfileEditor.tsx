import { useState } from 'react';
import { Alert, Button, Form, Modal } from 'antd';
import apiClient, { getErrorMessage } from '../../services/apiClient';
import ContractProfileFields from './ContractProfileFields';

export default function ContractProfileEditor({ brand, name }: { brand: boolean; name: string }) {
  const [form] = Form.useForm<Record<string,string>>();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const path = '/me/contract-profile';

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await task(); }
    catch (cause) { setError(getErrorMessage(cause)); }
    finally { setBusy(false); }
  }

  return <>
    <Button loading={busy && !open} onClick={() => void run(async () => {
      const { data } = await apiClient.get(path);
      form.resetFields();
      form.setFieldsValue({ [brand ? 'client_rep' : 'contractor_name']: name, ...data.data });
      setOpen(true);
    })}>Thông tin hợp đồng</Button>
    {error && !open && <Alert type="error" title={error} />}
    <Modal open={open} title="Thông tin hợp đồng" onCancel={() => setOpen(false)}
      okText="Lưu thông tin" cancelText="Quay lại" confirmLoading={busy} onOk={() => form.submit()}>
      {error && <Alert type="error" title={error} />}
      <p>Thông tin mới sẽ được dùng khi tạo hợp đồng. Bản đang chờ ký giữ nguyên.</p>
      <Form form={form} layout="vertical" onFinish={fields => void run(async () => {
        await apiClient.put(path,fields);
        setOpen(false);
      })}><ContractProfileFields brand={brand} /></Form>
    </Modal>
  </>;
}
