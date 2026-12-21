import { apiClient } from '../../../services/apiClient';

export interface SupportRequestItem {
  id: string;
  requesterId: string;
  requesterRole: string;
  requesterEmail?: string | null;
  category: string;
  subject: string;
  description: string;
  campaignId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  status: 'PENDING' | 'IN_REVIEW' | 'RESOLVED' | string;
  emailDeliveryStatus: 'PENDING' | 'SENT' | 'FAILED' | 'UNAVAILABLE' | string;
  emailError?: string | null;
  adminNotificationStatus: string;
  adminResponse?: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
}

export interface SubmitSupportPayload {
  category: string;
  subject: string;
  description: string;
  campaignId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  idempotencyKey: string;
}

export const supportService = {
  async submit(payload: SubmitSupportPayload): Promise<SupportRequestItem> {
    const res = await apiClient.post('/support/requests', payload);
    return res.data?.data ?? res.data;
  },

  async listMine(): Promise<SupportRequestItem[]> {
    const res = await apiClient.get('/support/requests/my');
    return res.data?.data ?? res.data ?? [];
  },

  async adminList(status?: string, category?: string): Promise<SupportRequestItem[]> {
    const res = await apiClient.get('/admin/support/requests', {
      params: {
        ...(status ? { status } : {}),
        ...(category ? { category } : {}),
      },
    });
    return res.data?.data ?? res.data ?? [];
  },

  async adminUpdate(
    id: string,
    payload: { status: string; adminResponse?: string },
  ): Promise<SupportRequestItem> {
    const res = await apiClient.patch(`/admin/support/requests/${id}`, payload);
    return res.data?.data ?? res.data;
  },

  async adminReplyEmail(
    id: string,
    payload: { subject?: string; message: string },
  ): Promise<SupportRequestItem> {
    const res = await apiClient.post(`/admin/support/requests/${id}/reply-email`, payload);
    return res.data?.data ?? res.data;
  },
};
