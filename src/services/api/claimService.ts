import apiClient from '../apiClient';
import { readPage } from './pageResponse';
import type { ClaimResponse, ClaimListParams, ReviewRequest, RevokeRequest, SubmitClaimRequest } from '../../types/api/claim.types';

function normalize(raw: any): ClaimResponse {
  if (!raw || typeof raw.id !== 'string' || typeof raw.creatorId !== 'string' ||
      typeof raw.claimantId !== 'string' || !['PENDING','APPROVED','REJECTED','REVOKED'].includes(raw.status)) {
    throw new Error('Hồ sơ nhận kênh không hợp lệ.');
  }
  return {
    id: raw.id, creatorId: raw.creatorId, claimantId: raw.claimantId,
    creatorHandle: raw.creatorHandle, creatorName: raw.creatorName,
    creatorPlatform: raw.creatorPlatform ?? raw.platform, creatorAvatar: raw.creatorAvatar,
    creatorFollowers: typeof raw.creatorFollowers === 'number' ? raw.creatorFollowers : undefined,
    claimantName: raw.claimantName, claimantEmail: raw.claimantEmail, claimantAvatar: raw.claimantAvatar,
    linkedToClaimant: typeof raw.linkedToClaimant === 'boolean' ? raw.linkedToClaimant : undefined,
    verification: raw.verification,
    status: raw.status, submittedAt: raw.createdAt ?? raw.submittedAt ?? '',
    reviewedAt: raw.reviewedAt, reviewedBy: raw.reviewerId ?? raw.reviewedBy,
    reason: raw.reason, revokeReason: raw.revokeReason,
    cooperationInvitationId: raw.cooperationInvitationId,
    reviewEvidenceType: raw.reviewEvidenceType, reviewVerificationNote: raw.reviewVerificationNote,
    evidenceUrl: raw.evidenceUrls?.[0] ?? raw.evidenceUrl,
    evidenceUrls: Array.isArray(raw.evidenceUrls) ? raw.evidenceUrls : [],
    evidenceImages: Array.isArray(raw.evidenceImages) ? raw.evidenceImages : [],
    evidenceNote: raw.note ?? raw.evidenceNote, evidenceType: raw.evidenceType,
  };
}
const getClaims = async (params?: ClaimListParams, _options?: { requireBackend?: boolean }) => {
  const response = await apiClient.get('/data/creator-claims', { params });
  const page = readPage<any>(response.data);
  const items = page.items.map(normalize);
  return { ...page, items, content: items, number: page.page };
};
const getClaimById = async (id: string): Promise<ClaimResponse> => {
  const response = await apiClient.get('/data/creator-claims/' + encodeURIComponent(id));
  return normalize(response.data?.data ?? response.data);
};
const reviewClaim = async (id: string, payload: ReviewRequest): Promise<ClaimResponse> => {
  if (!payload.reason.trim()) throw new Error('Vui lòng nhập lý do quyết định.');
  const response = await apiClient.patch('/data/creator-claims/' + encodeURIComponent(id) + '/review',
    {
      decision: payload.approved ? 'APPROVED' : 'REJECTED',
      reason: payload.reason.trim(),
      reviewEvidenceType: payload.reviewEvidenceType,
      reviewVerificationNote: payload.reviewVerificationNote.trim(),
    });
  return normalize(response.data?.data ?? response.data);
};
const revokeClaim = async (id: string, payload: RevokeRequest): Promise<ClaimResponse> => {
  const response = await apiClient.post('/data/creator-claims/' + encodeURIComponent(id) + '/revoke', payload);
  return normalize(response.data?.data ?? response.data);
};
const submitClaim = async (creatorId: string, payload: SubmitClaimRequest, images: File[] = []): Promise<ClaimResponse> => {
  const path = '/creators/' + encodeURIComponent(creatorId) + '/claim';
  if (!images.length) {
    const response = await apiClient.post(path, payload);
    return normalize(response.data?.data ?? response.data);
  }
  const body = new FormData();
  body.append('claim', new Blob([JSON.stringify(payload)], { type: 'application/json' }));
  for (const image of images) body.append('images', image);
  const response = await apiClient.post(path, body, { headers: { 'Content-Type': undefined }, timeout: 60000 });
  return normalize(response.data?.data ?? response.data);
};
const getEvidenceImage = async (claimId: string, imageId: string, signal: AbortSignal): Promise<Blob> => {
  const response = await apiClient.get<Blob>(
    '/data/creator-claims/' + encodeURIComponent(claimId) + '/evidence/images/' + encodeURIComponent(imageId),
    { responseType: 'blob', signal }
  );
  return response.data;
};
const getMyClaims = async (page: number, signal?: AbortSignal) => {
  const response = await apiClient.get('/creator-claims/me', { params: { page, size: 10 }, signal });
  const result = readPage<unknown>(response.data);
  return { ...result, items: result.items.map(normalize) };
};

export interface ClaimChannel {
  id: string;
  platform: string;
  externalId: string;
  userName: string;
  displayName?: string | null;
  profileUrl?: string | null;
}

const lookupChannels = async (platform: string, q: string, signal?: AbortSignal): Promise<ClaimChannel[]> => {
  const response = await apiClient.get('/creator-claims/channels/lookup', { params: { platform, q }, signal });
  const items = response.data?.data;
  if (!Array.isArray(items)) throw new Error('Danh sách kênh không hợp lệ.');
  return items;
};

export const claimService = { getClaims, getClaimById, reviewClaim, revokeClaim, submitClaim, getMyClaims, lookupChannels, getEvidenceImage };
