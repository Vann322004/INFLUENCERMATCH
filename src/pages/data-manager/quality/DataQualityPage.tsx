import { crawlerService } from '../../../services/api/crawlerService';
import { mergeQualityQueue } from '../../../services/qualityQueue';
import ShopReviewQueue from './components/ShopReviewQueue';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  App,
  Avatar,
  Button,
  Card,
  Checkbox,
  Empty,
  Form,
  Grid,
  Input,
  Pagination,
  Radio,
  Select,
  Segmented,
  Skeleton,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { ExportOutlined, SearchOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { DATA_MANAGER_ROUTES } from '../../../constants/adminRoutes';
import { dataQualityService } from '../../../services/api/dataQualityService';
import { nicheService } from '../../../services/api/nicheService';
import type { DataCompleteness, QualityItem } from './types';
import { PLATFORM_COLOR_MAP } from './types';
import { calculateDataCompleteness } from '../../../services/dataCompleteness';
import { translateNiche } from '../../campaign/components/detail/campaignDetailUtils';
import type { CrawlPlatform } from '../../../types/api/crawler.types';
import './DataQualityPage.css';

function errorText(error: any) {
  const status = error?.response?.status;
  if (status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (status === 403) return 'Tài khoản chưa có quyền kiểm định phân loại nhà sáng tạo.';
  if (status === 404) return 'API kiểm định chưa có trên máy chủ đang kết nối. Cần cập nhật backend.';
  if (status === 409) return 'Hồ sơ đã được xử lý hoặc có dữ liệu mới. Danh sách sẽ được tải lại.';
  return error?.response?.data?.detail || error?.message || 'Không tải được dữ liệu kiểm định. Vui lòng thử lại.';
}

function confidence(item: QualityItem) {
  return typeof item.dataConfidence === 'number' && Number.isFinite(item.dataConfidence)
    ? `${Math.round(item.dataConfidence * 100)}%`
    : 'Chưa được tính';
}

function dataCompleteness(item: QualityItem): DataCompleteness {
  return item.dataCompleteness || calculateDataCompleteness({
    avatarUrl: item.avatarUrl,
    bio: item.bio,
    followers: item.followers,
    niche: item.niche,
  });
}

function missingCompletenessText(value: DataCompleteness) {
  const missing = value.fields.filter((field) => !field.present).map((field) => field.label);
  return missing.length ? `Còn thiếu: ${missing.join(' · ')}` : 'Đã có đủ 7 mục dữ liệu';
}

/** Trả về string ngành hàng sạch (bỏ UNKNOWN), hỗ trợ cả chuỗi CSV */
function reviewedNiche(value?: string) {
  const niche = value?.trim() || '';
  return niche.toUpperCase() === 'UNKNOWN' ? '' : niche;
}

/** Parse CSV niche string → array (loại UNKNOWN, bỏ trống) */
function parseNiches(value?: string): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && s.toUpperCase() !== 'UNKNOWN');
}

/** Join array → CSV string để gửi lên backend */
function joinNiches(values: string[]): string {
  return values.join(', ');
}

function creatorTypeLabel(type?: string) {
  const normalized = (type || '').trim().toUpperCase();
  if (normalized === 'KOC' || normalized === 'KOL') return normalized;
  if (normalized === 'BRAND') return 'Nhãn hàng / Thương mại';
  return 'Nhà sáng tạo';
}

function collectedAt(value: string) {
  if (!value || Number.isNaN(Date.parse(value))) return 'Chưa có thời gian thu thập';
  return new Date(value).toLocaleString('vi-VN');
}

