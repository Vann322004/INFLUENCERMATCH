import { Card, Progress, Tag, theme } from 'antd';
import { AimOutlined, EyeOutlined, HeartOutlined, MessageOutlined, ShareAltOutlined, LinkOutlined, DatabaseOutlined } from '@ant-design/icons';
import { workflowLocale, wf } from '../../i18n/workflow';
import type { KpiProgressData, OutcomeRevision } from '../../types/api/collaboration.types';
import { label } from '../crm/kpis';

const icons: Record<string, typeof EyeOutlined> = {
  VIEWS: EyeOutlined, LIKES: HeartOutlined, COMMENTS: MessageOutlined, SHARES: ShareAltOutlined, CLICKS: LinkOutlined,
};

export default function KpiProgress({data}: {data: KpiProgressData & {outcomeRevisions: OutcomeRevision[]}}) {
  const {token} = theme.useToken();
  const {kpiResults: rows, evaluatedKpis = 0, achievedKpis = 0, kpiAchievementRate: rate} = data;
  if (!rows) return null;
  const locale = workflowLocale();
  const en = locale.startsWith('en');
  const fmt = (n:number) => n.toLocaleString(locale,{maximumFractionDigits:2});
  const latest = data.outcomeRevisions[data.outcomeRevisions.length - 1];
  const pending = rows.length - evaluatedKpis;
  const sources: Record<string,string> = {
    PUBLIC_POST_CRAWL: en ? 'Public post' : 'Bài đăng công khai',
    SELF_REPORTED: en ? 'Creator report' : 'Creator tự báo cáo',
    BRAND_EXTERNAL_REPORTED: en ? 'Brand report' : 'Thương hiệu báo cáo',
    MIXED: en ? 'Multiple sources' : 'Nhiều nguồn',
  };
  const sourceNames = latest ? [...new Set([latest.calculation.metricSource,latest.source]
    .filter(Boolean).map(key => sources[key!] ?? (en ? 'Other source' : 'Nguồn khác')))] : [];
  return <Card styles={{body:{padding:'18px 20px'}}} style={{borderRadius:16,fontVariantNumeric:'tabular-nums'}}>
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
      <strong style={{fontSize:17}}><AimOutlined style={{color:token.colorPrimary,marginRight:9}} />{en ? 'KPI progress' : 'Tiến độ KPI'}</strong>
      {rate != null && <Tag color={rate >= 1 ? 'green' : 'purple'} style={{margin:0,padding:'4px 12px',borderRadius:20,fontSize:13}}>
        <b>{achievedKpis}/{evaluatedKpis}</b> {en ? 'measured KPIs met' : 'KPI đạt mục tiêu'} · <b>{fmt(rate*100)}%</b>
      </Tag>}
    </div>
    {!rows.length && <div style={{color:token.colorTextSecondary,marginTop:10}}>{wf('notApplicable')}</div>}
    {pending > 0 && <div style={{color:token.colorTextSecondary,marginTop:8}}>{pending} KPI {en ? 'awaiting data' : 'chưa có dữ liệu'}</div>}
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,360px),1fr))',gap:12}}>
      {rows.map(k => {
        const Icon = icons[k.type] ?? AimOutlined;
        const met = k.status === 'ACHIEVED';
        const color = k.actual == null ? token.colorTextDisabled : met ? '#10b981' : k.actual >= k.target * .7 ? '#f59e0b' : token.colorError;
        return <div key={k.type} style={{marginTop:14,padding:'16px 18px',background:token.colorFillQuaternary,borderRadius:12,minWidth:0}}>
          <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>
            <Icon style={{color:token.colorPrimary,background:token.colorPrimaryBg,padding:9,borderRadius:10,fontSize:18}} />
            <strong style={{fontSize:15,flex:'1 0 auto'}}>{label(k.type)}</strong>
            {k.completionPercent != null && <Tag style={{margin:0,borderRadius:8,padding:'3px 10px',fontWeight:600}}
              color={met ? 'green' : k.actual != null && k.actual >= k.target*.7 ? 'orange' : 'red'}>
              {met ? (en ? 'Target met' : 'Đã đạt') : (en ? 'Progress' : 'Tiến độ')} · {fmt(k.completionPercent)}%
            </Tag>}
          </div>
          <div style={{margin:'12px 0 4px',color:token.colorTextSecondary,overflowWrap:'anywhere'}}>
            <strong style={{fontSize:22,color:token.colorText}}>{k.actual == null ? '—' : fmt(k.actual)}</strong>
            {' / '}{fmt(k.target)} {label(k.type).toLocaleLowerCase(locale)}
          </div>
          <Progress showInfo={false} percent={Math.min(100,k.completionPercent ?? 0)} strokeColor={color} />
          {k.actual != null && k.actual !== k.target && <div style={{fontSize:13,color:token.colorTextSecondary}}>
            {met ? (en ? 'Above target by ' : 'Vượt mục tiêu ') : (en ? 'Remaining ' : 'Còn thiếu ')}
            <b>{fmt(Math.abs(k.actual-k.target))}</b> {label(k.type).toLocaleLowerCase(locale)}
          </div>}
        </div>;
      })}
    </div>
    {!!sourceNames.length && <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap',marginTop:14,fontSize:13,color:token.colorTextSecondary}}>
      <DatabaseOutlined />{en ? 'Data sources' : 'Nguồn dữ liệu'}
      {sourceNames.map(name => <Tag key={name} style={{margin:0,borderRadius:8}}>{name}</Tag>)}
    </div>}
  </Card>;
}
