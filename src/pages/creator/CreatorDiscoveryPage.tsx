import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, ConfigProvider, Modal, Switch, Tabs, Tag, message } from 'antd';
import enUS from 'antd/locale/en_US';
import viVN from 'antd/locale/vi_VN';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';

import type { Creator, BrandCampaignItem } from './components/discovery/types';
import type { RelaxationSuggestion } from '../../types/api/creator.types';
import { creatorService } from '../../services/api/creatorService';
import { followerRange } from './components/discovery/discoveryFilters';
import { loadCachedDiscovery } from './components/discovery/discoveryUtils';

import DiscoveryHeader from './components/discovery/DiscoveryHeader';
import CampaignMatchBanner from './components/discovery/CampaignMatchBanner';
import DiscoveryFilterSection from './components/discovery/DiscoveryFilterSection';
import DiscoveryResultsToolbar from './components/discovery/DiscoveryResultsToolbar';
import CreatorGridList from './components/discovery/CreatorGridList';
import AddToShortlistModal from '../../components/discovery/AddToShortlistModal';
import ShortlistBatchAdd from './components/ShortlistBatchAdd';
import CreatorCollectionRequestModal from './components/CreatorCollectionRequestModal';
import { activeCampaignId, rememberCampaign } from '../../services/campaignContext';

import { useDiscoveryCampaigns } from './hooks/useDiscoveryCampaigns';
import { useDiscoveryCreators } from './hooks/useDiscoveryCreators';
import { useDiscoveryFilters } from './hooks/useDiscoveryFilters';

import './CreatorDiscoveryPage.css';
import './DiscoveryTypography.css';

const discoveryTheme = {
  token: {
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    fontWeightStrong: 500,
  },
  components: { Button: { fontWeight: 500 } },
};

export type { Creator, BrandCampaignItem };

