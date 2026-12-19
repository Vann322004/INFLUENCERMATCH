import { useCallback, useEffect, useState } from 'react';
import { App, Button, Card, Input, Modal, Select, Space, Table, Tag, Typography } from 'antd';
import { MailOutlined, ReloadOutlined } from '@ant-design/icons';
import { supportService, type SupportRequestItem } from '../../../features/copilot/services/supportService';

const STATUS_COLORS: Record<string, string> = {
  PENDING: 'orange',
  IN_REVIEW: 'blue',
  RESOLVED: 'green',
};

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
      void load();
    } catch {
      message.error('Cập nhật yêu cầu hỗ trợ thất bại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      title="Yêu cầu hỗ trợ & Khiếu nại"
      extra={
        <Space wrap>
          <Select
            allowClear
            placeholder="Trạng thái"
            style={{ width: 140 }}
            value={statusFilter || undefined}
            onChange={v => setStatusFilter(v ?? '')}
            options={[
              { value: 'PENDING', label: 'PENDING' },
              { value: 'IN_REVIEW', label: 'IN_REVIEW' },
              { value: 'RESOLVED', label: 'RESOLVED' },
            ]}
          />
          <Select
            allowClear
            placeholder="Danh mục"
            style={{ width: 190 }}
            value={categoryFilter || undefined}
            onChange={v => setCategoryFilter(v ?? '')}
            options={[
              { value: 'CAMPAIGN_RECOMMENDATION', label: 'Campaign & Recommendation' },
              { value: 'CREATOR_DATA', label: 'Creator Data' },
              { value: 'CRM_CONTRACT', label: 'CRM & Contract' },
              { value: 'COLLAB_ACCEPTANCE', label: 'Collaboration & Acceptance' },
              { value: 'PERFORMANCE', label: 'Performance' },
              { value: 'ACCOUNT_SUBSCRIPTION', label: 'Account & Subscription' },
              { value: 'PAYMENT', label: 'Payment' },
              { value: 'TECHNICAL_ISSUE', label: 'Technical Issue' },
              { value: 'OTHER', label: 'Other' },
            ]}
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
          { title: 'Danh mục', dataIndex: 'category', width: 180 },
          {
            title: 'Người gửi',
            width: 180,
            render: (_, r) => r.requesterEmail || r.requesterRole,
          },
          {
            title: 'Trạng thái',
            dataIndex: 'status',
            width: 120,
            render: (s: string) => <Tag color={STATUS_COLORS[s] ?? 'default'}>{s}</Tag>,
          },
          {
            title: 'Email SMTP',
            dataIndex: 'emailDeliveryStatus',
            width: 120,
            render: (s: string) => <Tag color={s === 'SENT' ? 'green' : s === 'FAILED' ? 'red' : 'default'}>{s}</Tag>,
          },
          {
            title: 'Thao tác',
            width: 110,
            render: (_, r) => (
              <Button
                size="small"
                onClick={() => {
                  setSelected(r);
                  setNextStatus(r.status);
                  setAdminResponse(r.adminResponse ?? '');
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
        title={selected?.subject ?? 'Chi tiết yêu cầu hỗ trợ'}
        onCancel={() => setSelected(null)}
        onOk={() => void handleSave()}
        confirmLoading={saving}
        okText="Lưu cập nhật"
        cancelText="Đóng"
      >
        {selected && (
          <Space direction="vertical" style={{ width: '100%' }} size="middle">
            <div style={{ fontSize: 12, color: '#64748B' }}>
              <div><strong>Request ID:</strong> {selected.id}</div>
              <div><strong>Email người gửi:</strong> {selected.requesterEmail || '—'}</div>
              <div><strong>Danh mục:</strong> {selected.category}</div>
              {selected.campaignId && <div><strong>Campaign ID:</strong> {selected.campaignId}</div>}
              {(selected.entityType || selected.entityId) && (
                <div><strong>Ngữ cảnh:</strong> {selected.entityType ?? 'Entity'} / {selected.entityId ?? '—'}</div>
              )}
            </div>
            <Typography.Paragraph style={{ marginBottom: 0 }}>{selected.description}</Typography.Paragraph>
            {selected.requesterEmail && (
              <Button
                icon={<MailOutlined />}
                href={`mailto:${encodeURIComponent(selected.requesterEmail)}?subject=${encodeURIComponent(`[InfluencerMatch Support] ${selected.id} — ${selected.category}`)}&reply-to=${encodeURIComponent('influencermatch.sep491@gmail.com')}`}
              >
                Trả lời qua Email
              </Button>
            )}
            <div>
              <strong>Trạng thái:</strong>
              <Select
                style={{ width: '100%', marginTop: 4 }}
                value={nextStatus}
                onChange={setNextStatus}
                options={[
                  { value: 'PENDING', label: 'PENDING' },
                  { value: 'IN_REVIEW', label: 'IN_REVIEW' },
                  { value: 'RESOLVED', label: 'RESOLVED' },
                ]}
              />
            </div>
            <div>
              <strong>Ghi chú xử lý nội bộ:</strong>
              <Input.TextArea
                rows={3}
                style={{ marginTop: 4 }}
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
