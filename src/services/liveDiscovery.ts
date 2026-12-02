import { apiClient } from './apiClient';
import { assertContextFilteredDiscovery } from './discoveryContract';
import type { DiscoverCreatorsParams, CreatorDiscoveryPageResponse } from '../types/api/creator.types';

export interface LiveDiscoveryOptions {
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
}

function pause(signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(new DOMException('Discovery cancelled', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, 2000);
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
  });
}

export async function runLiveDiscovery(campaignId: string, params?: DiscoverCreatorsParams,
  options: LiveDiscoveryOptions = {}): Promise<CreatorDiscoveryPageResponse> {
  options.onProgress?.('Đang chọn ứng viên để kiểm tra lại trên mạng xã hội…');
  const response = await apiClient.post(`/campaigns/${campaignId}/discovery/jobs`, params || {}, {
    signal: options.signal, headers: { 'Idempotency-Key': crypto.randomUUID() },
  });
  let job = response.data?.data;
  const jobId = job?.jobId;
  if (typeof jobId !== 'string') throw new Error('Chưa khởi động được lượt xác minh Creator.');
  const deadline = Date.now() + 2 * 60 * 60 * 1000;
  while (job?.status !== 'COMPLETED') {
    if (!job || job.status === 'FAILED') throw new Error('Chưa xác minh được danh sách Creator. Vui lòng thử lại.');
    if (Date.now() >= deadline) throw new Error('Lượt xác minh quá thời gian chờ. Vui lòng thử lại.');
    const processed = Number(job.processed || 0);
    const total = Number(job.total || 0);
    options.onProgress?.(total > 0
      ? `Đang kiểm tra và cập nhật ${processed}/${total} Creator. Chỉ hiển thị tài khoản đã xác minh…`
      : 'Đang kiểm tra và cập nhật danh sách Creator…');
    await pause(options.signal);
    const next = await apiClient.get(`/campaigns/${campaignId}/discovery/jobs/${jobId}`, { signal: options.signal });
    job = next.data?.data;
  }
  assertContextFilteredDiscovery(job.result);
  return { ...job.result, liveVerification: { hidden: job.hidden, unverified: job.unverified,
    total: job.total, inactiveDays: job.inactiveDays } };
}
