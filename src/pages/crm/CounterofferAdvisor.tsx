import { useEffect, useState } from 'react';
import { Card, Select, Space } from 'antd';
import { dealService, type CooperationBudget, type DealChannel, type DealProposal } from '../../services/api/dealService';
import type { CreatorRateCardPackage } from '../../services/api/creatorPortalService';
import { analyzePrice, matchingPackages } from './counterofferAnalysis';

export default function CounterofferAdvisor({ campaignId, channels, proposal, previous, cards }: {
  campaignId: string; channels: DealChannel[]; proposal: DealProposal; previous: DealProposal | null; cards: CreatorRateCardPackage[];
}) {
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
  return <Card size="small" title="Phân tích đề xuất giá">
    <Space orientation="vertical">
      <div><strong>So với đề xuất trước{previous && ' · Bản ' + previous.revision}:</strong> {analysis.change}</div>
      {packages.length > 1 && <Select aria-label="Chọn gói đối chiếu" placeholder="Chọn gói đối chiếu"
        style={{ width: '100%' }} value={card?.id} onChange={setSelected}
        options={packages.map(item => ({ value: item.id, label: item.name }))} />}
  <div><strong>Bảng giá nhà sáng tạo:</strong> {packages.length > 1 && !card ? 'Chờ chọn gói đối chiếu' : analysis.rate}</div>
      <div><strong>Ngân sách chiến dịch:</strong> {analysis.balance}</div>
      <div><strong>CPE dự kiến:</strong> {analysis.cpe}</div>
      <div><strong>CPM dự kiến:</strong> {analysis.cpm}</div>
      <div><strong>Gợi ý:</strong> {analysis.advice}</div>
    </Space>
  </Card>;
}
