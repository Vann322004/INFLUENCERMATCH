import { collectionOutcomeLabel } from '../../../../../services/collectionDecision';
import { collectionOutcome } from '../../../../../services/collectionDecision';
import { collectionDatabaseStatus, collectionDatabaseLabel } from '../../../../../services/collectionDecision';
import { saveCollectionResults, restoreCrawledAvatars } from '../../../../../services/collectionResults';
import { useCollectionState } from '../../../../../hooks/useCollectionState';
import type { LiveCrawlResult } from '../../../../../types/api/crawler.types';
import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Button, message, Table, Tag } from 'antd';
import HunterSetupCard from './HunterSetupCard';
import { nicheService, type Niche } from '../../../../../services/api/nicheService';
import HunterRadarScanner from './HunterRadarScanner';
import DiscoveredFeedCard, { type DiscoveredKocItem } from './DiscoveredFeedCard';
import DirectCrawlModal from '../DirectCrawlModal';
import { crawlerService } from '../../../../../services/api/crawlerService';
import { dataQualityService } from '../../../../../services/api/dataQualityService';
import { DATA_MANAGER_ROUTES } from '../../../../../constants/adminRoutes';
import type { BatchCrawlProgress, CrawlPlatform } from '../../../../../types/api/crawler.types';
import { useLanguage } from '../../../../../contexts/languageHooks';
import { formatCrawlReason } from './formatCrawlReason';

