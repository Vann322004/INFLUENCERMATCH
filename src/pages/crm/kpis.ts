import { wf } from '../../i18n/workflow';

export const types = ['VIEWS','LIKES','COMMENTS','SHARES','CLICKS'] as const;
export type Kpi = { type: string; target: number };
export function targets(value?: { kpis?: Kpi[] | null; kpiType?: string | null; kpiTarget?: number | null } | null) {
  return [...(value?.kpis ?? (value?.kpiType && value.kpiTarget != null
    ? [{ type: value.kpiType, target: value.kpiTarget }] : []))]
    .sort((a,b) => types.findIndex(t => t === a.type) - types.findIndex(t => t === b.type));
}
export function label(type: string) {
  const labels: Record<string,string> = { VIEWS:wf('views'), LIKES:wf('likes'), COMMENTS:wf('comments'), SHARES:wf('shares'), CLICKS:wf('clicks') };
  return labels[type] ?? type;
}
