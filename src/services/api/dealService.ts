import apiClient from '../apiClient';
import { runBrandCached } from '../brandCache';
export interface DealChannel { creatorId: string; relationshipId: string; platform: string; username: string }
export interface ProposalUnit { creatorId: string; contentType: string; quantity: number; dueAt: string; acceptanceChecklist: string[]; maxRevisionRounds: number }
export interface DealProposal {
  kpis?: { type: string; target: number }[];
  displayVersion?: number | null;
  sentAt?: string | null;
  id?: string;
  revision: number;
  kind: string;
  fee: number;
  currency: string;
  terms: string;
  deliverables: ProposalUnit[];
  kpiType?: 'VIEWS' | 'CLICKS' | 'LIKES' | 'COMMENTS' | 'SHARES' | null;
  kpiTarget?: number | null;
  createdAt: string;
}
export const budgetExpirationMessage = 'Lời mời hết hạn do ngân sách chiến dịch không còn đủ.';
export type ConnectRequestStatus = 'NONE' | 'SENT' | 'INTERESTED' | 'DECLINED' | 'EXPIRED' | 'WITHDRAWN' | 'REPLACED';
export interface ConnectRequestView {
  status: ConnectRequestStatus;
  invitationId?: string;
  message?: string | null;
  responseNote?: string | null;
  sentAt?: string | null;
  respondedAt?: string | null;
  expiresAt?: string | null;
}
export interface Deal {
  brandResponseCount?: number;
  creatorResponseCount?: number;
  proposalDraft?: boolean;
  lastSentProposal?: DealProposal | null;
  previousSentProposal?: DealProposal | null;
  hasFinalContract?: boolean; contractStatus?: 'WAITING_BRAND' | 'WAITING_CREATOR' | 'SIGNED' | 'DECLINED'; econtractInvitation?: boolean; econtractAvailable?: boolean; handSignatureRequired?: boolean; connectRequest?: ConnectRequestView; id: string; campaignId: string; campaignName?: string; campaignStatus?: string; campaignImageUrl?: string | null; brandName?: string; plannedContactChannel?: string; availableDeliveryMethods?: string[]; masterId: string | null; status: string; revision: number; acceptedRevision: number | null; collaborationId: string | null; collaborationStatus?: string; channels: DealChannel[]; proposal: DealProposal | null; agreedFee: number | null; invitationExpirationReason?: 'BUDGET_EXCEEDED' | 'TIMEOUT' | null }
export interface CooperationBudget { status: string; totalBudget: number | null; currency: string | null; committedBudget: number | null; remainingBudget: number | null; confirmedCreatorCount: number; negotiatingBudget: number | null; signedOrRecordedBudget?: number | null; pendingSignatureBudget?: number | null; availableToInvite?: number | null }
export interface Delivery { invitationId: string; dealId?: string; deliveryMethod?: string; emailStatus: string; sentAt?: string | null; canRetry?: boolean; canResend?: boolean; resendUnavailableReason?: string; resendAvailableAt?: string; portalNotificationCreated?: boolean; active?: boolean; invitationStatus?: string; expiresAt?: string; expirationReason?: 'BUDGET_EXCEEDED' | null }
export interface DealHistory { events: { action: string; revision: number; createdAt: string; metadata: { invitationId?: string; agreementSource?: string; agreedAt?: string; evidenceSource?: string; evidenceUrl?: string; evidenceDescription?: string } }[]; proposals: DealProposal[] }
const base = (campaignId: string) => `/campaigns/${campaignId}`;
function dataOf(response: any) { if (response.data?.success === false || response.data?.data == null) throw new Error('Máy chủ chưa xác nhận kết quả.'); return response.data.data; }
function deal(raw: any, campaignId: string): Deal { if (!raw?.id || raw.campaignId !== campaignId || !Number.isSafeInteger(raw.revision) || raw.revision < 1 || !Array.isArray(raw.channels)) throw new Error('Thỏa thuận trả về không hợp lệ.'); return raw; }
export interface DealOwnership {
  recipientVersion: string;
  changed: boolean;
  blocked: boolean;
  linked: boolean;
  availableDeliveryMethods: string[];
}