export default function AutoHunterTab({ mode = 'category' }: { mode?: 'category' | 'custom' }) {
  const { language } = useLanguage();
  const en = language === 'en';
  const [platform, setPlatform] = useCollectionState<string>(`hunter.${mode}.platform`, 'ALL');
  const [topics, setTopics] = useState<Niche[]>([]);
  const [topicsLoading, setTopicsLoading] = useState(true);
  const [topicsError, setTopicsError] = useState('');
  const [topicsVersion, setTopicsVersion] = useState(0);
  const [selectedTopic, setSelectedTopic] = useCollectionState<string>(`hunter.${mode}.selectedTopic`, '');
  const [activeKeywords, setActiveKeywords] = useCollectionState<string[]>(`hunter.${mode}.activeKeywords`, []);
  const [customUsernames, setCustomUsernames] = useCollectionState<string>(`hunter.${mode}.customUsernames`, '');
  const [maxKocs, setMaxKocs] = useCollectionState<number>(`hunter.${mode}.maxKocs`, 5);
  const [loading, setLoading] = useCollectionState<boolean>(`hunter.${mode}.loading`, false, false);

  // Radar state — driven bởi response thực từ API
  const [currentKeyword, setCurrentKeyword] = useCollectionState<string>(`hunter.${mode}.currentKeyword`, '');
  const [progressPercent, setProgressPercent] = useCollectionState<number>(`hunter.${mode}.progressPercent`, 0);
  const [waitSeconds, setWaitSeconds] = useState(0);
  const [huntError, setHuntError] = useState('');
  useEffect(() => {
    if (!loading) return;
    setWaitSeconds(0);
    setHuntError('');
    const started = Date.now();
    const waitTimer = setInterval(() => {
      setWaitSeconds(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => {
      clearInterval(waitTimer);
    };
  }, [loading]);

  const [scannedCount, setScannedCount] = useCollectionState<number>(`hunter.${mode}.scannedCount`, 0);
  const [filteredOutCount, setFilteredOutCount] = useCollectionState<number>(`hunter.${mode}.filteredOutCount`, 0);
  const [pendingReviewCount, setPendingReviewCount] = useCollectionState<number | null>(`hunter.${mode}.pendingReviewCount`, null);
  const [matchedCount, setMatchedCount] = useCollectionState<number>(`hunter.${mode}.matchedCount`, 0);
  const [logLines, setLogLines] = useCollectionState<string[]>(`hunter.${mode}.logLines`, []);

  // Discovered Feed
  const [discoveredList, setDiscoveredList] = useCollectionState<DiscoveredKocItem[]>(`hunter.${mode}.discoveredList`, []);
  const [inspectModalOpen, setInspectModalOpen] = useState<boolean>(false);
  const [inspectUsername, setInspectUsername] = useState<string>('');

  const [rawResults, setRawResults] = useCollectionState<LiveCrawlResult[]>(`hunter.${mode}.results`, []);
  const feedRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (mode !== 'custom') return;
    const params = new URLSearchParams(location.search);
    const username = params.get('username')?.trim();
    if (!username) return;
    setCustomUsernames(username);
    const targetPlatform = (params.get('platform') || 'TIKTOK').toUpperCase();
    if (['TIKTOK', 'FACEBOOK', 'INSTAGRAM'].includes(targetPlatform)) setPlatform(targetPlatform);
    setMaxKocs(1);
  }, [location.search, mode]);

  useEffect(() => {
    if (mode !== 'category') { setTopicsLoading(false); return; }
    let active = true;
    nicheService.list().then(rows => {
      if (!active) return;
      const enabled = rows.filter(row => row.active);
      setTopics(enabled);
      if (!enabled.some(topic => topic.id === selectedTopic)) {
        setSelectedTopic(enabled[0]?.id || '');
        setActiveKeywords(enabled[0]?.keywords || []);
      }
    }).catch((error) => {
      if (!active) return;
      setTopics([]);
      setSelectedTopic('');
      setActiveKeywords([]);
      const status = error?.response?.status;
      const detail = status === 401 ? (en ? 'Your session expired. Sign in again.' : 'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.')
        : status === 403 ? (en ? 'Access denied. Check your account permissions or server configuration.' : 'Yêu cầu bị từ chối. Kiểm tra quyền tài khoản hoặc cấu hình máy chủ.')
        : status === 404 ? (en ? 'The server does not have the niche management API yet. Update the backend.' : 'Máy chủ chưa có API quản lý lĩnh vực. Cần cập nhật backend.')
        : status >= 500 ? (en ? 'The server could not load niches. Please try again later.' : 'Máy chủ gặp lỗi khi tải lĩnh vực. Vui lòng thử lại sau.')
        : error?.message === 'INVALID_CRAWL_FIELDS_RESPONSE' ? (en ? 'The niche data format is invalid.' : 'Dữ liệu lĩnh vực trả về không đúng định dạng.')
        : (en ? 'Could not connect to the niche API. Check your connection and try again.' : 'Không kết nối được API lĩnh vực. Vui lòng kiểm tra kết nối và thử lại.');
      setTopicsError(`${en ? 'Could not load creator discovery niches' : 'Không tải được lĩnh vực tìm nhà sáng tạo'}${status ? ` (HTTP ${status})` : ''}. ${detail}`);
    }).finally(() => { if (active) setTopicsLoading(false); });
    return () => { active = false; };
  }, [topicsVersion, mode, en]);

  const reloadTopics = () => {
    setTopicsLoading(true);
    setTopicsError('');
    setTopicsVersion(value => value + 1);
  };

  const handleNavigateQuality = () => {
    navigate(DATA_MANAGER_ROUTES.DATA_QUALITY);
  };

  const handleSelectTopic = (topicId: string) => {
    setSelectedTopic(topicId);
    const found = topics.find((t) => t.id === topicId);
    if (found) setActiveKeywords(found.keywords || []);
  };

  const handleStartHunting = async () => {
    if (loading) return;
    let usernamesToCrawl: string[] = [];

    if (mode === 'custom') {
      usernamesToCrawl = customUsernames
        .split(/[\n,]+/)
        .map((u) => u.trim().replace(/^@/, ''))
        .filter(Boolean);

      if (usernamesToCrawl.length === 0) {
        message.warning(en ? 'Enter at least one username or channel link.' : 'Vui lòng nhập ít nhất 1 username hoặc link kênh!');
        return;
      }
    } else {
      if (topicsLoading || topicsError || !topics.some(topic => topic.id === selectedTopic)) {
        message.warning(en ? 'Choose an active niche.' : 'Vui lòng chọn một lĩnh vực đang bật.');
        return;
      }
      if (activeKeywords.length === 0) {
        message.warning(en ? 'Choose or enter at least one keyword to discover creators.' : 'Vui lòng chọn hoặc nhập ít nhất 1 từ khóa để tìm nhà sáng tạo!');
        return;
      }
    }

    const targetCount = mode === 'custom' ? usernamesToCrawl.length : maxKocs;
    setLoading(true);
    setHuntError('');
    setProgressPercent(0);
    setScannedCount(targetCount);
    setFilteredOutCount(0);
    setMatchedCount(0);
    setDiscoveredList([]);
    setRawResults([]);

    const now = () => new Date().toLocaleTimeString(en ? 'en-US' : 'vi-VN');
    const topicObj = topics.find((t) => t.id === selectedTopic);
    const categoryCode = topicObj?.name || '';
    const crawlPlatform = platform as CrawlPlatform;

    if (mode === 'custom') {
      setLogLines([
        `[${now()}] ${en ? `Starting collection for ${usernamesToCrawl.length} accounts…` : `Bắt đầu thu thập dữ liệu từ ${usernamesToCrawl.length} tài khoản trong danh sách...`}`,
        `[${now()}] ${en ? 'Targets:' : 'Danh sách mục tiêu:'} ${usernamesToCrawl.slice(0, 5).join(', ')}${usernamesToCrawl.length > 5 ? '...' : ''}`,
      ]);
      setCurrentKeyword(usernamesToCrawl[0] || 'custom');
    } else {
      setLogLines([
        `[${now()}] ${en ? `Starting collection for up to ${maxKocs} channels in ${topicObj?.name}…` : `Bắt đầu thu thập dữ liệu từ ${maxKocs} kênh thuộc lĩnh vực ${topicObj?.name}...`}`,
        `[${now()}] ${en ? 'Platform:' : 'Nền tảng:'} ${platform === 'ALL' ? (en ? 'All platforms (TikTok, Facebook, Instagram)' : 'Tất cả nền tảng (TikTok, Facebook, Instagram)') : platform} | ${en ? 'Keywords:' : 'Từ khóa:'} ${activeKeywords.join(', ')}`,
      ]);
      setCurrentKeyword(activeKeywords[0] || categoryCode || '');
    }

    const handleProgress = (progress: BatchCrawlProgress) => {
      if (progress.current_keyword) setCurrentKeyword(progress.current_keyword);
      if (progress.logs?.length) setLogLines(progress.logs);
    };

    try {
      const res = mode === 'custom' ? await crawlerService.collectAccounts(
        crawlPlatform, usernamesToCrawl, targetCount, handleProgress
      ) : await crawlerService.batchCrawl({
        platform: crawlPlatform,
        category: categoryCode,
        keywords: activeKeywords,
        maxChannels: maxKocs,
      }, handleProgress);


      const summary = res.summary;
      const totalReq = summary?.total_requested ?? (res.results?.length ?? maxKocs);
      const failedCnt = summary?.failed_count ?? 0;

      res.results = restoreCrawledAvatars(res.results || [])
        .filter((row) => Boolean(row.username?.trim().replace(/^@+/, '').trim()));
      setRawResults(res.results);

      // Backend decisions are authoritative for eligibility.
      let rejectedCount = 0;
      let acceptedCount = 0;
      let reviewCount = 0;
      const rejectedNames: string[] = [];

      const mappedList: DiscoveredKocItem[] = (res.results || [])
        .filter((r) => Boolean(r.username?.trim().replace(/^@+/, '').trim()))
        .map((r, idx) => {
          const username = (r.username || `koc_${idx}`).replace(/^@/, '');
          const followers = r.followers || 0;
          const isBrandOrSpam = r.primary_type === 'BRAND' || r.primary_type === 'SPAM';
          const outcome = isBrandOrSpam ? 'rejected' : collectionOutcome(r.decision, r.primary_type);

          const isRejected = outcome === 'rejected' || r.status === 'error';
          const isReview = outcome === 'review';
          const isAccepted = outcome === 'accepted' && !isRejected;

          if (isRejected) {
            rejectedCount++;
            rejectedNames.push(`@${username}`);
          } else if (isReview) {
            reviewCount++;
          } else if (isAccepted) {
            acceptedCount++;
          }

          const isKol = r.primary_type === 'KOL' || r.decision === 'AUTO_ACCEPT_KOL';

          const itemStatus = collectionDatabaseStatus(r);

          return {
            id: `koc_${r.author_id || username}_${idx}`,
            username,
            displayName: r.display_name || username,
            platform: r.platform || 'TIKTOK',
            followers,
            heartCount: r.heart_count,
            videoCount: r.video_count,
            avatarUrl: r.avatar_url || r.avatarUrl,
            avatarFallbackUrl: r.avatar_fallback_url,
            profileUrl: r.profile_url,
            topicKeyword: r.search_keyword || categoryCode || 'Chưa có từ khóa',
            primaryType: isRejected ? (r.primary_type || 'REJECTED') : (isKol ? 'KOL' : 'KOC'),
            decision: isRejected ? (r.decision || 'AUTO_REJECT') : (r.decision || (isKol ? 'AUTO_ACCEPT_KOL' : 'AUTO_ACCEPT_KOC')),
            bio: r.bio || r.error,
            latencyMs: r.latency_ms,
            status: itemStatus,
            ingestion: r.ingestion,
          };
        });

      saveCollectionResults(res.results || [], mode === 'custom' ? 'manual' : 'automatic');

      const totalExcluded = failedCnt + rejectedCount;
      const savedCount = mappedList.filter(item => item.status === 'INGESTED').length;
      const saveProblemCount = mappedList.filter(item => ['FAILED', 'UNCONFIRMED'].includes(item.status)).length;
      setScannedCount(totalReq);
      setFilteredOutCount(totalExcluded);
      setMatchedCount(acceptedCount);

      if (mappedList.length > 0) {
        setProgressPercent(100);
        setDiscoveredList(mappedList);

        const newLogs = [
          `[${now()}] Đã thu thập và kiểm định ${mappedList.length}/${totalReq} kênh mục tiêu: ${acceptedCount} đạt chuẩn KOC/KOL, ${rejectedCount} bị từ chối/không đạt${reviewCount > 0 ? `, ${reviewCount} chờ kiểm định` : ''}.`,
        ];
        newLogs.push(`[${now()}] Đã xác nhận lưu DB ${savedCount}/${mappedList.length} kênh${saveProblemCount ? `; ${saveProblemCount} kênh lưu lỗi hoặc chưa có xác nhận` : ''}.`);
        if (rejectedCount > 0) {
          newLogs.push(`[${now()}] Đã phân loại từ chối ${rejectedCount} tài khoản (Shop/Brand/Spam hoặc không đủ tiêu chí): ${rejectedNames.slice(0, 5).join(', ')}${rejectedNames.length > 5 ? '...' : ''}`);
        }
        if (acceptedCount > 0) {
          newLogs.push(`[${now()}] Có ${acceptedCount} nhà sáng tạo đạt chuẩn chất lượng Tier-0.`);
        }
        setLogLines(newLogs);

        if (saveProblemCount > 0) {
          message.warning(en ? `Collected ${mappedList.length} channels; database saving is unconfirmed for ${saveProblemCount}. Check the save status.` : `Thu thập xong ${mappedList.length} kênh; ${saveProblemCount} kênh chưa được xác nhận lưu DB. Xem trạng thái lưu dữ liệu.`);
        } else if (acceptedCount > 0) {
          message.success(en ? `Collected ${mappedList.length} channels; ${acceptedCount} met KOC/KOL criteria.` : `Đã thu thập ${mappedList.length} kênh; ${acceptedCount} kênh đạt chuẩn KOC/KOL.`);
        } else if (reviewCount > 0) {
          message.warning(en ? `Collected ${mappedList.length} channels; ${reviewCount} need review. Confirmed ${savedCount} saved to the database.` : `Đã thu thập ${mappedList.length} kênh; ${reviewCount} kênh cần kiểm định. Đã xác nhận lưu DB ${savedCount} kênh.`);
        } else {
          message.warning(en ? `Collected ${mappedList.length} channels; none met the KOC criteria.` : `Đã thu thập dữ liệu ${mappedList.length} kênh; tất cả đều bị từ chối do không đủ tiêu chuẩn KOC.`);
        }

        // Tự động cuộn xuống bảng kết quả
        setTimeout(() => {
          feedRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 150);
      } else {
        setProgressPercent(100);
        setLogLines([
          `[${now()}] ${en ? 'No channels matched the selected keywords.' : 'Không tìm thấy kênh nào trên nguồn tìm kiếm với từ khóa đã chọn.'}`,
          `[${now()}] Gợi ý: Hãy thử đổi từ khóa hoặc tăng phạm vi tìm kiếm.`,
        ]);
        message.warning(en ? 'No channels matched the selected keywords.' : 'Không tìm thấy kênh nào trên nguồn tìm kiếm với từ khóa đã chọn.');
      }
    } catch (err: any) {
      setHuntError(err.message || (en ? 'Could not start the data collection request.' : 'Không gửi được yêu cầu thu thập dữ liệu.'));
      setLogLines((prev) => [`[${now()}] ${en ? 'Collection returned no result:' : 'Chưa nhận được kết quả thu thập:'} ${err.message || (en ? 'Data unavailable' : 'Không thể lấy dữ liệu')}`, ...prev]);
      message.error(err.message || 'Lỗi khi thu thập dữ liệu');
    } finally {
      setLoading(false);
      setPendingReviewCount(null);
      dataQualityService.pending(0, 1)
        .then(result => setPendingReviewCount(result.totalElements))
        .catch(() => setPendingReviewCount(null));
    }
  };

  const handleImportSingle = async (item: DiscoveredKocItem) => {
    if (item.status === 'COLLECTION_FAILED' || (!item.followers && !item.videoCount)) {
      message.warning(en ? 'This channel has no public metrics or posts to save.' : 'Kênh chưa có chỉ số hoặc bài đăng để lưu.');
      return;
    }
    message.loading({ content: en ? `Saving @${item.username}…` : `Đang lưu @${item.username} vào hệ thống...`, key: 'imp_single' });
    try {
      await crawlerService.enqueueCandidate(item.platform as any, item.username, true);
      setDiscoveredList((prev) =>
        prev.map((k) => (k.id === item.id ? { ...k, status: 'QUEUED' } : k))
      );
      message.success({ content: en ? `@${item.username} added to the sync queue.` : `Đã đưa @${item.username} vào hàng đợi đồng bộ.`, key: 'imp_single' });
    } catch {
      message.error({ content: en ? 'Could not save creator.' : 'Lỗi khi lưu nhà sáng tạo', key: 'imp_single' });
    }
  };

  const handleImportAll = async () => {
    const importable = discoveredList.filter((k) => k.status !== 'REJECTED' && k.status !== 'INGESTED'
      && k.status !== 'COLLECTION_FAILED' && (Boolean(k.followers) || Boolean(k.videoCount)));
    if (importable.length === 0) {
      message.info(en ? 'No new eligible creators to sync.' : 'Không có nhà sáng tạo đạt chuẩn mới nào để đồng bộ.');
      return;
    }
    message.loading({ content: en ? `Syncing ${importable.length} creators…` : `Đang đồng bộ ${importable.length} nhà sáng tạo vào Database...`, key: 'imp_all' });
    try {
      const submissions = await Promise.allSettled(
        importable.map((k) =>
          crawlerService.enqueueCandidate(k.platform as any, k.username, false)
        )
      );
      const queuedIds = new Set(importable.filter((_, index) => submissions[index].status === 'fulfilled').map(item => item.id));
      setDiscoveredList(prev => prev.map(item => queuedIds.has(item.id) ? { ...item, status: 'QUEUED' } : item));
      const failedCount = submissions.length - queuedIds.size;
      message[failedCount ? 'warning' : 'success']({ content: en
        ? `Queued ${queuedIds.size} profiles.${failedCount ? ` ${failedCount} failed; please retry.` : ''}`
        : `Đã gửi ${queuedIds.size} hồ sơ vào hàng đợi.${failedCount ? ` ${failedCount} hồ sơ gửi thất bại, hãy thử lại.` : ''}`, key: 'imp_all' });
    } catch {
      message.error({ content: en ? 'Could not save the creator list.' : 'Lỗi khi lưu danh sách nhà sáng tạo', key: 'imp_all' });
    }
  };

  const handleInspectDetail = (item: DiscoveredKocItem) => {
    setInspectUsername(item.username);
    setInspectModalOpen(true);
  };

  return (
    <div>
      <HunterSetupCard
        topics={topics}
        topicsLoading={topicsLoading}
        topicsError={topicsError}
        topicsManagementPath={DATA_MANAGER_ROUTES.TAXONOMY}
        onReloadTopics={reloadTopics}
        mode={mode}
        platform={platform}
        selectedTopic={selectedTopic}
        activeKeywords={activeKeywords}
        customUsernames={customUsernames}
        onCustomUsernamesChange={setCustomUsernames}
        maxKocs={maxKocs}
        loading={loading}
        onPlatformChange={setPlatform}
        onSelectTopic={handleSelectTopic}
        onKeywordsChange={setActiveKeywords}
        onMaxKocsChange={setMaxKocs}
        onStartHunting={handleStartHunting}
      />

      {(loading || logLines.length > 0 || !!huntError) && (
        <HunterRadarScanner
          loading={loading}
          currentKeyword={currentKeyword}
          progressPercent={progressPercent}
          waitSeconds={waitSeconds}
          errorMessage={huntError}
          scannedCount={scannedCount}
          filteredOutCount={filteredOutCount}
          pendingReviewCount={pendingReviewCount}
          matchedCount={matchedCount}
          logLines={logLines}
          onNavigateQuality={handleNavigateQuality}
        />
      )}

      {rawResults.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <h3>{en ? `Recently collected channels (${rawResults.length})` : `Danh sách kênh vừa thu thập (${rawResults.length})`}</h3>
          <Table<LiveCrawlResult> dataSource={rawResults}
            rowKey={(row) => `${row.platform}:${row.username}`}
            pagination={{ pageSize: 10 }} scroll={{ x: 900 }}
            columns={[
              { title: en ? 'Account' : 'Tài khoản', key: 'account', render: (_, row) => (
                <div><strong>{row.display_name || row.username}</strong><br />
                  <span>@{(row.username || '').replace(/^@+/, '')}</span></div>
              ) },
              { title: en ? 'Platform' : 'Nền tảng', dataIndex: 'platform' },
              { title: en ? 'Followers' : 'Người theo dõi', key: 'followers', render: (_, row) =>
                row.followers == null ? '—' : row.followers.toLocaleString(en ? 'en-US' : 'vi-VN') },
              { title: en ? 'Collection' : 'Thu thập', key: 'collection', render: (_, row) => row.status === 'success' ? (en ? 'Collected' : 'Đã thu thập xong') : (en ? 'Failed' : 'Thu thập thất bại') },
              { title: en ? 'Review result' : 'Phân loại', key: 'outcome', render: (_, row) => {
                const outcome = collectionOutcome(row.decision, row.primary_type);
                return <Tag color={row.status === 'error' || outcome === 'rejected' ? 'red' : outcome === 'accepted' ? 'green' : 'orange'}>
                  {row.status === 'error' ? (en ? 'Collection error' : 'Lỗi thu thập')
                    : row.reason_codes?.includes('INSUFFICIENT_VIETNAM_EVIDENCE') ? (en ? 'Market verification needed' : 'Chờ xác minh thị trường')
                      : collectionOutcomeLabel(outcome, en)}</Tag>;
              } },
              { title: en ? 'Database status' : 'Lưu dữ liệu', key: 'persistence', render: (_, row) => {
                const state = collectionDatabaseStatus(row);
                return <Tag color={state === 'INGESTED' ? 'green' : state === 'FAILED' ? 'red' : 'orange'}>{collectionDatabaseLabel(state, en)}</Tag>;
              } },
              { title: en ? 'Reason / details' : 'Lý do / chi tiết', key: 'reason', render: (_, row) =>
                <div>{formatCrawlReason(row, en)}</div> },
              { title: en ? 'Actions' : 'Thao tác', key: 'details', width: 120, render: (_, row) => <Button size="small"
                disabled={row.status === 'error'} onClick={() => { setInspectUsername(row.username); setInspectModalOpen(true); }}>{en ? 'View details' : 'Xem chi tiết'}</Button> },
            ]} />
        </div>
      )}

      <div ref={feedRef}>
        {discoveredList.length > 0 && (
          <DiscoveredFeedCard
            discoveredList={discoveredList}
            onImportSingle={handleImportSingle}
            onImportAll={handleImportAll}
            onInspectDetail={handleInspectDetail}
          />
        )}
      </div>

      <DirectCrawlModal
        open={inspectModalOpen}
        onClose={() => setInspectModalOpen(false)}
        defaultInput={inspectUsername}
        initialResult={rawResults.find(result => result.username.replace(/^@/, '') === inspectUsername)}
      />
    </div>
  );
}
