import { apiClient } from './apiClient';
import { assertContextFilteredDiscovery } from './discoveryContract';
import type { DiscoverCreatorsParams, CreatorDiscoveryPageResponse } from '../types/api/creator.types';

export interface DiscoveryOptions {
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
}

/** Read campaign matches from stored data; crawling is a separate refresh action. */
export async function runDiscovery(campaignId: string, params?: DiscoverCreatorsParams,
  options: DiscoveryOptions = {}): Promise<CreatorDiscoveryPageResponse> {
  options.signal?.throwIfAborted();
  options.onProgress?.('Đang tìm Nhà sáng tạo phù hợp với chiến dịch…');
  const response = await apiClient.get(`/campaigns/${campaignId}/discovery`, {
    params, signal: options.signal,
  });
  options.signal?.throwIfAborted();
  const envelope = response.data;
  if (envelope?.success === false) throw new Error('Không tải được danh sách Nhà sáng tạo.');
  const page = envelope?.data ?? envelope;
  assertContextFilteredDiscovery(page);
  return page;
}
