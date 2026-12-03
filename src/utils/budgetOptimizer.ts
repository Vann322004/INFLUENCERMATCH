import type { CreatorRecommendationItemDto } from '../types/api/aiRecommendation.types';
import type { CreatorRateCardPackage } from '../services/api/creatorPortalService';

export type PriceSource = 'RATE_CARD' | 'CUSTOM_ESTIMATE' | 'UNKNOWN';

export interface OptimizerCandidate {
  item: CreatorRecommendationItemDto;
  score: number;
  costVnd: number | null;
  priceSource: PriceSource;
  packageName?: string;
  selectableForOutreach: boolean;
}

export interface BudgetOptimizationResult {
  selected: OptimizerCandidate[];
  allocatedVnd: number;
  remainingVnd: number;
  totalScore: number;
  platformCount: number;
  unpriced: OptimizerCandidate[];
}

/**
 * Resolves the best matching Rate Card package price for a candidate on its platform,
 * falling back to any user-provided estimate, or UNKNOWN if no price exists.
 */
export function resolveCandidatePrice(
  item: CreatorRecommendationItemDto,
  rateCards: CreatorRateCardPackage[] | undefined,
  customPrices: Record<string, number | null | undefined>
): { costVnd: number | null; priceSource: PriceSource; packageName?: string } {
  const override = customPrices[item.creatorId];
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) {
    return { costVnd: Math.round(override), priceSource: 'CUSTOM_ESTIMATE' };
  }

  const activePackages = (rateCards ?? []).filter(
    pkg => pkg && typeof pkg.priceVnd === 'number' && pkg.priceVnd > 0
  );
  if (activePackages.length > 0) {
    const itemPlatform = (item.platform || '').toUpperCase();
    const platformMatches = activePackages.filter(
      pkg => (pkg.platform || '').toUpperCase() === itemPlatform
    );
    const pool = platformMatches.length > 0 ? platformMatches : activePackages;
    const chosen = [...pool].sort((a, b) => a.priceVnd - b.priceVnd)[0];
    return {
      costVnd: Math.round(chosen.priceVnd),
      priceSource: 'RATE_CARD',
      packageName: chosen.name,
    };
  }

  return { costVnd: null, priceSource: 'UNKNOWN' };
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
    onlySelectable?: boolean;
  }
): BudgetOptimizationResult {
  const safeBudget = Math.max(0, Math.round(budgetVnd));
  const maxCreators =
    options?.maxCreators != null && options.maxCreators > 0 ? Math.floor(options.maxCreators) : null;
  const excludedIds = options?.excludedIds ?? new Set<string>();
  const onlySelectable = options?.onlySelectable ?? true;

  const eligible: OptimizerCandidate[] = [];
  const unpriced: OptimizerCandidate[] = [];

  for (const cand of candidates) {
    if (excludedIds.has(cand.item.creatorId)) continue;
    if (onlySelectable && !cand.selectableForOutreach) continue;
    if (cand.costVnd == null || cand.costVnd <= 0) {
      unpriced.push(cand);
      continue;
    }
    if (cand.costVnd <= safeBudget) {
      eligible.push(cand);
    }
  }

  // Sort highest score-per-cost first so branch-and-bound prunes tightly.
  const ordered = [...eligible]
    .sort((a, b) => {
      const ratioA = a.score / Math.max(1, a.costVnd!);
      const ratioB = b.score / Math.max(1, b.costVnd!);
      if (ratioB !== ratioA) return ratioB - ratioA;
      return b.score - a.score;
    })
    .slice(0, 32);

  let bestScore = -1;
  let bestPlatforms = -1;
  let bestCost = -1;
  let bestMask: OptimizerCandidate[] = [];

  const suffixMaxScore = new Array<number>(ordered.length + 1).fill(0);
  for (let i = ordered.length - 1; i >= 0; i--) {
    suffixMaxScore[i] = suffixMaxScore[i + 1] + Math.max(0, ordered[i].score);
  }

  const current: OptimizerCandidate[] = [];

  function search(index: number, usedCost: number, usedScore: number) {
    if (
      usedScore > bestScore + 1e-6 ||
      (Math.abs(usedScore - bestScore) <= 1e-6 &&
        (new Set(current.map(c => c.item.platform)).size > bestPlatforms ||
          (new Set(current.map(c => c.item.platform)).size === bestPlatforms && usedCost > bestCost)))
    ) {
      bestScore = usedScore;
      bestPlatforms = new Set(current.map(c => c.item.platform)).size;
      bestCost = usedCost;
      bestMask = [...current];
    }

    if (index >= ordered.length) return;
    if (maxCreators != null && current.length >= maxCreators) return;
    if (usedScore + suffixMaxScore[index] < bestScore - 1e-6) return;

    const cand = ordered[index];
    if (usedCost + cand.costVnd! <= safeBudget) {
      current.push(cand);
      search(index + 1, usedCost + cand.costVnd!, usedScore + cand.score);
      current.pop();
    }

    search(index + 1, usedCost, usedScore);
  }

  search(0, 0, 0);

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
  };
}
