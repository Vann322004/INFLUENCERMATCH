import apiClient from '../apiClient';

export type ChannelMetricStatus = 'AVAILABLE' | 'NO_DATA' | 'PERMISSION_REQUIRED' | 'FAILED';

export interface ChannelMetric {
  value: number | null;
  source: 'PLATFORM_API' | 'CRAWLER' | null;
  status: ChannelMetricStatus;
  updatedAt: string | null;
}

export interface ChannelMetrics {
  channelId: string;
  syncAvailable: boolean;
  followers: ChannelMetric;
  views: ChannelMetric;
  videoCount: number | null;
  lastAttemptAt: string | null;
  syncStatus: 'NOT_AUTHORIZED' | 'PENDING' | 'ACTIVE' | 'REAUTH_REQUIRED';
}

const accounts = '/creators/portal/accounts';

export const channelMetricsService = {
  async list(signal?: AbortSignal): Promise<ChannelMetrics[]> {
    const { data } = await apiClient.get<{ data: ChannelMetrics[] }>(accounts + '/metrics', { signal });
    return data.data;
  },
};
