import { wf, workflowLocale } from '../../i18n/workflow.ts';
import type { CooperationBudget, DealChannel, DealProposal } from '../../services/api/dealService';
import type { CreatorRateCardPackage } from '../../services/api/creatorPortalService';

const percent = (n: number) => n.toLocaleString(workflowLocale(), { maximumFractionDigits: 1 }) + '%';
const money = (n: number, currency: string) =>
  n.toLocaleString(workflowLocale(), { maximumFractionDigits: 2 }) + ' ' + (currency === 'VND' ? '₫' : currency);

export function matchingPackages(channels: DealChannel[], proposal: DealProposal, cards: CreatorRateCardPackage[]) {
  const [channel] = channels;
  const [unit] = proposal.deliverables;
  if (channels.length !== 1 || proposal.deliverables.length !== 1 || unit.quantity !== 1 ||
      unit.creatorId !== channel.creatorId || proposal.currency !== 'VND') return [];
  return cards.filter(card => card.platform === channel.platform && card.format === unit.contentType &&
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
