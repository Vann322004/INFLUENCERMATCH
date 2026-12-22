import { wf, workflowLocale, workflowMoney } from '../../i18n/workflow.ts';
import type { CooperationBudget, DealChannel, DealProposal } from '../../services/api/dealService';
import type { CreatorRateCardPackage } from '../../services/api/creatorPortalService';

const percent = (n: number) => n.toLocaleString(workflowLocale(), { maximumFractionDigits: 2 }) + '%';
const money = (n: number, currency: string) =>
  n.toLocaleString(workflowLocale(), { maximumFractionDigits: 2 }) + ' ' + (currency === 'VND' ? '₫' : currency);

export function priceDifference(fee: number, base: number) {
  const gap = Math.abs(fee - base);
  return workflowMoney(gap) + (base > 0 && gap ? ' (' + percent(gap * 100 / base) + ')' : '');
}

export function singlePackage(card: CreatorRateCardPackage) {
  return ['VIDEO','REEL','STORY','REVIEW'].includes(card.format) && card.platform !== 'MULTI_PLATFORM';
}

type Scope = { currency: string; deliverables: Pick<DealProposal['deliverables'][number], 'creatorId' | 'quantity' | 'contentType'>[] };
export function matchingPackages<T extends CreatorRateCardPackage>(channels: DealChannel[], proposal: Scope, cards: T[]) {
  const [unit] = proposal.deliverables;
  if (proposal.deliverables.length !== 1 || unit?.quantity !== 1 || proposal.currency !== 'VND') return [];
  const channel = channels.find(c => c.creatorId === unit.creatorId);
  const format = unit.contentType?.trim().toUpperCase().replace(/^VIDEO (ĐÁNH GIÁ|REVIEW)$/, 'REVIEW');
  return cards.filter(card => singlePackage(card) && card.platform === channel?.platform && card.format === format &&
    Number.isFinite(card.priceVnd) && card.priceVnd >= 0);
}

export function analyzePrice(proposal: DealProposal, previous: DealProposal | null, budget: CooperationBudget | null,
  card?: CreatorRateCardPackage, forecast?: { engagements?: number; impressions?: number }) {
  const { fee, currency } = proposal;
  const amount = (value: number) => money(value, currency);
  let change = wf('noEarlierQuote');
  if (previous && previous.currency === currency) {
    const diff = fee - previous.fee;
    const ratio = previous.fee > 0 ? ' (' + (diff > 0 ? '+' : '−') + percent(Math.abs(diff) * 100 / previous.fee) + ')' : '';
    change = diff === 0 ? wf('unchanged') : (diff > 0 ? wf('up') : wf('down')) + amount(Math.abs(diff)) + ratio;
  } else if (previous) change = wf('currencyMismatch');

  let rate = wf('noComparablePackage');
  let advice = wf('withinBudgetCheckDeliverablesAndTerms');
  if (card) {
    const diff = fee - card.priceVnd;
    const gap = card.priceVnd > 0 ? percent(Math.abs(diff) * 100 / card.priceVnd) : amount(Math.abs(diff));
    const comparison = diff === 0 ? wf('matchesRateCard') : (diff > 0 ? wf('higherBy') : wf('lowerBy')) + gap;
    rate = card.name + ' · ' + amount(card.priceVnd) + ' · ' + comparison;
    advice = diff > 0 ? wf('abovePackageBy') + card.name + ' ' + gap + wf('renegotiateOrCheckUsageRights')
      : wf('withinBudgetAndRateCardReadyTo');
  }

  let balance = wf('budgetUnavailable');
  const available = budget?.availableToInvite === undefined ? budget?.remainingBudget : budget.availableToInvite;
  if (budget?.currency === currency && available != null && Number.isFinite(available)) {
    const left = available - fee;
    if (left < 0) {
      balance = wf('overBudgetBy') + amount(-left);
      advice = wf('reduceByAtLeast') + amount(-left) + wf('toFitRemainingBudget');
    } else balance = left === 0 ? wf('exactBudget') : wf('remaining') + amount(left) + wf('afterConfirmation');
  } else advice = wf('checkRemainingBudgetBeforeConfirming');

  const cost = (total: number | undefined, scale: number, missing: string) =>
    total != null && Number.isFinite(total) && total > 0 ? amount(fee * scale / total) : missing;
  return { change, rate, balance, advice, cpe: cost(forecast?.engagements, 1, wf('insufficientEngagementData')),
    cpm: cost(forecast?.impressions, 1000, wf('insufficientImpressionData')) };
}
