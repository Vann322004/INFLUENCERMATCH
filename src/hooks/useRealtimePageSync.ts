import { useEffect, useRef } from 'react';
import { notificationStore } from '../services/notificationStore';
import { consumeAccountLogout } from '../services/authSession';

/**
 * Keeps page data in sync across parallel browser sessions by refreshing
 * whenever a live SSE notification arrives or the window regains focus.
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

    const onVisibility = () => {
      if (document.visibilityState === 'visible') trigger();
    };

    const unsubscribe = notificationStore.subscribeEvents(trigger);
    window.addEventListener('focus', trigger);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener('focus', trigger);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled]);
}
