import { CAMPAIGN_RECOMMENDATION_LIMIT } from '../components/discovery/recommendationLimit';
import { useState, useEffect, useRef } from 'react';
import { message } from 'antd';
import type { Creator, BrandCampaignItem } from '../components/discovery/types';
import { mapApiCreatorToUi } from '../components/discovery/discoveryUtils';
import { followerRange } from '../components/discovery/discoveryFilters';
import { creatorService } from '../../../services/api/creatorService';
import { shortlistService } from '../../../services/api/shortlistService';
import { getErrorMessage } from '../../../services/apiClient';

interface DiscoveryCacheEntry {
  creators: Creator[];
  verificationMessage: string;
  timestamp: number;
}

const DISCOVERY_CACHE_TTL_MS = 5 * 60 * 1000;
const discoveryCache = new Map<string, DiscoveryCacheEntry>();

interface UseDiscoveryCreatorsOptions {
  loadingCampaigns: boolean;
  selectedCampaignId: string | null;
  matchedCampaign: BrandCampaignItem | null;
  submittedSearch: string;
  selectedCategory: string;
  selectedPlatform?: string;
  followerTier: string;
  engagementTier?: string;
  systemWideExpanded?: boolean;
  serverPage?: number;
  serverPageSize?: number;
  onResetPagination?: () => void;
  cachedCategories?: string[];
}

function buildSavedMatcher(shortlist: any[]) {
  const savedIds = new Set<string>();
  const savedHandles = new Set<string>();
  for (const item of shortlist) {
    if (!item || item.status === 'REMOVED') continue;
    if (item.creatorId) savedIds.add(String(item.creatorId));
    const handle = String(item.userName ?? item.username ?? item.creatorUsername ?? '').replace(/^@+/, '').trim().toLowerCase();
    const platform = String(item.platform ?? '').trim().toLowerCase();
    if (handle) savedHandles.add(`${platform}:${handle}`);
  }
  return (creator: Creator) => {
    if (savedIds.has(creator.id)) return true;
    const handle = String(creator.username ?? '').replace(/^@+/, '').trim().toLowerCase();
    const platform = String(creator.platforms?.[0] ?? '').trim().toLowerCase();
    return !!handle && (savedHandles.has(`${platform}:${handle}`) || savedHandles.has(`:${handle}`));
  };
}

