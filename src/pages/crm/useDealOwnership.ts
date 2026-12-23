import { useCallback, useEffect, useRef, useState } from 'react';
import { dealService, type DealOwnership } from '../../services/api/dealService';

export function useDealOwnership(id: string, enabled: boolean) {
  const [current, setCurrent] = useState<DealOwnership>();
  const [confirmed, confirm] = useState<string>();
  const [failed, setFailed] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const refresh = useCallback(async (force = false) => {
    if (!enabled || (!force && (document.hidden || pending.current))) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    try {
      const next = await dealService.ownership(id, controller.signal);
      if (controller.signal.aborted) return;
      setCurrent(next);
      setFailed(false);
      confirm(old => !next.blocked && old === next.recipientVersion ? old : undefined);
      return next;
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }, [id, enabled]);

  useEffect(() => {
    if (!enabled) return;
    const check = () => { void refresh(); };
    check();
    const timer = window.setInterval(check, 10000);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      pending.current?.abort();
      pending.current = null;
      clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [enabled, refresh]);

  const needsConfirmation = current?.changed && confirmed !== current.recipientVersion;
  const ready = !!current && !failed && !current.blocked && !needsConfirmation;
  const preflight = async () => {
    if (!ready) return false;
    const latest = await refresh(true);
    return !!latest && !latest.blocked && latest.recipientVersion === current.recipientVersion;
  };
  return { current, failed, ready, needsConfirmation, refresh, preflight,
    accept: () => confirm(current?.recipientVersion) };
}