export const dealService = {
  async ownership(id: string, signal: AbortSignal): Promise<DealOwnership> {
    const data = dataOf(await apiClient.get(`/cooperation/deals/${id}/ownership`, { signal }));
    if (!data?.recipientVersion || !Array.isArray(data.availableDeliveryMethods)
      || ['changed','blocked','linked'].some(key => typeof data[key] !== 'boolean')) throw new Error('Invalid recipient');
    return data;
  },
  async requestCreatorRegistration(token: string, email: string): Promise<{ status: 'EMAIL_SUBMITTED' | 'RECIPIENT_EMAIL_MISMATCH' | 'UNKNOWN'; retryAfterSeconds?: number }> {
    const response = await apiClient.post('/cooperation-invitations/registration', { token, email });
    const result = response.data?.data;
    // Older deployments returned 202 without a result; do not present that as sent mail.
    if (!result) return { status: 'UNKNOWN' };
    if (!['EMAIL_SUBMITTED', 'RECIPIENT_EMAIL_MISMATCH'].includes(result.status)) throw new Error('Chưa xác định được kết quả gửi email.');
    return result;
  },
  async invitationContext(token: string): Promise<{ status: 'READY' | 'NEEDS_CHANNEL_VERIFICATION' | 'ACCOUNT_MISMATCH' | 'OWNERSHIP_CONFLICT'; channels?: { creatorId: string; platform: string; username: string }[] }> {
    return dataOf(await apiClient.post('/cooperation-invitations/context', { token }));
  },
  async continueInvitation(token: string): Promise<{ dealId: string }> {
    return dataOf(await apiClient.post('/cooperation-invitations/continue', { token }));
  },
  async portalList(): Promise<Deal[]> {
    const data = dataOf(await apiClient.get('/creators/portal/cooperation-deals'));
    if (!Array.isArray(data)) throw new Error('Không tải được danh sách lời mời.');
    return data.map(row => deal(row, row.campaignId));
  },
  async portalDetail(id: string): Promise<Deal> {
    const data = dataOf(await apiClient.get('/creators/portal/cooperation-deals/' + id));
    const result = deal(data, data.campaignId); if (result.id !== id) throw new Error('Sai lời mời.'); return result;
  },
  async portalHistory(id: string): Promise<DealHistory> {
    const data = dataOf(await apiClient.get('/creators/portal/cooperation-deals/' + id + '/history'));
    if (!Array.isArray(data.events) || !Array.isArray(data.proposals)) throw new Error('Lịch sử thỏa thuận không hợp lệ.');
    return data;
  },
  async portalRespond(id: string, action: 'accept' | 'decline' | 'counteroffers', body: object, key?: string): Promise<Deal> {
    const data = dataOf(await apiClient.post('/creators/portal/cooperation-deals/' + id + '/' + action, body, { headers: key ? { 'Idempotency-Key': key } : {} }));
    const result = deal(data, data.campaignId);
    if (result.id !== id || (action === 'accept' && (!result.proposal || result.acceptedRevision !== result.proposal.revision)) || (action === 'decline' && result.status !== 'DECLINED')) throw new Error('Chưa nhận được xác nhận phản hồi hợp lệ.');
    return result;
  },
  async preview(token: string): Promise<{ kind?: 'CONNECT_REQUEST' | 'COLLABORATION_OFFER'; brandName: string; campaignName: string; message: string; expiresAt: string }> {
    const data = dataOf(await apiClient.get('/cooperation-invitations/preview', { params: { token } }));
    if (!data?.brandName || !data.campaignName || !data.expiresAt) throw new Error('Lời mời chưa có thông tin hợp lệ.');
    return data;
  },
  async retryEmail(id: string): Promise<Delivery> { const data = dataOf(await apiClient.post(`/cooperation-invitations/${id}/retry-email`)); if (data.invitationId !== id) throw new Error('Chưa xác nhận gửi lại email.'); return data; },
  async resendEmail(id: string): Promise<Delivery> { const data = dataOf(await apiClient.post(`/cooperation-invitations/${id}/resend-email`)); if (data.invitationId !== id || data.emailStatus !== 'QUEUED') throw new Error('Chưa xác nhận yêu cầu gửi lại email.'); return data; },
  async manualLink(id: string): Promise<{ invitationId: string; link: string; expiresAt: string }> {
    const data = dataOf(await apiClient.get(`/cooperation-invitations/${id}/manual-link`));
    if (data?.invitationId !== id || typeof data.link !== 'string' || !/^https?:\/\//i.test(data.link)) throw new Error('Chưa lấy được đường dẫn lời mời.');
    return data;
  },
  async list(campaignId: string): Promise<Deal[]> {
    return runBrandCached(
      `deals:list:${campaignId}`,
      async () => {
        const data = dataOf(await apiClient.get(`${base(campaignId)}/deals`));
        if (!Array.isArray(data)) throw new Error('Danh sách thỏa thuận không hợp lệ.');
        return data.map(raw => deal(raw, campaignId));
      },
      { ttl: 60_000, tags: ['brand-deals', 'brand-dashboard'] },
    );
  },
  async detail(campaignId: string, id: string): Promise<Deal> { return deal(dataOf(await apiClient.get(`${base(campaignId)}/deals/${id}`)), campaignId); },
  async budget(campaignId: string): Promise<CooperationBudget> { const data = dataOf(await apiClient.get(`${base(campaignId)}/cooperation-budget`)); if (!data?.status) throw new Error('Ngân sách trả về không hợp lệ.'); return data; },
  async write(campaignId: string, id: string, action: 'proposals' | 'proposals/prepare-signature' | 'invitations' | 'confirm' | 'cancel' | 'accept-counteroffer', body: object, key: string) {
    const data = dataOf(await apiClient.post(`${base(campaignId)}/deals/${id}/${action}`, body, { headers: { 'Idempotency-Key': key } }));
    if (action === 'invitations') { if (!data.invitationId || data.dealId !== id || !data.emailStatus) throw new Error('Chưa nhận được thông tin lời mời đúng thỏa thuận.'); return data as Delivery; }
    const result = deal(data, campaignId);
    if (result.id !== id) throw new Error('Máy chủ trả về sai thỏa thuận.');
    if (action.startsWith('proposals') && (result.status !== 'NEGOTIATING' || !result.proposal || result.proposal.revision !== result.revision)) throw new Error('Máy chủ chưa xác nhận phiên bản đề xuất mới.');
    if (action === 'cancel' && result.status !== 'CANCELLED') throw new Error('Máy chủ chưa xác nhận hồ sơ đã được hủy.');
    return result;
  },
  async proposeAndSend(
    campaignId: string,
    id: string,
    body: { proposal: object; deliveryMethod?: string },
    key: string,
  ): Promise<{ deal: Deal; delivery: Delivery }> {
    const data = dataOf(await apiClient.post(`${base(campaignId)}/deals/${id}/proposals/send`, body, { headers: { 'Idempotency-Key': key } }));
    if (!data?.deal || !data?.delivery?.invitationId) throw new Error('Máy chủ chưa xác nhận phát hành đề xuất mới.');
    return { deal: deal(data.deal, campaignId), delivery: data.delivery as Delivery };
  },
  async delivery(id: string): Promise<Delivery> { return dataOf(await apiClient.get(`/cooperation-invitations/${id}/email-delivery`)); },
  async history(campaignId: string, id: string): Promise<DealHistory> { const data = dataOf(await apiClient.get(`${base(campaignId)}/deals/${id}/history`)); if (!Array.isArray(data.events) || !Array.isArray(data.proposals)) throw new Error('Lịch sử thỏa thuận không hợp lệ.'); return data; },
  async sendConnectRequest(
    campaignId: string,
    id: string,
    body: { expectedRevision: number; deliveryMethod?: string; message?: string },
    key: string,
  ): Promise<Delivery & { deal?: Deal }> {
    return dataOf(await apiClient.post(`${base(campaignId)}/deals/${id}/connect-request`, body, { headers: { 'Idempotency-Key': key } }));
  },
  async withdrawConnectRequest(
    campaignId: string,
    id: string,
    body: { expectedRevision: number },
    key: string,
  ): Promise<Deal> {
    const data = dataOf(await apiClient.post(`${base(campaignId)}/deals/${id}/connect-request/withdraw`, body, { headers: { 'Idempotency-Key': key } }));
    return deal(data, campaignId);
  },
  async respondConnectRequest(
    id: string,
    body: { expectedRevision: number; response: 'INTERESTED' | 'DECLINED'; note?: string },
  ): Promise<Deal> {
    const data = dataOf(await apiClient.post(`/creators/portal/cooperation-deals/${id}/connect-response`, body));
    return deal(data, data.campaignId);
  },
};
