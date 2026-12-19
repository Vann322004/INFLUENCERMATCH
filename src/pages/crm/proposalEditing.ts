import { wf } from '../../i18n/workflow.ts';
import { createContext, useContext, useEffect, useRef } from 'react';
import { App } from 'antd';
import type { Deal } from '../../services/api/dealService';
import { localDate, proposalPayload, type ProposalForm } from './proposalForm';

export const ProposalGuard = createContext<{ current: boolean } | null>(null);

export function useProposalClose() {
  const pending = useRef(false);
  const { modal } = App.useApp();
  const close = (discard: () => void) => {
    if (!pending.current) return discard();
    modal.confirm({
      title: wf('discardYourUnsentChanges'),
      okText: wf('discard'), cancelText: wf('keepEditing'),
      onOk: discard,
    });
  };
  return { pending, close };
}

export function useUnsavedProposal(dirty: boolean) {
  const pending = useContext(ProposalGuard);
  useEffect(() => {
    if (!pending) return;
    pending.current = dirty;
    return () => { pending.current = false; };
  }, [pending, dirty]);
}

export function proposalEditState(deal: Deal, values: ProposalForm | undefined, original = deal.proposal) {
  if (!values || !original) return { changed: false, valid: false };
  const prior = {
    fee: original.fee, terms: original.terms, kpiType: original.kpiType ?? undefined,
    kpiTarget: original.kpiTarget ?? null,
    units: original.deliverables.map(unit => ({
      ...unit, dueAt: localDate(unit.dueAt), checklist: (unit.acceptanceChecklist ?? []).join('\n'),
    })),
  };
  let current;
  try {
    current = proposalPayload(values, deal);
  } catch {
    return { valid: false, changed: true };
  }
  try {
    return { valid: true, changed: JSON.stringify(current) !== JSON.stringify(proposalPayload(prior, deal)) };
  } catch {
    // A valid replacement may repair a legacy offer that lacks a checklist.
    return { valid: true, changed: true };
  }
}
