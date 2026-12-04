import axios from 'axios';
import apiClient from '../apiClient';
import { writeKey } from '../../pages/crm/cooperationWriteKey';

export interface Contract {
  id: string; status: string; documentVersion: number; stateVersion: number;
  extraTerms: string; verificationLevel?: string; contactSource?: string; signingMethod?: string;
  lockedTerms: {fee: number; currency: string; terms: string; kpi_type?: string; kpi_target?: number;
    deliverables: {creatorId: string; contentType: string; quantity: number; dueAt: string}[]};
}
const root = (id: string) => '/collaborations/' + id + '/contracts';
const guest = axios.create({ baseURL: apiClient.defaults.baseURL, timeout: 30000 });
export const contractService = {
  async current(id: string): Promise<Contract | null> { return (await apiClient.get(root(id))).data.data ?? null; },
  async write(path: string, body: object, method = 'post') {
    return apiClient.request({ url: path, method, data: body, headers: { 'Idempotency-Key': await writeKey(path, body) } });
  },
  sign(id: string, expectedVersion: number, code: string) {
    const path = '/contracts/' + id + '/sign';
    return writeKey(path, {expectedVersion}).then(key =>
      apiClient.post(path, {expectedVersion,code}, {headers: {'Idempotency-Key': key}}));
  },
  root,
  async pdf(path: string, method = 'get'): Promise<Blob> {
    return (await apiClient.request({ url: path, method, responseType: 'blob' })).data;
  },
  async upload(path: string, version: number, file: File) {
    const bytes = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    const key = await writeKey(path, { version, hash: Array.from(new Uint8Array(bytes)) });
    const data = new FormData();
    data.append('file', file);
    return apiClient.post(path, data, { params: { expectedVersion: version },
      headers: { 'Content-Type': 'multipart/form-data', 'Idempotency-Key': key } });
  },
  async preview(token: string): Promise<{campaign: string; brand: string; contact: string; status: string; expectedVersion: number}> {
    return (await guest.get('/contracts/guest/preview', { params: { token } })).data.data;
  },
  guestCode: (token: string) => guest.post('/contracts/guest/otp', { token }),
  async verify(token: string, code: string): Promise<string> {
    return (await guest.post('/contracts/guest/verify-otp', { token, code })).data.data.session;
  },
  async guestFile(session: string): Promise<Blob> {
    return (await guest.get('/contracts/guest/file', { headers: { 'X-Contract-Session': session }, responseType: 'blob' })).data;
  },
  guestSign: (session: string, expectedVersion: number, key: string) => guest.post('/contracts/guest/sign', { expectedVersion },
    { headers: { 'X-Contract-Session': session, 'Idempotency-Key': key } }),
};
