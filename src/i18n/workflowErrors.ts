import { getErrorMessage as describe, getApiErrorCodeMessage as byCode } from '../services/apiClient';
import { workflowError } from './workflow';

export function getErrorMessage(error: unknown, fallback?: string) {
  return workflowError(describe(error, fallback), fallback);
}

export function getApiErrorCodeMessage(code: unknown) {
  const message = byCode(code);
  return message && workflowError(message);
}
