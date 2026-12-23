import { targets, types, type Kpi } from './kpis';
import { wf } from '../../i18n/workflow.ts';
import type { Deal, ProposalUnit } from '../../services/api/dealService';

interface UnitForm { creatorId: string; contentType: string; quantity: number; dueAt: string; checklist: string; maxRevisionRounds: number }
export interface ProposalForm {
  fee: number;
  terms: string;
  units: UnitForm[];
  kpis?: Kpi[];
  kpiType?: string;
  kpiTarget?: number | null;
}

export function proposalPayload(values: ProposalForm, deal: Deal) {
  if (!Number.isSafeInteger(values.fee) || values.fee <= 0 || !values.terms?.trim() || values.terms.trim().length > 4000) throw new Error(wf('enterAValidVNDFeeAndTerms'));
  const kpis = targets(values).map(({type,target}) => ({type,target}));
  if (kpis.length > 5 || new Set(kpis.map(k => k.type)).size !== kpis.length ||
      kpis.some(k => !types.some(type => type === k.type) || !Number.isSafeInteger(k.target) || k.target <= 0))
    throw new Error(wf('selectKPITypeAndAPositiveInteger'));
  if (!values.units?.length || values.units.length > 100) throw new Error(wf('specifyToDeliverables'));
  const deliverables: ProposalUnit[] = values.units.map(unit => {
    const acceptanceChecklist = unit.checklist?.split('\n').map(line => line.trim()).filter(Boolean) ?? [];
    const due = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(unit.dueAt ?? '') ? new Date(unit.dueAt + ':00+07:00') : new Date(NaN);
    if (!deal.channels.some(channel => channel.creatorId === unit.creatorId) || !unit.contentType?.trim() || unit.contentType.trim().length > 100
      || !Number.isInteger(unit.quantity) || unit.quantity < 1 || unit.quantity > 100 || !Number.isFinite(due.getTime())
      || !Number.isInteger(unit.maxRevisionRounds) || unit.maxRevisionRounds < 0 || unit.maxRevisionRounds > 10
      || !acceptanceChecklist.length || acceptanceChecklist.length > 50 || acceptanceChecklist.some(line => line.length > 500)
      || new Set(acceptanceChecklist).size !== acceptanceChecklist.length) throw new Error(wf('checkEachChannelDeadlineQuantityAndCriteria'));
    return { creatorId: unit.creatorId, contentType: unit.contentType.trim(), quantity: unit.quantity, dueAt: due.toISOString(), acceptanceChecklist, maxRevisionRounds: unit.maxRevisionRounds };
  });
  if (deliverables.reduce((sum, unit) => sum + unit.quantity, 0) > 1000 || deal.channels.some(channel => !deliverables.some(unit => unit.creatorId === channel.creatorId))) throw new Error(wf('includeEachChannelMaximumTotalQuantityIs'));
  return {
    expectedRevision: deal.revision,
    fee: values.fee,
    currency: 'VND',
    terms: values.terms.trim(),
    deliverables,
    kpis,
  };
}


export const localDate = (value: string) => {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const get = (name: string) => parts.find(part => part.type === name)?.value;
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
};

export const invitationTemplates = {
  review: {
    get label() { return wf('reviewVideo'); },
    fee: 2_000_000,
    kpis: [{ type:'VIEWS', target:10_000 }, { type:'LIKES', target:500 }, { type:'COMMENTS', target:50 }],
    dueDays: 7,
    get terms() { return wf('shareAnHonestProductReviewSubmitA'); },
    get checklist() { return [wf('showProductClearly'), wf('describeYourExperience'), wf('mentionTheCorrectBrand')]; },
  },
  unboxing: {
    get label() { return wf('unboxingVideo'); },
    fee: 1_500_000,
    kpis: [{ type:'VIEWS', target:8_000 }, { type:'LIKES', target:400 }, { type:'SHARES', target:40 }],
    dueDays: 5,
    get terms() { return wf('filmTheUnboxingAndIntroduceTheProducts'); },
    get checklist() { return [wf('showPackagingClearly'), wf('showUnboxing'), wf('introduceIncludedProducts')]; },
  },
  tutorial: {
    get label() { return wf('tutorialVideo'); },
    fee: 2_500_000,
    kpis: [{ type:'VIEWS', target:15_000 }, { type:'LIKES', target:750 }, { type:'CLICKS', target:150 }],
    dueDays: 7,
    get terms() { return wf('followTheCampaignBriefSubmitADraft'); },
    get checklist() { return [wf('showStepsInOrder'), wf('showActionsClearly'), wf('followBriefAccurately')]; },
  },
} as const;

export type InvitationTemplateId = keyof typeof invitationTemplates;

export function invitationTemplateValues(
  templateId: InvitationTemplateId, channels: Deal['channels'], now = Date.now(),
): ProposalForm {
  const template = invitationTemplates[templateId];
  const dueDate = localDate(new Date(now + template.dueDays * 86_400_000).toISOString()).slice(0, 10);
  return {
    fee: template.fee,
    terms: template.terms,
    kpis: template.kpis.map(kpi => ({ ...kpi })),
    units: channels.map(({ creatorId }) => ({
      creatorId,
      contentType: template.label,
      quantity: 1,
      dueAt: dueDate + 'T18:00',
      checklist: template.checklist.join('\n'),
      maxRevisionRounds: 1,
    })),
  };
}
