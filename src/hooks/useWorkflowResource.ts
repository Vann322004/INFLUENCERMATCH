import { useAsyncResource } from './useAsyncResource';
import { getErrorMessage } from '../i18n/workflowErrors';
import { wf } from '../i18n/workflow';

export function useWorkflowResource<T>(
  fetcher: Parameters<typeof useAsyncResource<T>>[0], enabled = true, fallback = wf('unknownError'),
) {
  return useAsyncResource(fetcher, enabled, fallback, getErrorMessage);
}
