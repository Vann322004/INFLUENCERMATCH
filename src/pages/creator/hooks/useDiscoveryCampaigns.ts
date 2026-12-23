import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { message } from 'antd';
import type { BrandCampaignItem } from '../components/discovery/types';
import { mapApiCampaignToItem } from '../components/discovery/discoveryUtils';
import { campaignService } from '../../../services/api/campaignService';
import { rememberCampaign, forgetCampaign } from '../../../services/campaignContext';

const CAMPAIGN_SNAP_TTL_MS = 5 * 60 * 1000;
let cachedCampaignsListSnap: { items: BrandCampaignItem[]; ts: number } | null = null;
const cachedMatchedCampaignSnap = new Map<string, { item: BrandCampaignItem; ts: number }>();

export function useDiscoveryCampaigns({ initialCampId, onRequestKeyBump }: { initialCampId: string | null; locationState: any; onRequestKeyBump?: () => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const updateCampaignContext = (id: string | null) => {
    const params = new URLSearchParams(location.search);
    params.delete('campaignId');
    const search = params.toString();
    navigate(location.pathname + (search ? '?' + search : '') + location.hash, {
      replace: true,
      state: { ...location.state, campaignId: id, discoveryBreadcrumb: null },
    });
  };
  const freshList =
    cachedCampaignsListSnap && Date.now() - cachedCampaignsListSnap.ts < CAMPAIGN_SNAP_TTL_MS
      ? cachedCampaignsListSnap.items
      : null;
  const freshMatched =
    initialCampId && cachedMatchedCampaignSnap.get(initialCampId)
      ? (() => {
          const entry = cachedMatchedCampaignSnap.get(initialCampId)!;
          return Date.now() - entry.ts < CAMPAIGN_SNAP_TTL_MS ? entry.item : null;
        })()
      : null;

  const [campaignsList, setCampaignsList] = useState<BrandCampaignItem[]>(() => freshList ?? []);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(initialCampId);
  const [matchedCampaign, setMatchedCampaign] = useState<BrandCampaignItem | null>(() => freshMatched);
  const [loadingCampaigns, setLoadingCampaigns] = useState<boolean>(() => !(freshList && (!initialCampId || freshMatched)));
  const [loadCampaignError, setLoadCampaignError] = useState('');
  const [campaignRequestKey, setCampaignRequestKey] = useState(0);
  useEffect(() => { setSelectedCampaignId(initialCampId); }, [initialCampId]);
  useEffect(() => {
    const hasWarm =
      Boolean(cachedCampaignsListSnap && Date.now() - cachedCampaignsListSnap.ts < CAMPAIGN_SNAP_TTL_MS) &&
      (!selectedCampaignId || Boolean(cachedMatchedCampaignSnap.get(selectedCampaignId) && Date.now() - cachedMatchedCampaignSnap.get(selectedCampaignId)!.ts < CAMPAIGN_SNAP_TTL_MS));
    let alive = true;
    if (!hasWarm || campaignRequestKey > 0) {
      setLoadingCampaigns(true);
      setMatchedCampaign(null);
    }
    setLoadCampaignError('');
    Promise.all([campaignService.getAllCampaigns(), selectedCampaignId ? campaignService.getCampaignById(selectedCampaignId) : Promise.resolve(null)])
      .then(([campaigns, selected]) => {
        if (!alive) return;
        const mappedList = campaigns.map(mapApiCampaignToItem);
        const mappedSelected = selected ? mapApiCampaignToItem(selected) : null;
        cachedCampaignsListSnap = { items: mappedList, ts: Date.now() };
        if (selectedCampaignId && mappedSelected) {
          cachedMatchedCampaignSnap.set(selectedCampaignId, { item: mappedSelected, ts: Date.now() });
        }
        setCampaignsList(mappedList);
        setMatchedCampaign(mappedSelected);
      })
      .catch(() => { if (alive && !hasWarm) { setCampaignsList([]); setMatchedCampaign(null); setLoadCampaignError('Không thể tải chiến dịch từ hệ thống. Vui lòng thử lại.'); } })
      .finally(() => { if (alive) setLoadingCampaigns(false); });
    return () => { alive = false; };
  }, [selectedCampaignId, campaignRequestKey]);
  const handleTriggerMatch = (target?: BrandCampaignItem) => {
    const id = target?.id || selectedCampaignId;
    if (!id) { message.info('Chọn chiến dịch trước khi khám phá.'); return; }
    rememberCampaign(id); setSelectedCampaignId(id); updateCampaignContext(id);
    setCampaignRequestKey(value => value + 1); onRequestKeyBump?.();
  };
  const handleClearMatch = () => { forgetCampaign(); setSelectedCampaignId(null); setMatchedCampaign(null); updateCampaignContext(null); onRequestKeyBump?.(); };
  return { campaignsList, selectedCampaignId, matchedCampaign, loadingCampaigns, loadCampaignError, campaignRequestKey, setCampaignRequestKey, setSelectedCampaignId, setMatchedCampaign, handleTriggerMatch, handleClearMatch };
}
