import { uploadImage } from './imageUploadService';
import { apiClient } from '../apiClient';
import { shortlistService } from './shortlistService';
import { createAdminQuery, usesAdminCache } from '../adminCache';
import { peekBrandCache, invalidateBrandKey, runBrandCached, usesBrandCache } from '../brandCache';
import { createDataManagerQuery, usesDataManagerCache, type CachedQuery } from '../dataManagerCache';
import { runDiscovery, type DiscoveryOptions } from '../liveDiscovery';
import type { ApiResponse } from '../../types/api/common.types';
import type {
  CreatorItem,
  CreatorDetail,
  CreatorVectorSearchItem,
  RateCardResponse,
  ShortlistItem,
  SendInvitationRequest,
  InvitationResponse,
  DiscoverCreatorsParams,
  RelaxationSuggestion,
  CreatorDiscoveryPageResponse,
} from '../../types/api/creator.types';

const loadCreators = async (): Promise<CreatorItem[]> => {
    const response = await apiClient.get<ApiResponse<CreatorItem[]>>('/creators');
    const payload = response.data;
    const items = payload?.data ?? payload;
    if (payload?.success === false || !Array.isArray(items) || items.some(item => !item || typeof item.id !== 'string')) {
      throw new Error('Dữ liệu danh sách nhà sáng tạo không hợp lệ.');
    }
    try {
      const withAvatars = items.filter(c => typeof c.avatarUrl === 'string' && c.avatarUrl.startsWith('http'));
      localStorage.setItem('IM_SHOWCASE_CREATORS', JSON.stringify(withAvatars.slice(0, 6)));
    } catch { /* Storage is optional. */ }
    return items;
  };

const getAdminCreators = createAdminQuery('creators:list', loadCreators, { tags: ['admin-creators'] });
const getDataManagerCreators = createDataManagerQuery('creators:list', loadCreators, {
  ttl: 60_000,
  tags: ['creator-data'],
});

const getCreators: CachedQuery<CreatorItem[]> = Object.assign(
  (): Promise<CreatorItem[]> => {
    if (usesBrandCache()) {
      return runBrandCached('creators:list', loadCreators, { ttl: 60_000, tags: ['brand-creators', 'brand-dashboard'] });
    }
    if (usesAdminCache()) return getAdminCreators();
    if (usesDataManagerCache()) return getDataManagerCreators();
    return loadCreators();
  },
  {
    peek: () => {
      if (usesBrandCache()) return peekBrandCache<CreatorItem[]>('creators:list');
      if (usesAdminCache()) return getAdminCreators.peek();
      if (usesDataManagerCache()) return getDataManagerCreators.peek();
      return undefined;
    },
    invalidate: () => {
      if (usesBrandCache()) invalidateBrandKey('creators:list');
      else if (usesAdminCache()) getAdminCreators.invalidate();
      else if (usesDataManagerCache()) getDataManagerCreators.invalidate();
    },
  },
);

