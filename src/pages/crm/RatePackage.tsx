import { useState } from 'react';
import { Button, Select, Tag } from 'antd';
import type { Deal } from '../../services/api/dealService';
import type { ProposalForm } from './proposalForm';
import type { CreatorRateCardPackage } from '../../services/api/creatorPortalService';
import { wf, workflowMoney as money } from '../../i18n/workflow';

export type Rate = CreatorRateCardPackage & { key: string; sources: string[] };
type Unit = ProposalForm['units'][number];

export function PackageInfo({ card, full = false }: { card: Rate; full?: boolean }) {
  return <>
    <div className="rc-line"><strong>{card.name}</strong>{card.isPopular && <Tag color="purple">{wf('rcPopular')}</Tag>}</div>
    <small>{card.platform} · {card.format}</small>
    <b className="rc-price">{money(card.priceVnd)}</b>
    {full && card.description && <p>{card.description}</p>}
    {full && !!card.deliverables?.length && <ul>{card.deliverables.map((line,i) => <li key={i}>{line}</li>)}</ul>}
    <div>{wf('rcTime', { days: card.turnaroundDays })} · {wf('rcRights', { days: card.usageRightsDays })}</div>
  </>;
}

function deliveryDate(days: number) {
  const date = new Date(Date.now() + days * 86400000);
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(date) + 'T18:00';
}

export function ApplyPreview({ card, deal, values, apply, back }: {
  card: Rate; deal: Deal; values: ProposalForm; apply: (next: ProposalForm) => void; back: () => void;
}) {
  const units = values.units;
  const channels = deal.channels.filter(c => card.sources.includes(c.creatorId) && c.platform === card.platform);
  const [index, choose] = useState<number | undefined>(units.length === 1 ? 0 : undefined);
  const [target, setTarget] = useState<string>();
  const unit = index == null ? undefined : units[index];
  const channel = channels.find(c => c.creatorId === (target ?? unit?.creatorId)) ?? (channels.length === 1 ? channels[0] : undefined);
  const rights = wf('rcRights', { days: card.usageRightsDays });
  const terms = (values.terms ?? '').split('\n').includes(rights) ? values.terms : [values.terms, rights].filter(Boolean).join('\n');
  const updated: Unit | undefined = unit && channel && {
    ...unit, creatorId: channel.creatorId, contentType: card.format, quantity: 1,
    dueAt: deliveryDate(card.turnaroundDays), maxRevisionRounds: unit.maxRevisionRounds ?? 1,
    checklist: card.deliverables?.join('\n') || unit.checklist,
  };
  const name = (id: string) => deal.channels.find(c => c.creatorId === id)?.username;
  const changes = updated && unit ? [
    [wf('totalFeeVND'), values.fee == null ? '' : money(values.fee), money(card.priceVnd)],
    [wf('rcChannel'), name(unit.creatorId), name(updated.creatorId)],
    [wf('rcFormat'), unit.contentType, updated.contentType],
    [wf('rcQuantity'), unit.quantity, updated.quantity],
    [wf('deliveryDeadline'), unit.dueAt?.replace('T',' '), updated.dueAt.replace('T',' ')],
    [wf('rcRequirements'), unit.checklist, updated.checklist],
    [wf('rcTerms'), values.terms, terms],
  ].filter(([,a,b]) => a !== b) : [];
  return <section className="rc-box">
    <strong>{wf('rcPreview', { name: card.name })}</strong>
    {units.length > 1 && <Select placeholder={wf('rcTarget')} aria-label={wf('rcTarget')} value={index}
      onChange={i => { choose(i); setTarget(undefined); }}
      options={units.map((u,i) => ({ value:i, label:[i+1, name(u.creatorId), u.contentType].join(' · ') }))} />}
    {channels.length > 1 && <Select placeholder={wf('rcChannel')} value={channel?.creatorId} onChange={setTarget}
      options={channels.map(c => ({ value:c.creatorId, label:c.username }))} />}
    {changes.map(([label,a,b]) => <div key={label} className="rc-change"><b>{label}</b><span>{a || '—'} → {b}</span></div>)}
    <small>{wf('rcKeep')}</small>
    <div className="rc-actions"><Button onClick={back}>{wf('rcCancel')}</Button>
      <Button type="primary" disabled={!updated} onClick={() => updated && apply({
        ...values, fee: card.priceVnd, terms, units: units.map((u,i) => i === index ? updated : u),
      })}>{wf('rcConfirm')}</Button></div>
  </section>;
}
