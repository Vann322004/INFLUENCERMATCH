import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Avatar, Button, Card, Col, Empty, Popconfirm, Row, Select, Skeleton, Space, Statistic, Steps, Table, Tag, Typography, message } from 'antd';
import { crawlerService } from '../../../../services/api/crawlerService';
import { PLATFORM_COLOR_MAP } from '../types';
import AuditEvidenceModal, { formatReason } from './AuditEvidenceModal';
import { auditActionLabel, auditRecommendation } from '../../../../services/auditPresentation';
import { auditReviewError, dataQualityService } from '../../../../services/api/dataQualityService';
import type { QualityItem } from '../types';

const { Text } = Typography;

export interface AuditItem {
  creatorId: string;
  externalId?: string;
  duplicateAccounts?: { creatorId: string; externalId: string }[];
  platform: string;
  username: string;
  displayName: string;
  followers: number;
  oldConfidence: number;
  newConfidence: number;
  oldType: string;
  verdict: string;
  status: string;
  creatorType: string;
  isJunk: boolean;
  isJunkOrShop?: boolean;
  requiresHumanReview?: boolean;
  decision: string;
  reasonCodes: string[];
  postsChecked: number;
  actionTaken: string;
  profileUrl?: string;
  posts?: any[];
  bio?: string;
  contentSummary?: string;
  ruleTrace?: {
    version: string;
    decision: string;
    reasonCodes: string[];
    matchedSignals: string[];
    observed: Record<string, number | boolean>;
    thresholds: Record<string, number>;
  };
  dataConfidenceBreakdown?: {
    version: string;
    score: number;
    scorePercent: number;
    formula: string;
    components: { key: string; label: string; weight: number; score: number; contribution: number }[];
  };
}

interface AuditReport {
  runId: string;
  executedAt: string;
  dryRun: boolean;
  totalAudited: number;
  filter?: { limit: number; offset: number; platform: string; category: string };
  items: AuditItem[];
}

type ResultFilter = 'all' | 'valid' | 'excluded' | 'review' | 'pending';
const recommendationLabels = {
  valid: 'Đề xuất giữ lại', excluded: 'Đề xuất loại', review: 'Chưa đủ cơ sở kết luận',
};
const recommendationColors = { valid: 'success', excluded: 'error', review: 'warning' };
const suggestedCreatorType = (item: AuditItem) =>
  ['KOC', 'KOL'].includes(item.verdict || '') ? item.verdict
    : ['KOC', 'KOL'].includes(item.creatorType || '') ? item.creatorType : undefined;

