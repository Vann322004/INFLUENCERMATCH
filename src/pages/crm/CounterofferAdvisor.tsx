import { wf } from '../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { Card, Select, Space } from 'antd';
import { dealService, type CooperationBudget, type DealChannel, type DealProposal } from '../../services/api/dealService';
import type { CreatorRateCardPackage } from '../../services/api/creatorPortalService';
import { analyzePrice, matchingPackages } from './counterofferAnalysis';

export default function CounterofferAdvisor({ campaignId, channels, proposal, previous, cards }: {
  campaignId: string; channels: DealChannel[]; proposal: DealProposal; previous: DealProposal | null; cards: CreatorRateCardPackage[];
}) {
  useTranslation('outreach');
  const [budget, setBudget] = useState<CooperationBudget | null>(null);
  const [selected, setSelected] = useState<string>();
  useEffect(() => {
    let active = true;
    void dealService.budget(campaignId).then(data => {
      if (active) setBudget(data);
    }).catch(() => { if (active) setBudget(null); });
    return () => { active = false; };
  }, [campaignId]);
  const packages = matchingPackages(channels, proposal, cards);
  const card = packages.length === 1 ? packages[0] : packages.find(item => item.id === selected);
  const analysis = analyzePrice(proposal, previous, budget, card);
  return <Card size="small" title={wf('feeAnalysis')}>
    <Space orientation="vertical">
      <div><strong>{wf('previousProposal')}{previous && wf('version') + (previous.displayVersion ?? previous.revision)}:</strong> {analysis.change}</div>
      {packages.length > 1 && <Select aria-label={wf('comparePackage')} placeholder={wf('comparePackage')}
        style={{ width: '100%' }} value={card?.id} onChange={setSelected}
        options={packages.map(item => ({ value: item.id, label: item.name }))} />}
  <div><strong>{wf('creatorRateCard')}</strong> {packages.length > 1 && !card ? wf('selectPackage') : analysis.rate}</div>
      <div><strong>{wf('campaignBudgetLabel208')}</strong> {analysis.balance}</div>
      <div><strong>{wf('estimatedCPE')}</strong> {analysis.cpe}</div>
      <div><strong>{wf('estimatedCPM')}</strong> {analysis.cpm}</div>
      <div><strong>{wf('suggestion')}</strong> {analysis.advice}</div>
    </Space>
  </Card>;
}
