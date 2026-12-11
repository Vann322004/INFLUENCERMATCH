import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Alert, Button, ConfigProvider, Modal, Tabs, Tag, message } from 'antd';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';

import type { Creator, BrandCampaignItem } from './components/discovery/types';
import { followerRange } from './components/discovery/discoveryFilters';
import { loadCachedDiscovery } from './components/discovery/discoveryUtils';

import DiscoveryHeader from './components/discovery/DiscoveryHeader';
import CampaignMatchBanner from './components/discovery/CampaignMatchBanner';
import DiscoveryFilterSection from './components/discovery/DiscoveryFilterSection';
import DiscoveryResultsToolbar from './components/discovery/DiscoveryResultsToolbar';
import CreatorGridList from './components/discovery/CreatorGridList';
import CreatorDetailDrawer from './components/discovery/CreatorDetailDrawer';
import AddToShortlistModal from '../../components/discovery/AddToShortlistModal';
import ShortlistBatchAdd from './components/ShortlistBatchAdd';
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
  const [selectedCreator, setSelectedCreator] = useState<Creator | null>(null);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [shortlistModalCreator, setShortlistModalCreator] = useState<Creator | null>(null);
  const [batchSelection, setBatchSelection] = useState<{ campaignId: string; creators: { id: string; name: string }[] } | null>(null);
  const [systemWideExpanded, setSystemWideExpanded] = useState(false);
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
    loading,
    isMatching,
    loadError,
    loadingMessage,
    verificationMessage,
    setRequestKey,
    categoriesList: allNichesList,
    isRefreshingCreator,
    handleRequestRefresh,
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
    serverPage: systemWideQuery.page,
    serverPageSize: systemWideQuery.pageSize,
    onResetPagination: () => setCurrentPage(1),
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
    setResultGroup(nextKey);
  };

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
    navigate(`/creators/${creator.id}${selectedCampaignId ? '?campaignId=' + encodeURIComponent(selectedCampaignId) : ''}`, { state: { creator, campaign: matchedCampaign } });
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

  const handleBulkAddToShortlist = () => {
    const unsavedIds = [...selectedCreatorIds].filter(id => creators.some(creator => creator.id === id && !creator.saved));
    if (unsavedIds.length === 0) return;
    const targetCampId = selectedCampaignId || matchedCampaign?.id;
    if (!targetCampId) {
      message.warning('Vui lòng tạo hoặc chọn một chiến dịch trước khi thêm Nhà sáng tạo vào danh sách chọn!');
      return;
    }
    if (selectedCreatorIds.size > 100) { message.warning('Mỗi lần chỉ lưu tối đa 100 kênh. Vui lòng bỏ bớt kênh đã chọn.'); return; }
    const selectedObjects = creators.filter(creator => unsavedIds.includes(creator.id));
    const hasIneligible = selectedObjects.some(
      creator => creator.campaignEligibility === 'OUTSIDE_REQUIREMENTS' || creator.campaignEligibility === 'INSUFFICIENT_DATA',
    );
    const openBatch = () => setBatchSelection({
      campaignId: targetCampId,
      creators: selectedObjects.map(creator => ({ id: creator.id, name: creator.name })),
    });
    if (hasIneligible) {
      Modal.confirm({
        title: 'Lưu nhà sáng tạo ngoài yêu cầu chiến dịch?',
        content: 'Một số nhà sáng tạo đã chọn chưa đáp ứng một số điều kiện của chiến dịch. Bạn vẫn có thể lưu để tham khảo, nhưng kênh có thể không đủ điều kiện tham gia AI Recommendation.',
        okText: 'Vẫn lưu để tham khảo',
        cancelText: 'Hủy',
        onOk: openBatch,
      });
      return;
    }
    openBatch();
  };

  const handleShareCreator = async (creator: Creator) => {
    try { if (!navigator.clipboard) throw new Error('Trình duyệt không hỗ trợ sao chép.'); await navigator.clipboard.writeText(window.location.origin + '/creators/' + creator.id);
    message.success('Đã sao chép liên kết Nhà sáng tạo!'); } catch { message.error('Không thể sao chép liên kết.'); }
  };

  return (
    <ConfigProvider theme={discoveryTheme}>
    <div className="cdiscovery-container">
      {/* 1. Header & Breadcrumb */}
      <DiscoveryHeader />
      {loadCampaignError && <Alert type="error" title={loadCampaignError} action={<Button onClick={() => setCampaignRequestKey(v => v + 1)}>Thử lại</Button>} />}

      {/* 2. Main Discovery Flow */}
      <div className="cdiscovery-content-flow">
        {/* Banner chế độ đề xuất */}
        <CampaignMatchBanner
          matchedCampaign={matchedCampaign}
          campaignsList={campaignsList}
          selectedCampaignId={selectedCampaignId}
          savedCount={creators.filter((c) => c.saved).length}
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
          selectedPlatform={
            !isSystemWideActive && matchedCampaign?.channels?.length && !matchedCampaign.channels.includes(selectedPlatform)
              ? 'all'
              : selectedPlatform
          }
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
          activeFiltersCount={activeFiltersCount}
          onResetFilters={handleResetFilters}
        />

        {/* Active Filter Chips */}
        {(() => {
          const chips: { key: string; label: string; clear: () => void }[] = [];
          if (submittedSearch) chips.push({ key: 'q', label: `Từ khóa: "${submittedSearch}"`, clear: () => { setSearchTerm(''); setSubmittedSearch(''); setCurrentPage(1); } });
          if (selectedPlatform && selectedPlatform !== 'all') chips.push({ key: 'plat', label: `Nền tảng: ${selectedPlatform.toUpperCase()}`, clear: () => { setSelectedPlatform('all'); setCurrentPage(1); } });
          if (effectiveSelectedCategory && effectiveSelectedCategory !== 'all') chips.push({ key: 'cat', label: `Lĩnh vực: ${effectiveSelectedCategory}`, clear: () => { setSelectedCategory('all'); setCurrentPage(1); } });
          if (effectiveFollowerTier && effectiveFollowerTier !== 'all') chips.push({ key: 'fol', label: `Quy mô: ${effectiveFollowerTier}`, clear: () => { setFollowerTier('all'); setCurrentPage(1); } });
          if (effectiveEngagementTier && effectiveEngagementTier !== 'all') chips.push({ key: 'eng', label: `Tương tác: ${effectiveEngagementTier}`, clear: () => { setEngagementTier('all'); setCurrentPage(1); } });
          if (audienceAge && audienceAge !== 'all') chips.push({ key: 'age', label: `Độ tuổi: ${audienceAge}`, clear: () => { setAudienceAge('all'); setCurrentPage(1); } });
          if (audienceGender && audienceGender !== 'all') chips.push({ key: 'gen', label: `Giới tính: ${audienceGender}`, clear: () => { setAudienceGender('all'); setCurrentPage(1); } });
          if (chips.length === 0) return null;
          return (
            <div className="cdiscovery-active-chips" role="region" aria-label="Bộ lọc đang áp dụng">
              <span className="cdiscovery-active-chips-label">Đang lọc:</span>
              {chips.map(chip => (
                <Tag key={chip.key} closable onClose={chip.clear} className="cdiscovery-active-chip">
                  {chip.label}
                </Tag>
              ))}
              {chips.length >= 2 && (
                <Button type="link" size="small" onClick={handleResetFilters} style={{ paddingInline: 4 }}>
                  Xóa tất cả
                </Button>
              )}
            </div>
          );
        })()}

        {/* Toolbar Kết quả & Chọn hàng loạt */}
        <section className="cdiscovery-results-controls" aria-label="Kết quả và lựa chọn kênh">
        <DiscoveryResultsToolbar
          loading={loading || loadingCampaigns}
          isMatching={isMatching}
          matchedCampaign={matchedCampaign}
          filteredCount={filteredCreators.length}
          savedCount={creators.filter((c) => c.saved).length}
          availableCreators={filteredCreators}
          selectedCreatorIds={selectedCreatorIds}
          onQuickSelect={(ids, selected) => setSelectedCreatorIds(previous => {
            const next = new Set(previous);
            ids.forEach(id => selected ? (!creators.find(creator => creator.id === id)?.saved && next.add(id)) : next.delete(id));
            return next;
          })}
          onBulkAddToShortlist={handleBulkAddToShortlist}
          onViewShortlist={() => navigate('/creators/shortlist', { state: { campaignId: selectedCampaignId } })}
        />

        {matchedCampaign && <Tabs activeKey={resultGroup} onChange={handleSwitchResultTab} items={[
          { key: 'matched', label: `Phù hợp yêu cầu (${isSystemWideActive ? '—' : filteredCreators.filter(creator => !creator.isSimilarFallback).length})` },
          { key: 'expanded', label: `Kết quả mở rộng (${isSystemWideActive ? systemWideTotal : filteredCreators.filter(creator => creator.isSimilarFallback).length})` },
        ]} />}

        {matchedCampaign && resultGroup === 'expanded' && (
          <div className={`cdiscovery-expanded-scope-bar ${systemWideExpanded ? 'is-system-wide' : ''}`} role="region" aria-label="Phạm vi kết quả mở rộng">
            <div className="cdiscovery-expanded-scope-copy">
              <strong>{systemWideExpanded ? 'Phạm vi: Toàn hệ thống' : 'Kết quả mở rộng'}</strong>
              <span>
                {systemWideExpanded
                  ? 'Đang khám phá toàn bộ nhà sáng tạo. Yêu cầu chiến dịch hiện tại không thay đổi.'
                  : 'Khám phá thêm nhà sáng tạo ngoài phạm vi yêu cầu ban đầu của chiến dịch.'}
              </span>
            </div>
            <Button
              type={systemWideExpanded ? 'default' : 'primary'}
              size="small"
              onClick={() => {
                setSystemWideExpanded(prev => !prev);
                setCurrentPage(1);
              }}
            >
              {systemWideExpanded ? 'Quay về mở rộng mặc định' : 'Khám phá toàn hệ thống'}
            </Button>
          </div>
        )}
        </section>
        <div className="cdiscovery-workspace-body">
        {/* Grid / List KOC */}
        {loadError && (
          <Alert
            type="error"
            showIcon
            title="Không tải được danh sách creator"
            description={loadError}
            action={
              <Button
                onClick={() =>
                  selectedCampaignId && !matchedCampaign
                    ? setCampaignRequestKey((v) => v + 1)
                    : setRequestKey((v) => v + 1)
                }
              >
                Thử lại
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
            paginatedCreators={isSystemWideActive ? creators : paginatedCreators}
            totalCount={isSystemWideActive ? systemWideTotal : groupCreators.length}
            viewMode={viewMode}
            matchedCampaign={matchedCampaign}
            safeCurrentPage={isSystemWideActive ? currentPage : safeCurrentPage}
            pageSize={pageSize}
            selectedCreatorIds={selectedCreatorIds}
            onToggleSelectCreator={handleToggleSelectCreator}
            onOpenCreator={handleOpenCreator}
            onOpenShortlist={handleOpenShortlist}
            onPreview={(creator) => {
              setSelectedCreator(creator);
              setDrawerVisible(true);
            }}
            onShare={handleShareCreator}
            onMessage={() => navigate('/messages')}
            onResetFilters={handleResetFilters}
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
            <span>Đã chọn <strong>{selectedCreatorIds.size}</strong> kênh</span>
            <div className="cdiscovery-sticky-selection-actions">
              <Button onClick={() => setSelectedCreatorIds(new Set())}>Bỏ chọn</Button>
              <Button type="primary" className="cdiscovery-btn-bulk-shortlist" onClick={handleBulkAddToShortlist}>
                + Lưu {selectedCreatorIds.size} kênh vào danh sách
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {batchSelection && <ShortlistBatchAdd campaignId={batchSelection.campaignId} creators={batchSelection.creators}
        onClose={() => setBatchSelection(null)} onChanged={result => {
          const saved = new Set(result.results.filter(item => ['ADDED', 'ALREADY_EXISTS', 'RESTORED'].includes(item.action)).map(item => item.creatorId));
          setCreators(previous => previous.map(item => saved.has(item.id) ? { ...item, saved: true } : item));
          setSelectedCreatorIds(previous => new Set([...previous].filter(id => !saved.has(id))));
          sessionStorage.setItem('current_campaign_id', batchSelection.campaignId);
        }} />}
      <CreatorDetailDrawer
        visible={drawerVisible}
        creator={creators.find(creator => creator.id === selectedCreator?.id) || selectedCreator}
        matchedCampaign={matchedCampaign}
        isRefreshing={isRefreshingCreator}
        isSelected={!!selectedCreator && selectedCreatorIds.has(selectedCreator.id)}
        onToggleSelect={(creator) => handleToggleSelectCreator(creator.id)}
        onClose={() => setDrawerVisible(false)}
        onRefreshStats={() => {
          if (selectedCreator) {
            handleRequestRefresh(selectedCreator, (updated) => setSelectedCreator(updated));
          }
        }}
        onOpenShortlist={handleOpenShortlist}
        actionLabel={creators.find(creator => creator.id === selectedCreator?.id)?.saved ? 'Xem trong danh sách chọn' : undefined}
        actionDisabled={false}
      />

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
            setSelectedCreatorIds(previous => new Set([...previous].filter(id => id !== shortlistModalCreator.id)));
          }
        }}
      />
    </div>
    </ConfigProvider>
  );
}
