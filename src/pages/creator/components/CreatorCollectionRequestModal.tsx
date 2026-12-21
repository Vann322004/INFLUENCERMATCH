import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, App, Button, Form, Input, List, Modal, Select, Space, Spin, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { creatorService, type CreatorCollectionRequest } from '../../../services/api/creatorService';
import { useRealtimePageSync } from '../../../hooks/useRealtimePageSync';
import './CreatorCollectionRequestModal.css';

const MAX_BATCH_CHANNELS = 5;

const parseChannelInputs = (raw: string): string[] => {
  const parts = String(raw || '')
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set(parts));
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
  const { i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [requests, setRequests] = useState<CreatorCollectionRequest[]>([]);
  const hasLoadedRequests = useRef(false);
  const rawInput = Form.useWatch('profileUrl', form) || '';
  const parsedChannels = useMemo(() => parseChannelInputs(rawInput), [rawInput]);

  const campaignLimit = requests[0]?.campaignLimit ?? 5;
  const campaignUsed = requests[0]?.campaignUsed
    ?? requests.filter(request => ['RESERVED', 'QUEUED', 'COLLECTING', 'FOUND'].includes(request.status)).length;
  const remainingSlots = Math.max(0, campaignLimit - campaignUsed);
  const maxAllowedNow = Math.min(MAX_BATCH_CHANNELS, remainingSlots);
  const activePendingCount = requests.filter(r => ['RESERVED', 'QUEUED', 'COLLECTING'].includes(r.status)).length;

  const statusText: Record<string, string> = isEn
    ? {
        RESERVED: 'Queued',
        QUEUED: 'Queued for crawl',
        COLLECTING: 'Crawling data…',
        FOUND: 'Added to campaign',
        FAILED: 'Crawl failed',
        DISPATCH_FAILED: 'Dispatch failed',
      }
    : {
        RESERVED: 'Đang xếp hàng',
        QUEUED: 'Đang chờ thu thập',
        COLLECTING: 'Đang thu thập dữ liệu…',
        FOUND: 'Đã thêm vào chiến dịch',
        FAILED: 'Thu thập chưa thành công',
        DISPATCH_FAILED: 'Chưa gửi được yêu cầu',
      };

  const loadRequests = useCallback(async () => {
    if (!campaignId) return;
    try {
      const list = await creatorService.listCreatorCollectionRequests(campaignId);
      const sorted = [...list].sort((a, b) => {
        const ta = a.requestedAt ? Date.parse(a.requestedAt) : 0;
        const tb = b.requestedAt ? Date.parse(b.requestedAt) : 0;
        return tb - ta;
      });
      setRequests(sorted);
      hasLoadedRequests.current = true;
    } catch (error) {
      if (!hasLoadedRequests.current) {
        message.error(error instanceof Error ? error.message : (isEn ? 'Could not load collection requests.' : 'Không tải được yêu cầu thu thập.'));
      }
    } finally {
      setLoadingRequests(false);
    }
  }, [campaignId, isEn, message]);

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
    pollIntervalMs: activePendingCount > 0 ? 4_500 : 30_000,
  });

  const submit = async () => {
    if (!campaignId) {
      message.info(isEn ? 'Select a campaign before requesting creator collection.' : 'Chọn chiến dịch trước khi yêu cầu thu thập nhà sáng tạo.');
      return;
    }
    const values = await form.validateFields();
    const channels = parseChannelInputs(values.profileUrl);
    if (channels.length === 0) {
      message.warning(isEn ? 'Enter at least one handle or channel URL.' : 'Nhập ít nhất 1 tài khoản hoặc liên kết kênh.');
      return;
    }
    if (channels.length > MAX_BATCH_CHANNELS) {
      message.warning(isEn ? `Maximum ${MAX_BATCH_CHANNELS} channels per submission.` : `Tối đa ${MAX_BATCH_CHANNELS} kênh mỗi lần gửi.`);
      return;
    }
    if (channels.length > remainingSlots) {
      message.warning(isEn
        ? `Only ${remainingSlots} slot(s) remaining for this campaign.`
        : `Chiến dịch chỉ còn ${remainingSlots} lượt thêm Creator.`);
      return;
    }

    setSaving(true);
    try {
      const results = await Promise.allSettled(
        channels.map(channel =>
          creatorService.requestCreatorCollection(campaignId, values.platform, channel, crypto.randomUUID()),
        ),
      );

      let foundAdded = 0;
      let queued = 0;
      let failed = 0;
      let lastFound: { username: string; platform: string } | null = null;
      const fulfilledItems: CreatorCollectionRequest[] = [];

      for (const r of results) {
        if (r.status === 'fulfilled') {
          fulfilledItems.push(r.value);
          if (r.value.status === 'FOUND' && r.value.addedToCampaign) {
            foundAdded++;
            lastFound = { username: r.value.username, platform: r.value.platform };
          } else {
            queued++;
          }
        } else {
          failed++;
        }
      }

      if (fulfilledItems.length > 0) {
        setRequests(prev => {
          const ids = new Set(fulfilledItems.map(item => item.requestId));
          return [...fulfilledItems, ...prev.filter(item => !ids.has(item.requestId))];
        });
      }

      if (foundAdded > 0 && queued === 0 && failed === 0 && channels.length === 1 && lastFound) {
        form.setFieldValue('profileUrl', '');
        message.success(isEn
          ? `Found @${lastFound.username}. Click "View in list" below when ready.`
          : `Đã tìm thấy @${lastFound.username}. Bạn có thể bấm "Xem trong danh sách" bên dưới.`);
        return;
      }

      if (foundAdded > 0 || queued > 0) {
        form.setFieldValue('profileUrl', '');
        const parts: string[] = [];
        if (foundAdded > 0) parts.push(isEn ? `${foundAdded} added` : `${foundAdded} đã thêm`);
        if (queued > 0) parts.push(isEn ? `${queued} crawling` : `${queued} đang thu thập`);
        if (failed > 0) parts.push(isEn ? `${failed} failed` : `${failed} lỗi`);
        message.success(parts.join(' · '));
      } else {
        const firstErr = results.find(r => r.status === 'rejected') as PromiseRejectedResult | undefined;
        message.error(firstErr?.reason instanceof Error ? firstErr.reason.message : (isEn ? 'Could not submit collection request.' : 'Chưa gửi được yêu cầu thu thập.'));
      }
      await loadRequests();
    } finally {
      setSaving(false);
    }
  };

  const handleAddToShortlist = async (req: CreatorCollectionRequest) => {
    if (!campaignId || !req.creatorId) return;
    setAddingId(req.requestId);
    try {
      await creatorService.addToShortlist(campaignId, {
        creatorId: req.creatorId,
        priority: 'MEDIUM',
      });
      message.success(isEn ? `Saved @${req.username} to Shortlist.` : `Đã lưu @${req.username} vào Shortlist.`);
      await loadRequests();
    } catch (error) {
      message.error(error instanceof Error ? error.message : (isEn ? 'Could not save to Shortlist.' : 'Chưa lưu được vào Shortlist.'));
    } finally {
      setAddingId(null);
    }
  };

  return (
    <Modal
      className="creator-collection-request-modal"
      open={open}
      onCancel={onClose}
      title={isEn ? 'Add External Creators' : 'Thêm Creator ngoài hệ thống'}
      footer={null}
      width={580}
      centered
      destroyOnHidden
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        message={isEn
          ? `Used ${campaignUsed}/${campaignLimit} external creator slots for this campaign`
          : `Đã dùng ${campaignUsed}/${campaignLimit} lượt thêm Creator cho chiến dịch này`}
      />
      <Form form={form} layout="vertical" initialValues={{ platform: 'TIKTOK' }} onFinish={submit}>
        <Form.Item name="platform" label={isEn ? 'Platform' : 'Nền tảng'} rules={[{ required: true }]} style={{ marginBottom: 10 }}>
          <Select options={[
            { value: 'TIKTOK', label: 'TikTok' },
            { value: 'INSTAGRAM', label: 'Instagram' },
            { value: 'FACEBOOK', label: 'Facebook' },
          ]} />
        </Form.Item>
        <Form.Item
          name="profileUrl"
          label={
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 8 }}>
              <span>{isEn ? 'Handles or channel URLs (max 5 per batch)' : 'Tài khoản hoặc liên kết kênh (tối đa 5 kênh/lần)'}</span>
              <span style={{ fontSize: 12, color: parsedChannels.length > maxAllowedNow ? '#cf1322' : '#64748B', fontWeight: 500 }}>
                {parsedChannels.length}/{maxAllowedNow}
              </span>
            </div>
          }
          extra={isEn
            ? 'Enter one per line or separate by commas, e.g. @user1, @user2'
            : 'Nhập mỗi kênh 1 dòng hoặc cách nhau bằng dấu phẩy, ví dụ: @kenh1, @kenh2'}
          style={{ marginBottom: 12 }}
          rules={[
            { required: true, whitespace: true, message: isEn ? 'Enter at least one handle or URL.' : 'Nhập tên tài khoản hoặc liên kết kênh.' },
            { max: 4096, message: isEn ? 'Input is too long.' : 'Nội dung quá dài.' },
          ]}
        >
          <Input.TextArea
            rows={3}
            placeholder={isEn
              ? '@creator_1\nhttps://www.tiktok.com/@creator_2'
              : '@ten_tai_khoan_1\nhttps://www.tiktok.com/@ten_tai_khoan_2'}
          />
        </Form.Item>
        <Space style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
          <Button onClick={onClose}>{isEn ? 'Close' : 'Đóng'}</Button>
          <Button
            type="primary"
            loading={saving}
            disabled={campaignUsed >= campaignLimit || parsedChannels.length > maxAllowedNow}
            onClick={submit}
          >
            {campaignUsed >= campaignLimit
              ? (isEn ? `Limit reached (${campaignLimit})` : `Đã đạt giới hạn ${campaignLimit} Creator`)
              : parsedChannels.length > 1
                ? (isEn ? `Add ${parsedChannels.length} channels` : `Thêm ${parsedChannels.length} kênh vào chiến dịch`)
                : (isEn ? 'Add to campaign' : 'Thêm vào chiến dịch')}
          </Button>
        </Space>
      </Form>

      <div style={{ borderTop: '1px solid #eef0f4', paddingTop: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
          <Typography.Text strong>
            {isEn ? 'Processing queue' : 'Danh sách đang xử lý'}
          </Typography.Text>
          {activePendingCount > 0 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#6D28D9', fontWeight: 500 }}>
              <Spin size="small" />
              {isEn ? `Crawling ${activePendingCount} · auto-refreshing` : `Đang thu thập ${activePendingCount} kênh · tự cập nhật`}
            </span>
          )}
        </div>
        <List
          size="small"
          loading={loadingRequests}
          locale={{ emptyText: isEn ? 'No requests for this campaign yet.' : 'Chưa có yêu cầu nào cho chiến dịch này.' }}
          dataSource={requests.slice(0, 5)}
          renderItem={(request) => (
            <List.Item actions={
              request.status === 'FOUND' && request.addedToCampaign
                ? [
                    <Button key="open" type="link" size="small" onClick={() => onFound(request.username, request.platform)}>
                      {isEn ? 'View in list' : 'Xem trong danh sách'}
                    </Button>,
                  ]
                : request.status === 'FOUND' && request.creatorId
                  ? [
                      <Button
                        key="save"
                        type="primary"
                        size="small"
                        loading={addingId === request.requestId}
                        onClick={() => void handleAddToShortlist(request)}
                      >
                        {isEn ? 'Save to Shortlist' : 'Lưu vào Shortlist'}
                      </Button>,
                      <Button key="open" type="link" size="small" onClick={() => onFound(request.username, request.platform)}>
                        {isEn ? 'View in list' : 'Xem danh sách'}
                      </Button>,
                    ]
                  : undefined
            }>
              <List.Item.Meta
                title={<Space wrap><span>@{request.username}</span><Tag>{request.platform}</Tag>
                  <Tag color={request.status === 'FOUND' && request.addedToCampaign ? 'green'
                    : request.status === 'FAILED' || request.status === 'DISPATCH_FAILED' ? 'red' : 'blue'}>
                    {request.status === 'FOUND' && !request.addedToCampaign
                      ? (isEn ? 'Found · Not added' : 'Đã tìm thấy · Chưa thêm được')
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
