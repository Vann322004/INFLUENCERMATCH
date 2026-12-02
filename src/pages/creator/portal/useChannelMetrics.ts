import { useCallback, useEffect, useState } from 'react';
import { getAuthSessionId } from '../../../services/apiClient';
import { channelMetricsService, type ChannelMetrics } from '../../../services/api/channelMetricsService';
import type { LinkedChannel } from '../../../services/api/channelVerificationService';

export function useChannelMetrics(enabled: boolean, linked: LinkedChannel[] | null) {
  const session = getAuthSessionId();
  const [read, setRead] = useState<{ session: typeof session; channels: Record<string, ChannelMetrics> } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const reload = useCallback(() => setRefresh(value => value + 1), []);

  useEffect(() => {
    if (!enabled || !linked?.length) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let pendingReads = 0;

    async function fetchMetrics() {
      let interval = 60_000;
      try {
        if (!document.hidden) {
          const rows = await channelMetricsService.list(controller.signal);
          if (controller.signal.aborted || session !== getAuthSessionId()) return;
          setRead({ session, channels: Object.fromEntries(rows.map(row => [row.channelId, row])) });
          const pending = rows.some(row => row.syncStatus === 'PENDING');
          pendingReads = pending ? pendingReads + 1 : 0;
          if (pending && pendingReads <= 15) interval = 4_000;
        }
      } catch {
        // Keep the last successful read during network errors and deployments.
      }
      if (!controller.signal.aborted) timer = setTimeout(() => void fetchMetrics(), interval);
    }

    void fetchMetrics();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [enabled, linked, refresh, session]);

  const byChannel = read?.session === session ? read?.channels ?? {} : {};
  return { byChannel, reload };
}