export default function BatchAuditTab({ refreshKey = 0, onDecisionSaved }: { refreshKey?: number; onDecisionSaved?: () => void }) {
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [limit, setLimit] = useState(100);
  const [platform, setPlatform] = useState('ALL');
  const [category, setCategory] = useState('ALL');
  const [report, setReport] = useState<AuditReport | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<AuditItem | null>(null);
  const [tableFilter, setTableFilter] = useState<ResultFilter>('all');
  const requestVersion = useRef(0);
  const running = useRef(false);
  const [reviewStatuses, setReviewStatuses] = useState<Record<string, QualityItem>>({});
  const [statusError, setStatusError] = useState('');
  const [statusesVersion, setStatusesVersion] = useState(0);
  const [selectedAuditKeys, setSelectedAuditKeys] = useState<React.Key[]>([]);
  const [bulkSaving, setBulkSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setReviewStatuses({});
    setStatusError('');
    const ids = [...new Set((report?.items || []).map(item => item.creatorId))];
    if (ids.length) dataQualityService.auditStatuses(ids).then(rows => {
      if (active) setReviewStatuses(Object.fromEntries(rows.map(row => [row.creatorId, row])));
    }).catch(error => { if (active) setStatusError(auditReviewError(error)); });
    return () => { active = false; };
  }, [report, statusesVersion]);

  useEffect(() => {
    const version = ++requestVersion.current;
    setInitialLoading(true);
    crawlerService.getAuditReport().then((res) => {
      if (requestVersion.current !== version) return;
      setReport(Array.isArray(res?.items) ? res : null);
      setSelected(null);
      setSelectedAuditKeys([]);
      setTableFilter('all');
      setError('');
    }).catch((err) => {
      if (requestVersion.current === version) setError(err.message || 'Không tải được báo cáo gần nhất.');
    }).finally(() => {
      if (requestVersion.current === version) setInitialLoading(false);
    });
    return () => { if (requestVersion.current === version) requestVersion.current = version + 1; };
  }, [refreshKey]);

  const handleRunAudit = async (offset = 0) => {
    if (running.current) return;
    running.current = true;
    const version = ++requestVersion.current;
    setInitialLoading(false);
    setLoading(true);
    setError('');
    try {
      const res = await crawlerService.batchReclassify({
        limit, offset,
        platform: platform === 'ALL' ? undefined : platform,
        category: category === 'ALL' ? undefined : category,
        dry_run: true, auto_quarantine: false,
      });
      if (requestVersion.current !== version) return;
      if (!Array.isArray(res?.items)) throw new Error('Máy chủ chưa trả về chi tiết kết quả quét.');
      setReport(res);
      setSelected(null);
      setTableFilter('all');
      message.success(`Đã kiểm tra ${res.items.length} hồ sơ. Xem đề xuất và bằng chứng bên dưới.`);
    } catch (err: any) {
      if (requestVersion.current === version) setError(err.message || 'Không thể kiểm tra hồ sơ. Vui lòng thử lại.');
    } finally {
      running.current = false;
      setLoading(false);
    }
  };

  const items = report?.items || [];
  // Cards, filters and rows share one definition; proposals never imply approval.
  const counts = useMemo(() => {
    const result = { valid: 0, excluded: 0, review: 0 };
    for (const item of report?.items || []) result[auditRecommendation(item)]++;
    return result;
  }, [report]);
  const displayedItems = items.filter(item => tableFilter === 'all' || (tableFilter === 'pending'
    ? !reviewStatuses[item.creatorId]?.qualityReviewedAt : auditRecommendation(item) === tableFilter));
  const auditKey = (item: AuditItem) => `${item.platform}:${item.creatorId}:${item.username}`;
  const selectedAuditItems = items.filter(item => selectedAuditKeys.includes(auditKey(item)));
  const bulkKeepItems = selectedAuditItems.filter(item => auditRecommendation(item) === 'valid'
    && Boolean(suggestedCreatorType(item))
    && Boolean(reviewStatuses[item.creatorId]?.metricId && reviewStatuses[item.creatorId]?.collectedAt
      && reviewStatuses[item.creatorId]?.niche && !reviewStatuses[item.creatorId]?.qualityReviewedAt));
  const bulkExcludeItems = selectedAuditItems.filter(item => auditRecommendation(item) === 'excluded'
    && Boolean(reviewStatuses[item.creatorId]?.metricId && reviewStatuses[item.creatorId]?.collectedAt
      && !reviewStatuses[item.creatorId]?.qualityReviewedAt));
  const applyBulkDecision = async (action: 'KEEP' | 'EXCLUDE') => {
    const targets = action === 'KEEP' ? bulkKeepItems : bulkExcludeItems;
    if (!targets.length || bulkSaving) return;
    setBulkSaving(true);
    let saved = 0;
    let failed = 0;
    for (const item of targets) {
      const current = reviewStatuses[item.creatorId];
      if (!current?.metricId || !current.collectedAt || current.qualityReviewedAt) { failed++; continue; }
      const creatorType = action === 'KEEP' ? suggestedCreatorType(item)! : 'REJECTED';
      try {
        const result = await dataQualityService.reviewAuditedCreator(item.creatorId, {
          expectedMetricId: current.metricId,
          expectedCollectedAt: current.collectedAt,
          expectedQualityReviewedAt: current.qualityReviewedAt || null,
          action,
          creatorType,
          niche: action === 'KEEP' ? current.niche : undefined,
          reason: `Người quản lý xác nhận hàng loạt đề xuất ${action === 'KEEP' ? 'giữ lại' : 'loại'} sau khi xem báo cáo ${report?.runId || 'kiểm tra hàng loạt'}.`,
        });
        setReviewStatuses(values => ({ ...values, [item.creatorId]: result }));
        saved++;
      } catch { failed++; }
    }
    setBulkSaving(false);
    setSelectedAuditKeys([]);
    setStatusesVersion(value => value + 1);
    onDecisionSaved?.();
    if (failed) message.warning(`Đã lưu ${saved} hồ sơ; ${failed} hồ sơ chưa lưu được và cần tải lại để kiểm tra.`);
    else message.success(`Đã lưu quyết định cho ${saved} hồ sơ.`);
  };
  const checkedWithPosts = items.filter(item => item.postsChecked > 0).length;
  const reviewedItems = items.map(item => reviewStatuses[item.creatorId]).filter(item => item?.qualityReviewedAt);
  const keptCount = reviewedItems.filter(item => ['KOC', 'KOL'].includes(item.creatorType || '')).length;
  const excludedCount = reviewedItems.length - keptCount;
  const verifiedItems = items.map(item => reviewStatuses[item.creatorId]).filter(item => item?.auditImpact);
  const removedFromSearch = verifiedItems.filter(item => item.auditImpact?.decision?.beforeEligible === true && item.auditImpact?.decision?.afterEligible === false).length;
  const addedToSearch = verifiedItems.filter(item => item.auditImpact?.decision?.beforeEligible === false && item.auditImpact?.decision?.afterEligible === true).length;
  const searchEligible = verifiedItems.filter(item => item.auditImpact?.discoveryEligible).length;
  const nextItem = items.find(item => reviewStatuses[item.creatorId] && !reviewStatuses[item.creatorId].qualityReviewedAt);
  const sameScope = report?.filter?.limit === limit && report.filter.platform === platform && report.filter.category === category;
  const canContinue = sameScope && items.length === limit;
  const offset = report?.filter?.offset ?? 0;
  const executedAt = report?.executedAt && !Number.isNaN(Date.parse(report.executedAt))
    ? new Date(report.executedAt).toLocaleString('vi-VN') : 'Chưa có thời gian';

  const columns = [
    {
      title: 'Hồ sơ', key: 'creator', width: 240,
      render: (_: unknown, item: AuditItem) => (
        <Space size={10}>
          <Avatar style={{ background: '#ede9fe', color: '#6d28d9' }}>
            {(item.displayName || item.username || '?').charAt(0).toUpperCase()}
          </Avatar>
          <div>
            <Text strong>@{item.username}</Text>
            {item.duplicateAccounts && item.duplicateAccounts.length > 1 && <div>
              <Tag color="warning">Trùng kênh · {item.duplicateAccounts.length} hồ sơ</Tag>
            </div>}
            <div><Text type="secondary">{item.displayName || 'Chưa có tên hiển thị'}</Text></div>
            <Tag color={PLATFORM_COLOR_MAP[(item.platform || '').toLowerCase()] || 'blue'}>{item.platform}</Tag>
          </div>
        </Space>
      ),
    },
    {
      title: 'Đề xuất sau kiểm tra', key: 'recommendation', width: 245,
      render: (_: unknown, item: AuditItem) => {
        const outcome = auditRecommendation(item);
        return <div>
          <Tag color={recommendationColors[outcome]}>{recommendationLabels[outcome]}</Tag>
          <div style={{ marginTop: 6, color: '#64748b', fontSize: 12 }}>
            {item.reasonCodes?.length ? item.reasonCodes.map(formatReason).join(' · ')
              : outcome === 'review' ? 'Cần đối chiếu nội dung kênh trước khi quyết định.' : 'Xem nội dung đã kiểm tra để xác minh đề xuất.'}
          </div>
        </div>;
      },
    },
    {
      title: 'Dữ liệu đã đối chiếu', key: 'evidence', width: 180,
      render: (_: unknown, item: AuditItem) => <div>
        <div>{Number(item.followers || 0).toLocaleString('vi-VN')} người theo dõi</div>
        <Text type={item.postsChecked > 0 ? 'secondary' : 'warning'}>
          {item.postsChecked > 0 ? `${item.postsChecked} bài đăng đã lưu` : 'Thiếu bài đăng để kiểm tra'}
        </Text>
      </div>,
    },
    {
      title: 'Đã xử lý gì?', key: 'action', width: 200,
      render: (_: unknown, item: AuditItem) => {
        const status = reviewStatuses[item.creatorId];
        return <div>{status?.qualityReviewedAt
          ? <Tag color={['KOC', 'KOL'].includes(status.creatorType || '') ? 'green' : 'red'}>
            {['KOC', 'KOL'].includes(status.creatorType || '') ? 'Đã giữ lại' : 'Đã loại hồ sơ'}
          </Tag> : <Text>{auditActionLabel(item, report?.dryRun)}</Text>}
          {status?.auditImpact && <div style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>{status.auditImpact.visibilityReason}</div>}
        </div>;
      },
    },
    {
      title: 'Xử lý', key: 'details', width: 135, fixed: 'right' as const,
      render: (_: unknown, item: AuditItem) => <Button size="small" onClick={() => setSelected(item)}>
        {reviewStatuses[item.creatorId]?.qualityReviewedAt ? 'Xem & đánh giá lại' : 'Xem & xử lý'}</Button>,
    },
  ];

  return (
    <section className="quality-crawler-box quality-batch-audit">
      <AuditEvidenceModal item={selected} runId={report?.runId || ''} dryRun={report?.dryRun} onClose={() => setSelected(null)}
        onReviewed={value => { setReviewStatuses(current => ({ ...current, [value.creatorId]: value })); onDecisionSaved?.(); }} />
      <header className="quality-config-title">
        <h2>Gợi ý AI cho nhiều hồ sơ</h2>
        <p>AI sắp xếp hồ sơ theo gợi ý giữ lại, loại hoặc cần người xem thêm. Gợi ý không tự duyệt hồ sơ; bạn xác nhận sau khi xem bằng chứng.</p>
      </header>
      <Steps size="small" current={!report ? 0 : reviewedItems.length ? 2 : 1} style={{ marginBottom: 20 }} items={[
        { title: 'Phát hiện vấn đề', description: report ? `${items.length} hồ sơ đã kiểm tra` : 'Chọn phạm vi kiểm tra' },
        { title: 'Lưu quyết định', description: `${reviewedItems.length}/${items.length} hồ sơ đã xử lý` },
        { title: 'Kiểm chứng hiệu quả', description: 'Đối chiếu trạng thái tìm kiếm trước và sau' },
      ]} />
      <Alert type="info" showIcon style={{ marginBottom: 20 }}
        message="Kết quả là đề xuất để người quản lý kiểm tra"
        description="Sau khi quét, mở Xem & xử lý ở từng dòng, đối chiếu bằng chứng rồi chọn Giữ lại hoặc Loại hồ sơ. Quyết định chỉ được áp dụng khi bạn bấm Lưu." />
      <Card size="small" title="Chọn hồ sơ cần kiểm tra" style={{ marginBottom: 20, background: '#f8fafc' }}>
        <Row gutter={[16, 16]}>
          <Col xs={24} md={8}>
            <label htmlFor="audit-limit">Số hồ sơ mỗi đợt</label>
            <Select id="audit-limit" value={limit} onChange={setLimit} disabled={loading || initialLoading} style={{ width: '100%', marginTop: 6 }}
              options={[20, 50, 100].map(value => ({ value, label: `${value} hồ sơ` }))} />
          </Col>
          <Col xs={24} md={8}>
            <label htmlFor="audit-platform">Nền tảng</label>
            <Select id="audit-platform" value={platform} onChange={setPlatform} disabled={loading || initialLoading} style={{ width: '100%', marginTop: 6 }}
              options={[{ value: 'ALL', label: 'Tất cả nền tảng' }, { value: 'TIKTOK', label: 'TikTok' },
                { value: 'FACEBOOK', label: 'Facebook' }, { value: 'INSTAGRAM', label: 'Instagram' }]} />
          </Col>
          <Col xs={24} md={8}>
            <label htmlFor="audit-category">Ngành hàng</label>
            <Select id="audit-category" value={category} onChange={setCategory} disabled={loading || initialLoading} style={{ width: '100%', marginTop: 6 }}
              options={[{ value: 'ALL', label: 'Tất cả ngành hàng' }, { value: 'Beauty', label: 'Làm đẹp & Mỹ phẩm' },
                { value: 'Fashion', label: 'Thời trang & Phụ kiện' }, { value: 'Food', label: 'Ẩm thực & Ăn uống' },
                { value: 'Tech', label: 'Công nghệ & Điện thoại' }, { value: 'Lifestyle', label: 'Đời sống & Gia đình' }]} />
          </Col>
        </Row>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 18 }}>
          <Button type="primary" loading={loading} disabled={initialLoading} onClick={() => handleRunAudit(0)}>
            Quét dữ liệu
          </Button>
          <Text type="secondary">Kiểm tra tối đa {limit} hồ sơ đầu tiên theo bộ lọc đã chọn.</Text>
        </div>
      </Card>
      {error && <Alert type="error" showIcon message={error} description={report ? 'Kết quả bên dưới vẫn là báo cáo trước đó.' : undefined} style={{ marginBottom: 16 }} />}
      {loading && <Alert type="info" showIcon message="Đang đối chiếu hồ sơ…" description="Kết quả sẽ xuất hiện bên dưới khi hoàn tất. Báo cáo trước vẫn được giữ để bạn tham khảo." style={{ marginBottom: 16 }} />}
      {initialLoading ? <Skeleton active paragraph={{ rows: 4 }} /> : report ? <>
        <div style={{ marginBottom: 16 }}>
          <h3 style={{ marginBottom: 6 }}>Kết quả quét gần nhất</h3>
          <Text type="secondary">{executedAt} · {items.length ? `Hồ sơ thứ ${offset + 1} đến ${offset + items.length}` : 'Không có hồ sơ trong phạm vi này'}
            {' · '}{report.filter?.platform === 'ALL' ? 'Tất cả nền tảng' : report.filter?.platform || 'Chưa có nền tảng'}
            {' · '}{report.filter?.category === 'ALL' ? 'Tất cả ngành hàng' : report.filter?.category || 'Chưa có ngành hàng'}</Text>
        </div>
        <div className="audit-result-stats">
          {[{ title: 'Hồ sơ đã kiểm tra', value: items.length, color: '#1e293b' },
            { title: 'Đề xuất giữ lại', value: counts.valid, color: '#16a34a' },
            { title: 'Đề xuất loại', value: counts.excluded, color: '#dc2626' },
            { title: 'Chưa đủ cơ sở kết luận', value: counts.review, color: '#d97706' }].map(stat => (
            <Card key={stat.title} size="small"><Statistic title={stat.title} value={stat.value} valueStyle={{ color: stat.color, fontWeight: 700 }} /></Card>
          ))}
        </div>
        {verifiedItems.length > 0 && <Card size="small" title="Hiệu quả xử lý đã kiểm chứng" style={{ marginBottom: 16 }}>
          <div className="audit-impact-stats" data-testid="audit-impact-summary" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16 }}>
            <Statistic title="Hồ sơ không phù hợp đã chặn khỏi nguồn tìm kiếm" value={removedFromSearch} />
            <Statistic title="Hồ sơ được xác minh và bổ sung vào nguồn tìm kiếm" value={addedToSearch} />
            <Statistic title="Đủ điều kiện tìm kiếm hiện tại" value={searchEligible} suffix={`/ ${verifiedItems.length}`} />
          </div>
          <p style={{ marginBottom: 0, color: '#64748b' }}>Đếm theo quyết định đã lưu và điều kiện tìm kiếm thực tế. Hồ sơ vốn không thuộc nguồn tìm kiếm không được tính là mới bị chặn.</p>
        </Card>}
        {statusError && <Alert type="warning" showIcon title={statusError} action={<Button size="small" onClick={() => setStatusesVersion(value => value + 1)}>Tải lại trạng thái</Button>} style={{ marginBottom: 16 }} />}
        <Alert type={reviewedItems.length ? 'success' : 'info'} showIcon style={{ marginBottom: 16 }}
          message={statusError ? 'Chưa xác định được trạng thái xử lý từ backend' : reviewedItems.length ? `Đã có quyết định: ${keptCount} giữ lại · ${excludedCount} loại · ${items.length - reviewedItems.length} chưa xử lý` : 'Bước tiếp theo: mở Xem & xử lý để lưu quyết định cho từng hồ sơ'}
          description={<>
            <div>{checkedWithPosts}/{items.length} hồ sơ có bài đăng để đối chiếu; {items.length - checkedWithPosts} hồ sơ chưa có bài đăng trong dữ liệu kiểm tra.</div>
            <div style={{ marginTop: 4 }}>Sau khi đối chiếu, chọn Giữ lại và xác nhận ngành hàng, hoặc Loại hồ sơ kèm lý do. Nếu thiếu dữ liệu, chọn Thu thập bổ sung.</div>
            {nextItem && <Button type="primary" onClick={() => setSelected(nextItem)} style={{ marginTop: 12 }}>Xử lý hồ sơ tiếp theo</Button>}
          </>} />
        <Card size="small" title="Chi tiết từng hồ sơ" style={{ borderRadius: 10 }}>
          <div style={{ marginBottom: 16 }}>
            <Select aria-label="Lọc kết quả quét" value={tableFilter} onChange={setTableFilter} style={{ width: '100%', maxWidth: 340 }} options={[
              { value: 'all', label: `Tất cả (${items.length})` },
              { value: 'pending', label: `Chưa xử lý (${items.length - reviewedItems.length})` },
              ...(['valid', 'excluded', 'review'] as const).map(value => ({ value, label: `${recommendationLabels[value]} (${counts[value]})` })),
            ]} />
          </div>
          {selectedAuditKeys.length > 0 && <Space wrap style={{ marginBottom: 14 }}>
            <Text>{selectedAuditKeys.length} hồ sơ đã chọn</Text>
            <Popconfirm title={`Xác nhận giữ lại ${bulkKeepItems.length} hồ sơ có gợi ý phù hợp?`}
              description="Quyết định sẽ được lưu ngay bằng loại KOC/KOL và ngành hàng hiện có."
              okText="Xác nhận giữ lại" cancelText="Quay lại" onConfirm={() => applyBulkDecision('KEEP')}>
              <Button type="primary" disabled={!bulkKeepItems.length || bulkSaving} loading={bulkSaving}>Giữ lại {bulkKeepItems.length} hồ sơ đã chọn</Button>
            </Popconfirm>
            <Popconfirm title={`Xác nhận loại ${bulkExcludeItems.length} hồ sơ theo gợi ý?`}
              description="Quyết định sẽ được lưu ngay. Các hồ sơ không có trạng thái mới nhất sẽ bị bỏ qua."
              okText="Xác nhận loại" cancelText="Quay lại" onConfirm={() => applyBulkDecision('EXCLUDE')}>
              <Button danger disabled={!bulkExcludeItems.length || bulkSaving} loading={bulkSaving}>Loại {bulkExcludeItems.length} hồ sơ đã chọn</Button>
            </Popconfirm>
          </Space>}
          <Table dataSource={displayedItems} columns={columns} rowKey={auditKey}
            rowSelection={{
              selectedRowKeys: selectedAuditKeys,
              onChange: keys => setSelectedAuditKeys(keys),
              getCheckboxProps: item => {
                const outcome = auditRecommendation(item);
                const current = reviewStatuses[item.creatorId];
                const canKeep = outcome === 'valid' && Boolean(suggestedCreatorType(item))
                  && Boolean(current?.niche);
                const canExclude = outcome === 'excluded';
                return { disabled: !current?.metricId || !current?.collectedAt || Boolean(current?.qualityReviewedAt) || (!canKeep && !canExclude) || bulkSaving };
              },
            }}
            scroll={{ x: 1000 }} size="middle" pagination={{ pageSize: 10, showSizeChanger: false, showTotal: total => `${total} hồ sơ` }}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có hồ sơ trong nhóm này" /> }} />
          {canContinue && <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
            <Button disabled={loading} onClick={() => handleRunAudit(offset + items.length)}>Kiểm tra {limit} hồ sơ tiếp theo</Button>
          </div>}
          {!sameScope && items.length > 0 && <p style={{ color: '#64748b', marginBottom: 0 }}>Báo cáo thuộc bộ lọc trước đó. Bấm “Quét dữ liệu” để kiểm tra theo lựa chọn hiện tại.</p>}
        </Card>
      </> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có báo cáo. Chọn phạm vi và bấm Quét dữ liệu." />}
    </section>
  );
}
