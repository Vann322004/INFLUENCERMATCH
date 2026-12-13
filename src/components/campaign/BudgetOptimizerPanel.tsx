import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, InputNumber, Segmented, Slider, Tag, Tooltip } from 'antd';
import { CheckOutlined, CloseOutlined, DollarOutlined, FilePdfOutlined, PushpinFilled, PushpinOutlined, ReloadOutlined, SlidersOutlined, ThunderboltOutlined } from '@ant-design/icons';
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
          <span
            style={{
              padding: '3px 10px',
              borderRadius: 999,
              background: '#F1F5F9',
              color: '#475569',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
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
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div
            style={{
              background: '#F5F3FF',
              borderRadius: 10,
              padding: '12px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
              <span style={{ fontSize: 12.5, color: '#64748B', fontWeight: 500 }}>Ngân sách mục tiêu</span>
              <strong style={{ fontSize: 18, fontWeight: 800, color: '#0F172A', fontVariantNumeric: 'tabular-nums' }}>
                {formatVnd(budgetVnd)}
              </strong>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 12 }}>
              <span style={{ color: '#64748B' }}>
                Còn lại: {formatVnd(optimization.remainingVnd)}
              </span>
              <span style={{ color: '#6D28D9', fontWeight: 600 }}>
                Chi phí dự kiến: {formatVnd(optimization.allocatedVnd)}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <Button
              type="primary"
              block
              icon={<SlidersOutlined />}
              onClick={() => setOpen(true)}
              style={{ height: 38, borderRadius: 10, fontWeight: 600 }}
            >
              Mở bộ tối ưu
            </Button>
            {selectedIds.length > 0 && (
              <Button
                icon={alreadyApplied ? <CheckOutlined /> : <ThunderboltOutlined />}
                disabled={disabled}
                onClick={() => onApplySelection(selectedIds)}
                style={{ height: 38, borderRadius: 10, fontWeight: 600 }}
              >
                {alreadyApplied ? `Đã chọn ${selectedIds.length} kênh` : `Áp dụng (${selectedIds.length} kênh)`}
              </Button>
            )}
          </div>
          {loadingRates && <span className="rec-budget-loading">Đang tải báo giá...</span>}
        </div>
      )}

      {open && (
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <div style={{ flex: '1 1 320px', minWidth: 260 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                Ngân sách mục tiêu (VNĐ)
              </label>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <InputNumber<number>
                  min={500_000}
                  max={1_000_000_000}
                  step={500_000}
                  value={budgetVnd}
                  onChange={val => setBudgetVnd(typeof val === 'number' && val > 0 ? val : 0)}
                  formatter={v => `${v ?? 0}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                  parser={v => Number((v ?? '').replace(/\./g, '')) || 0}
                  addonAfter="₫"
                  style={{ width: 175 }}
                />
                <Slider
                  min={1_000_000}
                  max={sliderMax}
                  step={500_000}
                  value={Math.min(budgetVnd, sliderMax)}
                  onChange={val => setBudgetVnd(val)}
                  style={{ flex: 1, minWidth: 100 }}
                />
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                {budgetPresets.map(preset => (
                  <Button
                    key={preset}
                    size="small"
                    type={budgetVnd === preset ? 'primary' : 'default'}
                    ghost={budgetVnd === preset}
                    style={{ fontSize: 11, height: 24, padding: '0 8px' }}
                    onClick={() => setBudgetVnd(preset)}
                  >
                    {Math.round(preset / 1_000_000)}tr ₫
                  </Button>
                ))}
              </div>
            </div>

            <div style={{ width: 120 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                Số kênh tối đa
              </label>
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

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 22 }}>
              {(excludedIds.length > 0 || pinnedIds.length > 0) && (
                <Button icon={<ReloadOutlined />} onClick={() => { setExcludedIds([]); setPinnedIds([]); }}>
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
                icon={alreadyApplied ? <CheckOutlined /> : <ThunderboltOutlined />}
                disabled={disabled || selectedIds.length === 0}
                onClick={() => onApplySelection(selectedIds)}
              >
                {alreadyApplied ? `Đã chọn ${selectedIds.length} kênh` : `Áp dụng tổ hợp (${selectedIds.length} kênh)`}
              </Button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>Ưu tiên lựa chọn:</span>
              <Segmented
                size="small"
                value={strategy}
                onChange={val => setStrategy(val as OptimizationStrategy)}
                options={[
                  { label: 'Phù hợp nhất', value: 'MATCH' },
                  { label: 'Độ tin cậy cao', value: 'CONFIDENCE' },
                  { label: 'Tiết kiệm ngân sách', value: 'VALUE' },
                ]}
              />
            </div>
            <span style={{ fontSize: 12, color: '#475569' }}>{optimization.strategyReason}</span>
          </div>

          {optimization.infeasibleReason && (
            <Alert type="warning" showIcon title="Không thể lập tổ hợp khả thi" description={optimization.infeasibleReason} />
          )}

          <div className="rec-budget-kpi-grid">
            <div className="rec-budget-kpi">
              <span style={{ fontSize: 11, fontWeight: 600, color: '#64748B' }}>CHI PHÍ DỰ KIẾN</span>
              <div style={{ fontSize: 17, fontWeight: 700, color: '#6D28D9', marginTop: 2 }}>
                {formatVnd(optimization.allocatedVnd)}
              </div>
            </div>
            <div className="rec-budget-kpi is-saving">
              <span style={{ fontSize: 11, fontWeight: 600, color: '#64748B' }}>NGÂN SÁCH CÒN DƯ</span>
              <div style={{ fontSize: 17, fontWeight: 700, color: '#059669', marginTop: 2 }}>
                {formatVnd(optimization.remainingVnd)}
              </div>
            </div>
            <div className="rec-budget-kpi">
              <span style={{ fontSize: 11, fontWeight: 600, color: '#64748B' }}>ĐỘI HÌNH · ĐỘ PHÙ HỢP TB</span>
              <div style={{ fontSize: 17, fontWeight: 700, color: '#0F172A', marginTop: 2 }}>
                {optimization.selected.length} kênh · {avgMatchScore.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100
              </div>
            </div>
          </div>

          {optimization.selected.length > 0 && budgetVnd > 0 && (
            <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '10px 14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#64748B', marginBottom: 6 }}>
                <strong style={{ color: '#334155' }}>Cơ cấu phân bổ ngân sách ({optimization.platformCount} nền tảng)</strong>
                <span>{Math.min(100, Math.round((optimization.allocatedVnd / budgetVnd) * 100))}% ngân sách</span>
              </div>
              <div style={{ display: 'flex', height: 10, borderRadius: 999, overflow: 'hidden', background: '#F1F5F9', gap: 2 }}>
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
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 8, fontSize: 11.5, color: '#475569' }}>
                {optimization.selected.map((cand, idx) => (
                  <span key={cand.item.creatorId} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: allocationColors[idx % allocationColors.length],
                        display: 'inline-block',
                      }}
                    />
                    <strong>{cand.item.displayName || cand.item.userName}</strong> · {formatVnd(cand.costVnd ?? 0)}
                  </span>
                ))}
              </div>
            </div>
          )}

          {optimization.selected.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {optimization.selected.map(cand => (
                <div
                  key={cand.item.creatorId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '8px 12px',
                    background: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 200 }}>
                    <CreatorAvatar size={34} src={cand.item.avatarUrl} name={cand.item.displayName || cand.item.userName} />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5, color: '#0F172A' }}>
                        {cand.item.displayName || cand.item.userName}
                      </div>
                      <div style={{ fontSize: 11.5, color: '#64748B' }}>
                        @{cand.item.userName.replace(/^@+/, '')} · {cand.item.platform}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <Tag color="geekblue" style={{ margin: 0 }}>
                      Phù hợp: {cand.score.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100
                    </Tag>
                    <Tooltip title={cand.packageName ? `Gói: ${cand.packageName}` : 'Giá dự toán nhập tay'}>
                      <Tag color={cand.priceSource === 'RATE_CARD' ? 'green' : 'gold'} style={{ margin: 0 }}>
                        {cand.priceSource === 'RATE_CARD' ? 'Bảng giá' : 'Dự toán'}: {formatVnd(cand.costVnd ?? 0)}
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
            <div style={{ padding: '10px 12px', background: '#FAF5FF', border: '1px dashed #C4B5FD', borderRadius: 10, fontSize: 12.5, color: '#334155', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <span>
                {optimization.unpriced.length > 0
                  ? `${optimization.unpriced.length} kênh hiện chưa công bố bảng giá. Bấm nút bên cạnh để tạm tính nhanh theo quy mô kênh hoặc tự nhập bên dưới.`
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
                  Tạm tính theo quy mô kênh ({optimization.unpriced.length})
                </Button>
              )}
            </div>
          )}

          {optimization.unpriced.length > 0 && (
            <details open={optimization.selected.length === 0} style={{ fontSize: 12.5, color: '#475569', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 10, padding: '10px 12px' }}>
              <summary style={{ cursor: 'pointer', fontWeight: 600, color: '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <span>
                  {optimization.unpriced.length} kênh chưa có bảng giá công bố (có thể chỉnh từng kênh nếu muốn)
                </span>
                {Object.values(customPrices).some(v => typeof v === 'number' && v > 0) && (
                  <Button
                    size="small"
                    type="link"
                    onClick={e => {
                      e.preventDefault();
                      setCustomPrices({});
                    }}
                    style={{ padding: 0, height: 'auto', fontSize: 12 }}
                  >
                    Xóa dự toán
                  </Button>
                )}
              </summary>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 8, marginTop: 10, maxHeight: 205, overflowY: 'auto', paddingRight: 2 }}>
                {optimization.unpriced.map(cand => (
                  <div
                    key={cand.item.creatorId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '6px 10px',
                      background: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: 8,
                    }}
                  >
                    <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {cand.item.displayName || cand.item.userName} ({cand.item.platform})
                    </span>
                    <InputNumber<number>
                      size="small"
                      min={0}
                      step={500_000}
                      placeholder="Dự toán ₫"
                      value={customPrices[cand.item.creatorId] ?? null}
                      onChange={val =>
                        setCustomPrices(prev => ({
                          ...prev,
                          [cand.item.creatorId]: typeof val === 'number' && val > 0 ? val : null,
                        }))
                      }
                      style={{ width: 125 }}
                    />
                  </div>
                ))}
              </div>
            </details>
          )}

          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 8, padding: '8px 12px', fontSize: 12, color: '#475569' }}>
            <strong style={{ color: '#0F172A' }}>Lý do lựa chọn:</strong> {optimization.strategyReason}{' '}
            <span style={{ color: '#64748B' }}>
              (Điểm trung bình phản ánh mức độ phù hợp từ mô hình chấm điểm, không đại diện cho ROI dự báo.)
            </span>
          </div>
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
