import { wf, workflowLocale } from '../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import { Tag } from 'antd';
import type { Deal } from '../../services/api/dealService';
import { compareProposals } from './quickNegotiation';

export default function NegotiationSummary({ deal }: { deal: Deal }) {
  useTranslation('outreach');
  const current = deal.lastSentProposal ?? (deal.proposalDraft ? null : deal.proposal);
  if (!current) return null;
  const time = current.sentAt ?? current.createdAt;
  const sender = current.kind === 'COUNTEROFFER' ? wf('creatorLabel504') : wf('brand');
  const diff = deal.previousSentProposal && compareProposals(current, deal.previousSentProposal);
  const changes = diff && [
    diff.feeChanged && wf('fee'), diff.kpiChanged && 'KPI', diff.termsChanged && wf('terms'),
    diff.unitDiffs.some(u => u.kind !== 'UNCHANGED') && wf('deliverablesOrDeadline'),
  ].filter(Boolean).join(', ');
  return <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 12, marginBlock: 6 }}>
    <strong>{wf('negotiationRounds')}</strong>
    <Tag color="purple">{wf('brandLabel510')} {deal.brandResponseCount ?? '—'}</Tag>
    <Tag color="blue">{wf('creatorLabel511')} {deal.creatorResponseCount ?? '—'}</Tag>
    <span>{sender} {changes ? wf('revised') + changes : wf('sentProposal')}{time && ' · ' + new Date(time).toLocaleString(workflowLocale(), { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })}</span>
  </div>;
}
