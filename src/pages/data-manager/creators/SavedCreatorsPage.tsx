import { useCallback, useMemo, useState } from 'react';
import { Alert, Button, Input, Select, Spin, Table, Tag } from 'antd';
import type { TableColumnsType } from 'antd';
import { creatorService } from '../../../services/api/creatorService';
import { dataQualityService } from '../../../services/api/dataQualityService';
import type { CreatorItem } from '../../../types/api/creator.types';
import { useAsyncResource } from '../../../hooks/useAsyncResource';
import './CreatorCatalogPage.css';
const platformOptions = ['FACEBOOK', 'INSTAGRAM', 'TIKTOK'].map(value => ({value,label:value}));
const text = (value: string | null | undefined) => value || '—';
function ResourceNotice({resource}:{resource:ReturnType<typeof useAsyncResource<CreatorItem[]>>}) {
 if(resource.status==='error') return <Alert type="error" showIcon title="Không tải được dữ liệu" description={resource.error} action={<Button onClick={()=>void resource.reload()}>Thử lại</Button>} />;
 if(resource.status==='loading') return <div className="catalog-loading"><Spin /></div>;
 return null;
}
export default function SavedCreatorsPage() {
 const load=useCallback(async ():Promise<CreatorItem[]>=>{
  const items=await creatorService.getCreators();
  const creatorIds=[...new Set(items.map(item=>item.creatorId).filter(Boolean))];
  if(!creatorIds.length) return [];
  const batches:string[][]=[];
  for(let i=0;i<creatorIds.length;i+=200) batches.push(creatorIds.slice(i,i+200));
  const statuses=(await Promise.all(batches.map(batch=>dataQualityService.auditStatuses(batch)))).flat();
  const byMetricId=new Map(items.map(item=>[item.id,item]));
  const byCreatorId=new Map(items.map(item=>[item.creatorId,item]));
  return statuses.filter(status=>['KOL','KOC'].includes((status.creatorType ?? '').toUpperCase()))
   .flatMap((status):CreatorItem[]=>{
    const item=byMetricId.get(status.metricId) ?? byCreatorId.get(status.creatorId);
    return item ? [{...item,creatorType:status.creatorType,niche:status.niche ?? item.niche}] : [];
   });
 },[]);
 const resource=useAsyncResource(load);
 const [keyword,setKeyword]=useState('');
 const [type,setType]=useState<string | undefined>();
 const [platform,setPlatform]=useState<string | undefined>();
 const classified=useMemo(()=>(resource.data ?? []).filter(item=>['KOL','KOC'].includes((item.creatorType ?? '').toUpperCase())),[resource.data]);
 const filtered=useMemo(()=>classified.filter(item=>{
  const name=`${item.displayName ?? ''} ${item.userName ?? ''} ${item.niche ?? ''}`.toLocaleLowerCase('vi-VN');
  return (!keyword || name.includes(keyword.trim().toLocaleLowerCase('vi-VN')))
   && (!type || (item.creatorType ?? '').toUpperCase()===type)
   && (!platform || item.platform===platform);
 }),[classified,keyword,type,platform]);
 const columns:TableColumnsType<CreatorItem>=[
  {title:'Nhà sáng tạo',key:'creator',render:(_,item)=><div><strong>{item.displayName || item.userName || 'Chưa có tên'}</strong><small>{item.userName ? `@${item.userName}` : item.creatorId}</small></div>},
  {title:'Loại',dataIndex:'creatorType',render:value=><Tag color={value==='KOL'?'purple':'blue'}>{value}</Tag>},
  {title:'Nền tảng',dataIndex:'platform',render:value=><Tag>{text(value)}</Tag>},
  {title:'Lĩnh vực',dataIndex:'niche',render:value=>text(value)},
  {title:'Người theo dõi',dataIndex:'followers',align:'right',render:value=>typeof value==='number'?value.toLocaleString('vi-VN'):'—'},
  {title:'Hồ sơ',key:'link',render:(_,item)=>item.profileUrl ? <a href={item.profileUrl} target="_blank" rel="noopener noreferrer">Xem kênh</a> : '—'},
 ];
 return <div className="creator-catalog"><div className="catalog-header"><div><div className="catalog-title">Danh sách nhà sáng tạo</div><div className="catalog-subtitle">Tra cứu các kênh đã lưu trong hệ thống và lọc theo phân loại.</div></div></div><div className="catalog-card catalog-tab-body"><section>
  <div className="catalog-saved-heading"><div><h2>Danh sách nhà sáng tạo</h2><p>Các kênh đã được phân loại KOL hoặc KOC.</p></div><Button onClick={()=>{creatorService.getCreators.invalidate();void resource.reload()}}>Làm mới</Button></div>
  <div className="catalog-saved-filters">
   <Input.Search aria-label="Tìm KOL/KOC" placeholder="Tên, tài khoản hoặc lĩnh vực" value={keyword} onChange={event=>setKeyword(event.target.value)} allowClear />
   <Select aria-label="Lọc phân loại KOL/KOC" placeholder="Tất cả loại" value={type} onChange={setType} allowClear options={[{value:'KOL',label:'KOL'},{value:'KOC',label:'KOC'}]} />
   <Select aria-label="Lọc nền tảng" placeholder="Tất cả nền tảng" value={platform} onChange={setPlatform} allowClear options={platformOptions} />
  </div>
  {resource.status==='success' && <p className="catalog-saved-count">{filtered.length.toLocaleString('vi-VN')} / {classified.length.toLocaleString('vi-VN')} nhà sáng tạo đã phân loại</p>}
  <ResourceNotice resource={resource} />
  {resource.status==='success' && <Table<CreatorItem> rowKey="id" columns={columns} dataSource={filtered} size="middle" scroll={{x:760}} pagination={{pageSize:20,showSizeChanger:true,showTotal:total=>`${total.toLocaleString('vi-VN')} kênh`}} locale={{emptyText:'Không có kênh phù hợp'}} />}
 </section></div></div>;
}
