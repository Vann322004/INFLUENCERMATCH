import { invalidateDataManagerCacheForMutation, invalidateAdminCacheForMutation } from '../requestCache';
import { requestCrawler } from './crawlerTransport';
import apiClient, { getErrorMessage } from '../apiClient';
import type {
  CrawlPlatform,
  LiveCrawlResult,
  BatchCrawlResponse,
  BatchCrawlProgress,
  CrawlMonitorOverview,
} from '../../types/api/crawler.types';

type BatchCrawlProgressListener = (progress: BatchCrawlProgress) => void;

class CrawlerService {
  async submitForReview(result: LiveCrawlResult) {
    const saved = await this.requestCrawler<{candidateId: string; status: string}>(
      '/api/v1/candidates/review/submit', { method: 'POST', body: JSON.stringify(result) });
    if (!saved.candidateId || saved.status !== 'NEEDS_MANAGER_REVIEW')
      throw new Error('Máy chủ chưa xác nhận lưu hồ sơ chờ kiểm định.');
    return saved;
  }
  async reviewCandidate(candidateId: string, action: string, note: string) {
    return this.requestCrawler(`/api/v1/candidates/review/${encodeURIComponent(candidateId)}/action`, {
      method: 'POST', body: JSON.stringify({ action, note }),
    });
  }
  /**
   * Gọi API trực tiếp tới FastAPI Crawler Service (qua Vite proxy /crawler-api hoặc cổng 8000)
   */
  private async requestCrawler<T>(
    endpoint: string,
    options: RequestInit = {},
    timeoutMs = 25000
  ): Promise<T> {
    const result = await requestCrawler<T>(import.meta.env.VITE_CRAWLER_API_BASE_URL || '/crawler-api', endpoint, options, timeoutMs);
    invalidateDataManagerCacheForMutation(options.method, endpoint);
    invalidateAdminCacheForMutation(options.method, endpoint);
    return result;
  }

  /**
   * Cào trực tiếp 1 KOC thời gian thực (POST /api/v1/crawl/test-scrape)
   */
  async testScrape(profileUrl: string, platform: CrawlPlatform = 'TIKTOK'): Promise<LiveCrawlResult> {
    const cleanInput = profileUrl.trim();
    if (!cleanInput) {
      throw new Error('Vui lòng nhập đường dẫn kênh hoặc tên người dùng của Nhà sáng tạo');
    }

    return await this.requestCrawler<LiveCrawlResult>(
      '/api/v1/crawl/test-scrape',
      {
        method: 'POST',
        body: JSON.stringify({
          profile_url: cleanInput,
          platform: platform.toUpperCase(),
        }),
      },
      30000 // 30s cho 1 profile + clips
    );
  }

  /**
   * Cào hàng loạt theo ngành hàng hoặc danh sách (POST /api/v1/crawl/batch-crawl)
   */
  async collectAccounts(
    platform: CrawlPlatform,
    usernames: string[],
    maxChannels = 20,
    onProgress?: BatchCrawlProgressListener
  ): Promise<BatchCrawlResponse> {
    const limit = Math.max(1, Math.min(20, Math.trunc(maxChannels) || 1));
    const accounts = [...new Set(usernames.map(value => value.trim().replace(/^@+/, '')).filter(Boolean))].slice(0, limit);
    if (!accounts.length) throw new Error('Vui lòng nhập ít nhất một tài khoản.');
    if (platform.toUpperCase() === 'FACEBOOK') {
      const validFacebookAccount = (value: string) => {
        if (/^[A-Za-z0-9._]{1,100}$/.test(value)) return true;
        try {
          const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
          if (!/^(?:[a-z0-9-]+\.)*facebook\.com$/i.test(url.hostname)) return false;
          const parts = url.pathname.split('/').filter(Boolean);
          if (parts.length === 1 && parts[0] === 'profile.php') return /^\d+$/.test(url.searchParams.get('id') || '');
          if (parts.length === 3 && parts[0] === 'people') return /^\d+$/.test(parts[2]);
          return parts.length === 1 && /^[A-Za-z0-9._]{1,100}$/.test(parts[0]);
        } catch { return false; }
      };
      const invalid = accounts.filter(value => !validFacebookAccount(value));
      if (invalid.length) throw new Error(`Facebook cần username hoặc link hồ sơ, không dùng tên hiển thị. Hãy sửa ${invalid.length} mục: ${invalid.slice(0, 3).join(', ')}${invalid.length > 3 ? '…' : ''}`);
    }
    return this.batchCrawl({ platform, usernames: accounts, maxChannels: limit }, onProgress);
  }