export function useDiscoveryCreators({
  loadingCampaigns,
  selectedCampaignId,
  matchedCampaign,
  submittedSearch,
  selectedCategory,
  selectedPlatform = 'all',
  followerTier,
  engagementTier = 'all',
  systemWideExpanded = false,
  serverPage = 1,
  serverPageSize = 12,
  onResetPagination,
  cachedCategories,
}: UseDiscoveryCreatorsOptions) {
  const [creators, setCreators] = useState<Creator[]>([]);
  const [systemWideTotal, setSystemWideTotal] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [isMatching, setIsMatching] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loadingMessage, setLoadingMessage] = useState('');
  const [verificationMessage, setVerificationMessage] = useState('');
  const [requestKey, setRequestKey] = useState(0);
  const requestVersion = useRef(0);

  const [categoriesList, setCategoriesList] = useState<string[]>(
    () => cachedCategories || []
  );

  // Load categories taxonomy
  useEffect(() => {
    const cacheKey = matchedCampaign && !systemWideExpanded
      ? `${matchedCampaign.id}|${submittedSearch}|${selectedCategory}|${followerTier}`
      : '';
    if (matchedCampaign && !systemWideExpanded && requestKey === 0) {
      const cached = discoveryCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < DISCOVERY_CACHE_TTL_MS) {
        setCreators(cached.creators);
        setVerificationMessage(cached.verificationMessage);
        setIsMatching(false);
        setLoadError('');
        setLoading(false);
        let activeCache = true;
        void shortlistService.all(matchedCampaign.id).then((shortlist) => {
          if (!activeCache) return;
          const isSaved = buildSavedMatcher(shortlist);
          const refreshed = cached.creators.map(creator => ({ ...creator, saved: isSaved(creator) }));
          discoveryCache.set(cacheKey, { ...cached, creators: refreshed });
          setCreators(refreshed);
        }).catch(() => {});
        return () => { activeCache = false; };
      }
    }

    let active = true;
    creatorService.getNiches().then((names) => {
      if (active) setCategoriesList(names);
    });
    return () => {
      active = false;
    };
  }, []);

  // Main creator fetch pipeline
  useEffect(() => {
    if (loadingCampaigns) return;
    if (selectedCampaignId && !matchedCampaign) {
      setCreators([]);
      setLoading(false);
      return;
    }

    const cacheKey = matchedCampaign && !systemWideExpanded
      ? `${matchedCampaign.id}|${submittedSearch}|${selectedCategory}|${followerTier}`
      : '';
    if (matchedCampaign && !systemWideExpanded && requestKey === 0) {
      const cached = discoveryCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < DISCOVERY_CACHE_TTL_MS) {
        setCreators(cached.creators);
        setVerificationMessage(cached.verificationMessage);
        setIsMatching(false);
        setLoadError('');
        setLoading(false);
        let activeCache = true;
        void shortlistService.all(matchedCampaign.id).then((shortlist) => {
          if (!activeCache) return;
          const isSaved = buildSavedMatcher(shortlist);
          const refreshed = cached.creators.map(creator => ({ ...creator, saved: isSaved(creator) }));
          discoveryCache.set(cacheKey, { ...cached, creators: refreshed });
          setCreators(refreshed);
        }).catch(() => {});
        return () => { activeCache = false; };
      }
    }

    let active = true;
    const controller = new AbortController();
    const version = ++requestVersion.current;
    setLoading(true);
    setIsMatching(!!matchedCampaign);
    setLoadError('');
    setVerificationMessage('');
    setLoadingMessage('Đang tìm Nhà sáng tạo phù hợp với chiến dịch…');
    setCreators([]);

    const load = async () => {
      try {
        let result: Creator[];
        if (matchedCampaign && systemWideExpanded) {
          const requestedRange = followerRange(followerTier);
          const minEr = engagementTier === 'vhigh' ? 8 : engagementTier === 'high' ? 5 : undefined;
          const response = await creatorService.discoverCreators(matchedCampaign.id, {
            scope: 'SYSTEM_WIDE',
            keyword: submittedSearch || undefined,
            niche: selectedCategory !== 'all' ? selectedCategory : undefined,
            platform: selectedPlatform && selectedPlatform !== 'all' ? selectedPlatform.toUpperCase() : undefined,
            minFollowers: requestedRange?.minFollowers,
            maxFollowers: requestedRange?.maxFollowers,
            minEr,
            page: Math.max(0, serverPage - 1),
            size: serverPageSize,
          }, {
            signal: controller.signal,
            onProgress: (text) => {
              if (active && version === requestVersion.current) setLoadingMessage(text);
            },
          });
          const raw: any = response;
          const payload: any = raw?.data && !Array.isArray(raw) ? raw.data : raw;
          const rows = Array.isArray(payload) ? payload : payload?.content ?? payload?.items ?? payload?.candidates;
          if (!Array.isArray(rows)) throw new Error('Dữ liệu gợi ý Creator không đúng định dạng.');
          const total = Number(payload?.totalElements ?? rows.length);
          result = rows.map((item) => {
            const base = mapApiCreatorToUi(item);
            return {
              ...base,
              isSimilarFallback: true,
              discoveryScope: 'SYSTEM_WIDE',
              matchRate: 0,
              matchLevel: 'medium',
              matchReason: item.reason || item.matchReason || '',
            };
          });
          if (!active || version !== requestVersion.current) return;
          const shortlist = await shortlistService.all(matchedCampaign.id);
          if (!active || version !== requestVersion.current) return;
          const isSaved = buildSavedMatcher(shortlist);
          result = result.map(creator => ({ ...creator, saved: isSaved(creator) }));
          setSystemWideTotal(Number.isFinite(total) ? total : result.length);
          setCreators(result);
        } else if (matchedCampaign) {
          const requestedRange = followerRange(followerTier);
          const limit = CAMPAIGN_RECOMMENDATION_LIMIT;
          const response = await creatorService.discoverCreators(matchedCampaign.id, {
            keyword: submittedSearch || undefined,
            niche: selectedCategory !== 'all' ? selectedCategory : undefined,
            // Only explicit UI filters are hard constraints; campaign bounds can be
            // relaxed by the progressive discovery pipeline when results are sparse.
            minFollowers: requestedRange?.minFollowers,
            maxFollowers: requestedRange?.maxFollowers,
            page: 0,
            size: limit,
          }, { signal: controller.signal, onProgress: (text) => {
            if (active && version === requestVersion.current) setLoadingMessage(text);
          } });
          const verification = response.liveVerification;
          if (active && version === requestVersion.current && verification) {
            setVerificationMessage(`Đã kiểm tra ${verification.total} tài khoản. `
              + `${verification.hidden} tài khoản ngừng đăng bài từ ${verification.inactiveDays} ngày được ẩn; `
              + `${verification.unverified} tài khoản chưa xác minh được không đưa vào gợi ý.`);
          }
          const raw: any = response;
          const payload: any = raw?.data && !Array.isArray(raw) ? raw.data : raw;
          const rows = Array.isArray(payload) ? payload : payload?.content ?? payload?.items ?? payload?.candidates;
          if (!Array.isArray(rows)) throw new Error('Dữ liệu gợi ý Creator không đúng định dạng.');
          const allRows = [...rows];
          const totalPages = Number(payload.totalPages ?? (payload.totalElements != null ? Math.ceil(payload.totalElements / (payload.size || limit)) : 1));
          if (!Number.isSafeInteger(totalPages) || totalPages < 0) throw new Error('Dữ liệu phân trang khám phá không hợp lệ.');
          for (let page = 1; page < totalPages; page++) {
            if (!active || version !== requestVersion.current) return;
            const next: any = await creatorService.discoverCreators(matchedCampaign.id, {
              keyword: submittedSearch || undefined,
              niche: selectedCategory !== 'all' ? selectedCategory : undefined,
              minFollowers: requestedRange?.minFollowers,
              maxFollowers: requestedRange?.maxFollowers,
              page, size: limit,
            }, { signal: controller.signal });
            const nextPayload: any = next?.data && !Array.isArray(next) ? next.data : next;
            const nextRows = Array.isArray(nextPayload) ? nextPayload : nextPayload?.content ?? nextPayload?.items ?? nextPayload?.candidates;
            if (!Array.isArray(nextRows)) throw new Error('Dữ liệu danh sách khám phá không hợp lệ.');
            allRows.push(...nextRows);
          }
          result = allRows.map((item) => {
            const base = mapApiCreatorToUi(item);
            const rawScore = item.matchScore ?? item.finalScore ?? item.score ?? item.hybridScore;
            const score = typeof rawScore === 'number' && Number.isFinite(rawScore)
              ? Math.max(0, Math.min(100, Math.round(rawScore <= 1 ? rawScore * 100 : rawScore))) : 0;
            return {
              ...base,
              matchRate: score,
              matchLevel: (score >= 80 ? 'high' : score >= 65 ? 'medium' : 'low') as 'high' | 'medium' | 'low',
              matchReason: item.reason || item.summary || item.matchReason || '',
            };
          });
          let verificationMsg = '';
          if (verification) {
            verificationMsg = `Đã kiểm tra ${verification.total} tài khoản. ${verification.hidden} tài khoản ngừng đăng bài từ ${verification.inactiveDays} ngày được ẩn; ${verification.unverified} tài khoản chưa xác minh được không đưa vào gợi ý.`;
          }
          if (!active || version !== requestVersion.current) return;
          if (matchedCampaign && systemWideExpanded) {
          const requestedRange = followerRange(followerTier);
          const minEr = engagementTier === 'vhigh' ? 8 : engagementTier === 'high' ? 5 : undefined;
          const response = await creatorService.discoverCreators(matchedCampaign.id, {
            scope: 'SYSTEM_WIDE',
            keyword: submittedSearch || undefined,
            niche: selectedCategory !== 'all' ? selectedCategory : undefined,
            platform: selectedPlatform && selectedPlatform !== 'all' ? selectedPlatform.toUpperCase() : undefined,
            minFollowers: requestedRange?.minFollowers,
            maxFollowers: requestedRange?.maxFollowers,
            minEr,
            page: Math.max(0, serverPage - 1),
            size: serverPageSize,
          }, {
            signal: controller.signal,
            onProgress: (text) => {
              if (active && version === requestVersion.current) setLoadingMessage(text);
            },
          });
          const raw: any = response;
          const payload: any = raw?.data && !Array.isArray(raw) ? raw.data : raw;
          const rows = Array.isArray(payload) ? payload : payload?.content ?? payload?.items ?? payload?.candidates;
          if (!Array.isArray(rows)) throw new Error('Dữ liệu gợi ý Creator không đúng định dạng.');
          const total = Number(payload?.totalElements ?? rows.length);
          result = rows.map((item) => {
            const base = mapApiCreatorToUi(item);
            return {
              ...base,
              isSimilarFallback: true,
              discoveryScope: 'SYSTEM_WIDE',
              matchRate: 0,
              matchLevel: 'medium',
              matchReason: item.reason || item.matchReason || '',
            };
          });
          if (!active || version !== requestVersion.current) return;
          const shortlist = await shortlistService.all(matchedCampaign.id);
          if (!active || version !== requestVersion.current) return;
          const isSaved = buildSavedMatcher(shortlist);
          result = result.map(creator => ({ ...creator, saved: isSaved(creator) }));
          setSystemWideTotal(Number.isFinite(total) ? total : result.length);
          setCreators(result);
        } else if (matchedCampaign) {
            const shortlist = await shortlistService.all(matchedCampaign.id);
            if (!active || version !== requestVersion.current) return;
            const isSaved = buildSavedMatcher(shortlist);
            result = result.map(creator => ({ ...creator, saved: isSaved(creator) }));
          }
          const deduped = [...new Map(result.map(creator => [creator.id, creator])).values()];
          if (cacheKey) {
            discoveryCache.set(cacheKey, {
              creators: deduped,
              verificationMessage: verificationMsg,
              timestamp: Date.now(),
            });
          }
          setCreators(deduped);
          if (onResetPagination) onResetPagination();
        } else {
          result = [];
          if (active && version === requestVersion.current)
            setVerificationMessage('Chọn chiến dịch để tìm Nhà sáng tạo phù hợp.');
          setCreators([]);
          if (onResetPagination) onResetPagination();
        }
      } catch (error: any) {
        if (!active || version !== requestVersion.current) return;
        setCreators([]);
        setLoadError(error?.response?.data?.detail || error?.message || 'Không tải được danh sách creator.');
      } finally {
        if (active && version === requestVersion.current) {
          setLoading(false);
          setIsMatching(false);
        }
      }
    };

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    loadingCampaigns,
    matchedCampaign,
    requestKey,
    submittedSearch,
    selectedCategory,
    selectedPlatform,
    followerTier,
    engagementTier,
    systemWideExpanded,
    serverPage,
    serverPageSize,
  ]);

  // Refresh single creator
  const [isRefreshingCreator, setIsRefreshingCreator] = useState(false);
  const handleRequestRefresh = async (
    target: Creator,
    _onSuccess?: (updated: Creator) => void
  ) => {
    if (isRefreshingCreator) return;
    if (!selectedCampaignId) {
      message.info('Vui lòng chọn chiến dịch trước khi yêu cầu cập nhật dữ liệu.');
      return;
    }
    setIsRefreshingCreator(true);
    message.loading({ content: `Đang kiểm tra lượt cập nhật và gửi yêu cầu cho @${target.username}...`, key: 'refresh_creator' });
    try {
      const result = await creatorService.requestDataRefresh(selectedCampaignId, target.id, crypto.randomUUID());
      message.success({ content: result.message, key: 'refresh_creator', duration: 7 });
    } catch (error) {
      message.error({ content: getErrorMessage(error, 'Chưa gửi được yêu cầu cập nhật. Dữ liệu đã lưu vẫn dùng được.'), key: 'refresh_creator' });
    } finally {
      setIsRefreshingCreator(false);
    }
  };

  return {
    creators,
    setCreators,
    systemWideTotal,
    loading,
    isMatching,
    loadError,
    loadingMessage,
    verificationMessage,
    requestKey,
    setRequestKey,
    categoriesList,
    isRefreshingCreator,
    handleRequestRefresh,
  };
}

