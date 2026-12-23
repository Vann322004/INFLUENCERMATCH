import { wf, workflowMoney as money } from '../../i18n/workflow';
import type { Deal, DealHistory } from '../../services/api/dealService';
import { priceDifference } from './counterofferAnalysis';

export default function CounterofferFees({ deal, history }: { deal: Deal; history: DealHistory }) {
  const current = deal.proposal?.kind === 'COUNTEROFFER' ? deal.proposal : undefined;
  const prior = current && [deal.previousSentProposal, ...(history.proposals ?? []).filter(p => p.sentAt)]
    .filter(p => p && p.kind === 'OFFER' && p.currency === current.currency && p.revision < current.revision)
    .sort((a,b) => b!.revision - a!.revision)[0];
  return current && <section className="rc-box rc-analysis">
    <strong className="rc-heading">{wf('rcAnalysis')}</strong>
    {prior && <div className="rc-line">{wf('rcPrevious')}<b>{money(prior.fee)}</b></div>}
    <div className="rc-line">{wf('rcCurrent')}<b>{money(current.fee)}</b></div>
    {prior && <div className="rc-line">{wf('rcVsPrevious')}<b>{current.fee === prior.fee ? wf('unchanged') :
      (current.fee > prior.fee ? '+' : '−') + priceDifference(current.fee, prior.fee)}</b></div>}
  </section>;
}
