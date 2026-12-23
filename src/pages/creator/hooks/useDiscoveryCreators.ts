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
  totalCount?: number;
  shortlistTotal?: number;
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
  relaxDimension?: 'FOLLOWERS' | 'NICHE' | 'PLATFORM' | null;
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

function dedupeCreatorsByHandle(list: Creator[]): Creator[] {
  const map = new Map<string, Creator>();
  for (const c of list) {
    const handle = c.username?.trim().toLowerCase();
    const key = handle ? `${c.platforms[0] || 'tiktok'}:${handle}` : c.id;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, c);
      continue;
    }
    const prevScore = (prev.saved ? 4 : 0) + (prev.isVerified ? 2 : 0) + (prev.followersCount > c.followersCount ? 1 : 0);
    const curScore = (c.saved ? 4 : 0) + (c.isVerified ? 2 : 0) + (c.followersCount > prev.followersCount ? 1 : 0);
    if (curScore > prevScore) map.set(key, c);
  }
  return [...map.values()];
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
  relaxDimension = null,
  serverPage = 1,
  serverPageSize = 12,
  onResetPagination,
  cachedCategories,
}: UseDiscoveryCreatorsOptions) {
  const initialCacheKey = selectedCampaignId
    ? (systemWideExpanded
        ? `SYS|${selectedCampaignId}|${relaxDimension ?? 'ALL'}|${submittedSearch}|${selectedCategory}|${selectedPlatform}|${followerTier}|${engagementTier}|${serverPage}|${serverPageSize}`
        : `${selectedCampaignId}|${submittedSearch}|${selectedCategory}|${followerTier}`)
    : '';
  const initialCachedEntry =
    initialCacheKey && discoveryCache.get(initialCacheKey)
      ? (() => {
          const entry = discoveryCache.get(initialCacheKey)!;
          return Date.now() - entry.timestamp < DISCOVERY_CACHE_TTL_MS ? entry : null;
        })()
      : null;

  const [creators, setCreators] = useState<Creator[]>(() => initialCachedEntry?.creators ?? []);
  const [systemWideTotal, setSystemWideTotal] = useState<number>(() =>
    systemWideExpanded && typeof initialCachedEntry?.totalCount === 'number' ? initialCachedEntry.totalCount : 0
  );
  const [matchedCountSnapshot, setMatchedCountSnapshot] = useState<number | null>(() =>
    initialCachedEntry && !systemWideExpanded
      ? initialCachedEntry.creators.filter(c => !c.isSimilarFallback).length
      : null
  );
  const [shortlistTotal, setShortlistTotal] = useState<number | null>(() =>
    typeof initialCachedEntry?.shortlistTotal === 'number' ? initialCachedEntry.shortlistTotal : null
  );
  const [loading, setLoading] = useState<boolean>(() => !initialCachedEntry);
  const [isMatching, setIsMatching] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loadingMessage, setLoadingMessage] = useState('');
  const [verificationMessage, setVerificationMessage] = useState(() => initialCachedEntry?.verificationMessage ?? '');
  const [requestKey, setRequestKey] = useState(0);
  const requestVersion = useRef(0);

  const [categoriesList, setCategoriesList] = useState<string[]>(
    () => cachedCategories || []
  );

  // Load categories taxonomy
  useEffect(() => {
    const cacheKey = matchedCampaign
      ? (systemWideExpanded
          ? `SYS|${matchedCampaign.id}|${relaxDimension ?? 'ALL'}|${submittedSearch}|${selectedCategory}|${selectedPlatform}|${followerTier}|${engagementTier}|${serverPage}|${serverPageSize}`
          : `${matchedCampaign.id}|${submittedSearch}|${selectedCategory}|${followerTier}`)
      : '';
    if (matchedCampaign && requestKey === 0 && cacheKey) {
      const cached = discoveryCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < DISCOVERY_CACHE_TTL_MS) {
        setCreators(cached.creators);
        if (systemWideExpanded && typeof cached.totalCount === 'number') {
          setSystemWideTotal(cached.totalCount);
        } else {
          setMatchedCountSnapshot(cached.creators.filter(c => !c.isSimilarFallback).length);
        }
        setVerificationMessage(cached.verificationMessage);
        setIsMatching(false);
        setLoadError('');
        setLoading(false);
        let activeCache = true;
        void shortlistService.all(matchedCampaign.id).then((shortlist) => {
          if (!activeCache) return;
          const savedCount = shortlist.filter(r => r.status !== 'REMOVED').length;
          setShortlistTotal(savedCount);
          const isSaved = buildSavedMatcher(shortlist);
          const refreshed = cached.creators.map(creator => ({ ...creator, saved: isSaved(creator) }));
          discoveryCache.set(cacheKey, { ...cached, creators: refreshed, shortlistTotal: savedCount });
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

    const cacheKey = matchedCampaign
      ? (systemWideExpanded
          ? `SYS|${matchedCampaign.id}|${relaxDimension ?? 'ALL'}|${submittedSearch}|${selectedCategory}|${selectedPlatform}|${followerTier}|${engagementTier}|${serverPage}|${serverPageSize}`
          : `${matchedCampaign.id}|${submittedSearch}|${selectedCategory}|${followerTier}`)
      : '';
    if (matchedCampaign && requestKey === 0 && cacheKey) {
      const cached = discoveryCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < DISCOVERY_CACHE_TTL_MS) {
        setCreators(cached.creators);
        if (systemWideExpanded && typeof cached.totalCount === 'number') {
          setSystemWideTotal(cached.totalCount);
        } else {
          setMatchedCountSnapshot(cached.creators.filter(c => !c.isSimilarFallback).length);
        }
        setVerificationMessage(cached.verificationMessage);
        setIsMatching(false);
        setLoadError('');
        setLoading(false);
        let activeCache = true;
        void shortlistService.all(matchedCampaign.id).then((shortlist) => {
          if (!activeCache) return;
          const savedCount = shortlist.filter(r => r.status !== 'REMOVED').length;
          setShortlistTotal(savedCount);
          const isSaved = buildSavedMatcher(shortlist);
          const refreshed = cached.creators.map(creator => ({ ...creator, saved: isSaved(creator) }));
          discoveryCache.set(cacheKey, { ...cached, creators: refreshed, shortlistTotal: savedCount });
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
            relaxDimension: relaxDimension ?? undefined,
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
              matchReason: base.matchReason,
            };
          });
          if (!active || version !== requestVersion.current) return;
          const shortlist = await shortlistService.all(matchedCampaign.id);
          if (!active || version !== requestVersion.current) return;
          setShortlistTotal(shortlist.filter(r => r.status !== 'REMOVED').length);
          const isSaved = buildSavedMatcher(shortlist);
          result = dedupeCreatorsByHandle(result.map(creator => ({ ...creator, saved: isSaved(creator) })));
          const resolvedTotal = Number.isFinite(total) ? total : result.length;
          if (cacheKey) {
            discoveryCache.set(cacheKey, {
              creators: result,
              verificationMessage: '',
              totalCount: resolvedTotal,
              timestamp: Date.now(),
            });
          }
          setSystemWideTotal(resolvedTotal);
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
              matchReason: base.matchReason || item.summary || '',
            };
          });
          let verificationMsg = '';
          if (verification) {
            verificationMsg = `Đã kiểm tra ${verification.total} tài khoản. ${verification.hidden} tài khoản ngừng đăng bài từ ${verification.inactiveDays} ngày được ẩn; ${verification.unverified} tài khoản chưa xác minh được không đưa vào gợi ý.`;
          }
          if (!active || version !== requestVersion.current) return;
          const shortlist = await shortlistService.all(matchedCampaign.id);
          if (!active || version !== requestVersion.current) return;
          const savedCount = shortlist.filter(r => r.status !== 'REMOVED').length;
          setShortlistTotal(savedCount);
          const isSaved = buildSavedMatcher(shortlist);
          result = result.map(creator => ({ ...creator, saved: isSaved(creator) }));
          const deduped = dedupeCreatorsByHandle(result);
          setMatchedCountSnapshot(deduped.filter(c => !c.isSimilarFallback).length);
          if (cacheKey) {
            discoveryCache.set(cacheKey, {
              creators: deduped,
              verificationMessage: verificationMsg,
              shortlistTotal: savedCount,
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
    relaxDimension,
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
      const previousTimestamp = target.collectedAt || target.observedAt || '';
      const result = await creatorService.requestDataRefresh(selectedCampaignId, target.id, crypto.randomUUID());
      message.loading({ content: `${result.message} Đang chờ dữ liệu mới...`, key: 'refresh_creator', duration: 10 });
      for (let attempt = 0; attempt < 15; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 4000));
        try {
          const latest = await creatorService.getCreatorById(target.id);
          const nextTimestamp = latest.collectedAt || latest.observedAt || '';
          if (nextTimestamp && nextTimestamp !== previousTimestamp) {
            const mapped = mapApiCreatorToUi(latest);
            const updated: Creator = {
              ...target,
              ...mapped,
              saved: target.saved,
              matchRate: target.matchRate,
              matchLevel: target.matchLevel,
              matchReason: target.matchReason,
              isSimilarFallback: target.isSimilarFallback,
              campaignEligibility: target.campaignEligibility,
              eligibilityReasons: target.eligibilityReasons,
              discoveryScope: target.discoveryScope,
            };
            setCreators((prev) => prev.map((c) => (c.id === target.id ? updated : c)));
            message.success({ content: `Đã cập nhật dữ liệu mới cho @${target.username}!`, key: 'refresh_creator', duration: 5 });
            return;
          }
        } catch {
          // Continue polling until timeout
        }
      }
      message.info({ content: `Crawler đang tiếp tục xử lý cho @${target.username}. Bạn có thể tải lại sau ít phút.`, key: 'refresh_creator', duration: 5 });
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
    matchedCountSnapshot,
    shortlistTotal,
    setShortlistTotal,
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

