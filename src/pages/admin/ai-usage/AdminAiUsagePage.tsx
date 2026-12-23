import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, DatePicker, Table, Typography } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import apiClient from '../../../services/apiClient';
import './AdminAiUsagePage.css';

type Totals = { calls: number; prompt_tokens: number; output_tokens: number; total_tokens: number; missing_usage: number };
type Feature = { feature: string; model: string; calls: number; prompt_tokens: number; output_tokens: number; total_tokens: number };
type Usage = { from: string; to: string; billingMode: string; actualCostUsd: number; totals: Totals; features: Feature[] };
const featureLabels: Record<string, string> = {
  COPILOT: 'Trợ lý',
  CAMPAIGN_AUTOFILL: 'Tự điền chiến dịch',
  NICHE_KEYWORDS: 'Gợi ý từ khóa ngành',
};

export default function AdminAiUsagePage() {
  const [range, setRange] = useState<[string, string] | null>(null);
  const [data, setData] = useState<Usage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get('/admin/ai-usage', { params: range ? { from: range[0], to: range[1] } : {} });
      setData(response.data?.data ?? response.data);
    } catch {
      setError('Không tải được thống kê trí tuệ nhân tạo. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, [range]);
  useEffect(() => { void load(); }, [load]);
  const format = (value?: number) => (value ?? 0).toLocaleString('vi-VN');

  return <div className="admin-ai-page">
    <header className="admin-ai-header">
      <div><Typography.Title level={4}>Thống kê mức dùng và chi phí trí tuệ nhân tạo</Typography.Title><p>Theo dõi các lượt gọi Gemini kể từ khi bật chức năng ghi nhận.</p></div>
      <div className="admin-ai-actions">
        <DatePicker.RangePicker onChange={dates => setRange(dates?.[0] && dates?.[1] ? [dates[0].format('YYYY-MM-DD'), dates[1].format('YYYY-MM-DD')] : null)} />
        <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>Làm mới</Button>
      </div>
    </header>
    {error && <Alert type="error" message={error} showIcon className="admin-ai-alert" />}
    <div className="admin-ai-stats">
      <section><span>Lượt gọi</span><strong>{format(data?.totals.calls)}</strong><small>Trong khoảng thời gian đã chọn</small></section>
      <section><span>Đơn vị đầu vào</span><strong>{format(data?.totals.prompt_tokens)}</strong><small>Nội dung gửi đến Gemini</small></section>
      <section><span>Đơn vị đầu ra</span><strong>{format(data?.totals.output_tokens)}</strong><small>Nội dung Gemini trả về</small></section>
      <section><span>Tổng đơn vị xử lý</span><strong>{format(data?.totals.total_tokens)}</strong><small>Theo phản hồi từ nhà cung cấp</small></section>
      <section><span>Chi phí thực trả</span><strong>0 đô la Mỹ</strong><small>Gói Gemini miễn phí</small></section>
    </div>
    {!!data?.totals.missing_usage && <Alert type="warning" showIcon message={`${format(data.totals.missing_usage)} lượt gọi không có thông tin đơn vị xử lý từ nhà cung cấp; tổng số có thể thấp hơn thực tế.`} className="admin-ai-alert" />}
    <p className="admin-ai-note">Mỗi đơn vị xử lý là một phần nội dung được mô hình xử lý. Gói Gemini miễn phí không phát sinh chi phí sử dụng. Khi đổi sang gói trả phí, cần cập nhật cách tính theo bảng giá của mô hình.</p>
    <div className="admin-ai-table">
      <div className="admin-ai-table-heading">Theo tính năng và mô hình</div>
      <Table<Feature> rowKey={row => `${row.feature}:${row.model}`} loading={loading} dataSource={data?.features ?? []} pagination={{ pageSize: 10 }} scroll={{ x: 760 }} columns={[
        { title: 'Tính năng', dataIndex: 'feature', render: (value: string) => featureLabels[value] ?? value },
        { title: 'Mô hình', dataIndex: 'model' },
        { title: 'Lượt gọi', dataIndex: 'calls', render: format },
        { title: 'Đơn vị đầu vào', dataIndex: 'prompt_tokens', render: format },
        { title: 'Đơn vị đầu ra', dataIndex: 'output_tokens', render: format },
        { title: 'Tổng đơn vị', dataIndex: 'total_tokens', render: format },
      ]} />
    </div>
  </div>;
}
