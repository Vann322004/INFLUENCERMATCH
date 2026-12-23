import { useEffect, useState } from 'react';
import { Alert, App, Button, Input, Modal, Select, Space, Table, Tag, Typography } from 'antd';
import apiClient from '../../../../services/apiClient';
import { auditProfileUrl } from '../../../../services/auditPresentation';

const labels = {
  HELD: 'Tạm ẩn', SUSPECT: 'Cần xem', BLOCKED: 'Đã chặn', CLEARED: 'Đã bỏ qua', NORMAL: 'Không có dấu hiệu',
};
interface Channel {
  creatorId: string;
  platform: string;
  userName: string;
  displayName: string;
  profileUrl?: string;
  bio?: string;
  state: keyof typeof labels;
  reason?: string;
  storeName: boolean;
  storeBio: boolean;
  orders: boolean;
  sales: number;
  sample?: string;
  revision: number;
  evidenceKey: string;
}
type Action = 'BLOCK' | 'CLEAR';

function signals(row: Channel) {
  return [
    row.storeName && 'Tên giống cửa hàng',
    row.storeBio && 'Tiểu sử giới thiệu gian hàng hoặc bán sỉ',
    row.orders && 'Tiểu sử có hướng dẫn đặt hàng',
    row.sales > 0 && `${row.sales} nội dung nhận đơn hoặc giao hàng trong 10 bài gần nhất`,
  ].filter(Boolean).join(' · ') || 'Chưa phát hiện dấu hiệu bán hàng';
}

export default function ShopReviewQueue({ refreshKey }: { refreshKey: number }) {
  const { message } = App.useApp();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: Channel[]; totalElements: number }>();
  const [filter, setFilter] = useState('FLAGGED');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Channel>();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState<Action>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    setData(undefined);
    apiClient.get('/data/quality/screening', {
      params: { page: page - 1, filter, search }, signal: controller.signal,
    }).then(response => {
      if (controller.signal.aborted) return;
      const result = response.data?.data;
      if (!Array.isArray(result?.items)) throw new Error();
      if (!result.items.length && page > 1) setPage(page - 1);
      else setData(result);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [page, refreshKey, retry, filter, search]);

  async function decide(action: Action) {
    if (saving || !selected || !reason.trim()) return;
    setSaving(action);
    try {
      const { creatorId, evidenceKey, revision } = selected;
      const response = await apiClient.put(`/data/quality/screening/${creatorId}`, {
        action, reason: reason.trim(), evidenceKey, revision,
      });
      if (response.data?.data?.action !== action) throw new Error();
      message.success(action === 'BLOCK' ? 'Đã chặn kênh khỏi tìm kiếm và gợi ý mới.' : 'Đã bỏ giới hạn thanh lọc cho kênh.');
      setSelected(undefined);
      setRetry(n => n + 1);
    } catch (error) {
      if ((error as { response?: { status?: number } }).response?.status === 409) {
        message.warning('Dữ liệu đã thay đổi. Hãy xem lại kênh trước khi quyết định.');
        setSelected(undefined);
        setRetry(n => n + 1);
      } else message.error('Chưa lưu được quyết định. Vui lòng thử lại.');
    } finally { setSaving(undefined); }
  }

  const profile = selected && auditProfileUrl({ ...selected, username: selected.userName });
  return <>
    <Space wrap style={{ marginBottom: 14 }}>
      <Select aria-label="Trạng thái thanh lọc" style={{ width: 220 }} value={filter}
        onChange={value => { setFilter(value); setPage(1); }}
        options={[
          { value: 'FLAGGED', label: 'Nghi bán hàng' },
          { value: 'HELD', label: 'Tạm ẩn' },
          { value: 'BLOCKED', label: 'Đã chặn' },
          { value: 'CLEARED', label: 'Đã bỏ qua' },
          { value: 'ALL', label: 'Tất cả kênh đã lưu' },
        ]} />
      <Input.Search allowClear placeholder="Tên kênh hoặc @tài khoản" style={{ width: 'min(320px, 72vw)' }}
        onSearch={value => { setSearch(value.trim()); setPage(1); }} />
      {data && <strong>{data.totalElements} kênh</strong>}
    </Space>
    <Typography.Paragraph type="secondary">
      Kênh có nhiều dấu hiệu bán hàng được tạm ẩn khỏi tìm kiếm và gợi ý mới. Chọn “Tất cả kênh đã lưu” để tìm và chặn cả kênh chưa bị đánh dấu.
    </Typography.Paragraph>
    {failed ? <Alert type="warning" showIcon title="Chưa tải được danh sách kênh."
      action={<Button onClick={() => setRetry(n => n + 1)}>Thử lại</Button>} />
      : <Table<Channel> size="middle" loading={!data} dataSource={data?.items} rowKey="creatorId"
          scroll={{ x: 690 }} locale={{ emptyText: 'Không có kênh phù hợp với bộ lọc.' }}
          pagination={{ current: page, pageSize: 10, total: data?.totalElements, onChange: setPage, hideOnSinglePage: true, showSizeChanger: false }}
          columns={[
            { title: 'Kênh', width: 200, render: (_, row) => <div style={{ overflowWrap: 'anywhere' }}>
              <strong>{row.displayName || row.userName}</strong><br />{row.platform} · @{row.userName}
            </div> },
            { title: 'Dấu hiệu và lý do', render: (_, row) => <>{signals(row)}
              {row.reason && <div>Ghi chú trước đó · {row.reason}</div>}</> },
            { title: 'Thanh lọc', width: 155, render: (_, row) =>
              <Tag color={row.state === 'BLOCKED' ? 'red' : row.state === 'HELD' ? 'orange' : 'default'}>{labels[row.state]}</Tag> },
            { title: '', width: 110, render: (_, row) =>
              <Button onClick={() => { setSelected(row); setReason(''); }}>Xem kênh</Button> },
          ]} />}
    <Modal open={!!selected} title={selected?.displayName || selected?.userName} onCancel={() => !saving && setSelected(undefined)}
      footer={null} destroyOnHidden>
      {selected && <Space direction="vertical" size={14} style={{ width: '100%', overflowWrap: 'anywhere' }}>
        <strong>{signals(selected)}</strong>
        {selected.bio && <div>Tiểu sử · {selected.bio}</div>}
        {selected.sample && <div>Bài đăng · {selected.sample}</div>}
        {profile && <a href={profile} target="_blank" rel="noreferrer">Mở kênh gốc ↗</a>}
        {selected.reason && <div>Ghi chú trước đó · {selected.reason}</div>}
        <div>Chặn kênh sẽ ẩn kênh khỏi tìm kiếm và gợi ý mới. Kết quả kiểm định và dữ liệu đã lưu vẫn được giữ nguyên.</div>
        <Input.TextArea aria-label="Lý do" placeholder="Nhập lý do để lưu quyết định" rows={3} maxLength={255}
          disabled={!!saving} value={reason} onChange={event => setReason(event.target.value)} />
        <Space wrap>
          {selected.state !== 'BLOCKED' && <Button danger type="primary" disabled={!reason.trim() || !!saving}
            loading={saving === 'BLOCK'} onClick={() => void decide('BLOCK')}>Chặn kênh</Button>}
          {selected.state !== 'NORMAL' && selected.state !== 'CLEARED' && <Button disabled={!reason.trim() || !!saving}
            loading={saving === 'CLEAR'} onClick={() => void decide('CLEAR')}>
            {selected.state === 'SUSPECT' ? 'Bỏ qua cảnh báo' : 'Gỡ chặn'}
          </Button>}
        </Space>
      </Space>}
    </Modal>
  </>;
}
