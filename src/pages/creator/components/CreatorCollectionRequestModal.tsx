import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, App, Button, Form, Input, List, Modal, Select, Space, Tag, Typography } from 'antd';
import { creatorService, type CreatorCollectionRequest } from '../../../services/api/creatorService';
import { useRealtimePageSync } from '../../../hooks/useRealtimePageSync';
import './CreatorCollectionRequestModal.css';

const statusText: Record<string, string> = {
  QUEUED: 'Đang chờ thu thập',
  COLLECTING: 'Đang thu thập',
  FOUND: 'Đã thêm vào chiến dịch',
  FAILED: 'Thu thập chưa thành công',
  DISPATCH_FAILED: 'Chưa gửi được yêu cầu',
};

export default function CreatorCollectionRequestModal({
  open,
  campaignId,
  defaultPlatform,
  onClose,
  onFound,
}: {
  open: boolean;
  campaignId?: string;
  defaultPlatform: string;
  onClose: () => void;
  onFound: (username: string, platform: string) => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [requests, setRequests] = useState<CreatorCollectionRequest[]>([]);
  const hasLoadedRequests = useRef(false);
  const campaignLimit = requests[0]?.campaignLimit ?? 5;
  const campaignUsed = requests[0]?.campaignUsed
    ?? requests.filter(request => ['RESERVED', 'QUEUED', 'COLLECTING', 'FOUND'].includes(request.status)).length;

  const loadRequests = useCallback(async () => {
    if (!campaignId) return;
    try {
      setRequests(await creatorService.listCreatorCollectionRequests(campaignId));
      hasLoadedRequests.current = true;
    } catch (error) {
      if (!hasLoadedRequests.current) {
        message.error(error instanceof Error ? error.message : 'Không tải được yêu cầu thu thập.');
      }
    } finally {
      setLoadingRequests(false);
    }
  }, [campaignId, message]);

  useEffect(() => {
    if (!open || !campaignId) return;
    hasLoadedRequests.current = false;
    setLoadingRequests(true);
    form.setFieldsValue({ platform: ['TIKTOK', 'INSTAGRAM', 'FACEBOOK'].includes(defaultPlatform.toUpperCase())
      ? defaultPlatform.toUpperCase() : 'TIKTOK' });
    void loadRequests();
  }, [open, campaignId, defaultPlatform, form, loadRequests]);

  useRealtimePageSync(() => { void loadRequests(); }, open, {
    syncOnFocus: true,
    pollIntervalMs: 60_000,
  });

  const submit = async () => {
    if (!campaignId) {
      message.info('Chọn chiến dịch trước khi yêu cầu thu thập nhà sáng tạo.');
      return;
    }
    const values = await form.validateFields();
    setSaving(true);
    try {
      const result = await creatorService.requestCreatorCollection(
        campaignId, values.platform, values.profileUrl, crypto.randomUUID());
      if (result.status === 'FOUND' && result.addedToCampaign) {
        message.success(`Đã thêm @${result.username} vào chiến dịch.`);
        onFound(result.username, result.platform);
      } else if (result.status === 'FOUND') {
        message.warning(`Đã tìm thấy @${result.username}, nhưng chưa thêm được vào chiến dịch. Thử lại từ yêu cầu gần đây.`);
        await loadRequests();
      } else {
        message.success(`Đã bắt đầu thu thập dữ liệu @${result.username}. Khi hoàn tất, nhà sáng tạo sẽ tự được thêm vào chiến dịch nếu đủ điều kiện.`);
        form.setFieldValue('profileUrl', '');
        await loadRequests();
      }
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Chưa gửi được yêu cầu thu thập.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal className="creator-collection-request-modal" open={open} onCancel={onClose} title="Thêm nhà sáng tạo ngoài hệ thống" footer={null} width={620} destroyOnClose>
      <Typography.Paragraph type="secondary">
        Nhập tên tài khoản hoặc đường dẫn kênh bạn muốn thêm. Nếu chưa có trong hệ thống, chúng tôi sẽ thu thập dữ liệu và tự thêm vào danh sách chiến dịch khi kênh đủ điều kiện.
      </Typography.Paragraph>
      <Alert type="info" showIcon style={{ marginBottom: 16 }}
        message={`Đã dùng ${campaignUsed}/${campaignLimit} nhà sáng tạo ngoài hệ thống cho chiến dịch này`}
          description="Mỗi chiến dịch có thể thêm tối đa 5 nhà sáng tạo ngoài hệ thống. Kênh đang được thu thập cũng được tính; khi hoàn tất, nhà sáng tạo đủ điều kiện sẽ tự xuất hiện trong danh sách chiến dịch." />
      <Form form={form} layout="vertical" initialValues={{ platform: 'TIKTOK' }} onFinish={submit}>
        <Form.Item name="platform" label="Nền tảng" rules={[{ required: true }]}>
          <Select options={[
            { value: 'TIKTOK', label: 'TikTok' },
            { value: 'INSTAGRAM', label: 'Instagram' },
            { value: 'FACEBOOK', label: 'Facebook' },
          ]} />
        </Form.Item>
        <Form.Item name="profileUrl" label="Tên tài khoản hoặc đường dẫn kênh" rules={[
          { required: true, whitespace: true, message: 'Nhập tên tài khoản hoặc đường dẫn kênh.' },
          { max: 2048, message: 'Link quá dài.' },
        ]}>
          <Input placeholder="Ví dụ: @ten_tai_khoan hoặc đường dẫn trang cá nhân" onPressEnter={(event) => event.preventDefault()} />
        </Form.Item>
        <Space style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 18 }}>
          <Button onClick={onClose}>Đóng</Button>
          <Button type="primary" loading={saving} disabled={campaignUsed >= campaignLimit} onClick={submit}>
            {campaignUsed >= campaignLimit ? 'Đã đạt giới hạn 5 nhà sáng tạo' : 'Thu thập và thêm vào chiến dịch'}
          </Button>
        </Space>
      </Form>

      <div style={{ borderTop: '1px solid #eef0f4', paddingTop: 14 }}>
        <Typography.Title level={5} style={{ marginTop: 0 }}>Nhà sáng tạo đang được thêm vào chiến dịch</Typography.Title>
        <List
          loading={loadingRequests}
          locale={{ emptyText: 'Chưa có yêu cầu thu thập nào cho chiến dịch này.' }}
          dataSource={requests.slice(0, 5)}
          renderItem={(request) => (
            <List.Item actions={request.status === 'FOUND' && request.addedToCampaign ? [
              <Button key="open" type="link" size="small" onClick={() => onFound(request.username, request.platform)}>
                Mở danh sách chiến dịch
              </Button>,
            ] : undefined}>
              <List.Item.Meta
                title={<Space wrap><span>@{request.username}</span><Tag>{request.platform}</Tag>
                  <Tag color={request.status === 'FOUND' && request.addedToCampaign ? 'green'
                    : request.status === 'FAILED' || request.status === 'DISPATCH_FAILED' ? 'red' : 'blue'}>
                    {request.status === 'FOUND' && !request.addedToCampaign
                      ? 'Đã tìm thấy · Chưa thêm được'
                      : statusText[request.status] || request.status}
                  </Tag></Space>}
                description={request.message}
              />
            </List.Item>
          )}
        />
      </div>
    </Modal>
  );
}
