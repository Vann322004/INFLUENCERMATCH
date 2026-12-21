import { Button, Input, InputNumber, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import type { CampaignPlatform, CampaignPlanningFields } from '../../../../types/api/campaign.types';
type Deliverables = NonNullable<CampaignPlanningFields['deliverables']>;
export default function CampaignDeliverablesEditor({ value, onChange, platforms }: { value: Deliverables; onChange: (value: Deliverables) => void; platforms: string[] }) {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');
  const update = (index: number, patch: Partial<Deliverables[number]>) => onChange(value.map((item, i) => i === index ? { ...item, ...patch } : item));
  return <section className="ccreate-card ccreate-deliverables"><h3>{isEn ? 'Expected Campaign Deliverables' : 'Ấn phẩm dự kiến của chiến dịch'}</h3>
    {value.map((item, index) => <div className="workflow-deliverable" key={index}>
      <Select aria-label={isEn ? `Deliverable platform ${index + 1}` : `Nền tảng ấn phẩm ${index + 1}`} value={item.platform} options={platforms.map(platform => ({ value: platform.toUpperCase(), label: platform }))} onChange={platform => update(index, { platform })} />
      <Input aria-label={isEn ? `Deliverable content ${index + 1}` : `Nội dung ấn phẩm ${index + 1}`} placeholder={isEn ? 'Content type, e.g. review video' : 'Loại nội dung, ví dụ: video đánh giá'} maxLength={100} value={item.contentType} onChange={e => update(index, { contentType: e.target.value })} />
      <InputNumber aria-label={isEn ? `Deliverable quantity ${index + 1}` : `Số lượng ấn phẩm ${index + 1}`} min={1} precision={0} value={item.quantity} onChange={quantity => update(index, { quantity: quantity ?? 1 })} />
      <Button onClick={() => onChange(value.filter((_, i) => i !== index))}>{isEn ? 'Remove' : 'Bỏ'}</Button>
    </div>)}
    <Button disabled={!platforms.length} onClick={() => onChange([...value, { platform: platforms[0].toUpperCase() as CampaignPlatform, contentType: '', quantity: 1 }])}>{isEn ? 'Add deliverable' : 'Thêm ấn phẩm'}</Button>
  </section>;
}
