import { createContext } from 'react';
import type { CopilotPageContext } from '../types/contracts';

export interface CopilotRegistration {
  token: symbol;
  context: CopilotPageContext;
  route: string;
}

export interface CopilotHostValue {
  launcherSlot: HTMLDivElement | null;
  setLauncherSlot: (node: HTMLDivElement | null) => void;
  open: boolean;
  launch: (trigger: HTMLElement) => void;
  close: () => void;
  restoreFocus: () => void;
  registrations: CopilotRegistration[];
  register: (registration: CopilotRegistration) => () => void;
}

export const CopilotContext = createContext<CopilotHostValue | null>(null);
