import { Card, Progress } from 'antd';
import { workflowLocale, wf } from '../../i18n/workflow';
import type { KpiProgressData, OutcomeRevision } from '../../types/api/collaboration.types';
import { label } from '../crm/kpis';

export default function KpiProgress({data}: {data: KpiProgressData & {outcomeRevisions: OutcomeRevision[]}}) {
  const {kpiResults: rows, evaluatedKpis = 0, achievedKpis = 0, kpiAchievementRate: rate} = data;
  if (!rows) return null;
  const locale = workflowLocale();
  const en = locale.startsWith('en');
  const fmt = (n:number) => n.toLocaleString(locale,{maximumFractionDigits:2});
  const latest = data.outcomeRevisions[data.outcomeRevisions.length - 1];
  const pending = rows.length - evaluatedKpis;
  return <Card size="small" title={en ? 'KPI progress' : 'Tiến độ KPI'}>
    {!rows.length ? wf('notApplicable') : <>
      {rate != null && <strong>{achievedKpis}/{evaluatedKpis} {en ? 'measured KPIs met' : 'KPI đã đo đạt mục tiêu'} · {fmt(rate*100)}%</strong>}
      {pending > 0 && <div>{pending} KPI {en ? 'awaiting data' : 'chưa có dữ liệu'}</div>}
      {rows.map(k => <div key={k.type} style={{marginTop:12}}>
        <div style={{display:'flex',justifyContent:'space-between',flexWrap:'wrap',gap:6}}>
          <strong>{label(k.type)}</strong>
          <span>{k.actual == null ? '—' : fmt(k.actual)} / {fmt(k.target)} · {k.completionPercent == null ? '—' : fmt(k.completionPercent)+'%'}</span>
        </div>
        <Progress showInfo={false} percent={Math.min(100,k.completionPercent ?? 0)}
          strokeColor={k.actual == null ? '#94a3b8' : k.status === 'ACHIEVED' ? '#10b981' : k.actual >= k.target * .7 ? '#f59e0b' : '#ef4444'} />
      </div>)}
      {latest && <small>{en ? 'Source' : 'Nguồn'} · {[...new Set([latest.calculation.metricSource, latest.source].filter(Boolean))].join(' · ')}</small>}
    </>}
  </Card>;
}
