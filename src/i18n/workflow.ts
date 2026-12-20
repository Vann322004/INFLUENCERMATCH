import i18n from 'i18next';
import { messages as vi } from './resources/workflow.vi.ts';
import { messages as en } from './resources/workflow.en.ts';

type WorkflowKey = keyof typeof vi;
const english: Record<WorkflowKey, string> = en;

export function workflowLocale() {
  return i18n.language === 'en' ? 'en-US' : 'vi-VN';
}

export function wf(key: WorkflowKey, values: Record<string, unknown> = {}): string {
  if (i18n.isInitialized) return i18n.t('outreach:workflow.' + key, values);
  // Standalone form and validation helpers also run outside the React app.
  return (workflowLocale() === 'en-US' ? english : vi)[key].replace(/{{(\w+)}}/g, (_, k) => String(values[k] ?? ''));
}

export function workflowMoney(amount: number) {
  const digits = amount.toLocaleString(workflowLocale());
  return workflowLocale() === 'en-US' ? '₫' + digits : digits + ' ₫';
}

const systemMessages = new Map((Object.keys(vi) as WorkflowKey[]).map(key => [vi[key], key]));

export function workflowError(message: string, fallback?: string) {
  if (workflowLocale() !== 'en-US') return message;
  const key = systemMessages.get(message);
  if (key) return wf(key);
  if (Object.values(english).includes(message)) return message;
  return fallback ?? wf('unknownError');
}