export default function CreatorDiscoveryPage() {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en') ?? false;
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  // 1. Initial Campaign ID Resolution
  const storedInitialCampId = activeCampaignId() || null;
  const initialCampId =
    searchParams.get('campaignId') ||
    (location.state as any)?.campaignId ||
    storedInitialCampId ||
    null;

  const cachedData = useMemo(() => loadCachedDiscovery(), []);

  // 2. Campaign Discovery Hook
  const {
    campaignsList,
    loadingCampaigns,
    selectedCampaignId,
    matchedCampaign,
    loadCampaignError,
    setCampaignRequestKey,
    handleTriggerMatch: rawTriggerMatch,
  } = useDiscoveryCampaigns({
    initialCampId,
    locationState: location.state,
    onRequestKeyBump: () => setRequestKey((v) => v + 1),
  });
  useEffect(() => {
    const breadcrumb = matchedCampaign ? { id: matchedCampaign.id, name: matchedCampaign.name } : null;
    const previous = location.state?.discoveryBreadcrumb;
    const params = new URLSearchParams(location.search);
    const queryCampaignId = params.get('campaignId');
    if (!queryCampaignId && (previous?.id ?? null) === (breadcrumb?.id ?? null) && (previous?.name ?? null) === (breadcrumb?.name ?? null)) return;
    if (queryCampaignId) rememberCampaign(queryCampaignId);
    params.delete('campaignId');
    const search = params.toString();
    navigate(location.pathname + (search ? '?' + search : '') + location.hash, {
      replace: true,
      state: { ...location.state, ...(queryCampaignId ? { campaignId: queryCampaignId } : {}), discoveryBreadcrumb: breadcrumb },
    });
  }, [matchedCampaign, location.pathname, location.search, location.hash, location.state, navigate]);

  // 3. Selection & Modal States
  const prefersReducedMotion = useReducedMotion();
  const [selectedCreatorIds, setSelectedCreatorIds] = useState<Set<string>>(new Set());
  const selectedCreatorsCacheRef = useRef<Map<string, Creator>>(new Map());
  const [shortlistModalCreator, setShortlistModalCreator] = useState<Creator | null>(null);
  const [creatorCollectionOpen, setCreatorCollectionOpen] = useState(false);
  const [batchSelection, setBatchSelection] = useState<{ campaignId: string; creators: { id: string; name: string }[] } | null>(null);
  const [systemWideExpanded, setSystemWideExpanded] = useState(false);
  const pendingRestoreRef = useRef<{ page: number; tab: string } | null>(
    location.state?.fromCreatorDetail && location.state?.discoveryPage
      ? {
          page: Math.max(1, Number(location.state.discoveryPage) || 1),
          tab: location.state.discoveryTab === 'expanded' ? 'expanded' : 'matched',
        }
      : null
  );
  const [activeRelaxation, setActiveRelaxation] = useState<'FOLLOWERS' | 'NICHE' | 'PLATFORM' | null>(null);
  const [withinBudgetOnly, setWithinBudgetOnly] = useState(false);
  const [relaxationSuggestions, setRelaxationSuggestions] = useState<RelaxationSuggestion[]>([]);
  const [systemWideQuery, setSystemWideQuery] = useState({
    keyword: '',
    category: 'all',
    platform: 'all',
    followerTier: 'all',
    engagementTier: 'all',
    page: 1,
    pageSize: 12,
  });

  // 4. Creators Fetching Hook
  const {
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
    setRequestKey,
    categoriesList: allNichesList,
  } = useDiscoveryCreators({
    loadingCampaigns,
    selectedCampaignId,
    matchedCampaign,
    submittedSearch: systemWideExpanded ? systemWideQuery.keyword : '',
    selectedCategory: systemWideExpanded ? systemWideQuery.category : 'all',
    selectedPlatform: systemWideExpanded ? systemWideQuery.platform : 'all',
    followerTier: systemWideExpanded ? systemWideQuery.followerTier : 'all',
    engagementTier: systemWideExpanded ? systemWideQuery.engagementTier : 'all',
    systemWideExpanded,
    relaxDimension: systemWideExpanded ? activeRelaxation : null,
    serverPage: systemWideQuery.page,
    serverPageSize: systemWideQuery.pageSize,
    onResetPagination: () => {
      if (!pendingRestoreRef.current) setCurrentPage(1);
    },
    cachedCategories: cachedData?.categoriesList,
  });

  // 5. Search & Filters Hook
  const {
    searchTerm,
    setSearchTerm,
    submittedSearch,
    setSubmittedSearch,
    selectedPlatform,
    setSelectedPlatform,
    selectedCategory,
    setSelectedCategory,
    followerTier,
    setFollowerTier,
    engagementTier,
    setEngagementTier,
    audienceAge,
    setAudienceAge,
    audienceGender,
    setAudienceGender,
    sortBy,
    setSortBy,
    viewMode,
    setViewMode,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    handleResetFilters,
    activeFiltersCount,
    filteredCreators,
    groupCreators,
    resultGroup,
    setResultGroup,
    safeCurrentPage,
    paginatedCreators,
  } = useDiscoveryFilters({
    creators,
    matchedCampaign,
    initialSortBy: 'crawledAt',
  });

  const isSystemWideActive = Boolean(matchedCampaign && resultGroup === 'expanded' && systemWideExpanded);

  useEffect(() => {
    const pending = pendingRestoreRef.current;
    if (!pending || loading || isMatching || creators.length === 0) return;
    pendingRestoreRef.current = null;
    if (pending.tab !== resultGroup) setResultGroup(pending.tab);
    setCurrentPage(pending.page);
  }, [loading, isMatching, creators.length, resultGroup, setResultGroup, setCurrentPage]);

  // Per-tab filter snapshots (BR-07: keep separate filter state for Matched vs Expanded)
  const tabFilterSnapshots = useRef<Record<'matched' | 'expanded', {
    searchTerm: string;
    submittedSearch: string;
    selectedPlatform: string;
    selectedCategory: string;
    followerTier: string;
    engagementTier: string;
    audienceAge: string;
    audienceGender: string;
    currentPage: number;
  }>>({
    matched: { searchTerm: '', submittedSearch: '', selectedPlatform: 'all', selectedCategory: 'all', followerTier: 'all', engagementTier: 'all', audienceAge: 'all', audienceGender: 'all', currentPage: 1 },
    expanded: { searchTerm: '', submittedSearch: '', selectedPlatform: 'all', selectedCategory: 'all', followerTier: 'all', engagementTier: 'all', audienceAge: 'all', audienceGender: 'all', currentPage: 1 },
  });

  const handleSwitchResultTab = (nextTab: string) => {
    const prevKey = resultGroup === 'expanded' ? 'expanded' : 'matched';
    const nextKey = nextTab === 'expanded' ? 'expanded' : 'matched';
    if (prevKey === nextKey) return;
    tabFilterSnapshots.current[prevKey] = {
      searchTerm,
      submittedSearch,
      selectedPlatform,
      selectedCategory,
      followerTier,
      engagementTier,
      audienceAge,
      audienceGender,
      currentPage,
    };
    const restored = tabFilterSnapshots.current[nextKey];
    setSearchTerm(restored.searchTerm);
    setSubmittedSearch(restored.submittedSearch);
    setSelectedPlatform(restored.selectedPlatform);
    setSelectedCategory(restored.selectedCategory);
    setFollowerTier(restored.followerTier);
    setEngagementTier(restored.engagementTier);
    setAudienceAge(restored.audienceAge);
    setAudienceGender(restored.audienceGender);
    setCurrentPage(restored.currentPage);
    if (nextKey === 'matched') {
      setSystemWideExpanded(false);
      setWithinBudgetOnly(false);
    }
    setResultGroup(nextKey);
  };

  const handleSystemWideToggle = (checked: boolean) => {
    setSystemWideExpanded(checked);
    setActiveRelaxation(null);
    if (!checked) setWithinBudgetOnly(false);
    if (checked && resultGroup !== 'expanded') {
      handleSwitchResultTab('expanded');
    }
    setCurrentPage(1);
  };

  useEffect(() => {
    if (!matchedCampaign?.id || resultGroup !== 'expanded') {
      return;
    }
    let active = true;
    creatorService.getRelaxationSuggestions(matchedCampaign.id)
      .then((items) => { if (active) setRelaxationSuggestions(items); })
      .catch(() => { if (active) setRelaxationSuggestions([]); });
    return () => { active = false; };
  }, [matchedCampaign?.id, resultGroup]);

  // Sync UI filter changes to server-side SYSTEM_WIDE query when active
  useEffect(() => {
    if (!isSystemWideActive) return;
    setSystemWideQuery({
      keyword: submittedSearch,
      category: selectedCategory,
      platform: selectedPlatform,
      followerTier,
      engagementTier,
      page: currentPage,
      pageSize,
    });
  }, [isSystemWideActive, submittedSearch, selectedCategory, selectedPlatform, followerTier, engagementTier, currentPage, pageSize]);

  // Scope category, follower, and engagement dropdowns strictly to non-empty options in the current creator pool
  // (unlocked to full taxonomy & all tiers when SYSTEM_WIDE exploration is active)
  const activeCreatorPool = useMemo(() => (
    matchedCampaign
      ? creators.filter(c => Boolean(c.isSimilarFallback) === (resultGroup === 'expanded'))
      : creators
  ), [matchedCampaign, creators, resultGroup]);

  const scopedCategoriesList = useMemo(() => {
    const source = isSystemWideActive
      ? allNichesList
      : [...new Set(activeCreatorPool.flatMap(c => c.categories).filter(Boolean))];
    return source
      .filter(cat => !/^[A-Z0-9_&\s]+$/.test(cat)) // hide raw uppercase DB enum keys
      .sort((a, b) => a.localeCompare(b, 'vi'));
  }, [isSystemWideActive, allNichesList, activeCreatorPool]);

  const availableFollowerTiers = useMemo(() => {
    if (isSystemWideActive) return ['nano', 'micro', 'macro', 'mega'];
    return ['nano', 'micro', 'macro', 'mega'].filter((tier) => {
      const range = followerRange(tier);
      if (!range) return false;
      return activeCreatorPool.some(
        c => c.followersCount >= range.minFollowers && (range.maxFollowers == null || c.followersCount <= range.maxFollowers),
      );
    });
  }, [isSystemWideActive, activeCreatorPool]);

  const availableEngagementTiers = useMemo(() => {
    if (isSystemWideActive) return ['high', 'vhigh'];
    return ['high', 'vhigh'].filter((tier) => {
      const minEng = tier === 'vhigh' ? 8 : 5;
      return activeCreatorPool.some(c => c.hasReportedEngagement && c.engagementValue >= minEng);
    });
  }, [isSystemWideActive, activeCreatorPool]);

  const effectiveSelectedCategory =
    selectedCategory !== 'all' && !scopedCategoriesList.includes(selectedCategory)
      ? 'all'
      : selectedCategory;

  const effectiveFollowerTier =
    followerTier !== 'all' && !availableFollowerTiers.includes(followerTier)
      ? 'all'
      : followerTier;

  const effectiveEngagementTier =
    engagementTier !== 'all' && !availableEngagementTiers.includes(engagementTier)
      ? 'all'
      : engagementTier;

  const effectiveSelectedPlatform =
    !isSystemWideActive && matchedCampaign?.channels?.length && !matchedCampaign.channels.includes(selectedPlatform)
      ? 'all'
      : selectedPlatform;

  const visibleActiveFiltersCount =
    (effectiveSelectedPlatform !== 'all' ? 1 : 0)
    + (effectiveSelectedCategory !== 'all' ? 1 : 0)
    + (effectiveFollowerTier !== 'all' ? 1 : 0)
    + (effectiveEngagementTier !== 'all' ? 1 : 0)
    + (searchTerm.trim() ? 1 : 0);

  const handleTriggerMatch = (targetCamp?: BrandCampaignItem) => {
    setSelectedCreatorIds(new Set());
    setSystemWideExpanded(false);
    setSortBy('crawledAt');
    setCurrentPage(1);
    rawTriggerMatch(targetCamp);
  };


  // Selection actions
  const handleToggleSelectCreator = (id: string) => {
    if (creators.find(creator => creator.id === id)?.saved) return;
    setSelectedCreatorIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };


  // Navigations & Modals
  const handleOpenCreator = (creator: Creator) => {
    navigate(`/creators/${creator.id}${selectedCampaignId ? '?campaignId=' + encodeURIComponent(selectedCampaignId) : ''}`, {
      state: {
        creator,
        campaign: matchedCampaign,
        returnTo: '/discovery',
        discoveryPage: currentPage,
        discoveryTab: resultGroup,
      },
    });
  };

  const handleOpenShortlist = (creator: Creator, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (creator.saved && selectedCampaignId) {
      navigate('/creators/shortlist', { state: { campaignId: selectedCampaignId } });
      return;
    }
    if (creator.campaignEligibility === 'OUTSIDE_REQUIREMENTS' || creator.campaignEligibility === 'INSUFFICIENT_DATA') {
      Modal.confirm({
        title: 'Lưu nhà sáng tạo ngoài yêu cầu chiến dịch?',
        content: 'Nhà sáng tạo này chưa đáp ứng một số điều kiện của chiến dịch. Bạn vẫn có thể lưu để tham khảo, nhưng kênh có thể không đủ điều kiện tham gia AI Recommendation.',
        okText: 'Vẫn lưu để tham khảo',
        cancelText: 'Hủy',
        onOk: () => setShortlistModalCreator(creator),
      });
      return;
    }
    setShortlistModalCreator(creator);
  };

  useEffect(() => {
    const cache = selectedCreatorsCacheRef.current;
    for (const c of creators) {
      if (selectedCreatorIds.has(c.id)) {
        cache.set(c.id, c);
      }
    }
    for (const id of cache.keys()) {
      if (!selectedCreatorIds.has(id)) {
        cache.delete(id);
      }
    }
  }, [creators, selectedCreatorIds]);

  const handleBulkAddToShortlist = () => {
    const byId = new Map<string, Creator>(selectedCreatorsCacheRef.current);
    for (const creator of creators) {
      byId.set(creator.id, creator);
    }
    const selectedObjects = [...selectedCreatorIds]
      .map(id => byId.get(id))
      .filter((creator): creator is Creator => creator !== undefined && !creator.saved);
    const unsavedIds = selectedObjects.map(c => c.id);
    if (unsavedIds.length === 0) return;
    const targetCampId = selectedCampaignId || matchedCampaign?.id;
    if (!targetCampId) {
      message.warning(isEn ? 'Please create or select a campaign before adding creators to shortlist!' : 'Vui lòng tạo hoặc chọn một chiến dịch trước khi thêm Nhà sáng tạo vào danh sách chọn!');
      return;
    }
    if (selectedCreatorIds.size > 100) { message.warning(isEn ? 'You can save up to 100 channels at once. Please deselect some channels.' : 'Mỗi lần chỉ lưu tối đa 100 kênh. Vui lòng bỏ bớt kênh đã chọn.'); return; }
    const hasIneligible = selectedObjects.some(
      creator => creator.campaignEligibility === 'OUTSIDE_REQUIREMENTS' || creator.campaignEligibility === 'INSUFFICIENT_DATA',
    );
    const openBatch = () => setBatchSelection({
      campaignId: targetCampId,
      creators: selectedObjects.map(creator => ({ id: creator.id, name: creator.name })),
    });
    if (hasIneligible) {
      Modal.confirm({
        title: isEn ? 'Save creators outside campaign requirements?' : 'Lưu nhà sáng tạo ngoài yêu cầu chiến dịch?',
        content: isEn ? 'Some selected creators do not meet all campaign requirements. You can still save them for reference, though they may not qualify for AI Recommendations.' : 'Một số nhà sáng tạo đã chọn chưa đáp ứng một số điều kiện của chiến dịch. Bạn vẫn có thể lưu để tham khảo, nhưng kênh có thể không đủ điều kiện tham gia AI Recommendation.',
        okText: isEn ? 'Save for reference' : 'Vẫn lưu để tham khảo',
        cancelText: isEn ? 'Cancel' : 'Hủy',
        onOk: openBatch,
      });
      return;
    }
    openBatch();
  };

  const handleShareCreator = async (creator: Creator) => {
    const shareUrl = matchedCampaign
      ? `${window.location.origin}/creators/${creator.id}?campaignId=${matchedCampaign.id}`
      : `${window.location.origin}/creators/${creator.id}`;
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable.');
      await navigator.clipboard.writeText(shareUrl);
      message.success(isEn ? 'Creator link copied!' : 'Đã sao chép liên kết Nhà sáng tạo!');
    } catch {
      message.error(isEn ? 'Unable to copy link.' : 'Không thể sao chép liên kết.');
    }
  };

  return (
    <ConfigProvider theme={discoveryTheme} locale={isEn ? enUS : viVN}>
    <div className="cdiscovery-container">
      {/* 1. Header & Breadcrumb */}
      <DiscoveryHeader />
      {loadCampaignError && <Alert type="error" title={loadCampaignError} action={<Button onClick={() => setCampaignRequestKey(v => v + 1)}>{isEn ? 'Retry' : 'Thử lại'}</Button>} />}

      {/* 2. Main Discovery Flow */}
      <div className="cdiscovery-content-flow">
        {/* Banner chế độ đề xuất */}
        <CampaignMatchBanner
          matchedCampaign={matchedCampaign}
          campaignsList={campaignsList}
          selectedCampaignId={selectedCampaignId}
          savedCount={shortlistTotal ?? creators.filter((c) => c.saved).length}
          onSelectCampaign={(campId) => {
            const found = campaignsList.find((c) => c.id === campId);
            if (found) handleTriggerMatch(found);
          }}
        />

        {/* Khối Khám phá thống nhất: Tìm kiếm & Bộ lọc + Kết quả + Danh sách Creator */}
        <div className="cdiscovery-workspace-card">
          <DiscoveryFilterSection
          searchTerm={searchTerm}
          onSearchChange={(value) => {
            setSearchTerm(value);
            if (!value.trim()) setSubmittedSearch('');
          }}
          onSearchSubmit={() => {
            setSubmittedSearch(searchTerm.trim());
            setCurrentPage(1);
          }}
          sortBy={sortBy}
          onSortChange={setSortBy}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          selectedPlatform={effectiveSelectedPlatform}
          campaignPlatforms={isSystemWideActive ? undefined : matchedCampaign?.channels}
          onPlatformChange={(val) => {
            setSelectedPlatform(val);
            setCurrentPage(1);
          }}
          selectedCategory={effectiveSelectedCategory}
          onCategoryChange={(val) => {
            setSelectedCategory(val);
            setCurrentPage(1);
          }}
          categoriesList={scopedCategoriesList}
          hideCategoryFilter={Boolean(!isSystemWideActive && matchedCampaign && scopedCategoriesList.length <= 1)}
          followerTier={effectiveFollowerTier}
          availableFollowerTiers={availableFollowerTiers}
          onFollowerTierChange={(val) => {
            setFollowerTier(val);
            setCurrentPage(1);
          }}
          engagementTier={effectiveEngagementTier}
          availableEngagementTiers={availableEngagementTiers}
          onEngagementTierChange={(val) => {
            setEngagementTier(val);
            setCurrentPage(1);
          }}
          audienceAge={audienceAge}
          onAudienceAgeChange={(val) => {
            setAudienceAge(val);
            setCurrentPage(1);
          }}
          audienceGender={audienceGender}
          onAudienceGenderChange={(val) => {
            setAudienceGender(val);
            setCurrentPage(1);
          }}
          activeFiltersCount={visibleActiveFiltersCount}
          onResetFilters={handleResetFilters}
        />

        {/* Active Filter Chips */}
        {(() => {
          const chips: { key: string; label: string; clear: () => void }[] = [];
          if (submittedSearch) chips.push({ key: 'q', label: `${isEn ? 'Keyword:' : 'Từ khóa:'} "${submittedSearch}"`, clear: () => { setSearchTerm(''); setSubmittedSearch(''); setCurrentPage(1); } });
          if (selectedPlatform && selectedPlatform !== 'all') chips.push({ key: 'plat', label: `${isEn ? 'Platform:' : 'Nền tảng:'} ${selectedPlatform.toUpperCase()}`, clear: () => { setSelectedPlatform('all'); setCurrentPage(1); } });
          if (effectiveSelectedCategory && effectiveSelectedCategory !== 'all') chips.push({ key: 'cat', label: `${isEn ? 'Category:' : 'Lĩnh vực:'} ${effectiveSelectedCategory}`, clear: () => { setSelectedCategory('all'); setCurrentPage(1); } });
          if (effectiveFollowerTier && effectiveFollowerTier !== 'all') chips.push({ key: 'fol', label: `${isEn ? 'Tier:' : 'Quy mô:'} ${effectiveFollowerTier}`, clear: () => { setFollowerTier('all'); setCurrentPage(1); } });
          if (effectiveEngagementTier && effectiveEngagementTier !== 'all') chips.push({ key: 'eng', label: `${isEn ? 'Engagement:' : 'Tương tác:'} ${effectiveEngagementTier}`, clear: () => { setEngagementTier('all'); setCurrentPage(1); } });
          if (audienceAge && audienceAge !== 'all') chips.push({ key: 'age', label: `${isEn ? 'Age:' : 'Độ tuổi:'} ${audienceAge}`, clear: () => { setAudienceAge('all'); setCurrentPage(1); } });
          if (audienceGender && audienceGender !== 'all') chips.push({ key: 'gen', label: `${isEn ? 'Gender:' : 'Giới tính:'} ${audienceGender}`, clear: () => { setAudienceGender('all'); setCurrentPage(1); } });
          if (chips.length === 0) return null;
          return (
            <div className="cdiscovery-active-chips" role="region" aria-label={isEn ? 'Active filters' : 'Bộ lọc đang áp dụng'}>
              <span className="cdiscovery-active-chips-label">{isEn ? 'Filtering:' : 'Đang lọc:'}</span>
              {chips.map(chip => (
                <Tag key={chip.key} closable onClose={chip.clear} className="cdiscovery-active-chip">
                  {chip.label}
                </Tag>
              ))}
              {chips.length >= 2 && (
                <Button type="link" size="small" onClick={handleResetFilters} style={{ paddingInline: 4 }}>
                  {isEn ? 'Clear all' : 'Xóa tất cả'}
                </Button>
              )}
            </div>
          );
        })()}

        {/* Toolbar Kết quả & Chọn hàng loạt */}
        <section className="cdiscovery-results-controls" aria-label={isEn ? 'Results and channel selection' : 'Kết quả và lựa chọn kênh'}>
        <DiscoveryResultsToolbar
          loading={loading || loadingCampaigns}
          isMatching={isMatching}
          matchedCampaign={matchedCampaign}
          filteredCount={isSystemWideActive ? systemWideTotal : filteredCreators.length}
          savedCount={shortlistTotal ?? creators.filter((c) => c.saved).length}
          isPaginatedScope={isSystemWideActive}
          availableCreators={filteredCreators}
          selectedCreatorIds={selectedCreatorIds}
          onQuickSelect={(ids, selected) => setSelectedCreatorIds(previous => {
            const next = new Set(previous);
            ids.forEach(id => selected ? (!creators.find(creator => creator.id === id)?.saved && next.add(id)) : next.delete(id));
            return next;
          })}
          onBulkAddToShortlist={handleBulkAddToShortlist}
          onRequestCollection={() => setCreatorCollectionOpen(true)}
          onViewShortlist={() => navigate('/creators/shortlist', { state: { campaignId: selectedCampaignId } })}
        />

        {matchedCampaign && <Tabs activeKey={resultGroup} onChange={handleSwitchResultTab} items={[
          {
            key: 'matched',
            label: `${isEn ? 'Matching criteria' : 'Phù hợp yêu cầu'} (${isSystemWideActive ? (matchedCountSnapshot ?? 0) : filteredCreators.filter(creator => !creator.isSimilarFallback).length})`,
          },
          {
            key: 'expanded',
            label: `${isEn ? 'Extended results' : 'Kết quả mở rộng'} (${isSystemWideActive ? `${systemWideTotal} · ${isEn ? 'System-wide' : 'Toàn hệ thống'}` : filteredCreators.filter(creator => creator.isSimilarFallback).length})`,
          },
        ]} />}

        {matchedCampaign && resultGroup === 'expanded' && (() => {
          const campaignChannels = new Set((matchedCampaign.channels ?? []).map(c => c.toLowerCase()));
          const otherPlatforms = (['tiktok', 'instagram', 'facebook'] as const).filter(p => !campaignChannels.has(p));
          const otherPlatformLabels: Record<string, string> = { tiktok: 'TikTok', instagram: 'IG', facebook: 'FB' };
          const perSlotBudget = matchedCampaign.totalBudgetVnd && matchedCampaign.totalBudgetVnd > 0
            ? Math.round(matchedCampaign.totalBudgetVnd / Math.max(1, matchedCampaign.targetCreatorCount || 1))
            : 0;

          return (
            <div
              className={`cdiscovery-expanded-scope-bar ${systemWideExpanded ? 'is-system-wide' : ''}`}
              role="region"
              aria-label={isEn ? 'Extended results scope' : 'Phạm vi kết quả mở rộng'}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <Switch
                  size="small"
                  checked={systemWideExpanded && !activeRelaxation}
                  onChange={handleSystemWideToggle}
                />
                <strong style={{ color: systemWideExpanded && !activeRelaxation ? '#6D28D9' : '#1E293B' }}>
                  {isEn ? 'Search system-wide' : 'Tìm trên toàn hệ thống'}
                </strong>
                <span style={{ color: '#475569', fontSize: 12.5 }}>
                  {activeRelaxation
                    ? (isEn
                      ? `Relaxing ${activeRelaxation === 'FOLLOWERS' ? 'follower range' : activeRelaxation === 'NICHE' ? 'category' : 'platform'} only (keeping other campaign criteria).`
                      : `Đang nới riêng điều kiện ${activeRelaxation === 'FOLLOWERS' ? 'khoảng follower' : activeRelaxation === 'NICHE' ? 'ngành hàng' : 'nền tảng'} (giữ nguyên các tiêu chí khác của chiến dịch).`)
                    : systemWideExpanded
                      ? (isEn
                        ? 'All filters unlocked (campaign-relevant topics prioritized first). Campaign brief remains unchanged.'
                        : 'Đang mở khóa toàn bộ bộ lọc (ưu tiên kênh cùng chủ đề chiến dịch lên đầu). Yêu cầu chiến dịch vẫn giữ nguyên.')
                      : (isEn
                        ? 'Showing near-match creators. Pick one relaxation option below or toggle system-wide search.'
                        : 'Đang gợi ý kênh gần phù hợp. Chọn 1 hướng nới bên dưới hoặc bật tìm toàn hệ thống.')}
                </span>
              </div>
              {(!systemWideExpanded || activeRelaxation) && relaxationSuggestions.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, width: '100%', marginTop: 4 }}>
                  {relaxationSuggestions.map((s) => {
                    const dim = s.dimension as 'FOLLOWERS' | 'NICHE' | 'PLATFORM';
                    const isActive = activeRelaxation === dim && systemWideExpanded;
                    const cleanTitle = dim === 'FOLLOWERS'
                      ? (isEn ? 'Expand followers' : 'Mở rộng follower')
                      : dim === 'NICHE'
                        ? (isEn ? 'Expand categories' : 'Mở rộng ngành hàng')
                        : dim === 'PLATFORM'
                          ? (isEn ? 'Expand platforms' : 'Mở rộng nền tảng')
                          : s.title;
                    const cleanRange = dim === 'FOLLOWERS'
                      ? `${s.fromLabel} → ${s.toLabel}`
                      : dim === 'NICHE'
                        ? (isEn ? 'Campaign niche → All related niches' : 'Ngành chiến dịch → Tất cả ngành liên quan')
                        : dim === 'PLATFORM'
                          ? 'TikTok → TikTok, IG & FB'
                          : `${s.fromLabel} → ${s.toLabel}`;
                    return (
                      <button
                        key={s.dimension}
                        type="button"
                        onClick={() => {
                          if (isActive) {
                            setActiveRelaxation(null);
                            setSystemWideExpanded(false);
                          } else {
                            setActiveRelaxation(dim);
                            setSystemWideExpanded(true);
                            setSelectedPlatform('all');
                            setSelectedCategory('all');
                            setFollowerTier('all');
                          }
                          setCurrentPage(1);
                        }}
                        style={{
                          textAlign: 'left',
                          background: isActive ? '#F5F3FF' : '#FFFFFF',
                          border: isActive ? '1.5px solid #7C3AED' : '1px solid #E2E8F0',
                          borderRadius: 10,
                          padding: '10px 14px',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                          transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span style={{ fontSize: 13, fontWeight: 600, color: isActive ? '#6D28D9' : '#0F172A' }}>{cleanTitle}</span>
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#6D28D9', background: isActive ? '#EDE9FE' : '#F5F3FF', padding: '2px 8px', borderRadius: 999, fontVariantNumeric: 'tabular-nums' }}>
                            +{s.additionalCount}
                          </span>
                        </div>
                        <span style={{ fontSize: 12, color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {cleanRange}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {!systemWideExpanded && relaxationSuggestions.length === 0 && otherPlatforms.length > 0 && (
                <Button
                  size="small"
                  onClick={() => {
                    setSystemWideExpanded(true);
                    if (otherPlatforms.length === 1) setSelectedPlatform(otherPlatforms[0]);
                    else setSelectedPlatform('all');
                    setCurrentPage(1);
                  }}
                >
                  {isEn ? 'Expand to' : 'Mở rộng sang'} {otherPlatforms.map(p => otherPlatformLabels[p]).join(' / ')}
                </Button>
              )}
                {systemWideExpanded && perSlotBudget > 0 && (
                  <Button
                    size="small"
                    type={withinBudgetOnly ? 'primary' : 'default'}
                    title={isEn ? `Filter channels with reference quote ≤ ${perSlotBudget.toLocaleString('en-US')} ₫ / channel` : `Lọc kênh có báo giá tham khảo ≤ ${perSlotBudget.toLocaleString('vi-VN')} ₫ / kênh`}
                    onClick={() => setWithinBudgetOnly(prev => !prev)}
                  >
                    {withinBudgetOnly ? (isEn ? '✓ Within budget' : '✓ Vừa ngân sách') : (isEn ? 'Within budget' : 'Lọc vừa ngân sách')}
                  </Button>
                )}
            </div>
          );
        })()}
        </section>
        <div className="cdiscovery-workspace-body">
        {/* Grid / List KOC */}
        {loadError && (
          <Alert
            type="error"
            showIcon
            title={isEn ? 'Unable to load creator list' : 'Không tải được danh sách nhà sáng tạo'}
            description={loadError}
            action={
              <Button
                onClick={() =>
                  selectedCampaignId && !matchedCampaign
                    ? setCampaignRequestKey((v) => v + 1)
                    : setRequestKey((v) => v + 1)
                }
              >
                {isEn ? 'Retry' : 'Thử lại'}
              </Button>
            }
            style={{ marginBottom: 16 }}
          />
        )}

        {verificationMessage && !loading && !loadError && (
          <Alert type="info" showIcon message={verificationMessage} style={{ marginBottom: 16 }} />
        )}
        {!loadError && (
          <CreatorGridList
            loadingMessage={loadingMessage}
            loading={loading || loadingCampaigns}
            isMatching={isMatching}
            creators={creators}
            paginatedCreators={(() => {
              if (!isSystemWideActive) return paginatedCreators;
              if (!withinBudgetOnly || !matchedCampaign?.totalBudgetVnd) return creators;
              const cap = matchedCampaign.totalBudgetVnd / Math.max(1, matchedCampaign.targetCreatorCount || 1);
              return creators.filter(c => c.hasReportedPrice && c.avgPriceValue > 0 && c.avgPriceValue <= cap);
            })()}
            totalCount={isSystemWideActive ? systemWideTotal : groupCreators.length}
            viewMode={viewMode}
            matchedCampaign={matchedCampaign}
            safeCurrentPage={isSystemWideActive ? currentPage : safeCurrentPage}
            pageSize={pageSize}
            selectedCreatorIds={selectedCreatorIds}
            onToggleSelectCreator={handleToggleSelectCreator}
            onOpenCreator={handleOpenCreator}
            onOpenShortlist={handleOpenShortlist}
            onShare={handleShareCreator}
            onMessage={() => navigate(matchedCampaign ? `/creators/shortlist?campaignId=${matchedCampaign.id}` : '/creators/shortlist')}
            onResetFilters={handleResetFilters}
            onRequestCollection={() => setCreatorCollectionOpen(true)}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
          />
        )}
        </div>
        </div>
      </div>

      <CreatorCollectionRequestModal
        open={creatorCollectionOpen}
        campaignId={matchedCampaign?.id || selectedCampaignId || undefined}
        defaultPlatform={effectiveSelectedPlatform}
        onClose={() => setCreatorCollectionOpen(false)}
        onFound={() => {
          setCreatorCollectionOpen(false);
          const campaignId = matchedCampaign?.id || selectedCampaignId;
          if (campaignId) navigate(`/creators/shortlist?campaignId=${encodeURIComponent(campaignId)}`, { state: { campaignId } });
        }}
      />

      {/* Floating Selection Bar */}
      <AnimatePresence>
        {selectedCreatorIds.size > 0 && (
          <motion.div
            className="cdiscovery-sticky-selection-bar"
            role="region"
            aria-label="Thao tác lưu nhanh"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: 16 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <span>{isEn ? <>Selected <strong>{selectedCreatorIds.size}</strong> channels</> : <>Đã chọn <strong>{selectedCreatorIds.size}</strong> kênh</>}</span>
            <div className="cdiscovery-sticky-selection-actions">
              <Button onClick={() => setSelectedCreatorIds(new Set())}>{isEn ? 'Clear' : 'Bỏ chọn'}</Button>
              <Button type="primary" className="cdiscovery-btn-bulk-shortlist" onClick={handleBulkAddToShortlist}>
                {isEn ? `+ Save ${selectedCreatorIds.size} to shortlist` : `+ Lưu ${selectedCreatorIds.size} kênh vào danh sách`}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {batchSelection && <ShortlistBatchAdd campaignId={batchSelection.campaignId} creators={batchSelection.creators}
        existingCount={shortlistTotal ?? creators.filter((c) => c.saved).length}
        onClose={() => setBatchSelection(null)} onChanged={result => {
          const saved = new Set(result.results.filter(item => ['ADDED', 'ALREADY_EXISTS', 'RESTORED'].includes(item.action)).map(item => item.creatorId));
          setCreators(previous => previous.map(item => saved.has(item.id) ? { ...item, saved: true } : item));
          setSelectedCreatorIds(previous => new Set([...previous].filter(id => !saved.has(id))));
          sessionStorage.setItem('current_campaign_id', batchSelection.campaignId);
        }} />}

      {/* Modal thêm creator vào Shortlist */}
      <AddToShortlistModal
        open={!!shortlistModalCreator}
        onClose={() => setShortlistModalCreator(null)}
        defaultCampaignId={selectedCampaignId || matchedCampaign?.id || undefined}
        creator={
          shortlistModalCreator
            ? {
                id: shortlistModalCreator.id,
                name: shortlistModalCreator.name,
                avatar: shortlistModalCreator.avatar,
                username: shortlistModalCreator.username,
                platform: shortlistModalCreator.platforms?.[0] || 'tiktok',
                followers: shortlistModalCreator.followersCount,
                engagementRate: shortlistModalCreator.engagementValue,
                niche: shortlistModalCreator.categories?.[0],
              }
            : null
        }
        onSuccess={(campaignId) => {
          if (shortlistModalCreator && campaignId === selectedCampaignId) {
            setCreators((prev) =>
              prev.map((c) => (c.id === shortlistModalCreator.id ? { ...c, saved: true } : c))
            );
            setShortlistTotal((prev) => (prev != null ? prev + 1 : prev));
            setSelectedCreatorIds(previous => new Set([...previous].filter(id => id !== shortlistModalCreator.id)));
          }
        }}
      />
    </div>
    </ConfigProvider>
  );
}