  async batchCrawl(payload: {
    platform?: CrawlPlatform;
    category?: string;
    keywords?: string[];
    usernames?: string[];
    maxChannels?: number;
  }, onProgress?: BatchCrawlProgressListener): Promise<BatchCrawlResponse> {
    const plat = (payload.platform || 'TIKTOK').toUpperCase();
    const maxChannels = payload.maxChannels || 3;

    const body = JSON.stringify({
      platform: plat, category: payload.category,
      keywords: payload.keywords, usernames: payload.usernames || [], max_channels: maxChannels
    });
    const storageKey = `crawler.batch:${body}`;
    let taskId = '';
    try { taskId = sessionStorage.getItem(storageKey) || ''; } catch { /* Storage may be disabled. */ }
    if (!taskId) {
      const job = await this.requestCrawler<{ task_id: string }>(
        '/api/v1/crawl/batch-crawl/jobs',
        { method: 'POST', body },
        15000
      );
      if (!job.task_id) throw new Error('Máy chủ chưa trả mã tác vụ thu thập.');
      taskId = job.task_id;
      try { sessionStorage.setItem(storageKey, taskId); } catch { /* Keep tracking in memory. */ }
    }
    const deadline = Date.now() + 15 * 60 * 1000;
    let failures = 0;
    while (Date.now() < deadline) {
      let job: {
        status: string;
        result?: BatchCrawlResponse;
        error?: string;
        progress?: BatchCrawlProgress;
      };
      try {
        job = await this.requestCrawler(`/api/v1/crawl/batch-crawl/jobs/${encodeURIComponent(taskId)}`, {}, 10000);
        failures = 0;
      } catch (error) {
        if (++failures >= 3) throw new Error(`Tạm mất kết nối theo dõi tác vụ ${taskId}. Bấm bắt đầu với cùng cấu hình để tiếp tục theo dõi. ${error instanceof Error ? error.message : ''}`);
        await new Promise(resolve => setTimeout(resolve, 2000));
        continue;
      }
      if (job.progress) onProgress?.(job.progress);
      if (job.status === 'COMPLETED' && job.result) {
        try { sessionStorage.removeItem(storageKey); } catch { /* Storage may be disabled. */ }
        invalidateDataManagerCacheForMutation('POST', '/api/v1/crawl/batch-crawl');
        invalidateAdminCacheForMutation('POST', '/api/v1/crawl/batch-crawl');
        return job.result;
      }
      if (['FAILED', 'REVOKED'].includes(job.status)) {
        try { sessionStorage.removeItem(storageKey); } catch { /* Storage may be disabled. */ }
        throw new Error(job.error || `Tác vụ ${taskId} không hoàn tất.`);
      }
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    throw new Error(`Chưa có kết quả tác vụ ${taskId}. Bấm bắt đầu với cùng cấu hình để tiếp tục theo dõi; tác vụ không được gửi lại.`);
  }

  /**
   * Lấy Overview giám sát Crawler thời gian thực (GET /api/v1/monitor/overview)
   */
  async getOverview(limit = 30): Promise<CrawlMonitorOverview> {
    const overview = await this.requestCrawler<CrawlMonitorOverview>(
      `/api/v1/monitor/overview?limit=${Math.max(1, Math.min(100, Math.trunc(limit) || 30))}`,
      {},
      10000
    );
    // The crawler persists flat Creator payloads; older deployments wrap creator.
    const rawItems = overview.crawled_data?.items || [];
    return {
      ...overview,
      crawled_data: {
        ...overview.crawled_data,
        items: rawItems.map(item => {
          if (item.creator) return item;
          const flat = item as unknown as CrawlMonitorOverview['crawled_data']['items'][number]['creator'] & {
            recentPosts?: LiveCrawlResult['recent_posts']; collectedAt?: string;
          };
          return { creator: flat, recentPosts: flat.recentPosts, collectedAt: flat.collectedAt };
        }),
      },
    };
  }

  async getReviewCandidates(): Promise<{ items: LiveCrawlResult[]; complete: boolean }> {
    const rows = new Map<string, LiveCrawlResult>();
    let offset = 0;
    let legacy = false;
    while (true) {
      let page: { total: number; items?: LiveCrawlResult[]; candidates?: any[] };
      try {
        const path = legacy ? '/api/v1/candidates/review/pending' : '/api/v1/monitor/review-candidates';
        page = await this.requestCrawler(`${path}?limit=200&offset=${offset}`, {}, 10000);
      } catch (error) {
        if (!legacy && offset === 0 && (error as { status?: number })?.status === 404) {
          legacy = true;
          continue;
        }
        throw error;
      }
      const items: LiveCrawlResult[] | undefined = legacy && Array.isArray(page.candidates)
        ? page.candidates.map(candidate => ({
          status: 'success', candidate_id: candidate.id, platform: candidate.platform, username: candidate.username,
          display_name: candidate.display_name, author_id: candidate.external_id,
          avatar_url: candidate.avatar_url || candidate.avatarUrl,
          profile_url: candidate.profile_url, decision: candidate.decision,
          primary_type: candidate.primary_type, reason_codes: candidate.reason_codes,
          followers: candidate.evidence_summary?.followers,
          recent_posts: candidate.evidence_summary?.audit_posts, collected_at: candidate.updated_at,
        })) : page.items;
      if (!Array.isArray(items) || !Number.isFinite(page.total)) {
        throw new Error('Dữ liệu hàng chờ đối chiếu không hợp lệ.');
      }
      for (const row of items) rows.set(`${row.platform}:${row.username}`, row);
      offset += items.length;
      if (offset >= page.total) break;
      if (!items.length) throw new Error('Hàng chờ thay đổi trong lúc tải. Hãy làm mới danh sách.');
    }
    return { items: [...rows.values()], complete: !legacy };
  }

  /**
   * Đưa Creator vào hàng đợi phân loại Celery (POST /api/v1/crawl/enqueue)
   */
  async enqueueCandidate(
    platform: CrawlPlatform,
    username: string,
    forceDeepCrawl = false
  ): Promise<any> {
    return await this.requestCrawler<any>(
      '/api/v1/crawl/enqueue',
      {
        method: 'POST',
        body: JSON.stringify({
          platform: platform.toUpperCase(),
          username: username.trim().replace(/^@+/, '').trim(),
          force_deep_crawl: forceDeepCrawl,
        }),
      },
      10000
    );
  }

  /**
   * Kích hoạt làm mới KOC trong DB (POST /api/v1/crawl/trigger-db-refresh)
   */
  async triggerDbRefresh(limit = 25): Promise<any> {
    return await this.requestCrawler<any>(
      `/api/v1/crawl/trigger-db-refresh?limit=${limit}`,
      {
        method: 'POST',
      },
      15000
    );
  }

  /**
   * Thẩm định & Tái phân loại Creator hàng loạt - gọi qua backend proxy (POST /api/v1/data/crawler/db-normalization/reclassify)
   */
  async batchReclassify(payload: {
    limit?: number;
    offset?: number;
    platform?: string;
    category?: string;
    dry_run?: boolean;
    auto_quarantine?: boolean;
    recheck_taxonomy?: boolean;
  } = {}): Promise<any> {
    try {
      const response = await apiClient.post('/data/crawler/db-normalization/reclassify', {
        limit: payload.limit ?? 20,
        offset: payload.offset ?? 0,
        platform: payload.platform || undefined,
        category: payload.category || undefined,
        dry_run: payload.dry_run ?? false,
        auto_quarantine: payload.auto_quarantine ?? true,
        recheck_taxonomy: payload.recheck_taxonomy ?? false,
      }, { timeout: 125000 });
      const result = response.data?.data ?? response.data;
      if (result?.status === 'error') throw new Error(result.message || 'Không kiểm tra được dữ liệu.');
      return result;
    } catch (error) {
      const body = (error as { response?: { data?: { message?: string } } })?.response?.data;
      throw new Error(body?.message || getErrorMessage(error, 'Không kiểm tra được dữ liệu.'));
    }
  }

  /**
   * Read through the authenticated backend; crawler service keys never belong in browsers.
   */
  async getAuditReport(): Promise<any> {
    try {
      const response = await apiClient.get('/data/crawler/db-normalization/content-report');
      const result = response.data?.data ?? response.data;
      if (result?.status === 'error') throw new Error(result.message || 'Không tải được báo cáo.');
      return result;
    } catch (error) {
      const body = (error as { response?: { data?: { message?: string } } })?.response?.data;
      throw new Error(body?.message || getErrorMessage(error, 'Không tải được báo cáo.'));
    }
  }

  async getAuditEvidence(creatorId: string, platform: string, username: string, runId: string): Promise<any> {
    const params = new URLSearchParams({
      creator_id: creatorId, platform: platform.toUpperCase(),
      username, run_id: runId
    });
    return this.requestCrawler(`/api/v1/quality/audit-evidence?${params}`, {}, 10000);
  }
}

export const crawlerService = new CrawlerService();
