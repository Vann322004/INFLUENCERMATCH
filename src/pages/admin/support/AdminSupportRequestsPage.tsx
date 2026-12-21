import { useCallback, useEffect, useState } from 'react';
import { App, Button, Card, Descriptions, Divider, Input, Modal, Select, Space, Table, Tag, Tooltip, Typography } from 'antd';
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  MailOutlined,
  ReloadOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import { supportService, type SupportRequestItem } from '../../../features/copilot/services/supportService';

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  PENDING: { label: 'Chờ xử lý', color: 'orange', icon: <ClockCircleOutlined /> },
  IN_REVIEW: { label: 'Đang xem xét', color: 'blue', icon: <SyncOutlined /> },
  RESOLVED: { label: 'Đã giải quyết', color: 'green', icon: <CheckCircleOutlined /> },
};

const EMAIL_STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  SENT: { label: 'Đã gửi', color: 'green' },
  FAILED: { label: 'Gửi lỗi', color: 'red' },
  PENDING: { label: 'Đang chờ', color: 'orange' },
  UNAVAILABLE: { label: 'Không khả dụng', color: 'default' },
};

const CATEGORY_OPTIONS = [
  { value: 'CAMPAIGN_RECOMMENDATION', label: 'Campaign & Recommendation' },
  { value: 'CREATOR_DATA', label: 'Creator Data' },
  { value: 'CRM_CONTRACT', label: 'CRM & Contract' },
  { value: 'COLLAB_ACCEPTANCE', label: 'Collaboration & Acceptance' },
  { value: 'PERFORMANCE', label: 'Performance' },
  { value: 'ACCOUNT_SUBSCRIPTION', label: 'Account & Subscription' },
  { value: 'PAYMENT', label: 'Payment' },
  { value: 'TECHNICAL_ISSUE', label: 'Technical Issue' },
  { value: 'OTHER', label: 'Other' },
];

const CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  CATEGORY_OPTIONS.map(opt => [opt.value, opt.label]),
);

function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('vi-VN');
}

