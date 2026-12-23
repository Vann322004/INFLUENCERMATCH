import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Input, InputNumber, Modal, Slider, Tooltip } from 'antd';
import {
  CheckOutlined,
  CloseOutlined,
  DollarOutlined,
  EditOutlined,
  FilePdfOutlined,
  MinusOutlined,
  PlusOutlined,
  PushpinFilled,
  PushpinOutlined,
  ReloadOutlined,
  SearchOutlined,
  SlidersOutlined,
  SwapOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import CreatorAvatar from '../../pages/creator/components/discovery/CreatorAvatar';
import ProposalReportModal from './ProposalReportModal';
import { creatorPortalService, type CreatorRateCardPackage } from '../../services/api/creatorPortalService';
import type { CampaignResponse } from '../../types/api/campaign.types';
import type { CreatorRecommendationItemDto } from '../../types/api/aiRecommendation.types';
import {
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

const formatErPct = (value?: number | null) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '';
  const pct = value <= 1 ? value * 100 : value;
  return `${pct.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;
};

const getStrategyCards = (isEn: boolean): Array<{ value: OptimizationStrategy; title: string; subtitle: string }> => [
  { value: 'MATCH', title: isEn ? 'Best match' : 'Phù hợp nhất', subtitle: isEn ? 'Campaign fit' : 'Khớp chiến dịch' },
  { value: 'CONFIDENCE', title: isEn ? 'High confidence' : 'Tin cậy cao', subtitle: isEn ? 'Lower risk' : 'Ít rủi ro' },
  { value: 'VALUE', title: isEn ? 'Cost effective' : 'Tiết kiệm', subtitle: isEn ? 'Optimize fee' : 'Tối ưu phí' },
];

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

  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en');
  const [open, setOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [altSearch, setAltSearch] = useState('');
  const [editingCreatorId, setEditingCreatorId] = useState<string | null>(null);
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
  const [acceptedGeneralIds, setAcceptedGeneralIds] = useState<Record<string, boolean>>({});
  const [customPrices, setCustomPrices] = useState<Record<string, number | null>>({});
  const [rateCardsByCreator, setRateCardsByCreator] = useState<Record<string, CreatorRateCardPackage[]>>({});
  const [loadingRates, setLoadingRates] = useState(false);
  const fetchedIdsRef = useRef(new Set<string>());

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
    setAcceptedGeneralIds({});
    setCustomPrices({});
    setEditingCreatorId(null);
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
        const resolved = resolveCandidatePrice(item, rateCardsByCreator[item.creatorId], customPrices, {
          acceptGeneralReference: Boolean(acceptedGeneralIds[item.creatorId]),
        });
        return {
          item,
          score: item.finalScore!,
          costVnd: resolved.costVnd,
          priceSource: resolved.priceSource,
          packageName: resolved.packageName,
          feeBasis: resolved.feeBasis,
          minFeeVnd: resolved.minFeeVnd,
          maxFeeVnd: resolved.maxFeeVnd,
          deliverableSummary: resolved.deliverableSummary,
          assumedSingleDeliverable: resolved.assumedSingleDeliverable,
          benchmarkLevel: resolved.benchmarkLevel,
          pricingConfidence: resolved.pricingConfidence,
          informationalReferenceVnd: resolved.informationalReferenceVnd,
          selectableForOutreach: activeSet.has(item.creatorId),
        };
      });
  }, [candidates, rateCardsByCreator, customPrices, acceptedGeneralIds, activeSet]);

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

  const selectedIds = useMemo(
    () => optimization.selected.map(c => c.item.creatorId),
    [optimization.selected]
  );

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const alternativeCandidates = useMemo(
    () =>
      optimizerCandidates.filter(
        c =>
          !selectedIdSet.has(c.item.creatorId) &&
          (activeCreatorIds.length === 0 || c.selectableForOutreach)
      ),
    [optimizerCandidates, selectedIdSet, activeCreatorIds.length]
  );

  const filteredAlternatives = useMemo(() => {
    const q = altSearch.trim().toLowerCase();
    if (!q) return alternativeCandidates;
    return alternativeCandidates.filter(c => {
      const text = `${c.item.displayName ?? ''} ${c.item.userName ?? ''}`.toLowerCase();
      return text.includes(q);
    });
  }, [alternativeCandidates, altSearch]);

  const handleSelectAlternative = (cand: OptimizerCandidate) => {
    const id = cand.item.creatorId;
    if (cand.costVnd == null || cand.costVnd <= 0) {
      setEditingCreatorId(id);
    }
    setExcludedIds(prev => prev.filter(x => x !== id));
    if (campaign.creatorMode === 'SINGLE') {
      setPinnedIds([id]);
    } else {
      setPinnedIds(prev => {
        const next = prev.includes(id) ? prev : [...prev, id];
        if (effectiveMaxCreators != null && next.length > effectiveMaxCreators) {
          setMaxCreators(Math.min(20, next.length));
        }
        return next;
      });
    }
    setPickerOpen(false);
  };

  const budgetPresets = useMemo(() => {
    const roundMillion = (n: number) => Math.max(1_000_000, Math.round(n / 1_000_000) * 1_000_000);
    return [...new Set([
      roundMillion(defaultBudget * 0.7),
      roundMillion(defaultBudget),
      roundMillion(defaultBudget * 1.4),
    ])].sort((a, b) => a - b);
  }, [defaultBudget]);

  const alreadyApplied =
    selectedIds.length > 0 &&
    selectedIds.length === contactSelection.length &&
    selectedIds.every(id => contactSelection.includes(id));

  const sliderMax = Math.max(30_000_000, Math.ceil((defaultBudget * 1.5) / 5_000_000) * 5_000_000);
  const usedPct = budgetVnd > 0 ? Math.min(100, Math.round((optimization.allocatedVnd / budgetVnd) * 100)) : 0;
  const hasEstimatedFees = Object.values(customPrices).some(v => typeof v === 'number' && v > 0);
  const effectiveMaxCreators = campaign.creatorMode === 'SINGLE' ? 1 : maxCreators;

  return (
    <section
      className={`rec-budget-optimizer rec-workspace-card${open ? ' is-open' : ''}`}
      aria-label={isEn ? 'Optimize creator list by budget' : 'Tối ưu danh sách nhà sáng tạo theo ngân sách'}
    >
      {open ? (
        <div className="rec-budget-header">
          <div className="rec-budget-heading">
            <span className="rec-budget-icon" aria-hidden="true"><DollarOutlined /></span>
            <div>
              <span style={{ color: '#6D28D9' }}>{isEn ? 'BUDGET PLANNER' : 'DỰ TOÁN NGÂN SÁCH'}</span>
              <strong>{isEn ? 'Budget-based channel recommendations' : 'Gợi ý kênh theo ngân sách'}</strong>
            </div>
          </div>
          <div className="rec-budget-header-actions">
            <span className="rec-opt-count-pill">
              {optimization.selected.length} {isEn ? 'channels' : 'kênh'}
            </span>
            <Button size="small" onClick={() => setOpen(false)}>
              {isEn ? 'Collapse' : 'Thu gọn'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="rec-opt-collapsed-bar">
          <div className="rec-opt-collapsed-stats">
            <span className="rec-opt-inline-title">{isEn ? 'BUDGET PLANNER' : 'DỰ TOÁN NGÂN SÁCH'}</span>
            <span className="rec-opt-collapsed-budget">
              {isEn ? 'Budget:' : 'Ngân sách:'} <strong>{formatVnd(budgetVnd)}</strong>
            </span>
            <div className="rec-opt-collapsed-progress">
              <div className="rec-opt-collapsed-track">
                <div style={{ width: `${usedPct}%` }} />
              </div>
              <span>{usedPct}%</span>
            </div>
            <span className="rec-opt-collapsed-meta">{isEn ? 'Remaining:' : 'Còn lại:'} {formatVnd(optimization.remainingVnd)}</span>
            <span className="rec-opt-collapsed-cost">{isEn ? 'Estimated:' : 'Dự kiến:'} {formatVnd(optimization.allocatedVnd)}</span>
            {loadingRates && <span className="rec-budget-loading">{isEn ? 'Loading quotes...' : 'Đang tải báo giá...'}</span>}
          </div>

          <div className="rec-opt-collapsed-actions">
            <span className="rec-opt-count-pill">
              {optimization.selected.length} {isEn ? 'channels' : 'kênh'}
            </span>
            {selectedIds.length > 0 && (
              <Button
                icon={alreadyApplied ? <CheckOutlined /> : <ThunderboltOutlined />}
                disabled={disabled}
                onClick={() => onApplySelection(selectedIds)}
                style={{ height: 32, borderRadius: 8, fontWeight: 600 }}
              >
                {alreadyApplied
                  ? (isEn ? `Selected ${selectedIds.length}` : `Đã chọn ${selectedIds.length} kênh`)
                  : (isEn ? `Select ${selectedIds.length}` : `Chọn ${selectedIds.length} kênh`)}
              </Button>
            )}
            <Button
              type="primary"
              icon={<SlidersOutlined />}
              onClick={() => setOpen(true)}
              style={{ height: 32, borderRadius: 8, fontWeight: 600 }}
            >
              {isEn ? 'Open planner' : 'Mở bảng dự toán'}
            </Button>
          </div>
        </div>
      )}

      {open && (
        <div className="rec-opt-split-body">
          {/* Cột trái: Thiết lập ngân sách, mục tiêu ưu tiên & số kênh tối đa */}
          <div className="rec-opt-left-pane">
            <div className="rec-opt-section">
              <div className="rec-opt-control-head">
                <label>{isEn ? '1. Budget' : '1. Ngân sách'}</label>
                <div className="rec-opt-presets">
                  {budgetPresets.map(preset => (
                    <button
                      key={preset}
                      type="button"
                      className={`rec-opt-preset-chip${budgetVnd === preset ? ' is-active' : ''}`}
                      onClick={() => setBudgetVnd(preset)}
                    >
                      {Math.round(preset / 1_000_000)}{isEn ? 'M' : 'tr'}
                    </button>
                  ))}
                </div>
              </div>

              <InputNumber<number>
                className="rec-opt-budget-input"
                min={500_000}
                max={1_000_000_000}
                step={500_000}
                value={budgetVnd}
                onChange={val => setBudgetVnd(typeof val === 'number' && val > 0 ? val : 0)}
                formatter={v => `${v ?? 0}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                parser={v => Number((v ?? '').replace(/\./g, '')) || 0}
                suffix="VNĐ"
                style={{ width: '100%' }}
              />

              <div className="rec-opt-slider-wrap">
                <Slider
                  min={500_000}
                  max={sliderMax}
                  step={500_000}
                  value={Math.min(budgetVnd, sliderMax)}
                  onChange={val => setBudgetVnd(val)}
                />
                <div className="rec-opt-slider-marks">
                  <span>500K</span>
                  <span>{Math.round(sliderMax / 1_000_000)}{isEn ? 'M' : 'tr'}</span>
                </div>
              </div>
            </div>

            <div className="rec-opt-section">
              <label className="rec-opt-section-label">{isEn ? '2. Priority' : '2. Ưu tiên'}</label>
              <div className="rec-opt-strategy-cards">
                {getStrategyCards(isEn).map(card => (
                  <button
                    key={card.value}
                    type="button"
                    className={`rec-opt-strategy-card${strategy === card.value ? ' is-active' : ''}`}
                    onClick={() => setStrategy(card.value)}
                  >
                    <strong>{card.title}</strong>
                    <span>{card.subtitle}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rec-opt-max-row">
              <div>
                <label className="rec-opt-section-label">{isEn ? '3. Max channels' : '3. Số kênh tối đa'}</label>
                <span className="rec-opt-subhint">{isEn ? 'List limit' : 'Giới hạn danh sách'}</span>
              </div>
              <div className="rec-opt-stepper">
                <button
                  type="button"
                  disabled={campaign.creatorMode === 'SINGLE' || effectiveMaxCreators === null}
                  onClick={() => {
                    if (effectiveMaxCreators == null) return;
                    setMaxCreators(effectiveMaxCreators <= 1 ? null : effectiveMaxCreators - 1);
                  }}
                  aria-label={isEn ? 'Decrease max channels' : 'Giảm số kênh tối đa'}
                >
                  <MinusOutlined />
                </button>
                <span>{effectiveMaxCreators ?? '∞'}</span>
                <button
                  type="button"
                  disabled={campaign.creatorMode === 'SINGLE' || (effectiveMaxCreators ?? 0) >= 20}
                  onClick={() => setMaxCreators(effectiveMaxCreators == null ? 3 : Math.min(20, effectiveMaxCreators + 1))}
                  aria-label={isEn ? 'Increase max channels' : 'Tăng số kênh tối đa'}
                >
                  <PlusOutlined />
                </button>
              </div>
            </div>

            <p className="rec-opt-left-note">
              {isEn
                ? 'Prioritizes published rate cards & collaboration history; click any estimated fee to adjust.'
                : 'Ưu tiên bảng giá niêm yết & lịch sử hợp tác; bấm vào mức phí dự toán để điều chỉnh.'}
            </p>
          </div>

          {/* Cột phải: Thanh tiến độ chi phí, danh sách đội hình & hành động */}
          <div className="rec-opt-right-pane">
            <div className="rec-opt-progress-block">
              <div className="rec-opt-progress-head">
                <div className="rec-opt-progress-figures">
                  <span className="rec-opt-progress-label">
                    {optimization.unpriced.length > 0
                      ? (isEn ? 'PRICED ESTIMATE' : 'TẠM TÍNH ĐÃ CÓ GIÁ')
                      : (isEn ? 'ESTIMATED SPEND' : 'DỰ KIẾN CHI')}
                  </span>
                  <strong className="rec-opt-progress-spent">{formatVnd(optimization.allocatedVnd)}</strong>
                  <span className="rec-opt-progress-total">/ {formatVnd(budgetVnd)}</span>
                </div>
                <span className={`rec-opt-remaining-pill${optimization.remainingVnd < 0 ? ' is-over' : ''}`}>
                  {optimization.remainingVnd < 0
                    ? (isEn ? `Over ${formatVnd(Math.abs(optimization.remainingVnd))}` : `Vượt ${formatVnd(Math.abs(optimization.remainingVnd))}`)
                    : optimization.unpriced.length > 0
                      ? (isEn ? `Left ${formatVnd(optimization.remainingVnd)} · ${optimization.unpriced.length} unquoted` : `Còn ${formatVnd(optimization.remainingVnd)} · Thiếu ${optimization.unpriced.length} báo giá`)
                      : (isEn ? `Left ${formatVnd(optimization.remainingVnd)}` : `Còn ${formatVnd(optimization.remainingVnd)}`)}
                </span>
              </div>
              <div className="rec-opt-progress-track">
                <div className="rec-opt-progress-fill" style={{ width: `${usedPct}%` }} />
              </div>
            </div>

            {optimization.infeasibleReason && (
              <Alert type="warning" showIcon title={isEn ? 'Unable to build a feasible combination' : 'Không thể lập tổ hợp khả thi'} description={optimization.infeasibleReason} />
            )}

            {optimization.selected.length > 0 ? (
              <div className="rec-opt-team-card">
                {optimization.selected.map(cand => {
                  const isEditing = editingCreatorId === cand.item.creatorId;
                  const erText = formatErPct(cand.item.engagementRate);
                  const followersText = formatCompactFollowers(cand.item.followers);
                  return (
                    <div key={cand.item.creatorId} className="rec-opt-team-row">
                      <div className="rec-opt-team-left">
                        <CreatorAvatar size={34} src={cand.item.avatarUrl} name={cand.item.displayName || cand.item.userName} />
                        <div className="rec-opt-team-identity">
                          <div className="rec-opt-team-name-line">
                            <strong>{cand.item.displayName || cand.item.userName}</strong>
                            <Tooltip title={isEn ? 'Campaign match score' : 'Độ phù hợp chiến dịch'}>
                              <span className="rec-opt-score-pill">
                                {cand.score.toLocaleString(isEn ? 'en-US' : 'vi-VN', { maximumFractionDigits: 1 })}/100
                              </span>
                            </Tooltip>
                          </div>
                          <span>
                            @{cand.item.userName.replace(/^@+/, '')}
                            {followersText ? ` · ${followersText} ${isEn ? 'followers' : 'theo dõi'}` : ''}
                            {erText ? ` · ${erText} ${isEn ? 'ER' : 'tương tác'}` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="rec-opt-team-right">
                        {isEditing ? (
                          <InputNumber<number>
                            size="small"
                            autoFocus
                            min={0}
                            step={500_000}
                            value={customPrices[cand.item.creatorId] ?? cand.costVnd ?? 0}
                            formatter={v => (v ? `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '')}
                            parser={v => Number((v ?? '').replace(/\./g, '')) || 0}
                            onChange={val =>
                              setCustomPrices(prev => ({
                                ...prev,
                                [cand.item.creatorId]: typeof val === 'number' && val > 0 ? val : null,
                              }))
                            }
                            onBlur={() => setEditingCreatorId(null)}
                            onPressEnter={() => setEditingCreatorId(null)}
                            style={{ width: 124 }}
                          />
                        ) : cand.priceSource === 'RATE_CARD' ? (
                          <Tooltip title={cand.feeBasis || (cand.packageName ? (isEn ? `Rate card: ${cand.packageName}` : `Bảng giá niêm yết: ${cand.packageName}`) : (isEn ? 'Creator published rate card' : 'Bảng giá niêm yết của nhà sáng tạo'))}>
                            <span className="rec-opt-fee-pill is-ratecard">
                              {formatVnd(cand.costVnd ?? 0)}
                            </span>
                          </Tooltip>
                        ) : (
                          <Tooltip
                            title={
                              cand.priceSource === 'HISTORICAL_MEDIAN'
                                ? (isEn ? `Estimated fee (historical median)${cand.feeBasis ? `: ${cand.feeBasis}` : ''}. Click to adjust.` : `Phí dự toán (trung vị lịch sử)${cand.feeBasis ? `: ${cand.feeBasis}` : ''}. Bấm để điều chỉnh.`)
                                : cand.priceSource === 'MARKET_BENCHMARK'
                                  ? (isEn
                                    ? `${cand.benchmarkLevel === 'GENERAL' ? 'General market reference (Price confidence: Low)' : 'Market benchmark estimate (Price confidence: Medium)'}${cand.feeBasis ? `: ${cand.feeBasis}` : ''}. Click to adjust.`
                                    : `${cand.benchmarkLevel === 'GENERAL' ? 'Tham chiếu thị trường chung (Độ tin cậy giá: Thấp)' : 'Phí dự toán thị trường (Độ tin cậy giá: Trung bình)'}${cand.feeBasis ? `: ${cand.feeBasis}` : ''}. Bấm để điều chỉnh.`)
                                  : (isEn ? 'Brand-entered estimated fee. Click to adjust.' : 'Phí tạm tính do Brand nhập. Bấm để điều chỉnh.')
                            }
                          >
                            <button
                              type="button"
                              className="rec-opt-fee-pill"
                              onClick={() => setEditingCreatorId(cand.item.creatorId)}
                            >
                              <span>{formatVnd(cand.costVnd ?? 0)}</span>
                              <EditOutlined />
                            </button>
                          </Tooltip>
                        )}

                        <Tooltip title={pinnedSet.has(cand.item.creatorId) ? (isEn ? 'Unpin' : 'Bỏ giữ lại') : (isEn ? 'Pin channel in list' : 'Giữ kênh này trong danh sách')}>
                          <Button
                            size="small"
                            type={pinnedSet.has(cand.item.creatorId) ? 'primary' : 'text'}
                            icon={pinnedSet.has(cand.item.creatorId) ? <PushpinFilled /> : <PushpinOutlined />}
                            onClick={() =>
                              setPinnedIds(prev =>
                                prev.includes(cand.item.creatorId)
                                  ? prev.filter(id => id !== cand.item.creatorId)
                                  : [...prev, cand.item.creatorId]
                              )
                            }
                          />
                        </Tooltip>
                        <Tooltip title={isEn ? 'Exclude this channel' : 'Bỏ qua kênh này'}>
                          <Button
                            size="small"
                            type="text"
                            icon={<CloseOutlined />}
                            onClick={() => {
                              setPinnedIds(prev => prev.filter(id => id !== cand.item.creatorId));
                              setExcludedIds(prev => [...prev, cand.item.creatorId]);
                            }}
                            aria-label={isEn ? `Remove ${cand.item.displayName}` : `Bỏ ${cand.item.displayName} khỏi tổ hợp`}
                          />
                        </Tooltip>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rec-opt-empty-banner">
                <span>
                  {optimization.unpriced.length > 0
                    ? (isEn
                      ? `${optimization.unpriced.length} channels have no published quote yet. Click the button beside to estimate by channel size.`
                      : `${optimization.unpriced.length} kênh chưa có báo giá sẵn. Bấm nút bên cạnh để ước tính chi phí theo quy mô kênh.`)
                    : (isEn
                      ? 'No combination fits the current budget. Try increasing the budget or restoring excluded channels.'
                      : 'Chưa có danh sách phù hợp với ngân sách hiện tại. Bạn hãy thử tăng ngân sách hoặc hiện lại các kênh đã bỏ qua.')}
                </span>
                {optimization.unpriced.length > 0 && (
                  <span style={{ fontSize: 12, color: '#92400E', fontWeight: 500 }}>
                    {optimization.unpriced.length} {isEn ? 'channels require a quote' : 'kênh cần yêu cầu báo giá'}
                  </span>
                )}
              </div>
            )}

            {(alternativeCandidates.length > 0 || excludedIds.length > 0 || pinnedIds.length > 0 || hasEstimatedFees) && (
              <div className="rec-opt-inline-utils">
                {alternativeCandidates.length > 0 && (
                  <button
                    type="button"
                    className="rec-opt-text-link is-primary"
                    onClick={() => { setAltSearch(''); setPickerOpen(true); }}
                  >
                    <SwapOutlined /> {isEn ? `Swap / add channel (${alternativeCandidates.length})` : `Đổi / thêm kênh (${alternativeCandidates.length})`}
                  </button>
                )}
                {hasEstimatedFees && (
                  <button type="button" className="rec-opt-text-link" onClick={() => setCustomPrices({})}>
                    {isEn ? 'Reset fees' : 'Đặt lại phí'}
                  </button>
                )}
                {(excludedIds.length > 0 || pinnedIds.length > 0) && (
                  <button
                    type="button"
                    className="rec-opt-text-link"
                    onClick={() => { setExcludedIds([]); setPinnedIds([]); }}
                  >
                    <ReloadOutlined /> {isEn ? `Restore (${excludedIds.length + pinnedIds.length})` : `Khôi phục (${excludedIds.length + pinnedIds.length})`}
                  </button>
                )}
              </div>
            )}

            <div className="rec-opt-right-actions">
              <Button
                icon={<FilePdfOutlined />}
                disabled={optimization.selected.length === 0}
                onClick={() => setReportOpen(true)}
              >
                {isEn ? 'Download report' : 'Tải báo cáo'}
              </Button>
              <Button
                type="primary"
                className="rec-opt-apply-btn"
                icon={alreadyApplied ? <CheckOutlined /> : <ThunderboltOutlined />}
                disabled={disabled || selectedIds.length === 0}
                onClick={() => onApplySelection(selectedIds)}
              >
                {alreadyApplied
                  ? (isEn ? `Applied (${selectedIds.length})` : `Đã áp dụng (${selectedIds.length})`)
                  : (isEn ? `Apply (${selectedIds.length} channels)` : `Áp dụng (${selectedIds.length} kênh)`)}
              </Button>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={pickerOpen}
        onCancel={() => setPickerOpen(false)}
        footer={null}
        centered
        width={460}
        title={
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', paddingRight: 24 }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: '#0F172A' }}>{isEn ? 'Add or swap channel' : 'Chọn thêm hoặc đổi kênh'}</span>
            <span style={{ fontSize: 12, fontWeight: 500, color: '#64748B' }}>{alternativeCandidates.length} {isEn ? 'available' : 'kênh khả dụng'}</span>
          </div>
        }
      >
        <Input
          allowClear
          prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
          placeholder={isEn ? 'Search by name or @username...' : 'Tìm theo tên hoặc @username...'}
          value={altSearch}
          onChange={e => setAltSearch(e.target.value)}
          style={{ marginBottom: 10, borderRadius: 8 }}
        />
        <div className="rec-opt-alt-list" style={{ maxHeight: 320 }}>
          {filteredAlternatives.length > 0 ? (
            filteredAlternatives.map(cand => {
              const feeText = cand.costVnd && cand.costVnd > 0
                ? formatVnd(cand.costVnd)
                : cand.informationalReferenceVnd
                  ? (isEn ? `General reference (non-binding): ${formatVnd(cand.informationalReferenceVnd)} · Quote needed` : `Tham chiếu chung (không ràng buộc): ${formatVnd(cand.informationalReferenceVnd)} · Cần báo giá`)
                  : (isEn ? 'Quote required' : 'Yêu cầu báo giá');
              const isExcluded = excludedSet.has(cand.item.creatorId);
              return (
                <div key={cand.item.creatorId} className="rec-opt-alt-item">
                  <div className="rec-opt-alt-info">
                    <CreatorAvatar size={32} src={cand.item.avatarUrl} name={cand.item.displayName || cand.item.userName} />
                    <div style={{ minWidth: 0 }}>
                      <strong>{cand.item.displayName || cand.item.userName}</strong>
                      <span>
                        @{cand.item.userName.replace(/^@+/, '')} · {cand.score.toLocaleString(isEn ? 'en-US' : 'vi-VN', { maximumFractionDigits: 1 })}/100 · {feeText}
                        {isExcluded ? (isEn ? ' · Hidden' : ' · Đã ẩn') : ''}
                      </span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {cand.informationalReferenceVnd && !(cand.costVnd && cand.costVnd > 0) && (
                      <Button
                        size="small"
                        onClick={() =>
                          setAcceptedGeneralIds(prev => ({ ...prev, [cand.item.creatorId]: true }))
                        }
                      >
                        {isEn ? 'Use reference' : 'Dùng tham chiếu chung'}
                      </Button>
                    )}
                    <Button
                      size="small"
                      type="primary"
                      onClick={() => handleSelectAlternative(cand)}
                    >
                      {isEn ? 'Select' : 'Chọn'}
                    </Button>
                  </div>
                </div>
              );
            })
          ) : (
            <div style={{ padding: '20px 0', textAlign: 'center', fontSize: 12.5, color: '#64748B' }}>
              {isEn ? 'No matching channels found.' : 'Không tìm thấy kênh phù hợp.'}
            </div>
          )}
        </div>
      </Modal>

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
