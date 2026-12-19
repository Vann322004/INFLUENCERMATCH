export { CopilotWorkspace } from './components/CopilotWorkspace';
export { CopilotContextProvider } from './context/CopilotContext';
export { useCopilotContext, useRegisterCopilotContext } from './hooks/useCopilotHooks';
export { COPILOT_DOMAIN_METADATA, inferDomainFromRoute, resolveFallbackPageContext } from './domains/domainMetadata';
export type {
  CopilotAction,
  CopilotChatMessage,
  CopilotConversationTurn,
  CopilotDomain,
  CopilotFact,
  CopilotMode,
  CopilotPageContext,
  CopilotResponse,
  CopilotSection,
  CopilotStatus,
} from './types/contracts';
