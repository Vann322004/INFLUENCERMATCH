import { useContext, useEffect } from 'react';
import { CopilotContext } from '../context/copilotContextInstance';
import type { CopilotPageContext } from '../types/contracts';

export function useCopilotContext() {
  return useContext(CopilotContext);
}

export function useRegisterCopilotContext(
  context: CopilotPageContext,
  route: string = typeof window !== 'undefined'
    ? window.location.pathname + window.location.search
    : '',
) {
  const host = useCopilotContext();
  const register = host?.register;
  const key = JSON.stringify(context);

  // Registration is keyed by serialized data so cleanup never removes another page's context.
  useEffect(() => {
    if (!register) return undefined;
    return register({
      token: Symbol('copilot-page'),
      context: JSON.parse(key) as CopilotPageContext,
      route,
    });
  }, [register, key, route]);
}
