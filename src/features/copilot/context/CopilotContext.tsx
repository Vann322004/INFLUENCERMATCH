import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  CopilotContext,
  type CopilotHostValue,
  type CopilotRegistration,
} from './copilotContextInstance';

export function CopilotContextProvider({ children }: { children: ReactNode }) {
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
    () => ({ registrations, register }),
    [registrations, register],
  );

  return <CopilotContext.Provider value={value}>{children}</CopilotContext.Provider>;
}
