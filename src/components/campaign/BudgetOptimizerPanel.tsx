import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Input, InputNumber, Segmented, Slider, Tag, Tooltip } from 'antd';
import {
  CheckOutlined,
  CloseOutlined,
  DollarOutlined,
  EditOutlined,
  FilePdfOutlined,
  PushpinFilled,
  PushpinOutlined,
  ReloadOutlined,
  SearchOutlined,
  SlidersOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import CreatorAvatar from '../../pages/creator/components/discovery/CreatorAvatar';
import ProposalReportModal from './ProposalReportModal';
import { creatorPortalService, type CreatorRateCardPackage } from '../../services/api/creatorPortalService';
import type { CampaignResponse } from '../../types/api/campaign.types';
import type { CreatorRecommendationItemDto } from '../../types/api/aiRecommendation.types';
import {
  estimateBenchmarkFeeByFollowers,
  optimizeCreatorsByBudget,
  resolveCandidatePrice,
  type OptimizationStrategy,
  type OptimizerCandidate,
} from '../../utils/budgetOptimizer';

const formatVnd = (value: number) => `${Math.round(value).toLocaleString('vi-VN')} ₫`;

const formatCompactFollowers = (value?: number | null) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000).toLocaleString('vi-VN')}K`;
  return `${Math.round(value)}`;
};

interface BudgetOptimizerPanelProps {
  campaign: CampaignResponse;
  candidates: CreatorRecommendationItemDto[];
  activeCreatorIds: string[];
  contactSelection: string[];
  disabled?: boolean;
  onApplySelection: (creatorIds: string[]) => void;
}

export default function BudgetOptimizerPanel({
  campaign,
  candidates,
  activeCreatorIds,
  contactSelection,
  disabled = false,
  onApplySelection,
}: BudgetOptimizerPanelProps) {
  const defaultBudget =
    (typeof campaign.totalBudget === 'number' && campaign.totalBudget > 0 ? campaign.totalBudget : null) ??
    (typeof campaign.budgetMax === 'number' && campaign.budgetMax > 0 ? campaign.budgetMax : null) ??
    20_000_000;

  const [open, setOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [editFeesOpen, setEditFeesOpen] = useState(false);
  const [feeSearch, setFeeSearch] = useState('');
  const [budgetVnd, setBudgetVnd] = useState<number>(defaultBudget);
  const [maxCreators, setMaxCreators] = useState<number | null>(
    campaign.creatorMode === 'SINGLE'
      ? 1
      : typeof campaign.targetCreatorCount === 'number' && campaign.targetCreatorCount > 0
        ? campaign.targetCreatorCount
        : null
  );
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [strategy, setStrategy] = useState<OptimizationStrategy>('MATCH');
  const [customPrices, setCustomPrices] = useState<Record<string, number | null>>({});
  const [rateCardsByCreator, setRateCardsByCreator] = useState<Record<string, CreatorRateCardPackage[]>>({});
  const [loadingRates, setLoadingRates] = useState(false);
  const fetchedIdsRef = useRef(new Set<string>());
  const autoSeededRef = useRef(false);

  useEffect(() => {
    setBudgetVnd(defaultBudget);
    setMaxCreators(
      campaign.creatorMode === 'SINGLE'
        ? 1
        : typeof campaign.targetCreatorCount === 'number' && campaign.targetCreatorCount > 0
          ? campaign.targetCreatorCount
          : null
    );
    setExcludedIds([]);
    setPinnedIds([]);
    setCustomPrices({});
    setEditFeesOpen(false);
    setFeeSearch('');
    autoSeededRef.current = false;
  }, [campaign.id, defaultBudget, campaign.creatorMode, campaign.targetCreatorCount]);

  const candidateIdsKey = useMemo(
    () => candidates.map(c => c.creatorId).sort().join(','),
    [candidates]
  );

  useEffect(() => {
    if (!open) return;
    const missingIds = candidates
      .map(c => c.creatorId)
      .filter(id => !fetchedIdsRef.current.has(id));
    if (missingIds.length === 0) return;

    const controller = new AbortController();
    setLoadingRates(true);

    void Promise.all(
      missingIds.map(async creatorId => {
        const packages = await creatorPortalService.fetchCreatorRateCards(creatorId, controller.signal);
        return [creatorId, packages] as const;
      })
    )
      .then(entries => {
        if (controller.signal.aborted) return;
        setRateCardsByCreator(prev => {
          const next = { ...prev };
          for (const [id, packages] of entries) {
            fetchedIdsRef.current.add(id);
            next[id] = packages;
          }
          return next;
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingRates(false);
      });

    return () => controller.abort();
  }, [candidateIdsKey, candidates, open]);

  const activeSet = useMemo(() => new Set(activeCreatorIds), [activeCreatorIds]);
  const excludedSet = useMemo(() => new Set(excludedIds), [excludedIds]);
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  const optimizerCandidates = useMemo<OptimizerCandidate[]>(() => {
    return candidates
      .filter(item => typeof item.finalScore === 'number' && Number.isFinite(item.finalScore))
      .map(item => {
        const resolved = resolveCandidatePrice(item, rateCardsByCreator[item.creatorId], customPrices);
        return {
          item,
          score: item.finalScore!,
          costVnd: resolved.costVnd,
          priceSource: resolved.priceSource,
          packageName: resolved.packageName,
          selectableForOutreach: activeSet.has(item.creatorId),
        };
      });
  }, [candidates, rateCardsByCreator, customPrices, activeSet]);

  const optimization = useMemo(
    () =>
      optimizeCreatorsByBudget(optimizerCandidates, budgetVnd, {
        maxCreators: campaign.creatorMode === 'SINGLE' ? 1 : maxCreators,
        excludedIds: excludedSet,
        pinnedIds: pinnedSet,
        strategy,
        onlySelectable: activeCreatorIds.length > 0,
      }),
    [optimizerCandidates, budgetVnd, campaign.creatorMode, maxCreators, excludedSet, pinnedSet, strategy, activeCreatorIds.length]
  );

  // Khi mở Bộ tối ưu lần đầu mà chưa có kênh nào công bố bảng giá, tự động áp dụng mức tạm tính theo quy mô
  // để Brand thấy ngay đội hình gợi ý và cơ cấu ngân sách thay vì nhìn màn hình 0 ₫.
  useEffect(() => {
    if (!open || loadingRates || autoSeededRef.current) return;
    if (optimization.selected.length === 0 && optimization.unpriced.length > 0) {
      autoSeededRef.current = true;
      setCustomPrices(prev => {
        const next = { ...prev };
        for (const cand of optimization.unpriced) {
          if (!next[cand.item.creatorId]) {
            next[cand.item.creatorId] = estimateBenchmarkFeeByFollowers(cand.item.followers);
          }
        }
        return next;
      });
    }
  }, [open, loadingRates, optimization.selected.length, optimization.unpriced]);

  const selectedIds = useMemo(
    () => optimization.selected.map(c => c.item.creatorId),
    [optimization.selected]
  );

  const avgMatchScore = optimization.selected.length > 0
    ? optimization.totalScore / optimization.selected.length
    : 0;

  const budgetPresets = useMemo(() => {
    const roundMillion = (n: number) => Math.max(1_000_000, Math.round(n / 1_000_000) * 1_000_000);
    return [...new Set([
      roundMillion(defaultBudget * 0.7),
      roundMillion(defaultBudget),
      roundMillion(defaultBudget * 1.4),
    ])].sort((a, b) => a - b);
  }, [defaultBudget]);

  const allocationColors = ['#6D28D9', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#6366F1'];

  const alreadyApplied =
    selectedIds.length > 0 &&
    selectedIds.length === contactSelection.length &&
    selectedIds.every(id => contactSelection.includes(id));

  const sliderMax = Math.max(50_000_000, Math.ceil((defaultBudget * 1.5) / 5_000_000) * 5_000_000);
  const usedPct = budgetVnd > 0 ? Math.min(100, Math.round((optimization.allocatedVnd / budgetVnd) * 100)) : 0;
  const hasEstimatedFees = Object.values(customPrices).some(v => typeof v === 'number' && v > 0);
  const editableCandidates = useMemo(() => {
    const q = feeSearch.trim().toLowerCase();
    return optimizerCandidates.filter(c => {
      if (c.priceSource === 'RATE_CARD') return false;
      if (!q) return true;
      const name = `${c.item.displayName ?? ''} ${c.item.userName ?? ''}`.toLowerCase();
      return name.includes(q);
    });
  }, [optimizerCandidates, feeSearch]);

  return (
    <section
      className={`rec-budget-optimizer rec-workspace-card${open ? ' is-open' : ''}`}
      aria-label="Tối ưu tổ hợp Creator theo ngân sách"
    >
      <div className="rec-budget-header">
        <div className="rec-budget-heading">
          {open && <span className="rec-budget-icon" aria-hidden="true"><DollarOutlined /></span>}
          <div>
            <span style={{ color: '#6D28D9' }}>TỐI ƯU ĐỘI NGŨ</span>
            <strong>Theo ngân sách chiến dịch</strong>
          </div>
        </div>
        <div className="rec-budget-header-actions">
          <span className="rec-opt-count-pill">
            {optimization.selected.length} kênh
          </span>
          {open && (
            <Button size="small" onClick={() => setOpen(false)}>
              Thu gọn
            </Button>
          )}
        </div>
      </div>

      {!open && (
        <div className="rec-opt-collapsed-bar">
          <div className="rec-opt-collapsed-stats">
            <span className="rec-opt-collapsed-budget">
              Ngân sách mục tiêu: <strong>{formatVnd(budgetVnd)}</strong>
            </span>
            <div className="rec-opt-collapsed-progress">
              <div className="rec-opt-collapsed-track">
                <div style={{ width: `${usedPct}%` }} />
              </div>
              <span>{usedPct}%</span>
            </div>
            <span className="rec-opt-collapsed-meta">Còn lại: {formatVnd(optimization.remainingVnd)}</span>
            <span className="rec-opt-collapsed-cost">Chi phí dự kiến: {formatVnd(optimization.allocatedVnd)}</span>
            {loadingRates && <span className="rec-budget-loading">Đang tải báo giá...</span>}
          </div>

          <div className="rec-opt-collapsed-actions">
            {selectedIds.length > 0 && (
              <Button
                icon={alreadyApplied ? <CheckOutlined /> : <ThunderboltOutlined />}
                disabled={disabled}
                onClick={() => onApplySelection(selectedIds)}
                style={{ height: 34, borderRadius: 8, fontWeight: 600 }}
              >
                {alreadyApplied ? `Đã chọn ${selectedIds.length} kênh` : `Áp dụng (${selectedIds.length} kênh)`}
              </Button>
            )}
            <Button
              type="primary"
              icon={<SlidersOutlined />}
              onClick={() => setOpen(true)}
              style={{ height: 34, borderRadius: 8, fontWeight: 600 }}
            >
              Mở bộ tối ưu
            </Button>
          </div>
        </div>
      )}

      {open && (
        <div className="rec-opt-body">
          {/* Khu điều khiển 2 tầng gọn gàng */}
          <div className="rec-opt-controls-card">
            <div className="rec-opt-controls-grid">
              <div className="rec-opt-control-budget">
                <div className="rec-opt-control-head">
                  <label>Ngân sách mục tiêu (VNĐ)</label>
                  <div className="rec-opt-presets">
                    {budgetPresets.map(preset => (
                      <button
                        key={preset}
                        type="button"
                        className={`rec-opt-preset-chip${budgetVnd === preset ? ' is-active' : ''}`}
                        onClick={() => setBudgetVnd(preset)}
                      >
                        {Math.round(preset / 1_000_000)}tr
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rec-opt-budget-inputs">
                  <InputNumber<number>
                    min={500_000}
                    max={1_000_000_000}
                    step={500_000}
                    value={budgetVnd}
                    onChange={val => setBudgetVnd(typeof val === 'number' && val > 0 ? val : 0)}
                    formatter={v => `${v ?? 0}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                    parser={v => Number((v ?? '').replace(/\./g, '')) || 0}
                    addonAfter="₫"
                    style={{ width: 168, flexShrink: 0 }}
                  />
                  <Slider
                    min={1_000_000}
                    max={sliderMax}
                    step={500_000}
                    value={Math.min(budgetVnd, sliderMax)}
                    onChange={val => setBudgetVnd(val)}
                    style={{ flex: 1, minWidth: 120 }}
                  />
                </div>
              </div>

              <div className="rec-opt-control-max">
                <label>Số kênh tối đa</label>
                <InputNumber<number>
                  min={1}
                  max={20}
                  disabled={campaign.creatorMode === 'SINGLE'}
                  placeholder="Tùy ý"
                  value={campaign.creatorMode === 'SINGLE' ? 1 : maxCreators}
                  onChange={val => setMaxCreators(typeof val === 'number' && val > 0 ? val : null)}
                  style={{ width: '100%' }}
                />
              </div>

              <div className="rec-opt-control-strategy">
                <label>Ưu tiên lựa chọn</label>
                <Segmented
                  value={strategy}
                  onChange={val => setStrategy(val as OptimizationStrategy)}
                  options={[
                    { label: 'Phù hợp nhất', value: 'MATCH' },
                    { label: 'Tin cậy cao', value: 'CONFIDENCE' },
                    { label: 'Tiết kiệm', value: 'VALUE' },
                  ]}
                />
              </div>
            </div>

            <div className="rec-opt-actions-bar">
              <div className="rec-opt-strategy-note">
                <span>{optimization.strategyReason}</span>
                {hasEstimatedFees && (
                  <Tag color="purple" style={{ margin: 0, fontSize: 11 }}>
                    Đang dùng phí tạm tính theo quy mô
                  </Tag>
                )}
              </div>
              <div className="rec-opt-actions-btns">
                {(excludedIds.length > 0 || pinnedIds.length > 0) && (
                  <Button size="small" icon={<ReloadOutlined />} onClick={() => { setExcludedIds([]); setPinnedIds([]); }}>
                    Khôi phục ({excludedIds.length + pinnedIds.length})
                  </Button>
                )}
                <Button
                  icon={<FilePdfOutlined />}
                  disabled={optimization.selected.length === 0}
                  onClick={() => setReportOpen(true)}
                >
                  Xuất đề xuất (PDF)
                </Button>
                <Button
                  type="primary"
                  className="rec-opt-apply-btn"
                  icon={alreadyApplied ? <CheckOutlined /> : <ThunderboltOutlined />}
                  disabled={disabled || selectedIds.length === 0}
                  onClick={() => onApplySelection(selectedIds)}
                >
                  {alreadyApplied ? `Đã chọn ${selectedIds.length} kênh` : `Áp dụng tổ hợp (${selectedIds.length} kênh)`}
                </Button>
              </div>
            </div>
          </div>

          {optimization.infeasibleReason && (
            <Alert type="warning" showIcon title="Không thể lập tổ hợp khả thi" description={optimization.infeasibleReason} />
          )}

          {/* 3 ô KPI + Thanh phân bổ ngân sách */}
          <div className="rec-budget-kpi-grid">
            <div className="rec-budget-kpi">
              <span className="rec-opt-kpi-label">CHI PHÍ DỰ KIẾN</span>
              <div className="rec-opt-kpi-val is-purple">{formatVnd(optimization.allocatedVnd)}</div>
            </div>
            <div className="rec-budget-kpi is-saving">
              <span className="rec-opt-kpi-label">NGÂN SÁCH CÒN DƯ</span>
              <div className="rec-opt-kpi-val is-green">{formatVnd(optimization.remainingVnd)}</div>
            </div>
            <div className="rec-budget-kpi">
              <span className="rec-opt-kpi-label">ĐỘI HÌNH · ĐỘ PHÙ HỢP TB</span>
              <div className="rec-opt-kpi-val">
                {optimization.selected.length} kênh · {avgMatchScore.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100
              </div>
            </div>
          </div>

          {optimization.selected.length > 0 && budgetVnd > 0 && (
            <div className="rec-opt-allocation-card">
              <div className="rec-opt-allocation-head">
                <strong>Cơ cấu phân bổ ngân sách ({optimization.platformCount} nền tảng)</strong>
                <span>{usedPct}% ngân sách</span>
              </div>
              <div className="rec-opt-allocation-bar">
                {optimization.selected.map((cand, idx) => {
                  const pct = Math.max(2, ((cand.costVnd ?? 0) / budgetVnd) * 100);
                  return (
                    <Tooltip
                      key={cand.item.creatorId}
                      title={`${cand.item.displayName || cand.item.userName}: ${formatVnd(cand.costVnd ?? 0)}`}
                    >
                      <div
                        style={{
                          width: `${pct}%`,
                          background: allocationColors[idx % allocationColors.length],
                          height: '100%',
                        }}
                      />
                    </Tooltip>
                  );
                })}
              </div>
              <div className="rec-opt-allocation-legend">
                {optimization.selected.map((cand, idx) => (
                  <span key={cand.item.creatorId}>
                    <i style={{ background: allocationColors[idx % allocationColors.length] }} />
                    <b>{cand.item.displayName || cand.item.userName}</b> · {formatVnd(cand.costVnd ?? 0)}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Danh sách đội hình đề xuất */}
          {optimization.selected.length > 0 ? (
            <div className="rec-opt-team-list">
              {optimization.selected.map((cand, idx) => (
                <div key={cand.item.creatorId} className="rec-opt-team-item">
                  <div className="rec-opt-team-left">
                    <span
                      className="rec-opt-team-dot"
                      style={{ background: allocationColors[idx % allocationColors.length] }}
                    />
                    <CreatorAvatar size={36} src={cand.item.avatarUrl} name={cand.item.displayName || cand.item.userName} />
                    <div className="rec-opt-team-identity">
                      <strong>{cand.item.displayName || cand.item.userName}</strong>
                      <span>
                        @{cand.item.userName.replace(/^@+/, '')} · {cand.item.platform}
                        {cand.item.followers ? ` · ${formatCompactFollowers(cand.item.followers)} theo dõi` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="rec-opt-team-right">
                    <Tag color="geekblue" style={{ margin: 0 }}>
                      Phù hợp: {cand.score.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100
                    </Tag>
                    <Tooltip title={cand.packageName ? `Gói: ${cand.packageName}` : 'Phí tạm tính theo quy mô kênh (có thể sửa bên dưới)'}>
                      <Tag color={cand.priceSource === 'RATE_CARD' ? 'green' : 'gold'} style={{ margin: 0 }}>
                        {cand.priceSource === 'RATE_CARD' ? 'Bảng giá' : 'Tạm tính'}: {formatVnd(cand.costVnd ?? 0)}
                      </Tag>
                    </Tooltip>
                    <Tooltip title={pinnedSet.has(cand.item.creatorId) ? 'Bỏ ghim ứng viên này' : 'Ghim bắt buộc vào tổ hợp'}>
                      <Button
                        size="small"
                        type={pinnedSet.has(cand.item.creatorId) ? 'primary' : 'text'}
                        icon={pinnedSet.has(cand.item.creatorId) ? <PushpinFilled /> : <PushpinOutlined />}
                        onClick={() => setPinnedIds(prev => prev.includes(cand.item.creatorId) ? prev.filter(id => id !== cand.item.creatorId) : [...prev, cand.item.creatorId])}
                      >
                        {pinnedSet.has(cand.item.creatorId) ? 'Đã ghim' : 'Ghim'}
                      </Button>
                    </Tooltip>
                    <Button
                      size="small"
                      type="text"
                      icon={<CloseOutlined />}
                      onClick={() => {
                        setPinnedIds(prev => prev.filter(id => id !== cand.item.creatorId));
                        setExcludedIds(prev => [...prev, cand.item.creatorId]);
                      }}
                      aria-label={`Bỏ ${cand.item.displayName} khỏi tổ hợp`}
                    >
                      Bỏ qua
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rec-opt-empty-banner">
              <span>
                {optimization.unpriced.length > 0
                  ? `${optimization.unpriced.length} kênh chưa công bố bảng giá. Bấm nút bên cạnh để tạm tính nhanh theo quy mô kênh.`
                  : 'Chưa tìm thấy tổ hợp phù hợp với ngân sách hiện tại. Hãy tăng ngân sách hoặc khôi phục kênh đã bỏ qua.'}
              </span>
              {optimization.unpriced.length > 0 && (
                <Button
                  size="small"
                  type="primary"
                  icon={<ThunderboltOutlined />}
                  onClick={() => {
                    setCustomPrices(prev => {
                      const next = { ...prev };
                      for (const cand of optimization.unpriced) {
                        if (!next[cand.item.creatorId]) {
                          next[cand.item.creatorId] = estimateBenchmarkFeeByFollowers(cand.item.followers);
                        }
                      }
                      return next;
                    });
                  }}
                >
                  Tạm tính theo quy mô ({optimization.unpriced.length})
                </Button>
              )}
            </div>
          )}

          {/* Thanh điều chỉnh phí thu gọn — không chiếm màn hình mặc định */}
          {optimizerCandidates.some(c => c.priceSource !== 'RATE_CARD') && (
            <div className="rec-opt-fee-editor-wrap">
              <div className="rec-opt-fee-editor-bar">
                <Button
                  size="small"
                  type="text"
                  icon={<EditOutlined />}
                  onClick={() => setEditFeesOpen(prev => !prev)}
                  style={{ fontWeight: 600, color: '#334155', padding: '0 4px' }}
                >
                  {editFeesOpen ? 'Ẩn bảng chỉnh phí từng kênh' : `Chỉnh phí dự toán từng kênh (${optimizerCandidates.filter(c => c.priceSource !== 'RATE_CARD').length} kênh)`}
                </Button>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  {hasEstimatedFees ? (
                    <Button
                      size="small"
                      type="link"
                      onClick={() => setCustomPrices({})}
                      style={{ padding: 0, height: 'auto', fontSize: 12, color: '#64748B' }}
                    >
                      Xóa tạm tính
                    </Button>
                  ) : (
                    <Button
                      size="small"
                      type="link"
                      onClick={() => {
                        setCustomPrices(prev => {
                          const next = { ...prev };
                          for (const cand of optimizerCandidates) {
                            if (cand.priceSource !== 'RATE_CARD' && !next[cand.item.creatorId]) {
                              next[cand.item.creatorId] = estimateBenchmarkFeeByFollowers(cand.item.followers);
                            }
                          }
                          return next;
                        });
                      }}
                      style={{ padding: 0, height: 'auto', fontSize: 12, color: '#6D28D9', fontWeight: 600 }}
                    >
                      Điền tạm tính theo quy mô
                    </Button>
                  )}
                </div>
              </div>

              {editFeesOpen && (
                <div className="rec-opt-fee-editor-body">
                  <Input
                    size="small"
                    allowClear
                    prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
                    placeholder="Tìm nhanh tên kênh để sửa phí..."
                    value={feeSearch}
                    onChange={e => setFeeSearch(e.target.value)}
                    style={{ maxWidth: 280, marginBottom: 10 }}
                  />
                  <div className="rec-opt-fee-grid">
                    {editableCandidates.map(cand => (
                      <div key={cand.item.creatorId} className="rec-opt-fee-item">
                        <div className="rec-opt-fee-item-info">
                          <CreatorAvatar size={26} src={cand.item.avatarUrl} name={cand.item.displayName || cand.item.userName} />
                          <div style={{ minWidth: 0 }}>
                            <strong title={cand.item.displayName || cand.item.userName}>
                              {cand.item.displayName || cand.item.userName}
                            </strong>
                            <span>
                              {cand.item.platform}
                              {cand.item.followers ? ` · ${formatCompactFollowers(cand.item.followers)}` : ''}
                            </span>
                          </div>
                        </div>
                        <InputNumber<number>
                          size="small"
                          min={0}
                          step={500_000}
                          placeholder="Dự toán ₫"
                          formatter={v => (v ? `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '')}
                          parser={v => Number((v ?? '').replace(/\./g, '')) || 0}
                          value={customPrices[cand.item.creatorId] ?? null}
                          onChange={val =>
                            setCustomPrices(prev => ({
                              ...prev,
                              [cand.item.creatorId]: typeof val === 'number' && val > 0 ? val : null,
                            }))
                          }
                          style={{ width: 126, flexShrink: 0 }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <p className="rec-opt-disclaimer">
            Điểm trung bình phản ánh mức độ phù hợp từ mô hình chấm điểm; phí tạm tính được ước lượng theo quy mô người theo dõi và có thể chỉnh lại trước khi gửi lời mời.
          </p>
        </div>
      )}

      <ProposalReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        campaign={campaign}
        budgetVnd={budgetVnd}
        optimization={optimization}
        allCandidates={optimizerCandidates}
        pinnedIds={pinnedSet}
      />
    </section>
  );
}
