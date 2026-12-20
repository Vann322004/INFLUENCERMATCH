export type CopilotDomain =
  | 'MARKETING_RECOMMENDATION'
  | 'COMMERCIAL'
  | 'COLLABORATION_PERFORMANCE'
  | 'DATA_OPERATIONS'
  | 'ACCOUNT_SUBSCRIPTION'
  | 'UNSUPPORTED';

export type CopilotMode = 'AI' | 'DETERMINISTIC' | 'UNSUPPORTED' | 'UNAVAILABLE';
export type CopilotStatus = 'SUCCESS' | 'UNSUPPORTED' | 'UNAVAILABLE';

export interface CopilotPageContext {
  domain: CopilotDomain | string;
  workflow: string;
  pageKey: string;
  campaignId?: string;
  entityType?: string;
  entityId?: string;
  selectedDealIds?: string[];
  recommendationRunId?: string;
  contextTitle?: string;
  label?: string;
  welcome?: string;
  suggestedQuestions?: string[];
  limitations?: string[];
}

export interface CopilotFact {
  id: string;
  label: string;
  value: string | null;
  unit?: string | null;
  sourceRef: string;
  observedAt?: string | null;
}

export interface CopilotSection {
  type: 'TEXT' | 'FACTS' | 'LIST' | 'TABLE' | 'WARNING' | string;
  title?: string | null;
  text?: string | null;
  items?: string[] | null;
  factIds?: string[] | null;
  columns?: string[] | null;
  rows?: string[][] | null;
}

export interface CopilotAction {
  code: string;
  label: string;
  path: string;
}

export interface CopilotResponse {
  requestId: string;
  contextKey: string;
  domain: string;
  mode: CopilotMode;
  status: CopilotStatus;
  answer: string;
  facts: CopilotFact[];
  sections: CopilotSection[];
  limitations: string[];
  suggestedQuestions: string[];
  detailDisplay?: 'NONE' | 'COLLAPSED' | 'EXPANDED';
  actions: CopilotAction[];
  asOf: string;
}

export interface CopilotConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface CopilotChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  result?: CopilotResponse;
}

export function contextIdentity(
  context: CopilotPageContext,
  session: string,
  locale: string,
  route: string,
): string {
  return JSON.stringify([
    session,
    locale,
    route,
    context.domain,
    context.workflow,
    context.pageKey,
    context.campaignId ?? null,
    context.entityType ?? null,
    context.entityId ?? null,
    ...(context.selectedDealIds?.length ? [context.selectedDealIds] : []),
    context.recommendationRunId ?? null,
  ]);
}

const ALLOWED_ACTION_PREFIXES = new Set([
  '/campaigns',
  '/campaigns/detail',
  '/outreach',
  '/crm',
  '/collaboration',
  '/performance',
  '/creators/shortlist',
  '/recommendations',
  '/campaign-history',
  '/subscription',
  '/brand-profile',
  '/data-manager',
  '/admin',
  '/creator',
]);

export function safeActionPath(path: unknown): path is string {
  if (typeof path !== 'string' || !path || path.startsWith('//') || path.includes('\\') || path.includes('#')) {
    return false;
  }
  for (let i = 0; i < path.length; i++) {
    if (path.charCodeAt(i) <= 0x20) return false;
  }
  const base = path.split('?')[0];
  return ALLOWED_ACTION_PREFIXES.has(base);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}

export function parseCopilotResponse(value: unknown, requestId: string, domain: string): CopilotResponse {
  const r = value as CopilotResponse;
  if (
    !r ||
    r.requestId !== requestId ||
    r.domain !== domain ||
    typeof r.contextKey !== 'string' ||
    !['AI', 'DETERMINISTIC', 'UNSUPPORTED', 'UNAVAILABLE'].includes(r.mode) ||
    !['SUCCESS', 'UNSUPPORTED', 'UNAVAILABLE'].includes(r.status) ||
    typeof r.answer !== 'string' ||
    !Array.isArray(r.sections) ||
    !r.sections.every(
      s =>
        s &&
        typeof s.type === 'string' &&
        (s.title == null || typeof s.title === 'string') &&
        (s.text == null || typeof s.text === 'string') &&
        (s.items == null || isStringArray(s.items)) &&
        (s.factIds == null || isStringArray(s.factIds)) &&
        (s.columns == null || isStringArray(s.columns)) &&
        (s.rows == null || isValidRows(s.rows)),
    ) ||
    !Array.isArray(r.facts) ||
    !r.facts.every(
      f =>
        f &&
        typeof f.id === 'string' &&
        typeof f.label === 'string' &&
        (f.value == null || typeof f.value === 'string') &&
        (f.unit == null || typeof f.unit === 'string') &&
        typeof f.sourceRef === 'string',
    ) ||
    (r.detailDisplay != null && !['NONE', 'COLLAPSED', 'EXPANDED'].includes(r.detailDisplay)) ||
    !isStringArray(r.limitations) ||
    !isStringArray(r.suggestedQuestions) ||
    !Array.isArray(r.actions) ||
    !r.actions.every(
      a => a && typeof a.label === 'string' && typeof a.code === 'string' && safeActionPath(a.path),
    ) ||
    typeof r.asOf !== 'string'
  ) {
    throw new Error('INVALID_COPILOT_RESPONSE');
  }
  return { ...r, facts: r.facts.map(f => ({ ...f, value: f.value ?? null })) };
}

// Helper for strict row matrix validation
export function isValidRows(rows: unknown): rows is string[][] {
  return Array.isArray(rows) && rows.every(isStringArray);
}
