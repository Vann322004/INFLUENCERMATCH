import apiClient from '../apiClient';
import type { ApiResponse, PageResponse } from '../../types/api/common.types';
import type { CollaborationStatus, VideoPlayback } from '../../types/api/collaboration.types';
import type {
  BriefPreview, DuplicateBriefRequest, DuplicateBriefResult, HistoryCampaignItem,
  CampaignFinancialSummary, CampaignFinancialSummaryRequest, HistoryCollaborationDetail,
  HistoryCollaborationItem, HistoryContext, HistoryDetail, HistoryFilters,
  CampaignLearningSummary,
} from '../../types/api/campaignHistory.types';

async function get<T>(url: string, signal: AbortSignal, params?: object): Promise<T> {
  return (await apiClient.get<ApiResponse<T>>(url, { signal, params })).data.data;
}

export const campaignHistoryService = {
  list: (filters: HistoryFilters, signal: AbortSignal) =>
    get<PageResponse<HistoryCampaignItem>>('/campaign-history', signal, filters),
  detail: (id: string, signal: AbortSignal) => get<HistoryDetail>(`/campaigns/${id}/history`, signal),
  learningSummary: (id: string, signal: AbortSignal) =>
    get<CampaignLearningSummary>(`/campaigns/${id}/history/learning-summary`, signal),
  contexts: (id: string, page: number, signal: AbortSignal) =>
    get<PageResponse<HistoryContext>>(`/campaigns/${id}/history/contexts`, signal, { page, size: 20 }),
  collaborations: (id: string, page: number, status: CollaborationStatus | undefined, signal: AbortSignal) =>
    get<PageResponse<HistoryCollaborationItem>>(`/campaigns/${id}/history/collaborations`, signal, { page, size: 20, status }),
  collaboration: (id: string, collaborationId: string, signal: AbortSignal) =>
    get<HistoryCollaborationDetail>(`/campaigns/${id}/history/collaborations/${collaborationId}`, signal),
  async saveFinancialSummary(id: string, payload: CampaignFinancialSummaryRequest, key: string) {
    return (await apiClient.post<ApiResponse<CampaignFinancialSummary>>(
      `/campaigns/${id}/history/financial-summary`, payload,
      { headers: { 'Idempotency-Key': key } },
    )).data.data;
  },
  collaborationVideo: (id: string, collaborationId: string, unit: string, submission: string, signal: AbortSignal, videoIndex = 0) =>
    get<VideoPlayback>(
      `/campaigns/${id}/history/collaborations/${collaborationId}/deliverables/${unit}/submissions/${submission}/video`,
      signal,
      videoIndex > 0 ? { videoIndex } : undefined,
    ),
  preview: (id: string, contextId: string | undefined, signal: AbortSignal) =>
    get<BriefPreview>(`/campaigns/${id}/duplicate-brief/preview`, signal, { contextId }),
  async duplicate(id: string, payload: DuplicateBriefRequest, key: string) {
    return (await apiClient.post<ApiResponse<DuplicateBriefResult>>(`/campaigns/${id}/duplicate-brief`, payload, {
      headers: { 'Idempotency-Key': key },
    })).data.data;
  },
};
