import { apiClient } from '../../../services/apiClient';
import {
  parseCopilotResponse,
  type CopilotConversationTurn,
  type CopilotPageContext,
  type CopilotResponse,
} from '../types/contracts';

export async function askCopilot(
  context: CopilotPageContext,
  question: string,
  locale: string,
  requestId: string,
  conversation: CopilotConversationTurn[],
  signal: AbortSignal,
): Promise<CopilotResponse> {
  const { campaignId, entityId, entityType, recommendationRunId } = context;
  const response = await apiClient.post(
    '/copilot/chat',
    {
      requestId,
      domain: context.domain,
      workflow: context.workflow,
      context: {
        campaignId: campaignId ?? null,
        ...(context.domain === 'COMMERCIAL' && context.selectedDealIds?.length
          ? { selectedDealIds: context.selectedDealIds } : {}),
        entityType: entityType ?? null,
        entityId: entityId ?? null,
        recommendationRunId: recommendationRunId ?? null,
      },
      question,
      locale,
      conversation: conversation
        .slice(-8)
        .map(row => ({ role: row.role, content: row.content.slice(0, 1200) })),
    },
    { signal, timeout: 25_000 },
  );
  return parseCopilotResponse(response.data?.data ?? response.data, requestId, context.domain);
}
