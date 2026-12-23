import { targets } from './kpis';
import { wf, workflowLocale, workflowMoney } from '../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import { Tag } from 'antd';
import type { DealProposal } from '../../services/api/dealService';
import { compareProposals } from './quickNegotiation';

function delta(value: number, pct: number | null, money = false) {
  const signed = (n: number) => n.toLocaleString(workflowLocale(), { signDisplay: 'exceptZero', maximumFractionDigits: 2 });
  const amount = money ? (value > 0 ? '+' : '') + workflowMoney(value) : signed(value);
  return <span style={{ color: value > 0 ? 'var(--im-accent-text)' : 'var(--im-warning, #c45a08)', fontWeight: 600 }}>
    ({amount}{pct != null && ', ' + signed(pct) + '%'})
  </span>;
}

const kpiLabels: Record<string, string> = {
  get VIEWS() { return wf('views'); },
  get CLICKS() { return wf('clicks'); },
  get LIKES() { return wf('likes'); },
  get COMMENTS() { return wf('comments'); },
  get SHARES() { return wf('shares'); },
};

export default function ProposalComparison({
  current,
  previous,
  brandBudgetRemaining,
}: {
  current: DealProposal;
  previous?: DealProposal | null;
  brandBudgetRemaining?: number | null;
}) {
  useTranslation('outreach');
  if (!previous) return null;

  const { feeDiff, feePct, feeChanged, kpiChanged, termsChanged, unitDiffs } = compareProposals(current, previous);

  const old = new Map(targets(previous).map(k => [k.type,k.target]));
  const next = new Map(targets(current).map(k => [k.type,k.target]));
  const en = workflowLocale().startsWith('en');

  const changedUnits = unitDiffs.filter(u => u.kind !== 'UNCHANGED');
  if (!feeChanged && !kpiChanged && !termsChanged && !changedUnits.length) return null;

  return (
    <div
      style={{
        padding: '12px 14px',
        borderRadius: 10,
        border: '1px solid var(--im-accent-soft-border)',
        background: 'var(--im-surface)',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <strong style={{ fontSize: 13, color: 'var(--im-success)' }}>
          {wf('changesVersion')} {previous.displayVersion ?? previous.revision} {wf('versionLabel521')} {current.displayVersion ?? current.revision} ({current.kind === 'COUNTEROFFER' ? wf('creatorRevision') : wf('brandProposal')})
        </strong>
      </div>

      {feeChanged && (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12.5 }}>
          <Tag color={feeDiff > 0 ? 'orange' : 'green'} style={{ margin: 0 }}>{wf('feeLabel524')}</Tag>
          <span style={{ color: 'var(--im-text-2)', textDecoration: 'line-through' }}>{workflowMoney(previous.fee)}</span>
          <span>→</span>
          <strong style={{ color: 'var(--im-success)' }}>{workflowMoney(current.fee)}</strong>
          {delta(feeDiff, feePct, true)}
          {brandBudgetRemaining != null && (
            <span style={{ color: 'var(--im-text-2)' }}>
              {wf('availableBudget')} <strong>{workflowMoney(Math.max(0, brandBudgetRemaining))}</strong>
            </span>
          )}
        </div>
      )}

      {kpiChanged && [...new Set([...old.keys(), ...next.keys()])].map(type => {
        const before = old.get(type), after = next.get(type);
        return <div key={type} style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          <Tag color="blue">{kpiLabels[type] ?? type}</Tag>
          {before?.toLocaleString(workflowLocale()) ?? '—'} → <strong>{after?.toLocaleString(workflowLocale()) ?? '—'}</strong>
          {before == null ? (en ? 'Added' : 'Thêm mới') : after == null ? (en ? 'Removed' : 'Đã bỏ') :
            before === after ? (en ? 'Unchanged' : 'Giữ nguyên') : delta(after-before,before > 0 ? (after-before)*100/before : null)}
        </div>;
      })}

      {changedUnits.map((u, idx) => (
        <div key={idx} style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12.5 }}>
          <Tag color={u.kind === 'ADDED' ? 'green' : u.kind === 'REMOVED' ? 'red' : 'purple'} style={{ margin: 0 }}>
            {u.kind === 'ADDED' ? wf('added') : u.kind === 'REMOVED' ? wf('removed') : wf('changed')}
          </Tag>
          <strong>{u.label}</strong>
          {u.detail && <span style={{ color: 'var(--im-text-2)' }}>{u.detail}</span>}
        </div>
      ))}

      {termsChanged && (
        <div style={{ fontSize: 12.5 }}>
          <Tag color="geekblue" style={{ marginRight: 8 }}>{wf('termsLabel529')}</Tag>
          <span style={{ color: 'var(--im-text-2)', overflowWrap: 'anywhere' }}>{previous.terms}</span>
          <span> → </span>
          <strong style={{ color: 'var(--im-success)', overflowWrap: 'anywhere' }}>{current.terms}</strong>
        </div>
      )}

    </div>
  );
}
