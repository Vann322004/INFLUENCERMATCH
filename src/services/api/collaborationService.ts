import { uploadImage } from './imageUploadService';
import { campaignService } from './campaignService';
import apiClient from '../apiClient';
import type { ApiResponse, PageResponse } from '../../types/api/common.types';
import type { CampaignResponse } from '../../types/api/campaign.types';
import type {
  CollaborationDetail, CollaborationSummary, ExecutionSnapshot,
  LegacyPlan, Measurement, OutcomeValues, PendingAssignment, ReviewValues, SubmissionComment, VideoPlayback,
} from '../../types/api/collaboration.types';

export interface EvidenceImage {
  id: string;
  assetType: string;
  storageUrl: string;
  uploadedAt: string;
}

type Revision = { expectedRevision: number };
type SubmissionRevision = Revision & { submissionRevision: number };
type OutcomeRevision = Revision & { outcomeRevision: number };
type Submission = Revision & (
  | { url: string; urls?: string[]; source: 'CREATOR_PORTAL' }
  | { uploadId: string; uploadIds?: string[] }
  | { uploadIds: string[] }
);
export interface VideoUploadGrant extends VideoPlayback {
  uploadId: string;
  headers: Record<string, string>;
}

export function uploadDraftVideo(grant: VideoUploadGrant, file: File, onProgress: (percent: number) => void,
  signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const upload = new XMLHttpRequest();
    const abort = () => upload.abort();
    if (signal.aborted) {
      reject(new DOMException('Upload cancelled', 'AbortError'));
      return;
    }
    upload.open('PUT', grant.url);
    upload.timeout = 30 * 60 * 1000;
    for (const [name, value] of Object.entries(grant.headers)) upload.setRequestHeader(name, value);
    upload.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(Math.floor(event.loaded / event.total * 100));
    };
    upload.onload = () => {
      // A delayed retry can reach R2 after the original bytes were stored. The BE
      // will verify the existing object before it accepts the submission.
      if ((upload.status >= 200 && upload.status < 300) || upload.status === 412) resolve();
      else reject(new Error('Không tải được video. Vui lòng thử lại.'));
    };
    upload.onerror = upload.ontimeout = () => reject(new Error('Kết nối tải video bị gián đoạn. Vui lòng thử lại.'));
    upload.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));
    upload.onloadend = () => signal.removeEventListener('abort', abort);
    signal.addEventListener('abort', abort, { once: true });
    upload.send(file);
  });
}
type Decision = SubmissionRevision & {
  decision: 'APPROVE' | 'REQUEST_CHANGES'; completedChecklist: string[]; reason?: string;
};
type Publication = SubmissionRevision & {
  url: string; postId?: string; acknowledgeException: boolean; exceptionReason?: string;
};

async function get<T>(url: string, params?: object, signal?: AbortSignal): Promise<T> {
  return (await apiClient.get<ApiResponse<T>>(url, { params, signal })).data.data;
}

function writer<T>(path: (id: string) => string) {
  return async (id: string, body: T, key: string): Promise<ExecutionSnapshot> =>
    (await apiClient.post<ApiResponse<ExecutionSnapshot>>(path(id), body, {
      headers: { 'Idempotency-Key': key },
    })).data.data;
}

function deliverableWriter<T>(action: 'submissions' | 'review' | 'publication' | 'outcome' | 'external-submissions' | 'external-publication' | 'external-outcome') {
  return async (id: string, unit: string, body: T, key: string) =>
    writer<T>(() => `/collaborations/${id}/deliverables/${unit}/${action}`)(id, body, key);
}

