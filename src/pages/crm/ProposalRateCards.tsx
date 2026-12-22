import { useEffect, useState } from 'react';
import { Button, ConfigProvider, Grid, Modal, Skeleton, type FormInstance } from 'antd';
import { RobotOutlined, TagsOutlined } from '@ant-design/icons';
import { useCopilotContext } from '../../features/copilot';
import { wf, workflowMoney as money } from '../../i18n/workflow';
import { creatorPortalService } from '../../services/api/creatorPortalService';
import type { Deal, DealHistory } from '../../services/api/dealService';
import type { ProposalForm } from './proposalForm';
import { matchingPackages, priceDifference, singlePackage } from './counterofferAnalysis';
import { PackageInfo, ApplyPreview, type Rate } from './RatePackage';
import './ProposalRateCards.css';

type Unit = ProposalForm['units'][number];

function useCatalog(deal: Deal, enabled: boolean, version?: string) {
  const [reload, refresh] = useState(0);
  const [result, setResult] = useState<{ cards: Rate[]; failed: boolean; version?: string }>();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const ids = [...new Set(deal.channels.map(c => c.creatorId))];
    void Promise.allSettled(ids.map(id => creatorPortalService.loadProposalRates(id, controller.signal)))
      .then(responses => {
        if (controller.signal.aborted) return;
        const catalog = new Map<string, Rate>();
        responses.forEach((response, i) => {
          if (response.status !== 'fulfilled') return;
          for (const card of response.value) {
            // Channels linked to the same profile return the same public packages.
            const key = JSON.stringify(card);
            const entry = catalog.get(key) ?? { ...card, key, sources: [] as string[] };
            entry.sources.push(ids[i]);
            catalog.set(key, entry);
          }
        });
        setResult({ version, cards: [...catalog.values()], failed: responses.some(r => r.status === 'rejected') });
      });
    return () => controller.abort();
  }, [deal.channels, enabled, reload, version]);
  return { result: result?.version === version ? result : undefined, retry: () => { setResult(undefined); refresh(n => n + 1); } };
}

function difference(fee: number, base: number) {
  if (fee === base) return wf('rcEqual');
  return wf(fee > base ? 'rcHigher' : 'rcLower', { amount: priceDifference(fee, base) });
}

