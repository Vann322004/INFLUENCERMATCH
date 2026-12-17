import type { CreatorRecommendationItemDto } from '../types/api/aiRecommendation.types';
import type { CreatorRateCardPackage } from '../services/api/creatorPortalService';

export type PriceSource =
  | 'RATE_CARD'
  | 'HISTORICAL_MEDIAN'
  | 'MARKET_BENCHMARK'
  | 'QUOTE_REQUIRED'
  | 'CUSTOM_ESTIMATE'
  | 'UNKNOWN';
export type OptimizationStrategy = 'MATCH' | 'CONFIDENCE' | 'VALUE';

export interface OptimizerCandidate {
  item: CreatorRecommendationItemDto;
  score: number;
  costVnd: number | null;
  priceSource: PriceSource;
  packageName?: string;
  feeBasis?: string | null;
  minFeeVnd?: number | null;
  maxFeeVnd?: number | null;
  deliverableSummary?: string | null;
  assumedSingleDeliverable?: boolean | null;
  benchmarkLevel?: 'SPECIFIC' | 'GENERAL' | null;
  pricingConfidence?: 'HIGH' | 'MEDIUM' | 'LOW' | null;
  informationalReferenceVnd?: number | null;
  selectableForOutreach: boolean;
}

export interface BudgetOptimizationResult {
  selected: OptimizerCandidate[];
  allocatedVnd: number;
  remainingVnd: number;
  totalScore: number;
  platformCount: number;
  unpriced: OptimizerCandidate[];
  strategy: OptimizationStrategy;
  strategyReason: string;
  infeasibleReason?: string;
}

export const formatVnd = (value: number) => `${Math.round(value).toLocaleString('vi-VN')} ₫`;

export interface ResolvedCandidatePrice {
  costVnd: number | null;
  priceSource: PriceSource;
  packageName?: string;
  feeBasis?: string | null;
  minFeeVnd?: number | null;
  maxFeeVnd?: number | null;
  deliverableSummary?: string | null;
  assumedSingleDeliverable?: boolean | null;
  benchmarkLevel?: 'SPECIFIC' | 'GENERAL' | null;
  pricingConfidence?: 'HIGH' | 'MEDIUM' | 'LOW' | null;
  informationalReferenceVnd?: number | null;
}

export interface ResolvePriceOptions {
  acceptGeneralReference?: boolean;
}

/**
 * Resolves candidate pricing from user override, Backend feeEstimate
 * (RATE_CARD -> HISTORICAL_MEDIAN -> MARKET_BENCHMARK -> QUOTE_REQUIRED),
 * or non-mixed Rate Cards for legacy cached runs.
 * GENERAL market references are informational by default and require explicit opt-in
 * before being used as actionable costs in Budget Optimizer.
 */
