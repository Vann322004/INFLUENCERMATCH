import apiClient from '../apiClient';
import type { QualityItem } from '../../pages/data-manager/quality/types';

export interface QualityPage {
  items: QualityItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export function auditReviewError(error: unknown): string {
  const failure = error as { response?: { status?: number; data?: { message?: string } }; message?: string };
  switch (failure.response?.status) {
    case 404: return 'Backend đang kết nối chưa có API xử lý Thanh lọc dữ liệu. Cần cập nhật backend trước khi lưu quyết định; tải lại trang không khắc phục được lỗi này.';
    case 403: return 'Tài khoản chưa có quyền xử lý Thanh lọc dữ liệu.';
    case 401: return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    case 409: return 'Hồ sơ đã có dữ liệu mới hoặc đã được người khác xử lý. Bấm Tải lại trạng thái trước khi quyết định.';
    default: return failure.response?.data?.message || failure.message || 'Không tải được trạng thái xử lý hồ sơ.';
  }
}

export const dataQualityService = {
  async auditStatuses(creatorIds: string[]): Promise<QualityItem[]> {
    if (!creatorIds.length) return [];
    const response = await apiClient.post('/data/quality/audit-review/statuses', creatorIds);
    if (!Array.isArray(response.data?.data)) throw new Error('Không tải được trạng thái xử lý hồ sơ.');
    return response.data.data;
  },
  async reviewAuditedCreator(creatorId: string, request: {
    expectedMetricId: string; expectedCollectedAt: string;
    expectedQualityReviewedAt?: string | null;
    action: 'KEEP' | 'EXCLUDE'; creatorType: string; niche?: string; reason: string;
  }): Promise<QualityItem> {
    const response = await apiClient.put(`/data/quality/creators/${encodeURIComponent(creatorId)}/audit-review`, request);
    const result = response.data?.data;
    if (!result?.qualityReviewedAt || result.creatorId !== creatorId) throw new Error('Máy chủ chưa xác nhận lưu quyết định. Hãy tải lại trạng thái trước khi thử lại.');
    return result;
  },
  async pending(page = 0, size = 10): Promise<QualityPage> {
    const response = await apiClient.get('/data/quality/pending', { params: { page, size } });
    const result = response.data?.data;
    if (!Array.isArray(result?.items) || typeof result?.totalElements !== 'number') {
      throw new Error('Dữ liệu kiểm định trả về không đúng định dạng.');
    }
    return result;
  },
  async approve(metricId: string, niche: string, creatorType?: 'KOC' | 'KOL', reason?: string): Promise<QualityItem> {
    const response = await apiClient.put(`/data/quality/${encodeURIComponent(metricId)}/approve`, {
      niche: niche.trim(), creatorType, reason: reason?.trim(),
    });
    return response.data.data;
  },
  async reject(metricId: string, reason: string, reclassifiedType: string): Promise<QualityItem> {
    const response = await apiClient.put(`/data/quality/${encodeURIComponent(metricId)}/reject`, { reason: reason.trim(), reclassifiedType });
    return response.data.data;
  },
};