export function AdminSupportRequestsPage() {
  const { message } = App.useApp();
  const [items, setItems] = useState<SupportRequestItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [selected, setSelected] = useState<SupportRequestItem | null>(null);
  const [nextStatus, setNextStatus] = useState<string>('IN_REVIEW');
  const [adminResponse, setAdminResponse] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replySubject, setReplySubject] = useState('');
  const [replyMessage, setReplyMessage] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await supportService.adminList(statusFilter || undefined, categoryFilter || undefined);
      setItems(Array.isArray(data) ? data : []);
    } catch {
      message.error('Không thể tải danh sách yêu cầu hỗ trợ.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter, message]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await supportService.adminUpdate(selected.id, {
        status: nextStatus,
        adminResponse,
      });
      message.success('Đã cập nhật yêu cầu hỗ trợ.');
      setSelected(null);
      setReplyOpen(false);
      void load();
    } catch {
      message.error('Cập nhật yêu cầu hỗ trợ thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenReply = (item: SupportRequestItem) => {
    setReplySubject(`[InfluencerMatch Support] Phản hồi: ${item.subject}`);
    setReplyMessage(adminResponse.trim());
    setReplyOpen(prev => !prev);
  };

  const handleSendReplyEmail = async () => {
    if (!selected) return;
    const trimmed = replyMessage.trim();
    if (!trimmed) {
      message.warning('Vui lòng nhập nội dung email phản hồi.');
      return;
    }
    setSendingEmail(true);
    try {
      const updated = await supportService.adminReplyEmail(selected.id, {
        subject: replySubject.trim() || undefined,
        message: trimmed,
      });
      message.success(`Đã gửi email phản hồi tới ${selected.requesterEmail}.`);
      setSelected(updated);
      if (!adminResponse.trim()) {
        setAdminResponse(updated.adminResponse ?? trimmed);
      }
      setReplyOpen(false);
      void load();
    } catch {
      message.error('Không thể gửi email phản hồi. Vui lòng thử lại hoặc mở Gmail Web.');
    } finally {
      setSendingEmail(false);
    }
  };

  const statusOptions = Object.entries(STATUS_CONFIG).map(([value, cfg]) => ({
    value,
    label: (
      <Space size={6}>
        <Tag color={cfg.color} style={{ marginInlineEnd: 0 }}>
          {cfg.label}
        </Tag>
      </Space>
    ),
  }));

  const selectedStatus = selected ? STATUS_CONFIG[selected.status] : undefined;
  const selectedEmailStatus = selected ? EMAIL_STATUS_CONFIG[selected.emailDeliveryStatus] : undefined;

  return (
    <Card
      title="Yêu cầu hỗ trợ & Khiếu nại"
      extra={
        <Space wrap>
          <Select
            allowClear
            placeholder="Trạng thái"
            style={{ width: 155 }}
            value={statusFilter || undefined}
            onChange={v => setStatusFilter(v ?? '')}
            options={statusOptions}
          />
          <Select
            allowClear
            placeholder="Danh mục"
            style={{ width: 210 }}
            value={categoryFilter || undefined}
            onChange={v => setCategoryFilter(v ?? '')}
            options={CATEGORY_OPTIONS}
          />
          <Button icon={<ReloadOutlined />} onClick={() => void load()}>
            Làm mới
          </Button>
        </Space>
      }
    >
      <Table
        rowKey="id"
        loading={loading}
        dataSource={items}
        pagination={{ pageSize: 10 }}
        columns={[
          { title: 'Tiêu đề', dataIndex: 'subject', ellipsis: true },
          {
            title: 'Danh mục',
            dataIndex: 'category',
            width: 200,
            render: (cat: string) => CATEGORY_LABELS[cat] ?? cat,
          },
          {
            title: 'Người gửi',
            width: 200,
            ellipsis: true,
            render: (_, r) => r.requesterEmail || r.requesterRole,
          },
          {
            title: 'Trạng thái',
            dataIndex: 'status',
            width: 145,
            render: (s: string) => {
              const cfg = STATUS_CONFIG[s];
              return (
                <Tag color={cfg?.color ?? 'default'} icon={cfg?.icon} style={{ borderRadius: 6, fontWeight: 500 }}>
                  {cfg?.label ?? s}
                </Tag>
              );
            },
          },
          {
            title: 'Email SMTP',
            dataIndex: 'emailDeliveryStatus',
            width: 130,
            render: (s: string) => {
              const cfg = EMAIL_STATUS_CONFIG[s];
              return <Tag color={cfg?.color ?? 'default'}>{cfg?.label ?? s}</Tag>;
            },
          },
          {
            title: 'Thao tác',
            width: 100,
            render: (_, r) => (
              <Button
                size="small"
                onClick={() => {
                  setSelected(r);
                  setNextStatus(r.status);
                  setAdminResponse(r.adminResponse ?? '');
                  setReplyOpen(false);
                  setReplySubject('');
                  setReplyMessage('');
                }}
              >
                Xử lý
              </Button>
            ),
          },
        ]}
      />

      <Modal
        open={Boolean(selected)}
        width={640}
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', paddingRight: 24 }}>
            <span style={{ fontWeight: 700, fontSize: 16 }}>
              {selected?.subject ?? 'Chi tiết yêu cầu hỗ trợ'}
            </span>
            {selected && (
              <Tag
                color={selectedStatus?.color ?? 'default'}
                icon={selectedStatus?.icon}
                style={{ borderRadius: 6, fontWeight: 600, marginInlineEnd: 0 }}
              >
                {selectedStatus?.label ?? selected.status}
              </Tag>
            )}
          </div>
        }
        onCancel={() => {
          setSelected(null);
          setReplyOpen(false);
        }}
        footer={
          selected ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                {selected.requesterEmail && (
                  <Button
                    icon={<MailOutlined />}
                    onClick={() => handleOpenReply(selected)}
                  >
                    {replyOpen ? 'Ẩn khung gửi Email' : 'Trả lời qua Email'}
                  </Button>
                )}
              </div>
              <Space>
                <Button
                  onClick={() => {
                    setSelected(null);
                    setReplyOpen(false);
                  }}
                >
                  Đóng
                </Button>
                <Button type="primary" loading={saving} onClick={() => void handleSave()}>
                  Lưu cập nhật
                </Button>
              </Space>
            </div>
          ) : null
        }
      >
        {selected && (
          <Space direction="vertical" style={{ width: '100%', marginTop: 8 }} size={16}>
            <Descriptions
              bordered
              size="small"
              column={{ xs: 1, sm: 2 }}
              labelStyle={{ fontWeight: 600, width: 130 }}
            >
              <Descriptions.Item label="Request ID" span={2}>
                <Typography.Text copyable code style={{ fontSize: 12 }}>
                  {selected.id}
                </Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label="Người gửi" span={2}>
                <Space size={8} wrap>
                  <span>{selected.requesterEmail || '—'}</span>
                  {selected.requesterRole && (
                    <Tag style={{ marginInlineEnd: 0 }}>{selected.requesterRole}</Tag>
                  )}
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="Danh mục">
                <Tag color="purple" style={{ marginInlineEnd: 0 }}>
                  {CATEGORY_LABELS[selected.category] ?? selected.category}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Email SMTP">
                <Tooltip title={selected.emailError || undefined}>
                  <Tag color={selectedEmailStatus?.color ?? 'default'} style={{ marginInlineEnd: 0 }}>
                    {selectedEmailStatus?.label ?? selected.emailDeliveryStatus}
                  </Tag>
                </Tooltip>
              </Descriptions.Item>
              <Descriptions.Item label="Thời gian gửi" span={selected.campaignId ? 1 : 2}>
                {formatDateTime(selected.createdAt)}
              </Descriptions.Item>
              {selected.campaignId && (
                <Descriptions.Item label="Campaign ID">
                  <Typography.Text copyable code style={{ fontSize: 12 }}>
                    {selected.campaignId}
                  </Typography.Text>
                </Descriptions.Item>
              )}
              {(selected.entityType || selected.entityId) && (
                <Descriptions.Item label="Ngữ cảnh" span={2}>
                  {selected.entityType ?? 'Entity'} /{' '}
                  <Typography.Text code style={{ fontSize: 12 }}>
                    {selected.entityId ?? '—'}
                  </Typography.Text>
                </Descriptions.Item>
              )}
            </Descriptions>

            <div>
              <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
                Nội dung yêu cầu
              </Typography.Text>
              <div
                style={{
                  background: 'var(--ant-color-fill-quaternary, #F8FAFC)',
                  border: '1px solid var(--ant-color-border-secondary, #E2E8F0)',
                  borderRadius: 8,
                  padding: '12px 14px',
                  whiteSpace: 'pre-wrap',
                  lineHeight: 1.6,
                  minHeight: 68,
                }}
              >
                {selected.description || '—'}
              </div>
            </div>

            <Divider style={{ margin: '4px 0' }} />

            {replyOpen && selected.requesterEmail && (
              <div
                style={{
                  background: 'var(--ant-color-fill-quaternary, #F8FAFC)',
                  border: '1px solid var(--ant-color-border-secondary, #E2E8F0)',
                  borderRadius: 8,
                  padding: 12,
                }}
              >
                <Space direction="vertical" style={{ width: '100%' }} size={8}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <Typography.Text strong>
                      Gửi email tới: <Typography.Text code>{selected.requesterEmail}</Typography.Text>
                    </Typography.Text>
                    <Button
                      type="link"
                      size="small"
                      href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(selected.requesterEmail)}&su=${encodeURIComponent(replySubject)}&body=${encodeURIComponent(replyMessage)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Mở bằng Gmail Web
                    </Button>
                  </div>
                  <Input
                    value={replySubject}
                    onChange={e => setReplySubject(e.target.value)}
                    placeholder="Tiêu đề email..."
                  />
                  <Input.TextArea
                    rows={4}
                    maxLength={4000}
                    showCount
                    value={replyMessage}
                    onChange={e => setReplyMessage(e.target.value)}
                    placeholder="Nhập nội dung phản hồi gửi cho người dùng..."
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <Button size="small" onClick={() => setReplyOpen(false)}>
                      Hủy
                    </Button>
                    <Button
                      size="small"
                      type="primary"
                      icon={<MailOutlined />}
                      loading={sendingEmail}
                      onClick={() => void handleSendReplyEmail()}
                    >
                      Gửi Email ngay
                    </Button>
                  </div>
                </Space>
              </div>
            )}

            <div>
              <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
                Trạng thái xử lý
              </Typography.Text>
              <Select
                style={{ width: '100%' }}
                value={nextStatus}
                onChange={setNextStatus}
                options={statusOptions}
              />
            </div>

            <div>
              <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
                Ghi chú xử lý nội bộ
              </Typography.Text>
              <Input.TextArea
                rows={3}
                showCount
                maxLength={1000}
                value={adminResponse}
                onChange={e => setAdminResponse(e.target.value)}
                placeholder="Nhập ghi chú xử lý nội bộ (sẽ hiển thị trạng thái khi hoàn tất)..."
              />
            </div>
          </Space>
        )}
      </Modal>
    </Card>
  );
}
export default AdminSupportRequestsPage;