export function resolveCandidatePrice(
  item: CreatorRecommendationItemDto,
  rateCards: CreatorRateCardPackage[] | undefined,
  customPrices: Record<string, number | null | undefined>,
  options: ResolvePriceOptions = {}
): ResolvedCandidatePrice {
  const override = customPrices[item.creatorId];
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) {
    return { costVnd: Math.round(override), priceSource: 'CUSTOM_ESTIMATE' };
  }

  const feeEstimate = item.feeEstimate;
  if (feeEstimate) {
    if (feeEstimate.source === 'QUOTE_REQUIRED') {
      return {
        costVnd: null,
        priceSource: 'QUOTE_REQUIRED',
        feeBasis: feeEstimate.basis ?? null,
        deliverableSummary: feeEstimate.deliverableSummary ?? null,
        assumedSingleDeliverable: feeEstimate.assumedSingleDeliverable ?? null,
      };
    }
    if (
      typeof feeEstimate.estimatedFeeVnd === 'number' &&
      Number.isFinite(feeEstimate.estimatedFeeVnd) &&
      feeEstimate.estimatedFeeVnd > 0
    ) {
      if (feeEstimate.benchmarkLevel === 'GENERAL' && !options.acceptGeneralReference) {
        return {
          costVnd: null,
          priceSource: 'QUOTE_REQUIRED',
          feeBasis: feeEstimate.basis ?? null,
          minFeeVnd: feeEstimate.minFeeVnd ?? null,
          maxFeeVnd: feeEstimate.maxFeeVnd ?? null,
          deliverableSummary: feeEstimate.deliverableSummary ?? null,
          assumedSingleDeliverable: feeEstimate.assumedSingleDeliverable ?? null,
          benchmarkLevel: 'GENERAL',
          pricingConfidence: feeEstimate.pricingConfidence ?? 'LOW',
          informationalReferenceVnd: Math.round(feeEstimate.estimatedFeeVnd),
        };
      }
      return {
        costVnd: Math.round(feeEstimate.estimatedFeeVnd),
        priceSource: feeEstimate.source,
        feeBasis: feeEstimate.basis ?? null,
        minFeeVnd: feeEstimate.minFeeVnd ?? null,
        maxFeeVnd: feeEstimate.maxFeeVnd ?? null,
        deliverableSummary: feeEstimate.deliverableSummary ?? null,
        assumedSingleDeliverable: feeEstimate.assumedSingleDeliverable ?? null,
        benchmarkLevel: feeEstimate.benchmarkLevel ?? null,
        pricingConfidence: feeEstimate.pricingConfidence ?? null,
      };
    }
  }

  const activePackages = (rateCards ?? []).filter(
    pkg =>
      pkg &&
      typeof pkg.priceVnd === 'number' &&
      pkg.priceVnd > 0 &&
      pkg.platform !== 'MULTI_PLATFORM' &&
      pkg.format !== 'COMBO'
  );
  if (activePackages.length > 0) {
    const itemPlatform = (item.platform || '').toUpperCase();
    const platformMatches = activePackages.filter(
      pkg => (pkg.platform || '').toUpperCase() === itemPlatform
    );
    if (platformMatches.length > 0) {
      const chosen = [...platformMatches].sort((a, b) => a.priceVnd - b.priceVnd)[0];
      return {
        costVnd: Math.round(chosen.priceVnd),
        priceSource: 'RATE_CARD',
        packageName: chosen.name,
      };
    }
  }

  return { costVnd: null, priceSource: 'QUOTE_REQUIRED' };
}

/**
 * Finds the subset of priced candidates within `budgetVnd` that maximizes total TOPSIS/MMR
 * `finalScore`, breaking ties by platform diversity and tighter budget utilization.
 */