export function useProposalRates(deal: Deal, history: DealHistory, form: FormInstance<ProposalForm>,
  values: ProposalForm | undefined, enabled: boolean, editable: boolean, dirty: () => void, budget: number | null, version?: string) {
  const { result, retry } = useCatalog(deal, enabled, version);
  const desktop = Grid.useBreakpoint().md;
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [reference, select] = useState<string>();
  const [preview, setPreview] = useState<string>();
  const copilot = useCopilotContext();
  const currentChannel = deal.channels.find(channel => channel.creatorId === values?.units?.[0]?.creatorId) ?? deal.channels[0];
  const preferred = (card: Rate) => card.platform === currentChannel?.platform && card.sources.includes(currentChannel.creatorId);
  const cards = [...(result?.cards ?? [])].sort((a,b) => Number(preferred(b)) - Number(preferred(a)));
  const units = values?.units ?? [];
  const compatible = (items: Pick<Unit,'creatorId'|'quantity'|'contentType'>[], currency: string) =>
    matchingPackages(deal.channels, { currency, deliverables: items }, cards)
      .filter(c => c.sources.includes(items[0]?.creatorId));
  const pick = (options: Rate[]) => options.find(c => c.key === reference) ?? (options.length === 1 ? options[0] : undefined);
  const matches = compatible(units, deal.proposal?.currency ?? 'VND');
  const base = pick(matches);
  const current = deal.proposal?.kind === 'COUNTEROFFER' ? deal.proposal : undefined;
  const publishedBase = current && pick(compatible(current.deliverables, current.currency));
  const prior = current && [deal.previousSentProposal, ...(history.proposals ?? []).filter(p => p.sentAt)]
    .filter(p => p && p.kind === 'OFFER' && p.currency === current.currency && p.revision < current.revision)
    .sort((a,b) => b!.revision - a!.revision)[0];
  const chosen = cards.find(c => c.key === reference);
  const featured = base ?? chosen ?? matches[0] ?? cards.find(c => preferred(c) && c.isPopular) ?? cards.find(preferred) ?? cards.find(c => c.isPopular) ?? cards[0];
  const pending = cards.find(c => c.key === preview);
  const show = () => { setFilter(''); setPreview(undefined); setOpen(true); retry(); };
  const close = () => { setOpen(false); setPreview(undefined); };
  const retryLine = result?.failed && <div role="alert">{wf('rcFailed')} <Button size="small" onClick={retry}>{wf('retry')}</Button></div>;
  const view = <Button onClick={show}>{wf('rcView', { count: cards.length })}</Button>;
  const empty = !result ? <Skeleton active paragraph={{ rows:2 }} /> : !cards.length && !result.failed && <span>{wf('rcEmpty')}</span>;
  const panel = <section className="rc-box rc-panel">
    <strong className="rc-heading"><TagsOutlined /> {wf('rcTitle')}</strong>
    {empty}{retryLine}
    {featured && <>
      <PackageInfo card={featured}/>
      {!base && <small>{wf(matches.length > 1 ? 'rcChoose' : 'rcUnmatched')}</small>}
      {view}
    </>}
  </section>;
  const note = base && typeof values?.fee === 'number' && <div aria-live="polite"
    className={'rc-note ' + (values.fee === base.priceVnd ? 'rc-equal' : values.fee < base.priceVnd ? 'rc-low' : '')}>
    {difference(values.fee, base.priceVnd)}<br/>{wf('rcReference')} {money(base.priceVnd)}
  </div>;
  const analysis = current && <section className="rc-box rc-analysis">
    <strong className="rc-heading">{wf('rcAnalysis')}</strong>
    <div className="rc-line">{wf('rcTitle')}<b>{publishedBase ? money(publishedBase.priceVnd) : '—'}</b></div>
    {prior && <div className="rc-line">{wf('rcPrevious')}<b>{money(prior.fee)}</b></div>}
    <div className="rc-line">{wf('rcCurrent')}<b>{money(current.fee)}</b></div>
    {publishedBase && <div className="rc-line">{wf('rcVsRate')}<b>{difference(current.fee, publishedBase.priceVnd)}</b></div>}
    {prior && <div className="rc-line">{wf('rcVsPrevious')}<b>{current.fee === prior.fee ? wf('unchanged') :
      (current.fee > prior.fee ? '+' : '−') + priceDifference(current.fee, prior.fee)}</b></div>}
    <div className="rc-actions">{featured && view}{copilot && <Button icon={<RobotOutlined />} onClick={e => copilot.launch(e.currentTarget)}>{wf('rcAsk')}</Button>}</div>
  </section>;
  const modal = <Modal open={open} title={wf('rcTitle')} footer={null} width={620} onCancel={close}
    styles={{ body: { maxHeight:'72dvh', overflowY:'auto', paddingInline: 2 } }}>
    <div className="rc-catalog">
      <small>{deal.channels.map(c => c.platform + ' · @' + c.username).join(' / ')}</small>
      {empty}{retryLine}
      {pending && editable && values ? <ApplyPreview card={pending} deal={deal} values={values}
        back={() => setPreview(undefined)} apply={next => {
          form.setFieldsValue(next); dirty(); select(pending.key); close();
        }}/> : <>
        {!!cards.length && <div className="rc-actions">
          {['', ...new Set(cards.map(c => c.platform))].map(platform =>
            <Button key={platform} type={platform === filter ? 'primary' : 'default'}
              onClick={() => setFilter(platform)}>{platform || wf('rcAll')}</Button>)}
        </div>}
        {cards.filter(c => !filter || filter === c.platform).map(card => {
          const channels = deal.channels.filter(c => card.sources.includes(c.creatorId) && c.platform === card.platform);
          const canFill = singlePackage(card) && channels.length > 0 && units.length > 0;
          return <section key={card.key} className="rc-box">
            <PackageInfo card={card} full/>
            {!!channels.length && <small>{channels.map(c => '@' + c.username).join(' · ')}</small>}
            {budget != null && card.priceVnd > budget && <span className="rc-low">{wf('feeOver', {
              amount: money(card.priceVnd - budget), limit: money(budget),
            })}</span>}
            {editable && !canFill && <small>{wf('rcPriceOnly')}</small>}
            <div className="rc-actions">
              {matches.includes(card) && <Button type="link" onClick={() => { select(card.key); close(); }}>{wf('rcSelect')}</Button>}
              {editable && <>
                <Button onClick={() => { form.setFieldValue('fee', card.priceVnd); dirty(); select(card.key); close(); }}>{wf('rcFee')}</Button>
                {canFill && <Button type="primary" onClick={() => setPreview(card.key)}>{wf('rcPackage')}</Button>}
              </>}
            </div>
          </section>;
        })}
      </>}
    </div>
  </Modal>;
  return { modal, analysis, note, desktop: desktop && panel,
    mobile: !desktop && <ConfigProvider componentDisabled={false}>{panel}</ConfigProvider> };
}