export const collaborationService = {
  flexibleAction: (id: string, action: 'management-mode' | 'complete-without-review' | 'terminate' | 'terminate-external' | 'termination-requests' | 'termination-requests/decline'
    | `termination-requests/${string}/withdraw`, body: object, key: string) =>
    writer<object>(() => `/collaborations/${id}/${action}`)(id, body, key),
  withdrawTermination: (id: string, requestId: string, expectedRevision: number, key: string) =>
    writer<object>(() => `/collaborations/${id}/termination-requests/${requestId}/withdraw`)(id, { expectedRevision }, key),
  submitExternal: deliverableWriter<object>('external-submissions'),
  publishExternal: deliverableWriter<object>('external-publication'),
  outcomeExternal: deliverableWriter<object>('external-outcome'),
  postMetricHistory: (id: string, unit: string) =>
    get<import('../../types/api/collaboration.types').PostMetricCollection[]>(`/collaborations/${id}/deliverables/${unit}/post-metrics`),
  async collectPostMetrics(id: string, unit: string, expectedRevision: number, key: string) {
    return (await apiClient.post<ApiResponse<import('../../types/api/collaboration.types').PostMetricCollection[]>>(
      `/collaborations/${id}/deliverables/${unit}/post-metrics`, { expectedRevision },
      { headers: { 'Idempotency-Key': key } },
    )).data.data;
  },
  evidence: (id: string, signal?: AbortSignal) => get<EvidenceImage[]>(`/collaborations/${id}/evidence`, undefined, signal),
  uploadEvidenceImage: (id: string, file: File, signal?: AbortSignal) =>
    uploadImage<EvidenceImage>(`/collaborations/${id}/evidence/images`, file, signal),
  async listCampaigns(): Promise<CampaignResponse[]> {
    return campaignService.getAllCampaigns();
  },
  async listBrand(campaignId: string, signal?: AbortSignal) {
    const rows: CollaborationSummary[] = [];
    for (let page = 0; ; page++) {
      const result = await get<PageResponse<CollaborationSummary>>(
        `/campaigns/${campaignId}/collaborations`, { page, size: 50, sort: 'id,asc' }, signal,
      );
      rows.push(...result.items);
      if (page + 1 >= result.totalPages) return rows;
    }
  },
  listCreator: () => get<CollaborationSummary[]>('/creators/portal/collaborations'),
  pendingAssignments: () => get<PendingAssignment[]>('/creators/portal/collaborations/pending-assignments'),
  async acceptAssignment(id: string, body: Revision & { proposalRevision: number }, key: string) {
    return (await apiClient.post<ApiResponse<{ collaborationId: string }>>(
      `/creators/portal/collaborations/${id}/accept-assignment`, body, { headers: { 'Idempotency-Key': key } },
    )).data.data;
  },
  detail: (id: string) => get<CollaborationDetail>(`/collaborations/${id}`),
  execution: (id: string, signal?: AbortSignal) => get<ExecutionSnapshot>(`/collaborations/${id}/deliverables`, undefined, signal),
  async transition(campaignId: string, dealId: string, action: 'start' | 'cancel', body: Revision & { reason?: string }, key: string) {
    await apiClient.post(
      `/campaigns/${campaignId}/deals/${dealId}/${action}`, body, { headers: { 'Idempotency-Key': key } },
    );
  },
  setup: writer<Revision & LegacyPlan>(id => `/collaborations/${id}/execution-plan`),
  async prepareVideo(id: string, unit: string, body: Revision & { fileName: string; sizeBytes: number }, signal: AbortSignal) {
    return (await apiClient.post<ApiResponse<VideoUploadGrant>>(
      `/collaborations/${id}/deliverables/${unit}/submission-uploads`, body, { signal },
    )).data.data;
  },
  video: (id: string, unit: string, submission: string, signal?: AbortSignal, videoIndex = 0) =>
    get<VideoPlayback>(
      `/collaborations/${id}/deliverables/${unit}/submissions/${submission}/video`,
      videoIndex > 0 ? { videoIndex } : undefined,
      signal,
    ),
  submissionComments: (id: string, unit: string, submission: string, signal?: AbortSignal) =>
    get<SubmissionComment[]>(`/collaborations/${id}/deliverables/${unit}/submissions/${submission}/comments`, undefined, signal),
  async addSubmissionComment(
    id: string,
    unit: string,
    submission: string,
    body: { timestampSeconds: number; content: string; videoIndex?: number },
    key: string,
  ) {
    return (await apiClient.post<ApiResponse<SubmissionComment>>(
      `/collaborations/${id}/deliverables/${unit}/submissions/${submission}/comments`,
      body,
      { headers: { 'Idempotency-Key': key } },
    )).data.data;
  },
  submit: deliverableWriter<Submission>('submissions'),
  decide: deliverableWriter<Decision>('review'),
  publish: deliverableWriter<Publication>('publication'),
  saveDeliverableOutcome: deliverableWriter<Revision & Omit<Measurement, 'deliverableId'> & { url?: string; reason?: string }>('outcome'),
  saveFinance: writer<Revision & Omit<OutcomeValues, 'posts' | 'resultNote'> & { reason?: string }>(id => `/collaborations/${id}/outcome/finance`),
  accept: writer<OutcomeRevision>(id => `/collaborations/${id}/outcome/accept`),
  reopen: writer<Revision & { reason: string }>(id => `/collaborations/${id}/outcome/reopen`),
  review: writer<OutcomeRevision & ReviewValues>(id => `/collaborations/${id}/review`),
  reviewLegacy: writer<Revision & ReviewValues>(id => `/collaborations/${id}/review/legacy`),
  reportPayment: writer<{ reference?: string; note?: string }>(id => `/collaborations/${id}/payment-report`),
  confirmPayment: writer<{ received: boolean; note?: string }>(id => `/collaborations/${id}/payment-confirm`),
  async operationalSummary(campaignId: string, signal?: AbortSignal) {
    return (await apiClient.get<ApiResponse<import('../../pages/collaboration/commandCenter').OperationalCollaborationItem[]>>(
      `/campaigns/${campaignId}/collaborations/operational-summary`,
      { signal },
    )).data.data;
  },
};