export function optimizeCreatorsByBudget(
  candidates: OptimizerCandidate[],
  budgetVnd: number,
  options?: {
    maxCreators?: number | null;
    excludedIds?: Set<string>;
    pinnedIds?: Set<string>;
    strategy?: OptimizationStrategy;
    onlySelectable?: boolean;
  }
): BudgetOptimizationResult {
  const safeBudget = Math.max(0, Math.round(budgetVnd));
  const maxCreators =
    options?.maxCreators != null && options.maxCreators > 0 ? Math.floor(options.maxCreators) : null;
  const excludedIds = options?.excludedIds ?? new Set<string>();
  const pinnedIds = options?.pinnedIds ?? new Set<string>();
  const strategy: OptimizationStrategy = options?.strategy ?? 'MATCH';
  const onlySelectable = options?.onlySelectable ?? true;

  const strategyReasonMap: Record<OptimizationStrategy, string> = {
    MATCH: 'Ưu tiên các kênh có điểm phù hợp tổng thể cao nhất trong ngân sách cho phép.',
    CONFIDENCE: 'Ưu tiên ứng viên có độ tin cậy bằng chứng cao kết hợp điểm phù hợp.',
    VALUE: 'Tối ưu hiệu suất điểm phù hợp trên từng đồng ngân sách và ưu tiên chi phí tiết kiệm.',
  };

  const objectiveValue = (cand: OptimizerCandidate): number => {
    if (strategy === 'CONFIDENCE') {
      const rawConf = cand.item.scoreBreakdown?.confidenceScore ?? cand.item.reasoning?.confidenceScore;
      const conf = typeof rawConf === 'number' && Number.isFinite(rawConf)
        ? Math.max(0, Math.min(1, rawConf > 1 ? rawConf / 100 : rawConf))
        : 0.5;
      return cand.score * (0.5 + 0.5 * conf);
    }
    if (strategy === 'VALUE') {
      return (cand.score / Math.max(1, cand.costVnd ?? 1)) * 1_000_000;
    }
    return cand.score;
  };

  const pinned: OptimizerCandidate[] = [];
  const eligible: OptimizerCandidate[] = [];
  const unpriced: OptimizerCandidate[] = [];

  for (const cand of candidates) {
    if (excludedIds.has(cand.item.creatorId)) continue;
    if (onlySelectable && !cand.selectableForOutreach) continue;
    const isPinned = pinnedIds.has(cand.item.creatorId);
    if (cand.costVnd == null || cand.costVnd <= 0) {
      if (isPinned) {
        return {
          selected: [],
          allocatedVnd: 0,
          remainingVnd: safeBudget,
          totalScore: 0,
          platformCount: 0,
          unpriced: [cand],
          strategy,
          strategyReason: strategyReasonMap[strategy],
          infeasibleReason: `Ứng viên được ghim (${cand.item.displayName || cand.item.userName}) chưa có bảng giá công bố hoặc mức dự toán.`,
        };
      }
      unpriced.push(cand);
      continue;
    }
    if (isPinned) {
      pinned.push(cand);
    } else if (cand.costVnd <= safeBudget) {
      eligible.push(cand);
    }
  }

  const pinnedCost = pinned.reduce((s, c) => s + (c.costVnd ?? 0), 0);
  if (maxCreators != null && pinned.length > maxCreators) {
    return {
      selected: [],
      allocatedVnd: 0,
      remainingVnd: safeBudget,
      totalScore: 0,
      platformCount: 0,
      unpriced,
      strategy,
      strategyReason: strategyReasonMap[strategy],
      infeasibleReason: `Số ứng viên được ghim (${pinned.length}) vượt quá giới hạn tối đa ${maxCreators} kênh.`,
    };
  }
  if (pinnedCost > safeBudget) {
    return {
      selected: [],
      allocatedVnd: 0,
      remainingVnd: safeBudget,
      totalScore: 0,
      platformCount: 0,
      unpriced,
      strategy,
      strategyReason: strategyReasonMap[strategy],
      infeasibleReason: `Tổng chi phí ứng viên được ghim (${pinnedCost.toLocaleString('vi-VN')} ₫) vượt ngân sách ${safeBudget.toLocaleString('vi-VN')} ₫.`,
    };
  }

  // Sort highest objective-per-cost first so branch-and-bound prunes tightly.
  const ordered = [...eligible]
    .sort((a, b) => {
      const ratioA = objectiveValue(a) / Math.max(1, a.costVnd!);
      const ratioB = objectiveValue(b) / Math.max(1, b.costVnd!);
      if (ratioB !== ratioA) return ratioB - ratioA;
      return b.score - a.score;
    })
    .slice(0, 32);

  let bestScore = -1;
  let bestPlatforms = -1;
  let bestCost = strategy === 'VALUE' ? Number.MAX_SAFE_INTEGER : -1;
  let bestMask: OptimizerCandidate[] = [...pinned];

  const suffixMaxScore = new Array<number>(ordered.length + 1).fill(0);
  for (let i = ordered.length - 1; i >= 0; i--) {
    suffixMaxScore[i] = suffixMaxScore[i + 1] + Math.max(0, objectiveValue(ordered[i]));
  }

  const current: OptimizerCandidate[] = [...pinned];
  const pinnedScore = pinned.reduce((s, c) => s + objectiveValue(c), 0);

  function search(index: number, usedCost: number, usedScore: number) {
    const platCount = new Set(current.map(c => c.item.platform)).size;
    const betterCost = strategy === 'VALUE' ? usedCost < bestCost : usedCost > bestCost;
    if (
      usedScore > bestScore + 1e-6 ||
      (Math.abs(usedScore - bestScore) <= 1e-6 &&
        (platCount > bestPlatforms ||
          (platCount === bestPlatforms && betterCost)))
    ) {
      bestScore = usedScore;
      bestPlatforms = platCount;
      bestCost = usedCost;
      bestMask = [...current];
    }

    if (index >= ordered.length) return;
    if (maxCreators != null && current.length >= maxCreators) return;
    if (usedScore + suffixMaxScore[index] < bestScore - 1e-6) return;

    const cand = ordered[index];
    if (usedCost + cand.costVnd! <= safeBudget) {
      current.push(cand);
      search(index + 1, usedCost + cand.costVnd!, usedScore + objectiveValue(cand));
      current.pop();
    }

    search(index + 1, usedCost, usedScore);
  }

  search(0, pinnedCost, pinnedScore);

  const selected = [...bestMask].sort((a, b) => b.score - a.score);
  const allocatedVnd = selected.reduce((sum, c) => sum + (c.costVnd ?? 0), 0);
  const totalScore = selected.reduce((sum, c) => sum + c.score, 0);
  const platformCount = new Set(selected.map(c => c.item.platform)).size;

  return {
    selected,
    allocatedVnd,
    remainingVnd: Math.max(0, safeBudget - allocatedVnd),
    totalScore,
    platformCount,
    unpriced,
    strategy,
    strategyReason: strategyReasonMap[strategy],
  };
}