export const creatorService = {
  async requestCreatorCollection(campaignId: string, platform: string, profileUrl: string, requestId: string) {
    const response = await apiClient.post(`/campaigns/${campaignId}/creator-collection-requests`,
      { platform: platform.toUpperCase(), profileUrl: profileUrl.trim() },
      { headers: { 'Idempotency-Key': requestId } });
    const result = response.data?.data;
    if (!result?.requestId || !['QUEUED', 'COLLECTING', 'FOUND'].includes(result.status)) {
      throw new Error('Máy chủ chưa xác nhận yêu cầu thu thập creator.');
    }
    return result as CreatorCollectionRequest;
  },
  async listCreatorCollectionRequests(campaignId: string): Promise<CreatorCollectionRequest[]> {
    const response = await apiClient.get(`/campaigns/${campaignId}/creator-collection-requests`);
    const result = response.data?.data;
    if (!Array.isArray(result)) throw new Error('Không tải được danh sách yêu cầu thu thập.');
    return result as CreatorCollectionRequest[];
  },
  async requestDataRefresh(campaignId: string, creatorId: string, requestId: string): Promise<{ requestId: string; creatorId: string; status: string; message: string }> {
    const response = await apiClient.post(`/campaigns/${campaignId}/creators/${creatorId}/refresh`, undefined,
      { headers: { 'Idempotency-Key': requestId } });
    const result = response.data?.data;
    if (response.status !== 202 || result?.creatorId !== creatorId || !['RESERVED', 'QUEUED'].includes(result.status)) {
      throw new Error('Máy chủ chưa xác nhận yêu cầu cập nhật dữ liệu.');
    }
    return result;
  },
  /**
   * Lọc Creator có sẵn trong DB theo ngữ cảnh chiến dịch, chưa chấm điểm AI.
   * Swagger Tag: "Creator Discovery"
   * GET /campaigns/{campaignId}/discovery
   * OperationId: discoverCreators
   * Summary: Discover creators for campaign
   * AI scoring is available separately after the Brand selects its shortlist.
   * Query params: keyword, niche, minFollowers, maxFollowers, page, size
   */
  async discoverCreators(
    campaignId: string,
    params?: DiscoverCreatorsParams,
    options?: DiscoveryOptions
  ): Promise<CreatorDiscoveryPageResponse> {
    return runDiscovery(campaignId, params, options);
  },

  async getRelaxationSuggestions(campaignId: string): Promise<RelaxationSuggestion[]> {
    const response = await apiClient.get<ApiResponse<RelaxationSuggestion[]>>(
      `/campaigns/${campaignId}/discovery/relaxation-suggestions`
    );
    const data = response.data?.data ?? response.data;
    return Array.isArray(data) ? data : [];
  },
  /**
   * Lấy danh sách toàn bộ creator công khai
   */
  getCreators,

  /**
   * Lấy thông tin chi tiết của creator theo ID (GET /creators/{id})
   */
  async getCreatorById(id: string): Promise<CreatorDetail> {
    const response = await apiClient.get<ApiResponse<CreatorDetail>>(`/creators/${id}`);
    const payload = response.data;
    const detail = payload?.data ?? payload as unknown as CreatorDetail;
    if (payload?.success === false || !detail || detail.id !== id) {
      throw new Error('Dữ liệu hồ sơ nhà sáng tạo không hợp lệ.');
    }
    return detail;
  },

  /**
   * Tìm kiếm creator bằng ngữ nghĩa / AI vector search
   * GET /creators/search/semantic?q={keyword}&limit=20 (Model BKAI 768-dim pgvector)
   */
  async searchSemantic(query: string, limit = 20): Promise<CreatorVectorSearchItem[]> {
    const response = await apiClient.get<ApiResponse<CreatorVectorSearchItem[]>>(
      `/creators/search/semantic`,
      {
        params: { q: query, limit },
      }
    );
    const data = response.data?.data ?? response.data;
    return Array.isArray(data) ? data : [];
  },

  /**
   * Lấy bảng giá (rate card) của creator (GET /creators/{id}/rate-card)
   */
  async getRateCard(creatorId: string): Promise<RateCardResponse> {
    const response = await apiClient.get<ApiResponse<RateCardResponse>>(
      `/creators/${creatorId}/rate-card`
    );
    return response.data?.data || (response.data as unknown as RateCardResponse);
  },

  /**
   * Lấy danh mục các niches/ngành hàng chuẩn (GET /taxonomies/niches)
   */
  async getNiches(): Promise<string[]> {
    try {
      const response = await apiClient.get<any>('/taxonomies/niches');
      const raw = response.data;
      if (Array.isArray(raw)) return raw;
      if (Array.isArray(raw?.data)) return raw.data;
      return [];
    } catch (err) {
      console.warn('[creatorService] Lỗi khi tải /taxonomies/niches:', err);
      return [];
    }
  },

  /**
   * Gửi yêu cầu claim hồ sơ creator
   */
  async claimCreator(creatorId: string, evidence: Record<string, unknown>): Promise<void> {
    await apiClient.post(`/creators/${creatorId}/claim`, evidence);
  },

  /**
   * Lấy danh sách yêu cầu claim của tài khoản hiện tại
   */
  async getMyClaims(): Promise<unknown[]> {
    const response = await apiClient.get<ApiResponse<unknown[]>>('/creator-claims/me');
    return response.data.data || [];
  },

  /**
   * Read every backend page for existing consumers of the array contract.
   */
  async getShortlist(campaignId: string): Promise<ShortlistItem[]> {
    return (await shortlistService.all(campaignId)).map(item => ({ ...item,
      creatorName: item.creatorName ?? '', addedAt: item.addedAt ?? '', note: item.note ?? undefined,
      platform: item.platform ?? undefined, avatarUrl: item.avatarUrl ?? undefined,
      followers: item.followers ?? undefined, engagementRate: item.engagementRate ?? undefined, niche: item.niche ?? undefined,
    }));
  },
  addToShortlist: shortlistService.add,
  updateShortlist: shortlistService.update,
  removeFromShortlist: shortlistService.remove,
  compareShortlist: shortlistService.compare,

  async sendInvitation(creatorId: string, payload: SendInvitationRequest): Promise<InvitationResponse> {
    const response = await apiClient.post<ApiResponse<InvitationResponse>>(
      `/creators/${creatorId}/invite`,
      { creatorId, ...payload }
    );
    return response.data?.data || (response.data as unknown as InvitationResponse);
  },

  /**
   * Upload creator avatar to Cloudinary via backend API
   * POST /creators/{creatorId}/avatar
   */
  async uploadAvatar(creatorId: string, file: File, signal?: AbortSignal): Promise<{ url: string; storageKey: string }> {
    const data = await uploadImage<{ url: string; storageKey: string }>(`/creators/${creatorId}/avatar`, file, signal);
    if (!data.url || !data.storageKey || new URL(data.url).protocol !== 'https:') {
      throw new Error('Máy chủ chưa xác nhận ảnh đại diện đã tải lên.');
    }
    return data;
  },
};

export interface CreatorCollectionRequest {
  requestId: string;
  campaignId: string;
  creatorId?: string | null;
  platform: string;
  username: string;
  status: 'QUEUED' | 'COLLECTING' | 'FOUND' | 'FAILED' | string;
  taskId?: string | null;
  addedToCampaign: boolean;
  campaignLimit: number;
  campaignUsed: number;
  requestedAt: string;
  message: string;
}
