import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  CopilotContext,
  type CopilotHostValue,
  type CopilotRegistration,
} from './copilotContextInstance';

export function CopilotContextProvider({ children }: { children: ReactNode }) {
  const [launcherSlot, setLauncherSlot] = useState<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLElement | null>(null);
  const launch = useCallback((button: HTMLElement) => {
    trigger.current = button;
    setOpen(true);
  }, []);
  const close = useCallback(() => setOpen(false), []);
  const restoreFocus = useCallback(() => {
    const button = trigger.current;
    requestAnimationFrame(() => {
      if (!trigger.current && button?.isConnected) button.focus({ preventScroll: true });
    });
    trigger.current = null;
  }, []);
  const [registrations, setRegistrations] = useState<CopilotRegistration[]>([]);
  const register = useCallback((registration: CopilotRegistration) => {
    setRegistrations(old => [
      ...old.filter(item => item.token !== registration.token),
      registration,
    ]);
    return () => {
      setRegistrations(old => old.filter(item => item.token !== registration.token));
    };
  }, []);

  const value = useMemo<CopilotHostValue>(
    () => ({ registrations, register, open, launch, close, restoreFocus, launcherSlot, setLauncherSlot }),
    [registrations, register, open, launch, close, restoreFocus, launcherSlot],
  );

  return <CopilotContext.Provider value={value}>{children}</CopilotContext.Provider>;
}
