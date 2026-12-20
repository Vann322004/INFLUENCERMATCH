import { Alert, Button, Collapse, Form, Select, Space, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collaborationService } from '../../services/api/collaborationService';
import { getErrorMessage } from '../../services/apiClient';
import type { Measurement, MetricName, PostMetricCollection } from '../../types/api/collaboration.types';
import { formatDate, formatNumber, metricLabels, metrics } from './ExecutionForms';
import {
  buildStableCollectKey,
  initialAutoOwnedMetrics,
  markEmptyMissingMetricsUnavailable,
  mergeCollectedMetrics,
  resolveEffectiveCollectionId,
  resolveMetricConflicts,
  summarizeCollectionPreview,
  type CollectionPreviewState,
  type MetricConflict,
  type OutcomeFormSnapshot,
} from './automatedOutcomePreparation';

const previewStateTag: Record<CollectionPreviewState, { color: string; label: string }> = {
  NONE: { color: 'default', label: 'Chưa thu thập' },
  PENDING: { color: 'processing', label: 'Đang thu thập' },
  FULL: { color: 'success', label: 'Đã lấy đủ chỉ số' },
  PARTIAL: { color: 'blue', label: 'Đã lấy một phần (Partial)' },
  BLOCKED: { color: 'warning', label: 'Bị chặn / Giới hạn truy cập' },
  TIMEOUT: { color: 'warning', label: 'Quá thời gian thu thập (Timeout)' },
  FAILED: { color: 'error', label: 'Không lấy được tự động' },
};

function readFormSnapshot(form: ReturnType<typeof Form.useFormInstance>): OutcomeFormSnapshot {
  const values: Partial<Record<MetricName, string | undefined>> = {};
  const unavailable: Partial<Record<MetricName, boolean | undefined>> = {};
  for (const metric of metrics) {
    const raw = form.getFieldValue(metric);
    values[metric] = raw == null ? undefined : String(raw);
    unavailable[metric] = Boolean(form.getFieldValue(['unavailable', metric]));
  }
  return {
    values,
    unavailable,
    collectionId: form.getFieldValue('collectionId'),
    hasPeriod: Boolean(form.getFieldValue('period')),
  };
}

