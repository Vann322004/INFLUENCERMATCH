import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Drawer, Input, Select, Spin, Table, Tag } from 'antd';
import type { TableColumnsType } from 'antd';
import { creatorService } from '../../../services/api/creatorService';
import { dataQualityService } from '../../../services/api/dataQualityService';
import type { CreatorDetail, CreatorItem } from '../../../types/api/creator.types';
import { useAsyncResource } from '../../../hooks/useAsyncResource';
import LiveCrawlVideoGrid from '../jobs/components/live/LiveCrawlVideoGrid';
import { translateNiche } from '../../campaign/components/detail/campaignDetailUtils';
import type { LiveCrawlResult } from '../../../types/api/crawler.types';
import './CreatorCatalogPage.css';
const platformOptions = ['FACEBOOK', 'INSTAGRAM', 'TIKTOK'].map(value => ({value,label:value}));
const text = (value: string | null | undefined) => value || '—';
const displayNiche = (value: string | null | undefined) => {
 if (!value) return '—';
 const parts = value.split(',').map(part => translateNiche(part.trim())).filter(Boolean);
 return parts.length ? parts.join(', ') : '—';
};
type SavedPost = { platformPostId?: string; postUrl?: string; caption?: string; thumbnailUrl?: string; coverUrl?: string; views?: number; likes?: number; comments?: number; shares?: number; postedAt?: string };
const numberText = (value: number | null | undefined) => typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString('vi-VN') : '—';
const safeUrl = (value?: string | null) => { try { const url = new URL(value ?? ''); return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined; } catch { return undefined; } };
function CreatorDetails({creator}:{creator:CreatorItem}) {
 const [detail,setDetail]=useState<CreatorDetail | null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  let active=true;
  setLoading(true);setError('');setDetail(null);
  void creatorService.getCreatorById(creator.creatorId).then(value=>{if(active)setDetail(value);}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Không tải được chi tiết nhà sáng tạo.');}).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[creator.creatorId,retry]);
 if(loading) return <div className="catalog-loading"><Spin /><span>Đang tải chi tiết…</span></div>;
 if(error) return <Alert type="error" showIcon title="Không tải được chi tiết" description={error} action={<Button onClick={()=>setRetry(value=>value+1)}>Thử lại</Button>} />;
 if(!detail) return null;
 const metrics=[
  ['Người theo dõi',numberText(detail.followers)],['Lượt xem trung bình',numberText(detail.avgViews)],
  ['Lượt thích trung bình',numberText(detail.avgLikes)],['Bình luận trung bình',numberText(detail.avgComments)],
  ['Chia sẻ trung bình',numberText(detail.avgShares)],['Tỷ lệ tương tác',typeof detail.engagementRate==='number'?`${detail.engagementRate.toLocaleString('vi-VN')}%`:'—'],
 ];
 const posts=[...((detail.recentPosts ?? []) as SavedPost[])].sort((a,b)=>(Date.parse(b.postedAt ?? '') || 0)-(Date.parse(a.postedAt ?? '') || 0)).slice(0,3);
 const profileUrl=safeUrl(detail.profileUrl);
 return <div className="catalog-creator-detail">
  <div className="catalog-creator-intro">
   {safeUrl(detail.avatarUrl) && <img src={safeUrl(detail.avatarUrl)} alt="" />}
   <div><strong>{detail.displayName || creator.displayName || 'Nhà sáng tạo'}</strong><span>@{detail.userName || creator.userName} · {detail.platform}</span><div><Tag color={creator.creatorType==='KOL'?'purple':'blue'}>{creator.creatorType}</Tag>{detail.niche && <Tag>{displayNiche(detail.niche)}</Tag>}</div></div>
  </div>
  {profileUrl && <a href={profileUrl} target="_blank" rel="noopener noreferrer">Xem kênh công khai ↗</a>}
  <h3>Public metrics</h3>
  <div className="catalog-creator-metrics">{metrics.map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
  {detail.contentSummary && <p className="catalog-creator-summary"><strong>Tóm tắt nội dung:</strong> {detail.contentSummary}</p>}
  <LiveCrawlVideoGrid
   context="audit"
   heading="3 bài đăng gần nhất"
   subtitle="Bài đăng mới nhất đã lưu của kênh; ảnh bìa hiển thị khi đã được lưu"
   threeColumn
   result={{
    platform: detail.platform || creator.platform || '',
    username: detail.userName || creator.userName || '',
    recent_posts: posts.map((post, index) => ({
     platformPostId: post.platformPostId || `${post.postedAt ?? 'post'}-${index}`,
     postUrl: safeUrl(post.postUrl),
     caption: post.caption,
     coverUrl: safeUrl(post.thumbnailUrl ?? post.coverUrl),
     views: post.views,
     likes: post.likes,
     comments: post.comments,
     shares: post.shares,
     postedAt: post.postedAt,
    })),
   } as LiveCrawlResult}
  />
 </div>;
}
function ResourceNotice({resource}:{resource:ReturnType<typeof useAsyncResource<CreatorItem[]>>}) {
 if(resource.status==='error') return <Alert type="error" showIcon title="Không tải được dữ liệu" description={resource.error} action={<Button onClick={()=>void resource.reload()}>Thử lại</Button>} />;
 if(resource.status==='loading') return <div className="catalog-loading"><Spin /></div>;
 return null;
}
const isClassifiedCreator = (item: Pick<CreatorItem, 'creatorType'>) =>
 ['KOL','KOC'].includes((item.creatorType ?? '').toUpperCase());

const hasInlineCreatorType = (items: CreatorItem[]) =>
 items.some(item => typeof item.creatorType === 'string' && item.creatorType.trim().length > 0);

const loadSavedCreators = Object.assign(
 async (): Promise<CreatorItem[]> => {
  const items = await creatorService.getCreators();
  if (!items.length) return [];
  // New backend returns latest snapshot per creator including creatorType directly in GET /creators.
  if (hasInlineCreatorType(items)) {
   return items.filter(isClassifiedCreator);
  }
  // Backwards-compatible fallback if connected to an older backend without creatorType on GET /creators.
  const creatorIds = [...new Set(items.map(item => item.creatorId).filter(Boolean))];
  if (!creatorIds.length) return [];
  const batches: string[][] = [];
  for (let i = 0; i < creatorIds.length; i += 200) batches.push(creatorIds.slice(i, i + 200));
  const statuses = (await Promise.all(batches.map(batch => dataQualityService.auditStatuses(batch)))).flat();
  const byMetricId = new Map(items.map(item => [item.id, item]));
  const byCreatorId = new Map(items.map(item => [item.creatorId, item]));
  return statuses
   .filter(status => ['KOL', 'KOC'].includes((status.creatorType ?? '').toUpperCase()))
   .flatMap((status): CreatorItem[] => {
    const item = byMetricId.get(status.metricId) ?? byCreatorId.get(status.creatorId);
    return item ? [{ ...item, creatorType: status.creatorType, niche: status.niche ?? item.niche }] : [];
   });
 },
 {
  peek: () => {
   const hit = creatorService.getCreators.peek();
   if (!hit || (hit.value.length > 0 && !hasInlineCreatorType(hit.value))) return undefined;
   return { value: hit.value.filter(isClassifiedCreator) };
  },
  invalidate: () => {
   creatorService.getCreators.invalidate();
  },
 },
);

export default function SavedCreatorsPage() {
 const resource=useAsyncResource(loadSavedCreators);
 const [keyword,setKeyword]=useState('');
 const [type,setType]=useState<string | undefined>();
 const [platform,setPlatform]=useState<string | undefined>();
 const [selected,setSelected]=useState<CreatorItem | null>(null);
 const classified=useMemo(()=>(resource.data ?? []).filter(item=>['KOL','KOC'].includes((item.creatorType ?? '').toUpperCase())),[resource.data]);
 const filtered=useMemo(()=>classified.filter(item=>{
  const name=`${item.displayName ?? ''} ${item.userName ?? ''} ${item.niche ?? ''} ${displayNiche(item.niche)}`.toLocaleLowerCase('vi-VN');
  return (!keyword || name.includes(keyword.trim().toLocaleLowerCase('vi-VN')))
   && (!type || (item.creatorType ?? '').toUpperCase()===type)
   && (!platform || item.platform===platform);
 }),[classified,keyword,type,platform]);
 const columns:TableColumnsType<CreatorItem>=[
  {title:'Nhà sáng tạo',key:'creator',render:(_,item)=><div><strong>{item.displayName || item.userName || 'Chưa có tên'}</strong><small>{item.userName ? `@${item.userName}` : item.creatorId}</small></div>},
  {title:'Loại',dataIndex:'creatorType',render:value=><Tag color={value==='KOL'?'purple':'blue'}>{value}</Tag>},
  {title:'Nền tảng',dataIndex:'platform',render:value=><Tag>{text(value)}</Tag>},
  {title:'Lĩnh vực',dataIndex:'niche',render:value=>displayNiche(value)},
  {title:'Người theo dõi',dataIndex:'followers',align:'right',render:value=>typeof value==='number'?value.toLocaleString('vi-VN'):'—'},
  {title:'Hồ sơ',key:'link',render:(_,item)=><div className="catalog-creator-actions"><Button type="link" onClick={()=>setSelected(item)}>Chi tiết</Button>{safeUrl(item.profileUrl) && <a href={safeUrl(item.profileUrl)} target="_blank" rel="noopener noreferrer">Xem kênh</a>}</div>},
 ];
 return <div className="creator-catalog"><div className="catalog-header"><div><div className="catalog-title">Danh sách nhà sáng tạo</div><div className="catalog-subtitle">Tra cứu các kênh đã lưu trong hệ thống và lọc theo phân loại.</div></div></div><div className="catalog-card catalog-tab-body"><section>
  <div className="catalog-saved-heading"><div><h2>Danh sách nhà sáng tạo</h2><p>Các kênh nhà sáng tạo đã được phân loại.</p></div><Button onClick={()=>{creatorService.getCreators.invalidate();void resource.reload()}}>Làm mới</Button></div>
  <div className="catalog-saved-filters">
   <Input.Search aria-label="Tìm KOL/KOC" placeholder="Tên, tài khoản hoặc lĩnh vực" value={keyword} onChange={event=>setKeyword(event.target.value)} allowClear />
   <Select aria-label="Lọc phân loại KOL/KOC" placeholder="Tất cả loại" value={type} onChange={setType} allowClear options={[{value:'KOL',label:'KOL'},{value:'KOC',label:'KOC'}]} />
   <Select aria-label="Lọc nền tảng" placeholder="Tất cả nền tảng" value={platform} onChange={setPlatform} allowClear options={platformOptions} />
  </div>
  {resource.status==='success' && <p className="catalog-saved-count">{filtered.length.toLocaleString('vi-VN')} / {classified.length.toLocaleString('vi-VN')} nhà sáng tạo đã phân loại</p>}
  <ResourceNotice resource={resource} />
  {resource.status==='success' && <Table<CreatorItem> rowKey="id" columns={columns} dataSource={filtered} size="middle" scroll={{x:760}} pagination={{pageSize:20,showSizeChanger:true,showTotal:total=>`${total.toLocaleString('vi-VN')} kênh`}} locale={{emptyText:'Không có kênh phù hợp'}} />}
 </section></div><Drawer title="Chi tiết nhà sáng tạo" open={!!selected} onClose={()=>setSelected(null)} size="min(760px, 100vw)" destroyOnHidden>{selected && <CreatorDetails key={selected.creatorId} creator={selected} />}</Drawer></div>;
}
