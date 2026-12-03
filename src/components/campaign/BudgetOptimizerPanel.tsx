import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, InputNumber, Slider, Tag, Tooltip } from 'antd';
import { CheckOutlined, CloseOutlined, DollarOutlined, ReloadOutlined, ThunderboltOutlined } from '@ant-design/icons';
import CreatorAvatar from '../../pages/creator/components/discovery/CreatorAvatar';
import { creatorPortalService, type CreatorRateCardPackage } from '../../services/api/creatorPortalService';
import type { CampaignResponse } from '../../types/api/campaign.types';
import type { CreatorRecommendationItemDto } from '../../types/api/aiRecommendation.types';
import {
  optimizeCreatorsByBudget,
  resolveCandidatePrice,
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
  const [budgetVnd, setBudgetVnd] = useState<number>(defaultBudget);
  const [maxCreators, setMaxCreators] = useState<number | null>(
    campaign.creatorMode === 'SINGLE'
      ? 1
      : typeof campaign.targetCreatorCount === 'number' && campaign.targetCreatorCount > 0
        ? campaign.targetCreatorCount
        : null
  );
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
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
  }, [campaign.id, defaultBudget, campaign.creatorMode, campaign.targetCreatorCount]);

  const candidateIdsKey = useMemo(
    () => candidates.map(c => c.creatorId).sort().join(','),
    [candidates]
  );

  useEffect(() => {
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
  }, [candidateIdsKey, candidates]);

  const activeSet = useMemo(() => new Set(activeCreatorIds), [activeCreatorIds]);
  const excludedSet = useMemo(() => new Set(excludedIds), [excludedIds]);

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
        onlySelectable: activeCreatorIds.length > 0,
      }),
    [optimizerCandidates, budgetVnd, campaign.creatorMode, maxCreators, excludedSet, activeCreatorIds.length]
  );

  const selectedIds = useMemo(
    () => optimization.selected.map(c => c.item.creatorId),
    [optimization.selected]
  );

  const alreadyApplied =
    selectedIds.length > 0 &&
    selectedIds.length === contactSelection.length &&
    selectedIds.every(id => contactSelection.includes(id));

  const sliderMax = Math.max(50_000_000, Math.ceil((defaultBudget * 1.5) / 5_000_000) * 5_000_000);

  return (
    <section
      className="rec-workspace-card"
      style={{ marginBottom: 12, padding: open ? '12px 16px' : '10px 16px', border: '1px solid #DDD6FE', background: '#FAF9FF' }}
      aria-label="Tối ưu tổ hợp Creator theo ngân sách"
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <DollarOutlined style={{ fontSize: 16, color: '#6D28D9' }} />
          <strong style={{ fontSize: 14, color: '#0F172A' }}>Tối ưu tổ hợp theo ngân sách</strong>
          <Tag color="purple" style={{ margin: 0 }}>
            Ngân sách: {formatVnd(budgetVnd)}
          </Tag>
          {optimization.selected.length > 0 && (
            <Tag color="green" style={{ margin: 0 }}>
              Gợi ý {optimization.selected.length} kênh · {formatVnd(optimization.allocatedVnd)}
            </Tag>
          )}
          {loadingRates && <Tag color="processing" style={{ margin: 0 }}>Đang tải báo giá...</Tag>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {!open && selectedIds.length > 0 && (
            <Button
              size="small"
              type="primary"
              icon={alreadyApplied ? <CheckOutlined /> : <ThunderboltOutlined />}
              disabled={disabled}
              onClick={() => onApplySelection(selectedIds)}
            >
              {alreadyApplied ? `Đã chọn ${selectedIds.length} kênh` : `Áp dụng (${selectedIds.length} kênh)`}
            </Button>
          )}
          <Button size="small" onClick={() => setOpen(prev => !prev)}>
            {open ? 'Thu gọn' : 'Mở bộ tối ưu'}
          </Button>
        </div>
      </div>

      {open && (
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, alignItems: 'end' }}>
            <div>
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
                  style={{ width: 190 }}
                />
                <Slider
                  min={1_000_000}
                  max={sliderMax}
                  step={500_000}
                  value={Math.min(budgetVnd, sliderMax)}
                  onChange={val => setBudgetVnd(val)}
                  style={{ flex: 1, minWidth: 110 }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                Số kênh tối đa
              </label>
              <InputNumber<number>
                min={1}
                max={20}
                disabled={campaign.creatorMode === 'SINGLE'}
                placeholder="Không giới hạn"
                value={campaign.creatorMode === 'SINGLE' ? 1 : maxCreators}
                onChange={val => setMaxCreators(typeof val === 'number' && val > 0 ? val : null)}
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {excludedIds.length > 0 && (
                <Button icon={<ReloadOutlined />} onClick={() => setExcludedIds([])}>
                  Khôi phục ({excludedIds.length})
                </Button>
              )}
              <Button
                type="primary"
                icon={alreadyApplied ? <CheckOutlined /> : <ThunderboltOutlined />}
                disabled={disabled || selectedIds.length === 0}
                onClick={() => onApplySelection(selectedIds)}
              >
                {alreadyApplied ? `Đã áp dụng ${selectedIds.length} kênh` : `Áp dụng tổ hợp (${selectedIds.length} kênh)`}
              </Button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
            <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '10px 14px' }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#64748B' }}>NGÂN SÁCH PHÂN BỔ (ALLOCATED)</span>
              <div style={{ fontSize: 17, fontWeight: 700, color: '#6D28D9', marginTop: 2 }}>
                {formatVnd(optimization.allocatedVnd)}
              </div>
            </div>
            <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '10px 14px' }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#64748B' }}>NGÂN SÁCH CÒN DƯ (REMAINING)</span>
              <div style={{ fontSize: 17, fontWeight: 700, color: '#059669', marginTop: 2 }}>
                {formatVnd(optimization.remainingVnd)}
              </div>
            </div>
            <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '10px 14px' }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#64748B' }}>TỔ HỢP ĐỀ XUẤT</span>
              <div style={{ fontSize: 17, fontWeight: 700, color: '#0F172A', marginTop: 2 }}>
                {optimization.selected.length} kênh · {optimization.totalScore.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} đ
              </div>
            </div>
          </div>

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
                      Match: {cand.score.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100
                    </Tag>
                    <Tooltip title={cand.packageName ? `Gói: ${cand.packageName}` : 'Giá dự toán nhập tay'}>
                      <Tag color={cand.priceSource === 'RATE_CARD' ? 'green' : 'gold'} style={{ margin: 0 }}>
                        {cand.priceSource === 'RATE_CARD' ? 'Rate Card' : 'Dự toán'}: {formatVnd(cand.costVnd ?? 0)}
                      </Tag>
                    </Tooltip>
                    <Button
                      size="small"
                      type="text"
                      icon={<CloseOutlined />}
                      onClick={() => setExcludedIds(prev => [...prev, cand.item.creatorId])}
                      aria-label={`Bỏ ${cand.item.displayName} khỏi tổ hợp`}
                    >
                      Bỏ qua
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: '8px 12px', background: '#FFFFFF', border: '1px dashed #CBD5E1', borderRadius: 8, fontSize: 12.5, color: '#475569' }}>
              {optimization.unpriced.length > 0
                ? 'Các kênh hiện tại chưa có Rate Card công bố. Mở danh sách bên dưới để nhập dự toán nếu muốn tự động phân bổ.'
                : 'Chưa tìm thấy tổ hợp phù hợp với ngân sách hiện tại. Hãy tăng ngân sách hoặc khôi phục kênh đã bỏ qua.'}
            </div>
          )}

          {optimization.unpriced.length > 0 && (
            <details style={{ fontSize: 12.5, color: '#475569' }}>
              <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
                {optimization.unpriced.length} kênh chưa có báo giá Rate Card (nhập dự toán nếu muốn đưa vào tối ưu)
              </summary>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 8, marginTop: 8 }}>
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

          <p style={{ margin: 0, fontSize: 11.5, color: '#64748B' }}>
            Tổ hợp tối ưu dựa trên điểm phù hợp TOPSIS/MMR và báo giá công bố; không cam kết hiệu quả doanh số.
          </p>
        </div>
      )}
    </section>
  );
}
