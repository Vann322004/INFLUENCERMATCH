import { targets } from './kpis';
import { wf, workflowLocale } from '../../i18n/workflow.ts';
import type { DealProposal, ProposalUnit } from '../../services/api/dealService';

export type AdjustKey = 'fee' | 'kpi' | 'schedule' | 'terms';

export function formatShortDateVn(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(workflowLocale(), {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: workflowLocale() === 'en-US' ? 'short' : '2-digit',
    year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
}

function sameChecklist(a: string[] = [], b: string[] = []): boolean {
  return a.length === b.length && a.every((item, idx) => item === b[idx]);
}

export function sameDeliverable(a: ProposalUnit, b: ProposalUnit): boolean {
  return (
    a.creatorId === b.creatorId &&
    a.contentType === b.contentType &&
    a.quantity === b.quantity &&
    formatShortDateVn(a.dueAt) === formatShortDateVn(b.dueAt) &&
    a.maxRevisionRounds === b.maxRevisionRounds &&
    sameChecklist(a.acceptanceChecklist ?? [], b.acceptanceChecklist ?? [])
  );
}

export interface DeliverableDiff {
  kind: 'ADDED' | 'REMOVED' | 'UPDATED' | 'UNCHANGED';
  label: string;
  detail?: string;
}

export interface ProposalComparisonResult {
  feeDiff: number;
  feePct: number | null;
  kpiDiff: number | null;
  kpiPct: number | null;
  feeChanged: boolean;
  kpiChanged: boolean;
  termsChanged: boolean;
  unitDiffs: DeliverableDiff[];
}

export function compareProposals(current: DealProposal, previous: DealProposal): ProposalComparisonResult {
  const feeDiff = current.fee - previous.fee;
  const feePct = previous.fee > 0 ? feeDiff * 100 / previous.fee : null;
  const kpiDiff = previous.kpiType && previous.kpiType === current.kpiType &&
    previous.kpiTarget != null && current.kpiTarget != null
    ? current.kpiTarget - previous.kpiTarget : null;
  const kpiPct = kpiDiff != null && previous.kpiTarget != null && previous.kpiTarget > 0
    ? kpiDiff * 100 / previous.kpiTarget : null;
  const feeChanged = feeDiff !== 0;

  const kpiChanged = JSON.stringify(targets(previous)) !== JSON.stringify(targets(current));

  const termsChanged = previous.terms.trim() !== current.terms.trim();

  const unitDiffs: DeliverableDiff[] = [];
  const usedPrev = new Set<number>();

  // Pass 1: exact creatorId + contentType match
  const matchedPrevIndex = new Array<number>(current.deliverables.length).fill(-1);
  current.deliverables.forEach((currUnit, cIdx) => {
    const idx = previous.deliverables.findIndex(
      (p, pIdx) =>
        !usedPrev.has(pIdx) &&
        p.creatorId === currUnit.creatorId &&
        p.contentType.trim() === currUnit.contentType.trim(),
    );
    if (idx !== -1) {
      usedPrev.add(idx);
      matchedPrevIndex[cIdx] = idx;
    }
  });

  // Pass 2: fallback match by creatorId if an existing deliverable's contentType was renamed
  current.deliverables.forEach((currUnit, cIdx) => {
    if (matchedPrevIndex[cIdx] !== -1) return;
    const idx = previous.deliverables.findIndex(
      (p, pIdx) => !usedPrev.has(pIdx) && p.creatorId === currUnit.creatorId,
    );
    if (idx !== -1) {
      usedPrev.add(idx);
      matchedPrevIndex[cIdx] = idx;
    }
  });

  current.deliverables.forEach((currUnit, cIdx) => {
    const prevIdx = matchedPrevIndex[cIdx];
    if (prevIdx === -1) {
      unitDiffs.push({
        kind: 'ADDED',
        label: `+ ${currUnit.quantity}x ${currUnit.contentType}`,
        detail: `${wf('due')} ${formatShortDateVn(currUnit.dueAt)} · ${wf('maxRevisions', { n: currUnit.maxRevisionRounds })}`,
      });
      return;
    }
    const prevUnit = previous.deliverables[prevIdx];
    if (sameDeliverable(prevUnit, currUnit)) {
      unitDiffs.push({
        kind: 'UNCHANGED',
        label: `${currUnit.quantity}x ${currUnit.contentType} (${wf('due')} ${formatShortDateVn(currUnit.dueAt)})`,
      });
      return;
    }
    const changes: string[] = [];
    if (prevUnit.contentType.trim() !== currUnit.contentType.trim()) {
      changes.push(`${wf('formatType')}: ${prevUnit.contentType} → ${currUnit.contentType}`);
    }
    if (prevUnit.quantity !== currUnit.quantity) changes.push(`${wf('shortQuantity')}: ${prevUnit.quantity} → ${currUnit.quantity}`);
    if (formatShortDateVn(prevUnit.dueAt) !== formatShortDateVn(currUnit.dueAt)) {
      changes.push(`${wf('due')}: ${formatShortDateVn(prevUnit.dueAt)} → ${formatShortDateVn(currUnit.dueAt)}`);
    }
    if (prevUnit.maxRevisionRounds !== currUnit.maxRevisionRounds) {
      changes.push(`${wf('revisionRounds')}: ${prevUnit.maxRevisionRounds} → ${currUnit.maxRevisionRounds}`);
    }
    if (!sameChecklist(prevUnit.acceptanceChecklist ?? [], currUnit.acceptanceChecklist ?? [])) {
      changes.push(wf('criteria') + ': ' + prevUnit.acceptanceChecklist.join('; ') + ' → ' + currUnit.acceptanceChecklist.join('; '));
    }
    unitDiffs.push({ kind: 'UPDATED', label: currUnit.contentType, detail: changes.join(' · ') });
  });

  previous.deliverables.forEach((prevUnit, pIdx) => {
    if (!usedPrev.has(pIdx)) {
      unitDiffs.push({ kind: 'REMOVED', label: `- ${prevUnit.quantity}x ${prevUnit.contentType}` });
    }
  });

  return { feeDiff, feePct, kpiDiff, kpiPct, feeChanged, kpiChanged, termsChanged, unitDiffs };
}

export function buildQuickAdjustmentFormValues(
  proposal: DealProposal,
  selected: readonly AdjustKey[],
  overrides: {
    fee?: number;
    kpis?: DealProposal['kpis'];
    kpiType?: DealProposal['kpiType'];
    kpiTarget?: number | null;
    dueDates?: string[];
    revisions?: number[];
    terms?: string;
    reason?: string;
  },
  toLocalDate: (iso: string) => string,
) {
  const nextFee = selected.includes('fee') ? Number(overrides.fee ?? proposal.fee) : proposal.fee;
  const nextKpiType = selected.includes('kpi') ? (overrides.kpiType ?? undefined) : (proposal.kpiType ?? undefined);
  const nextKpiTarget = selected.includes('kpi') ? (overrides.kpiTarget ?? null) : (proposal.kpiTarget ?? null);
  const baseTerms = selected.includes('terms') ? (overrides.terms ?? '').trim() : proposal.terms.trim();
  const note = (overrides.reason ?? '').trim();
  const nextTerms = note ? `${baseTerms}\n[${wf('adjustmentReason')}]: ${note}`.slice(0, 4000) : baseTerms;
  const units = proposal.deliverables.map((u, idx) => ({
    creatorId: u.creatorId,
    contentType: u.contentType,
    quantity: u.quantity,
    dueAt: selected.includes('schedule') ? (overrides.dueDates?.[idx] || toLocalDate(u.dueAt)) : toLocalDate(u.dueAt),
    maxRevisionRounds: selected.includes('schedule')
      ? (overrides.revisions?.[idx] ?? u.maxRevisionRounds)
      : u.maxRevisionRounds,
    checklist: u.acceptanceChecklist.join('\n'),
  }));
  return {
    fee: nextFee,
    terms: nextTerms,
    kpis: selected.includes('kpi') ? targets({kpis:overrides.kpis,kpiType:nextKpiType,kpiTarget:nextKpiTarget}) : targets(proposal),
    units,
  };
}