function channelUrl(item: QualityItem) {
  try {
    const url = new URL(item.profileUrl);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function CreatorIdentity({ item, showRole = false }: { item: QualityItem; showRole?: boolean }) {
  const handle = item.userName?.replace(/^@+/, '');
  const platformKey = item.platform?.toLowerCase() || '';

  return (
    <div className="quality-creator">
      <Avatar size={38} src={item.avatarUrl || undefined}>
        {(item.displayName || item.userName || '?').charAt(0)}
      </Avatar>
      <div>
        <strong>{item.displayName || item.userName}</strong>
        {item.staging && <Tag color="orange">Cần thu thập bổ sung</Tag>}
        <div className="quality-creator-meta">
          <span>@{handle}</span>
          {item.platform && (
            <Tag color={PLATFORM_COLOR_MAP[platformKey]} className="quality-platform-tag">
              {item.platform}
            </Tag>
          )}
          {showRole && <span className="quality-role-chip">{creatorTypeLabel(item.creatorType)}</span>}
        </div>
      </div>
    </div>
  );
}

export default function DataQualityPage() {
  const { message } = App.useApp();
  const screens = Grid.useBreakpoint();

  const [activeTab, setActiveTab] = useState<'pending' | 'crawler' | 'batch-audit'>('pending');
  const [items, setItems] = useState<QualityItem[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [platformFilter, setPlatformFilter] = useState('ALL');
  const [workFilter, setWorkFilter] = useState<'all' | 'review' | 'data'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [decisionRefreshKey, setDecisionRefreshKey] = useState(0);
  const [selected, setSelected] = useState<QualityItem | null>(null);
  const [decision, setDecision] = useState<'approve' | 'reject'>('approve');
  const [saving, setSaving] = useState(false);
  const [bulkCrawling, setBulkCrawling] = useState(false);
  const [selectedStagingIds, setSelectedStagingIds] = useState<string[]>([]);
  const [niches, setNiches] = useState<string[]>([]);
  const [nichesError, setNichesError] = useState('');
  const [nichesLoading, setNichesLoading] = useState(false);
  const [nichesRetry, setNichesRetry] = useState(0);
  const [form] = Form.useForm();
  const requestVersion = useRef(0);
  const savingRef = useRef(false);

  const selectProfile = useCallback(
    (item: QualityItem) => {
      if (savingRef.current) return;
      setNichesError('');
      form.resetFields();
      form.setFieldsValue({
        niches: parseNiches(item.niche),
        creatorType: ['KOC', 'KOL'].includes(item.creatorType || '') ? item.creatorType : undefined,
        reclassifiedType: 'REJECTED',
        reason: '',
        checked: false,
      });
      setDecision('approve');
      setSelected(item);
    },
    [form]
  );

  useEffect(() => {
    if (activeTab !== 'pending') return;
    let active = true;
    const version = ++requestVersion.current;
    setLoading(true);
    setError('');
    const loadUnifiedQueue = async () => {
      const [first, queued] = await Promise.all([dataQualityService.pending(0, 100), crawlerService.getReviewCandidates()]);
      const stored = [...first.items];
      for (let index = 1; index < first.totalPages; index++) stored.push(...(await dataQualityService.pending(index, 100)).items);
      const merged = mergeQualityQueue(stored, queued.items);
      return { items: merged, totalElements: merged.length, totalPages: Math.ceil(merged.length / pageSize) };
    };
    loadUnifiedQueue().then((result) => {
        if (!active || version !== requestVersion.current) return;
        setPage(current => Math.min(current, Math.max(1, result.totalPages)));
        setItems(result.items);
        setTotal(result.totalElements);
      })
      .catch((err) => {
        if (!active || version !== requestVersion.current) return;
        setItems([]);
        setTotal(null);
        setError(errorText(err));
      })
      .finally(() => {
        if (active && version === requestVersion.current) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, pageSize, refreshKey, decisionRefreshKey]);

  const normalizedQuery = searchQuery.trim().toLowerCase().replace(/^@+/, '');
  const searchMatchedItems = useMemo(
    () =>
      items.filter((item) => {
        if (platformFilter !== 'ALL' && (item.platform || '').toUpperCase() !== platformFilter) {
          return false;
        }
        if (!normalizedQuery) return true;
        return (
          (item.displayName || '').toLowerCase().includes(normalizedQuery) ||
          (item.userName || '').toLowerCase().includes(normalizedQuery) ||
          reviewedNiche(item.niche).toLowerCase().includes(normalizedQuery) ||
          parseNiches(item.niche).some((n) => n.toLowerCase().includes(normalizedQuery) || translateNiche(n).toLowerCase().includes(normalizedQuery))
        );
      }),
    [items, platformFilter, normalizedQuery]
  );
  const filteredItems = useMemo(
    () => searchMatchedItems.filter(item => workFilter === 'all'
      || (workFilter === 'data' ? Boolean(item.staging) : !item.staging)),
    [searchMatchedItems, workFilter]
  );
  const visibleItems = useMemo(() => filteredItems.slice((page - 1) * pageSize, page * pageSize),
    [filteredItems, page, pageSize]);
  useEffect(() => {
    if (loading) return;
    if (!visibleItems.length) {
      if (selected) setSelected(null);
      return;
    }
    if (!selected || !visibleItems.some((item) => item.metricId === selected.metricId)) {
      selectProfile(visibleItems[0]);
    } else {
      const refreshed = visibleItems.find(item => item.metricId === selected.metricId);
      if (refreshed && refreshed !== selected) selectProfile(refreshed);
    }
  }, [loading, visibleItems, selected, selectProfile]);

  useEffect(() => {
    if (!selected || selected.staging) {
      setNichesLoading(false);
      return;
    }
    let active = true;
    setNichesError('');
    setNichesLoading(true);
    nicheService.list.invalidate();
    nicheService
      .list()
      .then((records) => {
        if (!active) return;
        if (
          !Array.isArray(records) ||
          !records.every((item) => typeof item.name === 'string' && typeof item.active === 'boolean')
        ) {
          throw new Error('Dữ liệu danh mục ngành hàng không hợp lệ.');
        }
        const names = records.filter((item) => item.active && reviewedNiche(item.name)).map((item) => item.name);
        setNiches(names);
        const currentValues: string[] = form.getFieldValue('niches') || [];
        const validValues = currentValues.filter((v) => names.includes(v));
        form.setFieldValue('niches', validValues.length ? validValues : undefined);
      })
      .catch((err) => {
        if (!active) return;
        setNiches([]);
        const status = err?.response?.status;
        setNichesError(
          status === 403
            ? 'Tài khoản chưa có quyền đọc danh mục ngành hàng.'
            : status === 404
              ? 'Máy chủ chưa hỗ trợ API danh mục ngành hàng.'
              : 'Không kết nối được danh mục ngành hàng. Vui lòng thử lại.'
        );
      })
      .finally(() => {
        if (active) setNichesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selected, form, nichesRetry]);

  const startDecision = (next: 'approve' | 'reject') => {
    form.setFieldValue('checked', false);
    setDecision(next);
  };

  const submitDecision = async () => {
    if (!selected || savingRef.current) return;
    // Staging profiles must collect evidence before a quality approval is possible.
    if (selected.staging && decision === 'approve') {
      savingRef.current = true;
      setSaving(true);
      try {
        const result = await crawlerService.enqueueCandidate(
          selected.platform.toUpperCase() as CrawlPlatform, selected.userName, true);
        if (result?.status !== 'success' || !result?.task_id) {
          throw new Error('Chưa xác nhận được yêu cầu thu thập. Vui lòng làm mới dữ liệu trước khi thử lại.');
        }
        message.success(`Đã xếp @${selected.userName} vào hàng chờ thu thập. Hồ sơ được chuyển khỏi danh sách chờ kiểm định; theo dõi tiến trình tại mục Thu thập dữ liệu.`);
        setItems(current => current.filter(item => item.metricId !== selected.metricId));
        setSelected(null);
        setDecisionRefreshKey(current => current + 1);
      } catch (err) {
        message.error(errorText(err));
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
      return;
    }
    let values;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      if (selected.staging) {
        if (!selected.candidateId) throw new Error('Dịch vụ thu thập chưa trả mã hồ sơ. Cần cập nhật dịch vụ trước khi xử lý.');
        await crawlerService.reviewCandidate(selected.candidateId, 'REJECT', values.reason);
      }
      else if (decision === 'approve') await dataQualityService.approve(
        selected.metricId, joinNiches(values.niches), values.creatorType, values.classificationReason);
      else await dataQualityService.reject(selected.metricId, values.reason, values.reclassifiedType);
      message.success(
        decision === 'approve'
          ? `Đã duyệt hồ sơ @${selected.userName} là ${values.creatorType} với ngành hàng: ${joinNiches(values.niches)}.`
          : `Đã ghi nhận kết quả kiểm định hồ sơ @${selected.userName}.`
      );
      setSelected(null);
      if (items.length === 1 && page > 1) setPage((current) => current - 1);
      else setRefreshKey((current) => current + 1);
    } catch (err: any) {
      message.error(errorText(err));
      if (err?.response?.status === 409) {
        setSelected(null);
        setRefreshKey((current) => current + 1);
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const stagingCandidates = useMemo(
    () => filteredItems.filter((item) => item.staging && item.userName),
    [filteredItems]
  );

  const selectedStagingTargets = useMemo(
    () => stagingCandidates.filter((item) => selectedStagingIds.includes(item.metricId)),
    [stagingCandidates, selectedStagingIds]
  );

  const handleQuickSelectStaging = (count: number) => {
    setSelectedStagingIds(stagingCandidates.slice(0, count).map((item) => item.metricId));
  };

  const handleBulkSupplementCrawl = async () => {
    if (bulkCrawling || savingRef.current || !selectedStagingTargets.length) return;
    setBulkCrawling(true);
    const queuedIds = new Set<string>();
    let failedCount = 0;
    try {
      for (let i = 0; i < selectedStagingTargets.length; i += 3) {
        const chunk = selectedStagingTargets.slice(i, i + 3);
        const settled = await Promise.allSettled(
          chunk.map(async (target) => {
            const result = await crawlerService.enqueueCandidate(
              target.platform.toUpperCase() as CrawlPlatform,
              target.userName,
              true
            );
            if (result?.status !== 'success' || !result?.task_id) {
              throw new Error('Không xếp được vào hàng chờ');
            }
            return target.metricId;
          })
        );
        for (const outcome of settled) {
          if (outcome.status === 'fulfilled') queuedIds.add(outcome.value);
          else failedCount += 1;
        }
      }
      if (queuedIds.size > 0) {
        setItems((current) => current.filter((item) => !queuedIds.has(item.metricId)));
        setSelectedStagingIds((current) => current.filter((id) => !queuedIds.has(id)));
        if (selected && queuedIds.has(selected.metricId)) setSelected(null);
        setDecisionRefreshKey((current) => current + 1);
        message.success(
          failedCount > 0
            ? `Đã xếp ${queuedIds.size}/${selectedStagingTargets.length} hồ sơ vào hàng chờ thu thập bổ sung (${failedCount} lỗi).`
            : `Đã xếp ${queuedIds.size} hồ sơ vào hàng chờ thu thập bổ sung.`
        );
      } else {
        message.error('Không xếp được hồ sơ nào vào hàng chờ thu thập bổ sung. Vui lòng thử lại.');
      }
    } finally {
      setBulkCrawling(false);
    }
  };

  const columns: TableColumnsType<QualityItem> = [
    {
      title: 'Nhà sáng tạo',
      key: 'creator',
      render: (_, item) => <CreatorIdentity item={item} />,
    },
    {
      title: 'Ngành hàng & dữ liệu',
      dataIndex: 'niche',
      width: 220,
      render: (value, item) => {
        const parts = parseNiches(value);
        const completeness = dataCompleteness(item);
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'flex-start' }}>
            {parts.length > 0 ? (
              <span style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {parts.map((p) => (
                  <span key={p} className="quality-niche-pill">{translateNiche(p)}</span>
                ))}
              </span>
            ) : (
              <span className="quality-niche-pill is-empty">Chưa phân loại</span>
            )}
            <span className={`quality-confidence-badge ${completeness.presentCount < completeness.totalCount ? 'is-low' : ''}`}>
              Thông tin hồ sơ {completeness.presentCount}/{completeness.totalCount}
            </span>
            <Typography.Text type="secondary" className="quality-completeness-missing">
              {missingCompletenessText(completeness)}
            </Typography.Text>
          </div>
        );
      },
    },
    {
      title: 'Nội dung thu thập',
      dataIndex: 'contentSummary',
      render: (value) => (
        <Typography.Paragraph
          ellipsis={{ rows: 2, tooltip: true }}
          className={`quality-content-preview ${value ? '' : 'is-empty'}`}
        >
          {value || 'Chưa có nội dung'}
        </Typography.Paragraph>
      ),
    },
  ];

  const selectedUrl = selected ? channelUrl(selected) : undefined;
  const selectedNiches = selected ? parseNiches(selected.niche) : [];
  const selectedCompleteness = selected ? dataCompleteness(selected) : null;

  return (
    <div className="data-quality-page">
      {/* Header matching CollectionJobsPage */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 16,
          marginBottom: 20,
        }}
      >
        <div>
          <div style={{ color: '#0F172A', fontWeight: 800, fontSize: 22, display: 'flex', alignItems: 'center', gap: 10 }}>
            <span>{activeTab === 'batch-audit' ? 'Thanh lọc dữ liệu' : 'Kiểm định chất lượng nhà sáng tạo'}</span>
          </div>
          <div style={{ color: '#64748B', fontSize: 13, marginTop: 4 }}>
            {activeTab === 'batch-audit'
              ? 'Tìm và chặn kênh bán hàng trong toàn bộ dữ liệu đã lưu, kể cả kênh đã kiểm định.'
              : 'Xem dữ liệu thu thập, đối chiếu nội dung kênh và xác nhận phân loại cho từng hồ sơ.'}
          </div>
        </div>

        <Space wrap>
          <Button
            loading={activeTab === 'pending' && loading}
            disabled={saving}
            onClick={() => setRefreshKey((current) => current + 1)}
            style={{ borderRadius: 8, fontWeight: 600 }}
          >
            Làm mới dữ liệu
          </Button>
        </Space>
      </div>

      {/* Outer Card + Tabs matching CollectionJobsPage */}
      <Card
        bordered={false}
        bodyStyle={{ padding: 0 }}
        style={{ borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.04)', overflow: 'hidden' }}
      >
        <Tabs
          activeKey={activeTab}
          onChange={(k) => setActiveTab(k as typeof activeTab)}
          size="middle"
          tabBarStyle={{
            padding: '0 20px',
            marginBottom: 0,
            borderBottom: '1px solid #EEF0F6',
            background: '#FAFAFD',
          }}
          items={[
            {
              key: 'pending',
              label: <span style={{ fontWeight: 700, fontSize: 14 }}>Hồ sơ chờ kiểm định</span>,
              children: (
                <div className="quality-tab-content">
                  <section className="quality-workspace">
                    {/* Left Main Column */}
                    <div className="quality-config-main">
                      <header className="quality-config-title">
                        <h2>Hồ sơ cần xử lý</h2>
                        <p>
                          Xử lý các hồ sơ đang chờ tại đây. Để rà soát lại các kênh đã lưu, mở “Thanh lọc dữ liệu”.
                        </p>
                      </header>

                      <div className="quality-queue-overview" aria-live="polite">
                        <div className="quality-queue-count">
                          <strong>{loading ? '…' : filteredItems.length}</strong>
                          <span>{searchQuery || platformFilter !== 'ALL' ? 'hồ sơ khớp bộ lọc' : 'hồ sơ đang chờ'}</span>
                        </div>
                        <div className="quality-queue-needs-data">
                          <strong>{loading ? '…' : searchMatchedItems.filter((item) => item.staging).length}</strong>
                          <span>thiếu dữ liệu cần thu thập</span>
                        </div>
                        <div className="quality-queue-guide">
                          <span className="quality-queue-step"><b>1</b> Chọn hồ sơ trong danh sách</span>
                          <span className="quality-queue-step"><b>2</b> Xem kênh và nội dung</span>
                          <span className="quality-queue-step"><b>3</b> Duyệt hoặc yêu cầu bổ sung</span>
                        </div>
                      </div>

                      <div style={{ margin: '0 0 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                        <Segmented
                          aria-label="Nhóm hồ sơ cần xử lý"
                          value={workFilter}
                          onChange={(value) => {
                            const next = value as typeof workFilter;
                            setWorkFilter(next);
                            setPage(1);
                            if (next !== 'data') setSelectedStagingIds([]);
                          }}
                          options={[
                            { value: 'all', label: `Tất cả (${searchMatchedItems.length})` },
                            { value: 'review', label: `Cần kiểm định (${searchMatchedItems.length - searchMatchedItems.filter(item => item.staging).length})` },
                            { value: 'data', label: `Thiếu dữ liệu (${searchMatchedItems.filter(item => item.staging).length})` },
                          ]}
                        />
                        {workFilter === 'data' && stagingCandidates.length > 0 && (
                          <Space wrap size={8}>
                            <Button
                              disabled={bulkCrawling || saving || loading}
                              onClick={() => handleQuickSelectStaging(10)}
                            >
                              {`Chọn nhanh ${Math.min(10, stagingCandidates.length)}`}
                            </Button>
                            {selectedStagingTargets.length > 0 && (
                              <Button
                                disabled={bulkCrawling || saving}
                                onClick={() => setSelectedStagingIds([])}
                              >
                                Bỏ chọn
                              </Button>
                            )}
                            <Button
                              type="primary"
                              loading={bulkCrawling}
                              disabled={!selectedStagingTargets.length || saving || loading}
                              onClick={() => void handleBulkSupplementCrawl()}
                            >
                              {`Thu thập bổ sung (${selectedStagingTargets.length})`}
                            </Button>
                          </Space>
                        )}
                      </div>

                      <div className="quality-filter-box">
                        <Select
                          aria-label="Lọc nền tảng"
                          value={platformFilter}
                          onChange={(value) => { setPlatformFilter(value); setPage(1); }}
                          size="large"
                          className="quality-filter-platform"
                          options={[
                            { value: 'ALL', label: 'Tất cả nền tảng' },
                            { value: 'TIKTOK', label: 'TikTok' },
                            { value: 'FACEBOOK', label: 'Facebook' },
                            { value: 'INSTAGRAM', label: 'Instagram' },
                          ]}
                        />
                        <Input
                          allowClear
                          size="large"
                          prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
                          placeholder="Tìm theo tên, @username hoặc ngành hàng…"
                          value={searchQuery}
                          onChange={(event) => { setSearchQuery(event.target.value); setPage(1); }}
                          disabled={loading && !items.length}
                          className="quality-filter-search"
                        />
                      </div>

                      <div className="quality-table-area">
                        {error ? (
                          <Alert
                            type="error"
                            showIcon
                            title="Không tải được danh sách kiểm định"
                            description={error}
                            action={<Button onClick={() => setRefreshKey((current) => current + 1)}>Thử lại</Button>}
                          />
                        ) : loading ? (
                          <Skeleton active paragraph={{ rows: 6 }} />
                        ) : !items.length ? (
                          <Empty description="Không có hồ sơ đang chờ kiểm định">
                            <Link to={DATA_MANAGER_ROUTES.JOBS}>Đến trang thu thập dữ liệu</Link>
                          </Empty>
                        ) : !visibleItems.length ? (
                          <Empty description="Không tìm thấy hồ sơ khớp bộ lọc hiện tại.">
                            <Button
                              onClick={() => {
                                setSearchQuery('');
                                setPlatformFilter('ALL');
                              }}
                            >
                              Xóa bộ lọc
                            </Button>
                          </Empty>
                        ) : screens.xl ? (
                          <Table
                            rowKey="metricId"
                            columns={columns}
                            dataSource={visibleItems}
                            pagination={false}
                            size="middle"
                            rowSelection={workFilter === 'data' ? {
                              selectedRowKeys: selectedStagingIds,
                              onChange: (keys) => setSelectedStagingIds(keys.map(String)),
                              getCheckboxProps: (record) => ({
                                disabled: bulkCrawling || !record.staging || !record.userName,
                              }),
                            } : undefined}
                            rowClassName={(record) =>
                              selected?.metricId === record.metricId ? 'quality-row is-selected-row' : 'quality-row'
                            }
                            onRow={(record) => ({
                              onClick: () => {
                                if (selected?.metricId !== record.metricId) {
                                  selectProfile(record);
                                }
                              },
                            })}
                          />
                        ) : (
                          <div className="quality-profile-cards">
                            {visibleItems.map((item) => {
                              const nicheParts = parseNiches(item.niche);
                              const completeness = dataCompleteness(item);
                              const isSelected = selected?.metricId === item.metricId;
                              return (
                                <article
                                  key={item.metricId}
                                  className={`quality-profile-card ${isSelected ? 'is-selected' : ''}`}
                                  onClick={() => {
                                    if (!isSelected) selectProfile(item);
                                  }}
                                >
                                  <CreatorIdentity item={item} />
                                  <div className="quality-card-facts">
                                    <span style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                                      {nicheParts.length > 0
                                        ? nicheParts.slice(0, 2).map((p) => (
                                            <span key={p} className="quality-niche-pill" style={{ fontSize: 11 }}>{translateNiche(p)}</span>
                                          ))
                                        : <span className="quality-niche-pill is-empty">Chưa phân loại</span>}
                                    </span>
                                    <span className={`quality-confidence-badge ${completeness.presentCount < completeness.totalCount ? 'is-low' : ''}`}>
                                      Thông tin hồ sơ {completeness.presentCount}/{completeness.totalCount}
                                    </span>
                                  </div>
                                  <div className="quality-completeness-missing">{missingCompletenessText(completeness)}</div>
                                  <p>{item.contentSummary || 'Chưa có nội dung thu thập.'}</p>
                                  <div className="quality-card-footer">
                                    <Typography.Text type="secondary">{collectedAt(item.collectedAt)}</Typography.Text>
                                    <span className="quality-card-select-hint">
                                      {isSelected ? 'Đang chọn' : 'Chọn kiểm định'}
                                    </span>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        )}

                        {!error && total !== null && total > 0 && (
                          <Pagination
                            className="quality-pagination"
                            current={page}
                            pageSize={pageSize}
                            total={filteredItems.length}
                            showSizeChanger={false}
                            disabled={loading || saving}
                            onChange={setPage}
                            showTotal={(count) => `${count} hồ sơ`}
                          />
                        )}
                      </div>
                    </div>

                    {/* Right Sidebar Column */}
                    <aside className="quality-config-sidebar">
                      <div className="quality-sidebar-body">
                        <div className="quality-sidebar-heading">
                          <h3>Kiểm định hồ sơ</h3>
                          <p className="quality-sidebar-copy">Đối chiếu kênh và xác nhận kết quả phân loại.</p>
                        </div>

                        {!selected ? (
                          <div className="quality-scope-card quality-scope-empty">
                            <p>
                              Chọn một hồ sơ ở danh sách bên trái để xem nội dung thu thập và ghi nhận quyết định kiểm
                              định.
                            </p>
                          </div>
                        ) : (
                          <>
                            <div className="quality-scope-card">
                              <div className="quality-scope-top">
                                <CreatorIdentity item={selected} showRole />
                                {selectedUrl ? (
                                  <Button
                                    size="small"
                                    href={selectedUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    icon={<ExportOutlined />}
                                  >
                                    Mở kênh
                                  </Button>
                                ) : (
                                  <span className="quality-no-url">Chưa có link</span>
                                )}
                              </div>
                              <div className="quality-evidence-snippet">
                                {selected.contentSummary || 'Chưa có nội dung thu thập. Mở kênh để kiểm tra trực tiếp.'}
                              </div>
                            </div>

                            <div className="quality-summary-list">
                              <div className="quality-summary-row">
                              <span>Phân loại gợi ý</span>
                                <strong>{selected.creatorType || 'Chưa xác định'}</strong>
                              </div>
                              <div className="quality-summary-row">
                                <span>Ngành hàng gợi ý</span>
                                <strong className={selectedNiches.length ? '' : 'is-muted'} style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                  {selectedNiches.length
                                    ? selectedNiches.map((n) => <span key={n} className="quality-niche-pill" style={{ fontSize: 12 }}>{translateNiche(n)}</span>)
                                    : 'Chưa phân loại'}
                                </strong>
                              </div>
                              <div className="quality-summary-row">
                                <span>Điểm chất lượng tổng hợp</span>
                                <strong>{confidence(selected)}</strong>
                              </div>
                              <div className="quality-summary-row">
                                <span>Thời gian thu thập</span>
                                <strong>{collectedAt(selected.collectedAt)}</strong>
                              </div>
                            </div>

                            <div className="quality-completeness-card">
                              <div className="quality-completeness-heading">
                                <strong>Thông tin hồ sơ</strong>
                                <span>{selectedCompleteness?.presentCount}/{selectedCompleteness?.totalCount} mục có dữ liệu</span>
                              </div>
                              <p>Đếm ảnh, tiểu sử, chỉ số kênh, ngành hàng và liên hệ. Không tính nội dung bài viết; điểm này cũng khác điểm chất lượng tổng hợp.</p>
                              <div className={`quality-content-evidence ${selected.contentSummary ? 'has-content' : ''}`}>
                                {selected.contentSummary
                                  ? 'Đã có nội dung bài viết để đối chiếu.'
                                  : 'Chưa có nội dung bài viết để đối chiếu.'}
                              </div>
                              <ul>
                                {selectedCompleteness?.fields.map((field) => (
                                  <li key={field.key} className={field.present ? 'is-present' : 'is-missing'}>
                                    <span className="quality-completeness-mark" aria-hidden="true">{field.present ? '✓' : '!'}</span>
                                    <span>{field.label}</span>
                                    <small>{field.key === 'niche' && field.present ? parseNiches(field.detail).map((p) => translateNiche(p)).join(', ') || field.detail : field.detail}</small>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className="quality-decision-card">
                              <Radio.Group
                                className="quality-decision-toggle"
                                value={decision}
                                disabled={saving}
                                onChange={(event) => startDecision(event.target.value)}
                                optionType="button"
                                buttonStyle="solid"
                                options={[
                                  { value: 'approve', label: selected.staging ? 'Thu thập bổ sung' : 'Duyệt hồ sơ' },
                                  { value: 'reject', label: 'Từ chối' },
                                ]}
                              />

                              <Form form={form} layout="vertical" disabled={saving} key={selected.metricId}>
                                {decision === 'approve' && selected.staging ? (
                                  <Alert
                                    type="warning"
                                    showIcon
                                    title="Hồ sơ chưa đủ dữ liệu để kiểm định"
                                    description={
                                      <>
                                        <p>Gửi yêu cầu để hệ thống thu thập thêm nội dung và chỉ số. Hồ sơ sẽ rời danh sách kiểm định trong lúc chờ; chưa cần chọn ngành hàng hoặc duyệt.</p>
                                      </>
                                    }
                                  />
                                ) : decision === 'approve' ? (
                                  <>
                                    <Form.Item name="creatorType" label="Phân loại đã đối chiếu"
                                      extra="Nếu hệ thống nhận sai, chọn lại KOL hoặc KOC trước khi duyệt."
                                      rules={[{ required: true, message: 'Chọn KOL hoặc KOC sau khi đối chiếu.' }]}>
                                      <Select options={[{ value: 'KOL', label: 'KOL' }, { value: 'KOC', label: 'KOC' }]} />
                                    </Form.Item>
                                    {!selected.staging && <Form.Item noStyle shouldUpdate={(before, after) => before.creatorType !== after.creatorType}>
                                      {({ getFieldValue }) => getFieldValue('creatorType') && getFieldValue('creatorType') !== selected.creatorType ? (
                                        <Form.Item name="classificationReason" label="Lý do sửa phân loại"
                                          rules={[{ required: true, whitespace: true, message: 'Ghi rõ lý do sửa KOL/KOC.' }, { max: 255 }]}>
                                          <Input.TextArea rows={2} maxLength={255} showCount placeholder="Bằng chứng từ kênh và nội dung đã đối chiếu" />
                                        </Form.Item>
                                      ) : null}
                                    </Form.Item>}
                                    <Form.Item
                                      name="niches"
                                      label="Ngành hàng đã đối chiếu"
                                      extra="Có thể chọn nhiều ngành (ví dụ: Lifestyle + Công nghệ)"
                                      rules={[
                                        {
                                          required: true,
                                          type: 'array',
                                          min: 1,
                                          message: 'Chọn ít nhất 1 ngành hàng sau khi kiểm tra.',
                                        },
                                        {
                                          validator: (_, values: string[]) => {
                                            const invalid = (values || []).filter((v) => !niches.includes(v));
                                            return invalid.length
                                              ? Promise.reject(new Error(`Ngành hàng không hợp lệ: ${invalid.join(', ')}`))
                                              : Promise.resolve();
                                          },
                                        },
                                      ]}
                                    >
                                      <Select
                                        mode="multiple"
                                        showSearch
                                        allowClear
                                        loading={nichesLoading}
                                        options={niches.map((name) => ({ value: name, label: name }))}
                                        placeholder={nichesLoading ? 'Đang tải ngành hàng…' : 'Chọn 1 hoặc nhiều ngành hàng…'}
                                        disabled={saving || nichesLoading || !niches.length}
                                        optionFilterProp="label"
                                        notFoundContent="Không có ngành hàng phù hợp"
                                        maxTagCount="responsive"
                                      />
                                    </Form.Item>
                                    {!nichesLoading && !nichesError && !niches.length && (
                                      <p className="quality-niche-fallback">
                                        Chưa có ngành hàng. Kiểm tra tại{' '}
                                        <Link to={DATA_MANAGER_ROUTES.TAXONOMY}>Quản lý lĩnh vực</Link>.
                                      </p>
                                    )}
                                    {nichesError && (
                                      <Alert
                                        type="warning"
                                        showIcon
                                        style={{ marginBottom: 12 }}
                                        title={nichesError}
                                        action={
                                          <Button
                                            size="small"
                                            loading={nichesLoading}
                                            onClick={() => setNichesRetry((value) => value + 1)}
                                          >
                                            Thử lại
                                          </Button>
                                        }
                                      />
                                    )}
                                  </>
                                ) : (
                                  <>
                                    {!selected.staging && <Form.Item
                                      name="reclassifiedType"
                                      label="Kết quả phân loại"
                                      rules={[{ required: true, message: 'Chọn kết quả kiểm định.' }]}
                                    >
                                      <Select
                                        options={[
                                          { value: 'REJECTED', label: 'Từ chối — không đủ điều kiện nhà sáng tạo' },
                                          { value: 'BRAND', label: 'Tài khoản thương mại / Nhãn hàng' },
                                        ]}
                                      />
                                    </Form.Item>}
                                    <Form.Item
                                      name="reason"
                                      label="Lý do từ chối"
                                      rules={[
                                        { required: true, whitespace: true, message: 'Ghi rõ lý do từ chối.' },
                                        { max: 255, message: 'Tối đa 255 ký tự.' },
                                      ]}
                                    >
                                      <Input.TextArea
                                        rows={3}
                                        maxLength={255}
                                        showCount
                                        placeholder="Ví dụ: Kênh bán hàng, nội dung chủ yếu quảng cáo sản phẩm…"
                                      />
                                    </Form.Item>
                                  </>
                                )}
                                {(!selected.staging || decision === 'reject') && <Form.Item
                                  name="checked"
                                  valuePropName="checked"
                                  rules={[
                                    {
                                      validator: (_, value) =>
                                        value
                                          ? Promise.resolve()
                                          : Promise.reject(new Error('Xác nhận đã đối chiếu hồ sơ.')),
                                    },
                                  ]}
                                >
                                  <Checkbox>Tôi đã đối chiếu kênh và nội dung hồ sơ này.</Checkbox>
                                </Form.Item>}
                              </Form>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="quality-start-section">
                        <Button
                          type="primary"
                          danger={decision === 'reject'}
                          size="large"
                          block
                          loading={saving}
                          disabled={!selected || loading}
                          onClick={submitDecision}
                        >
                          {saving
                            ? selected?.staging && decision === 'approve' ? 'Đang gửi yêu cầu…' : 'Đang lưu…'
                            : decision === 'reject'
                              ? 'Xác nhận từ chối'
                              : selected?.staging
                                ? 'Gửi yêu cầu thu thập'
                                : 'Xác nhận duyệt hồ sơ'}
                        </Button>
                        <p className={selected ? 'quality-ready-hint' : 'quality-start-hint'} aria-live="polite">
                          {!selected
                            ? 'Chọn một hồ sơ bên trái để bắt đầu.'
                            : decision === 'reject'
                              ? 'Hồ sơ sẽ rời danh sách chờ kiểm định.'
                              : selected.staging
                                ? 'Yêu cầu chỉ được gửi khi bạn bấm nút này. Sau khi có dữ liệu kiểm định, bạn mới phân loại và duyệt hồ sơ.'
                                : 'Lưu ngành hàng và duyệt hồ sơ vào hệ thống.'}
                        </p>
                      </div>
                    </aside>
                  </section>
                </div>
              ),
            },
            {
              key: 'batch-audit',
              label: <span style={{ fontWeight: 700, fontSize: 14 }}>Thanh lọc dữ liệu</span>,
              children: (
                <div className="quality-tab-content">
                  {activeTab === 'batch-audit' && <ShopReviewQueue refreshKey={refreshKey} />}
                </div>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
