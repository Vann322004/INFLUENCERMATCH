import { wf, workflowLocale, workflowMoney } from '../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { HistoryOutlined } from '@ant-design/icons';
import type { DealHistory } from '../../services/api/dealService';

const labels: Record<string, string> = {
  get DEAL_CREATED() { return wf('prepareInvitation'); },
  get CONNECT_REQUEST_SENT() { return wf('sendConnectionRequest'); },
  get CONNECT_REQUEST_WITHDRAWN() { return wf('withdrawConnectionRequest'); },
  get CONNECT_INTERESTED() { return wf('interestedInConnecting'); },
  get CONNECT_DECLINED() { return wf('declineConnectionRequest'); },
  get OFFER() { return wf('updateProposal'); },
  get COUNTEROFFER() { return wf('proposeChanges'); },
  get PROPOSAL_ACCEPTED() { return wf('acceptProposalLabel583'); },
  get DEAL_DECLINED() { return wf('declineProposal'); },
  get INVITATION_CREATED() { return wf('issueInvitation'); },
  get DEAL_CONFIRMED() { return wf('confirmCollaboration'); },
  get DEAL_CANCEL() { return wf('cancelDeal'); },
  get DEAL_START() { return wf('startCollaboration'); },
  get DEAL_CANCELLED() { return wf('cancelDeal'); },
};

const kocActions = new Set(['COUNTEROFFER', 'PROPOSAL_ACCEPTED', 'DEAL_DECLINED', 'CONNECT_INTERESTED', 'CONNECT_DECLINED']);
const kpiLabels: Record<string, string> = { get VIEWS() { return wf('views'); }, get CLICKS() { return wf('clicks'); }, get LIKES() { return wf('likes'); }, get COMMENTS() { return wf('comments'); }, get SHARES() { return wf('shares'); } };

const formatShortTime = (iso: string) => {
  const d = new Date(iso);
  const dd = d.toLocaleDateString(workflowLocale(), { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' });
  const hh = d.toLocaleTimeString(workflowLocale(), { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
  return `${dd} · ${hh}`;
};

export default function ProposalHistory({ history }: { history: DealHistory }) {
  useTranslation('outreach');
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const show = () => {
      setExpanded(true);
      requestAnimationFrame(() => document.querySelector('.contact-compose-body .contact-history-card')?.scrollIntoView({block:'nearest'}));
    };
    window.addEventListener('crm:show-history', show);
    return () => window.removeEventListener('crm:show-history', show);
  }, []);
  const events = [...history.events].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const visibleEvents = expanded ? events : events.slice(0, 3);
  const proposalByRevision = new Map(history.proposals.map(p => [p.revision, p]));

  return (
    <section className="contact-history-card">
      <div className="contact-history-head">
        <span className="contact-history-title"><HistoryOutlined /> {wf('negotiationHistory')}</span>
        {events.length > 0 && (
          <button type="button" className="contact-history-toggle" onClick={() => setExpanded(prev => !prev)}>
            {expanded ? wf('collapse') : wf('viewAll', { v0: events.length })}
          </button>
        )}
      </div>

      {visibleEvents.length > 0 ? (
        <ul className={`contact-history-list${expanded ? ' is-expanded' : ''}`}>
          {visibleEvents.map((event, index) => {
            const isKoc = kocActions.has(event.action);
            const proposal = proposalByRevision.get(event.revision);
            const fee = proposal?.fee;
            const actionText = labels[event.action] ?? wf('updateDeal');
            return (
              <li key={index} className="contact-history-row">
                <div className="contact-history-row-main">
                  <span className={`contact-history-actor ${isKoc ? 'is-koc' : 'is-brand'}`}>
                    {isKoc ? wf('creatorLabel504') : wf('brand')}
                  </span>
                  <span className="contact-history-desc">
                    {actionText}{proposal?.displayVersion != null && <> {wf('versionLabel592')} {proposal.displayVersion})</>}
                    {fee != null && ['OFFER', 'COUNTEROFFER', 'PROPOSAL_ACCEPTED'].includes(event.action)
                      ? ` · ${workflowMoney(fee)}`
                      : ''}
                  </span>
                  <time className="contact-history-time">{formatShortTime(event.createdAt)}</time>
                </div>
                {expanded && (
                  <>
                    {event.metadata?.agreementSource && (
                      <p className="contact-history-sub">
                        {event.metadata.agreementSource === 'PORTAL' ? wf('creatorAcceptedOnInfluencerMatchLabel593') : wf('externalAgreement')}
                        {event.metadata.evidenceSource ? ` · ${event.metadata.evidenceSource}` : ''}
                      </p>
                    )}
                    {event.metadata?.evidenceDescription && <p className="contact-history-sub">{event.metadata.evidenceDescription}</p>}
                    {event.metadata?.evidenceUrl?.startsWith('https://') && (
                      <a className="contact-history-sub" href={event.metadata.evidenceUrl} target="_blank" rel="noopener noreferrer">
                        {wf('viewAgreementEvidence')}
                      </a>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="contact-history-empty">{wf('noEventsYet')}</p>
      )}

      {expanded && history.proposals.length > 0 && (
        <div className="contact-history-proposals">
          {history.proposals.map(proposal => (
            <p key={proposal.revision}>
              {proposal.sentAt === null ? wf('draft') : wf('versionLabel290') + ' ' + (proposal.displayVersion ?? proposal.revision)} · {formatShortTime(proposal.sentAt ?? proposal.createdAt)} · {proposal.kind === 'COUNTEROFFER' ? wf('creatorProposal') : wf('brandProposal')} · {workflowMoney(proposal.fee)}
              {proposal.kpiType && proposal.kpiTarget != null
                ? wf('kpi', { v0: kpiLabels[proposal.kpiType] ?? proposal.kpiType, v1: proposal.kpiTarget.toLocaleString(workflowLocale()) })
                : wf('noKPICommitmentLabel599')}
              <br />{proposal.terms}
              {proposal.deliverables.map((item, index) => <span key={index}>
                <br />{item.quantity} {wf('times')} {item.contentType} · {formatShortTime(item.dueAt)} · {item.maxRevisionRounds} {wf('revisionRoundsLabel601')}
                <br />{item.acceptanceChecklist?.join(' · ')}
              </span>)}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
