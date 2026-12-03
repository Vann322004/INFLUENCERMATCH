import { useEffect, useRef } from 'react';
import { notificationStore } from '../services/notificationStore';
import { consumeAccountLogout } from '../services/authSession';

/**
 * Keeps page data in sync across parallel browser sessions by refreshing
 * only when a live SSE notification event actually arrives (avoiding unnecessary
 * reloads on ordinary window focus / tab switches).
 */
export function useRealtimePageSync(onSync: () => void, enabled = true) {
  const callbackRef = useRef(onSync);
  callbackRef.current = onSync;

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const trigger = () => {
      if (consumeAccountLogout()) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!consumeAccountLogout()) {
          callbackRef.current();
        }
      }, 200);
    };

    const unsubscribe = notificationStore.subscribeEvents(trigger);

    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [enabled]);
}
