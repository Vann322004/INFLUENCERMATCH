import { useEffect, useRef } from 'react';
import { notificationStore } from '../services/notificationStore';
import { consumeAccountLogout } from '../services/authSession';

const SYNC_CHANNEL_NAME = 'im_realtime_sync';
const CURRENT_TAB_ID = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
  ? crypto.randomUUID()
  : `${Date.now()}-${Math.random()}`;

export interface RealtimePageSyncOptions {
  /** Silent background polling interval (ms) while the browser tab is visible. */
  pollIntervalMs?: number;
  /** Trigger an immediate silent sync when the user switches back to this window/tab. */
  syncOnFocus?: boolean;
}

/**
 * Broadcasts an immediate cross-tab sync signal within the same browser profile
 * whenever a local collaboration / contract / comment mutation succeeds.
 */
export function emitRealtimeSync() {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    channel.postMessage({ tabId: CURRENT_TAB_ID, ts: Date.now() });
    channel.close();
  } catch {
    // Ignore restricted BroadcastChannel environments
  }
}

/**
 * Keeps page data in sync across parallel browser sessions:
 * 1. Live SSE notifications and lightweight ENTITY_SYNC signals from Backend.
 * 2. Instant cross-tab BroadcastChannel sync within the same browser.
 * 3. Optional window focus / visibility wakeup and gentle visible-tab background polling
 *    for two-browser workflows (e.g. Brand vs Creator side-by-side without F5).
 */
export function useRealtimePageSync(
  onSync: () => void,
  enabled = true,
  options?: RealtimePageSyncOptions,
) {
  const callbackRef = useRef(onSync);
  useEffect(() => {
    callbackRef.current = onSync;
  }, [onSync]);

  const pollIntervalMs = options?.pollIntervalMs;
  const syncOnFocus = options?.syncOnFocus ?? false;

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastTriggeredAt = 0;

    const fireNow = () => {
      if (consumeAccountLogout()) return;
      lastTriggeredAt = Date.now();
      callbackRef.current();
    };

    const scheduleTrigger = (delayMs = 180) => {
      if (consumeAccountLogout()) return;
      clearTimeout(timer);
      timer = setTimeout(fireNow, delayMs);
    };

    const unsubscribeSse = notificationStore.subscribeSync(() => scheduleTrigger(150));

    let channel: BroadcastChannel | undefined;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        channel.onmessage = event => {
          if (event?.data?.tabId === CURRENT_TAB_ID) return;
          scheduleTrigger(80);
        };
      } catch {
        channel = undefined;
      }
    }

    const handleFocusOrVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (Date.now() - lastTriggeredAt < 1200) return;
      scheduleTrigger(120);
    };

    if (syncOnFocus && typeof window !== 'undefined') {
      window.addEventListener('focus', handleFocusOrVisible);
      document.addEventListener('visibilitychange', handleFocusOrVisible);
    }

    let intervalId: ReturnType<typeof setInterval> | undefined;
    if (pollIntervalMs && pollIntervalMs > 0) {
      intervalId = setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        if (Date.now() - lastTriggeredAt < Math.min(1500, pollIntervalMs / 2)) return;
        fireNow();
      }, pollIntervalMs);
    }

    return () => {
      clearTimeout(timer);
      if (intervalId) clearInterval(intervalId);
      unsubscribeSse();
      if (syncOnFocus && typeof window !== 'undefined') {
        window.removeEventListener('focus', handleFocusOrVisible);
        document.removeEventListener('visibilitychange', handleFocusOrVisible);
      }
      try {
        channel?.close();
      } catch {
        // Ignore close errors
      }
    };
  }, [enabled, pollIntervalMs, syncOnFocus]);
}