export function OutcomeCollectionPicker({
  id,
  unitId,
  publicationId,
  revision,
  initialMeasurement,
  preloadedCollections,
  initialCollectionError,
  onSelectedObservationChange,
}: {
  id: string;
  unitId: string;
  publicationId: string;
  revision?: number;
  initialMeasurement?: Measurement;
  preloadedCollections?: PostMetricCollection[];
  initialCollectionError?: string;
  onSelectedObservationChange?: (row: PostMetricCollection | undefined) => void;
}) {
  const form = Form.useFormInstance();
  const [allRows, setAllRows] = useState<PostMetricCollection[]>(() =>
    (preloadedCollections ?? []).filter(row => row?.publicationId === publicationId),
  );
  const [selectedRowId, setSelectedRowId] = useState<string | undefined>(() => {
    if (initialMeasurement?.collectionId) return initialMeasurement.collectionId;
    const firstSucceeded = (preloadedCollections ?? []).find(
      row => row?.publicationId === publicationId && row.status === 'SUCCEEDED',
    );
    return firstSucceeded?.id;
  });
  const [crawling, setCrawling] = useState(false);
  const [checkingHistory, setCheckingHistory] = useState(false);
  const [error, setError] = useState(initialCollectionError ?? '');
  const [conflicts, setConflicts] = useState<MetricConflict[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const pending = useRef(false);
  const refreshAttemptRef = useRef(preloadedCollections?.length ? 1 : 0);
  const activeKeyRef = useRef<string | null>(null);
  const scopeRef = useRef(`${id}:${unitId}:${publicationId}`);
  const appliedInitialRef = useRef(false);
  const autoOwnedRef = useRef<Partial<Record<MetricName, string>>>(
    initialAutoOwnedMetrics(initialMeasurement),
  );

  useEffect(() => {
    scopeRef.current = `${id}:${unitId}:${publicationId}`;
  }, [id, unitId, publicationId]);

  const succeededRows = useMemo(
    () => allRows.filter(row => row.status === 'SUCCEEDED'),
    [allRows],
  );
  const latestRow = allRows[0];
  const activeObservation = useMemo(
    () => succeededRows.find(row => row.id === selectedRowId) ?? succeededRows[0],
    [succeededRows, selectedRowId],
  );

  const previewTarget = useMemo(() => {
    if (latestRow && latestRow.status !== 'SUCCEEDED') return latestRow;
    return activeObservation ?? latestRow;
  }, [activeObservation, latestRow]);

  const preview = useMemo(
    () => summarizeCollectionPreview(previewTarget, nowMs),
    [previewTarget, nowMs],
  );

  useEffect(() => {
    if (preview.cooldownRemainingSeconds <= 0 && preview.state !== 'PENDING') return undefined;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [preview.cooldownRemainingSeconds, preview.state]);

  const applyObservationToForm = useCallback(
    (row: PostMetricCollection) => {
      const current = readFormSnapshot(form);
      const merged = mergeCollectedMetrics(current, row, autoOwnedRef.current);
      autoOwnedRef.current = merged.autoOwnedMetrics;
      setSelectedRowId(row.id);
      onSelectedObservationChange?.(row);

      for (const metric of metrics) {
        form.setFieldValue(metric, merged.values[metric]);
        form.setFieldValue(['unavailable', metric], Boolean(merged.unavailable[metric]));
      }
      form.setFieldValue('collectionId', merged.collectionId);
      if (merged.filledMetrics.length > 0) {
        form.setFields(merged.filledMetrics.map(metric => ({ name: metric, errors: [] })));
      }
      if (merged.suggestedPeriod) {
        const start = dayjs(merged.suggestedPeriod[0]);
        const end = dayjs(merged.suggestedPeriod[1]);
        if (start.isValid() && end.isValid()) {
          form.setFieldValue('period', [start, end]);
        }
      }
      setConflicts(merged.conflicts);
    },
    [form, onSelectedObservationChange],
  );

  // Recovery & initial load reads history only — never triggers crawl on mount or rerender.
  useEffect(() => {
    const expectedScope = `${id}:${unitId}:${publicationId}`;
    if (preloadedCollections !== undefined) {
      const scoped = preloadedCollections.filter(row => row?.publicationId === publicationId);
      setAllRows(scoped);
      const topSucceeded = scoped.find(row => row.status === 'SUCCEEDED');
      if (topSucceeded && !appliedInitialRef.current) {
        appliedInitialRef.current = true;
        applyObservationToForm(topSucceeded);
      } else {
        onSelectedObservationChange?.(topSucceeded);
      }
      return undefined;
    }

    let active = true;
    collaborationService
      .postMetricHistory(id, unitId)
      .then(value => {
        if (!active || scopeRef.current !== expectedScope) return;
        const list = (Array.isArray(value) ? value : [value]).filter(
          row => row && row.publicationId === publicationId,
        );
        setAllRows(list);
        setNowMs(Date.now());
        const existingId = form.getFieldValue('collectionId') as string | undefined;
        const matched = existingId
          ? list.find(row => row.id === existingId && row.status === 'SUCCEEDED')
          : list.find(row => row.status === 'SUCCEEDED');
        if (matched && !appliedInitialRef.current) {
          appliedInitialRef.current = true;
          setSelectedRowId(matched.id);
          onSelectedObservationChange?.(matched);
          if (!initialMeasurement) {
            applyObservationToForm(matched);
          }
        }
      })
      .catch(reason => {
        if (active && scopeRef.current === expectedScope) {
          setError(getErrorMessage(reason, 'Không tải được lịch sử thu thập chỉ số.'));
        }
      });
    return () => {
      active = false;
    };
  }, [
    id,
    unitId,
    publicationId,
    preloadedCollections,
    form,
    initialMeasurement,
    applyObservationToForm,
    onSelectedObservationChange,
  ]);

  // Keep collectionId synchronized when user manually edits a crawled counter after auto-fill
  const watchedAll = Form.useWatch([], form);
  const liveProvenance = useMemo(() => {
    if (!selectedRowId) return 'MANUAL' as const;
    const row = succeededRows.find(item => item.id === selectedRowId);
    if (!row) return 'MANUAL' as const;
    const snap = readFormSnapshot(form);
    const effectiveId = resolveEffectiveCollectionId(snap.values, snap.unavailable, row);
    if (!effectiveId) return 'MANUAL_OVERRIDDEN' as const;
    const hasManualSupplement = metrics.some(metric => {
      if (snap.unavailable[metric]) return false;
      const val = snap.values[metric]?.trim();
      return Boolean(val) && row.metrics?.[metric] == null;
    });
    return hasManualSupplement ? ('MIXED' as const) : ('PUBLIC_POST_CRAWL' as const);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedAll, selectedRowId, succeededRows, form]);

  useEffect(() => {
    if (!selectedRowId) return;
    const row = succeededRows.find(item => item.id === selectedRowId);
    if (!row) return;
    const snap = readFormSnapshot(form);
    const effectiveId = resolveEffectiveCollectionId(snap.values, snap.unavailable, row);
    if (form.getFieldValue('collectionId') !== effectiveId) {
      form.setFieldValue('collectionId', effectiveId);
    }
  }, [watchedAll, selectedRowId, succeededRows, form]);

  async function refreshHistoryOnly() {
    if (checkingHistory) return;
    const expectedScope = scopeRef.current;
    setCheckingHistory(true);
    setError('');
    try {
      const value = await collaborationService.postMetricHistory(id, unitId);
      if (scopeRef.current !== expectedScope) return;
      const list = (Array.isArray(value) ? value : [value]).filter(
        row => row && row.publicationId === publicationId,
      );
      setAllRows(list);
      setNowMs(Date.now());
      const topSucceeded = list.find(row => row.status === 'SUCCEEDED');
      if (topSucceeded && topSucceeded.id !== selectedRowId) {
        applyObservationToForm(topSucceeded);
      }
    } catch (reason) {
      if (scopeRef.current === expectedScope) {
        setError(getErrorMessage(reason, 'Không kiểm tra được lịch sử thu thập.'));
      }
    } finally {
      if (scopeRef.current === expectedScope) setCheckingHistory(false);
    }
  }

  async function crawlNow() {
    if (pending.current || revision == null || preview.cooldownRemainingSeconds > 0) return;
    const expectedScope = scopeRef.current;
    pending.current = true;
    setCrawling(true);
    setError('');
    activeKeyRef.current ??= buildStableCollectKey(
      id,
      unitId,
      publicationId,
      revision,
      refreshAttemptRef.current,
    );
    try {
      const raw = await collaborationService.collectPostMetrics(
        id,
        unitId,
        revision,
        activeKeyRef.current,
      );
      // Advance attempt counter only after a confirmed server response so network retries reuse the same key
      activeKeyRef.current = null;
      refreshAttemptRef.current += 1;
      if (scopeRef.current !== expectedScope) return;

      const updated = (Array.isArray(raw) ? raw : [raw]).filter(
        row => row && row.publicationId === publicationId,
      );
      setAllRows(updated);
      setNowMs(Date.now());
      const latestObs = updated[0];
      if (latestObs?.status === 'SUCCEEDED') {
        applyObservationToForm(latestObs);
      } else if (latestObs?.status === 'FAILED') {
        setError(
          'Chưa lấy được toàn bộ chỉ số tự động từ bài đăng này. Các giá trị bạn đã nhập vẫn được giữ nguyên; bạn có thể nhập bổ sung thủ công bên dưới.',
        );
      }
    } catch (reason) {
      if (scopeRef.current === expectedScope) {
        setError(
          getErrorMessage(
            reason,
            'Không lấy được chỉ số tự động lúc này. Bạn có thể kiểm tra lại lịch sử hoặc nhập thủ công bên dưới.',
          ),
        );
      }
    } finally {
      pending.current = false;
      if (scopeRef.current === expectedScope) setCrawling(false);
    }
  }

  function handleConflictResolution(
    decision: 'REPLACE_WITH_COLLECTED' | 'KEEP_MANUAL',
    targetMetric?: MetricName,
  ) {
    if (!activeObservation) return;
    const current = readFormSnapshot(form);
    const resolved = resolveMetricConflicts(
      current,
      activeObservation,
      conflicts,
      autoOwnedRef.current,
      decision,
      targetMetric,
    );
    autoOwnedRef.current = resolved.autoOwnedMetrics;
    for (const metric of metrics) {
      form.setFieldValue(metric, resolved.values[metric]);
      form.setFieldValue(['unavailable', metric], Boolean(resolved.unavailable[metric]));
    }
    form.setFieldValue('collectionId', resolved.collectionId);
    setConflicts(resolved.remainingConflicts);
  }

  function handleMarkEmptyMissingUnavailable() {
    const missing = preview.missingMetrics.map(item => item.metric);
    const current = readFormSnapshot(form);
    const updated = markEmptyMissingMetricsUnavailable(current, missing);
    for (const metric of updated.marked) {
      form.setFieldValue(['unavailable', metric], true);
      form.setFields([{ name: metric, errors: [] }]);
    }
  }

  const tagMeta = previewStateTag[preview.state];
  const hasEmptyMissingField = preview.missingMetrics.some(({ metric }) => {
    const val = form.getFieldValue(metric);
    const unavail = Boolean(form.getFieldValue(['unavailable', metric]));
    return (val == null || String(val).trim() === '') && !unavail;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
      {error && <Alert type="warning" showIcon title={error} />}

      <div
        style={{
          padding: '12px 14px',
          borderRadius: 10,
          background: '#F8FAFC',
          border: '1px solid #E2E8F0',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Space size={8} wrap>
            <strong style={{ fontSize: 13.5, color: '#0F172A' }}>Chuẩn bị số liệu tự động</strong>
            <Tag color={tagMeta.color} style={{ margin: 0 }}>{tagMeta.label}</Tag>
            {preview.platform && <Tag style={{ margin: 0 }}>{preview.platform}</Tag>}
            {preview.cacheHit != null && (
              <Tag color="default" style={{ margin: 0 }}>
                {preview.cacheHit ? 'Cache (≤300s)' : 'Dữ liệu mới'}
              </Tag>
            )}
          </Space>

          <Space size={6} wrap>
            {preview.state === 'PENDING' && (
              <Button size="small" loading={checkingHistory} onClick={() => void refreshHistoryOnly()}>
                Kiểm tra kết quả
              </Button>
            )}
            {revision != null && (
              <Button
                size="small"
                loading={crawling}
                disabled={preview.state === 'PENDING' || preview.cooldownRemainingSeconds > 0}
                onClick={() => void crawlNow()}
              >
                {preview.cooldownRemainingSeconds > 0
                  ? `Làm mới sau ${preview.cooldownRemainingSeconds}s`
                  : succeededRows.length > 0
                    ? 'Làm mới số liệu'
                    : 'Lấy số liệu tự động'}
              </Button>
            )}
          </Space>
        </div>

        {(preview.collectedAt || preview.postedAt || preview.upstreamTrackedAt) && (
          <Typography.Text type="secondary" style={{ fontSize: 12.5 }}>
            {[
              preview.source ? `Nguồn: ${preview.source}` : 'Nguồn: Dữ liệu công khai',
              preview.collectedAt ? `Thu thập: ${formatDate(preview.collectedAt)}` : '',
              preview.postedAt ? `Đăng lúc: ${formatDate(preview.postedAt)}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </Typography.Text>
        )}

        {(preview.state === 'FULL' || preview.state === 'PARTIAL') && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5 }}>
            <div>
              <span style={{ color: '#475569' }}>Chỉ số lấy được: </span>
              {preview.availableMetrics.length > 0 ? (
                <strong>
                  {preview.availableMetrics
                    .map(item => `${metricLabels[item.metric]}: ${formatNumber(item.value)}`)
                    .join(' · ')}
                </strong>
              ) : (
                <span>Không có</span>
              )}
            </div>
            {preview.missingMetrics.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <span>
                  <span style={{ color: '#475569' }}>Trường thiếu (không tự gán 0): </span>
                  <strong style={{ color: '#B45309' }}>
                    {preview.missingMetrics.map(item => metricLabels[item.metric]).join(', ')}
                  </strong>
                </span>
                {hasEmptyMissingField && (
                  <Button size="small" type="link" style={{ padding: 0, height: 'auto' }} onClick={handleMarkEmptyMissingUnavailable}>
                    Đánh dấu &ldquo;Không cung cấp&rdquo; cho trường trống
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {['BLOCKED', 'TIMEOUT', 'FAILED'].includes(preview.state) && (
          <Typography.Text type="secondary" style={{ fontSize: 12.5 }}>
            {preview.state === 'TIMEOUT'
              ? 'Yêu cầu thu thập vượt quá thời gian chờ (120 giây). Bạn có thể làm mới hoặc nhập thủ công với nguồn tự khai báo.'
              : preview.state === 'BLOCKED'
                ? 'Bài đăng đang ở chế độ riêng tư, không tìm thấy hoặc nền tảng tạm giới hạn tốc độ. Bạn vẫn có thể nhập kết quả thủ công bên dưới.'
                : 'Hệ thống thu thập đang tạm gián đoạn. Vui lòng nhập kết quả thủ công hoặc thử làm mới sau.'}
          </Typography.Text>
        )}

        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginTop: 2 }}>
          <Form.Item name="collectionId" hidden>
            <input type="hidden" />
          </Form.Item>
          <div style={{ flex: '1 1 260px' }}>
            <div style={{ fontSize: 12.5, color: '#475569', marginBottom: 4 }}>Bản thu thập tham chiếu (Provenance)</div>
            <Select
              style={{ width: '100%' }}
              allowClear
              value={selectedRowId}
              placeholder="Nhập số liệu thủ công (không gắn bản thu thập)"
              options={succeededRows.map(row => ({
                value: row.id,
                label: `Dữ liệu công khai · ${formatDate(row.collectedAt)}`,
              }))}
              onChange={(value?: string) => {
                if (!value) {
                  setSelectedRowId(undefined);
                  setConflicts([]);
                  form.setFieldValue('collectionId', undefined);
                  onSelectedObservationChange?.(undefined);
                  return;
                }
                const row = succeededRows.find(item => item.id === value);
                if (row) applyObservationToForm(row);
              }}
            />
          </div>
          <div style={{ paddingBottom: 4 }}>
            {liveProvenance === 'PUBLIC_POST_CRAWL' && (
              <Tag color="green" style={{ margin: 0 }}>Nguồn lưu: Thu thập công khai</Tag>
            )}
            {liveProvenance === 'MIXED' && (
              <Tag color="cyan" style={{ margin: 0 }}>Nguồn lưu: Thu thập công khai + Nhập tay trường thiếu</Tag>
            )}
            {liveProvenance === 'MANUAL_OVERRIDDEN' && (
              <Tag color="gold" style={{ margin: 0 }}>Nguồn lưu: Tự khai báo (đã chỉnh khác số thu thập)</Tag>
            )}
            {liveProvenance === 'MANUAL' && (
              <Tag color="default" style={{ margin: 0 }}>Nguồn lưu: Tự khai báo thủ công</Tag>
            )}
          </div>
        </div>
      </div>

      {conflicts.length > 0 && (
        <Alert
          type="info"
          showIcon
          title="Phát hiện xung đột giữa số liệu bạn đã nhập tay và số liệu thu thập mới"
          description={
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
              {conflicts.map(conflict => (
                <div
                  key={conflict.metric}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
                >
                  <span>
                    <strong>{metricLabels[conflict.metric]}</strong>:{' '}
                    đang giữ số nhập tay{' '}
                    <strong>
                      {conflict.manualUnavailable
                        ? 'Không cung cấp'
                        : formatNumber(Number(conflict.manualValue))}
                    </strong>{' '}
                    ↔ số thu thập mới{' '}
                    <strong>{formatNumber(Number(conflict.collectedValue))}</strong>
                  </span>
                  <Space size={6}>
                    <Button
                      size="small"
                      type="primary"
                      ghost
                      onClick={() => handleConflictResolution('REPLACE_WITH_COLLECTED', conflict.metric)}
                    >
                      Dùng số thu thập
                    </Button>
                    <Button
                      size="small"
                      onClick={() => handleConflictResolution('KEEP_MANUAL', conflict.metric)}
                    >
                      Giữ số nhập tay
                    </Button>
                  </Space>
                </div>
              ))}
              {conflicts.length > 1 && (
                <Space size={8} style={{ marginTop: 2 }}>
                  <Button
                    size="small"
                    type="primary"
                    onClick={() => handleConflictResolution('REPLACE_WITH_COLLECTED')}
                  >
                    Thay thế tất cả bằng số thu thập
                  </Button>
                  <Button size="small" onClick={() => handleConflictResolution('KEEP_MANUAL')}>
                    Giữ tất cả số nhập tay
                  </Button>
                </Space>
              )}
            </div>
          }
        />
      )}
    </div>
  );
}

export function PostMetricsPanel({
  id,
  unitId,
  publicationId,
  revision,
  canCollect,
}: {
  id: string;
  unitId: string;
  publicationId: string;
  revision: number;
  canCollect: boolean;
}) {
  const [rows, setRows] = useState<PostMetricCollection[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const pending = useRef(false);
  const refreshAttemptRef = useRef(0);
  const requestKey = useRef<string | null>(null);
  const scopeRef = useRef(`${id}:${unitId}:${publicationId}`);

  useEffect(() => {
    scopeRef.current = `${id}:${unitId}:${publicationId}`;
  }, [id, unitId, publicationId]);

  useEffect(() => {
    const expectedScope = `${id}:${unitId}:${publicationId}`;
    let active = true;
    collaborationService
      .postMetricHistory(id, unitId)
      .then(value => {
        if (active && scopeRef.current === expectedScope) {
          setRows(value);
          setNowMs(Date.now());
        }
      })
      .catch(reason => {
        if (active && scopeRef.current === expectedScope) {
          setError(getErrorMessage(reason, 'Không tải được lịch sử chỉ số.'));
        }
      });
    return () => {
      active = false;
    };
  }, [id, unitId, publicationId]);

  const current = useMemo(
    () => rows.filter(row => row.publicationId === publicationId),
    [rows, publicationId],
  );
  const latest = current[0];
  const preview = useMemo(() => summarizeCollectionPreview(latest, nowMs), [latest, nowMs]);

  useEffect(() => {
    if (preview.cooldownRemainingSeconds <= 0 && preview.state !== 'PENDING') return undefined;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [preview.cooldownRemainingSeconds, preview.state]);

  async function collect() {
    if (pending.current || preview.cooldownRemainingSeconds > 0) return;
    const expectedScope = scopeRef.current;
    pending.current = true;
    setBusy(true);
    setError('');
    requestKey.current ??= buildStableCollectKey(
      id,
      unitId,
      publicationId,
      revision,
      refreshAttemptRef.current,
    );
    try {
      const updated = await collaborationService.collectPostMetrics(
        id,
        unitId,
        revision,
        requestKey.current,
      );
      requestKey.current = null;
      refreshAttemptRef.current += 1;
      if (scopeRef.current === expectedScope) {
        setRows(updated);
        setNowMs(Date.now());
      }
    } catch (reason) {
      if (scopeRef.current === expectedScope) {
        setError(getErrorMessage(reason, 'Không lấy được chỉ số. Bạn có thể kiểm tra lại lịch sử hoặc thử lại sau.'));
      }
    } finally {
      pending.current = false;
      if (scopeRef.current === expectedScope) setBusy(false);
    }
  }

  return (
    <Collapse
      ghost
      size="small"
      className="collab-post-metrics-collapse"
      items={[
        {
          key: 'metrics',
          label: 'Chỉ số bài đăng công khai',
          children: (
            <Space orientation="vertical" style={{ width: '100%' }}>
              <Typography.Text type="secondary">
                Số liệu tại thời điểm thu thập, chưa phải kết quả đã nghiệm thu.
              </Typography.Text>
              {canCollect && (
                <Button
                  loading={busy}
                  disabled={preview.state === 'PENDING' || preview.cooldownRemainingSeconds > 0}
                  onClick={() => void collect()}
                >
                  {preview.cooldownRemainingSeconds > 0
                    ? `Có thể làm mới sau ${preview.cooldownRemainingSeconds}s`
                    : current.length > 0
                      ? 'Làm mới chỉ số bài đăng'
                      : 'Lấy chỉ số bài đăng'}
                </Button>
              )}
              {error && <Alert type="error" showIcon title={error} />}
              {preview.state === 'PENDING' && (
                <Alert
                  type="info"
                  title="Đang thu thập chỉ số."
                  action={
                    <Button
                      onClick={() =>
                        void collaborationService
                          .postMetricHistory(id, unitId)
                          .then(val => {
                            setRows(val);
                            setNowMs(Date.now());
                          })
                          .catch(reason => setError(getErrorMessage(reason, 'Không tải được kết quả.')))
                      }
                    >
                      Xem kết quả
                    </Button>
                  }
                />
              )}
              {latest?.status === 'FAILED' && (
                <Alert
                  type="warning"
                  showIcon
                  title={
                    latest.errorCode === 'UNSUPPORTED_CRAWLER_RESPONSE'
                      ? 'Dữ liệu bài đăng chưa đúng định dạng hệ thống hỗ trợ.'
                      : latest.errorCode === 'NO_METRICS_AVAILABLE'
                        ? 'Bài đăng chưa có chỉ số công khai để thu thập.'
                        : preview.state === 'TIMEOUT'
                          ? 'Thu thập chỉ số quá thời gian chờ (120 giây).'
                          : preview.state === 'BLOCKED'
                            ? 'Bài đăng riêng tư hoặc nền tảng tạm giới hạn tốc độ.'
                            : 'Không thể lấy chỉ số bài đăng tự động lúc này.'
                  }
                  description={[
                    'Hệ thống thu thập số liệu công khai đang tạm gián đoạn. Bạn vẫn có thể nhập kết quả thủ công.',
                    latest.retryable === false
                      ? 'Vui lòng chưa thử lại ngay.'
                      : preview.cooldownRemainingSeconds > 0
                        ? `Có thể thử lại sau ${preview.cooldownRemainingSeconds} giây.`
                        : latest.retryable
                          ? 'Bạn có thể thử lại sau ít phút.'
                          : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                />
              )}
              {!current.length && !error && (
                <Typography.Text type="secondary">Chưa có lần thu thập.</Typography.Text>
              )}
              {current
                .filter(row => row.status === 'SUCCEEDED')
                .map(row => (
                  <div key={row.id} className="post-metric-observation">
                    <Typography.Text type="secondary">
                      Nhận dữ liệu {formatDate(row.collectedAt)} · Dữ liệu công khai
                    </Typography.Text>
                    {row.upstreamTrackedAt && (
                      <div>
                        <Typography.Text type="secondary">
                          Thời điểm nguồn AI: {formatDate(row.upstreamTrackedAt)}
                        </Typography.Text>
                      </div>
                    )}
                    {row.postedAt && (
                      <div>
                        <Typography.Text type="secondary">
                          Thời điểm bài đăng: {formatDate(row.postedAt)}
                        </Typography.Text>
                      </div>
                    )}
                    {row.collection?.cacheHit != null && (
                      <div>
                        <Typography.Text type="secondary">
                          {row.collection.cacheHit
                            ? 'Nguồn AI đang dùng dữ liệu cache'
                            : 'Nguồn AI lấy dữ liệu mới'}
                          {row.collection.source ? ` · ${row.collection.source}` : ''}
                          {row.collection.scope ? ` · ${row.collection.scope}` : ''}
                        </Typography.Text>
                      </div>
                    )}
                    {row.caption && (
                      <Typography.Paragraph ellipsis={{ rows: 2, expandable: true }}>
                        {row.caption}
                      </Typography.Paragraph>
                    )}
                    <div className="post-metric-grid">
                      {(['views', 'likes', 'comments', 'shares'] as const).map(metric => (
                        <div key={metric}>
                          <span>{metricLabels[metric]}</span>
                          <strong>
                            {row.metrics?.[metric] == null
                              ? 'Không có dữ liệu'
                              : formatNumber(row.metrics[metric])}
                          </strong>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
            </Space>
          ),
        },
      ]}
    />
  );
}
