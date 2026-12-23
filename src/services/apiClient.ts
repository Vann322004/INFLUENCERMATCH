import axios from 'axios';
import type { AxiosError, InternalAxiosRequestConfig } from 'axios';
import type { ApiProblemDetails } from '../types/api/common.types';
import { invalidateDataManagerCacheForMutation, invalidateAdminCacheForMutation, invalidateBrandCacheForMutation, invalidateCreatorCacheForMutation } from './requestCache';
import { getAccessToken, getStoredUser, getAuthSessionId, setAuthSession, clearAuthSession, ownsRefreshCookie, withAuthCookieLock, consumeAccountLogout, redirectToCurrentAccount } from './authSession';
export { STORAGE_KEYS, getAccessToken, getRefreshToken, getStoredUser, getAuthSessionId, setAuthSession, clearAuthSession } from './authSession';

function resolveApiBaseUrl(): string {
  const envUrl = (import.meta.env.VITE_API_BASE_URL || '').trim();
  if (!envUrl) return '/api/v1';
  if (typeof window !== 'undefined' && /^https?:\/\//i.test(envUrl)) {
    try {
      const targetOrigin = new URL(envUrl).origin;
      if (window.location.origin !== targetOrigin) {
        return '/api/v1';
      }
    } catch {
      return '/api/v1';
    }
  }
  return envUrl;
}

const BASE_URL = resolveApiBaseUrl();

/**
 * SSE streams bypass Vercel Serverless `/api/proxy` (which has a 60s timeout)
 * and connect directly to `VITE_API_BASE_URL` when configured.
 */
export function resolveStreamBaseUrl(): string {
  const envUrl = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }
  return String(BASE_URL || '/api/v1').replace(/\/$/, '');
}

export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
  withCredentials: true,
  withXSRFToken: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const cookieAuthClient = axios.create({ baseURL: BASE_URL, timeout: 30000, withCredentials: true, withXSRFToken: true });
export const getCsrfRequestConfig = async () => {
  const { data } = await cookieAuthClient.get('/auth/csrf');
  const csrf = data?.data ?? data;
  if (typeof csrf?.token !== 'string' || typeof csrf?.headerName !== 'string') {
    throw new Error('Không lấy được mã xác thực phiên. Vui lòng thử lại.');
  }
  // Spring returns a masked CSRF token. Do not let Axios replace it with the
  // raw cookie value when constructing the request.
  return { headers: { [csrf.headerName]: csrf.token }, withXSRFToken: false };
};
type SessionRequest = InternalAxiosRequestConfig & { _retry?: boolean; _sessionId?: string };
const staleSession = () => new axios.CanceledError('Phiên đăng nhập đã thay đổi.');
const refreshes = new Map<string, Promise<string>>();

const refreshSession = (sessionId: string): Promise<string> => {
  const pending = refreshes.get(sessionId);
  if (pending) return pending;
  const previousToken = getAccessToken();
  const user = getStoredUser();
  const expectedUserId = user?.id || user?.userId || user?.email;
  const promise = withAuthCookieLock(async () => {
    if (getAuthSessionId() !== sessionId) throw staleSession();
    // Another tab may have rotated the shared cookie while this one waited.
    if (consumeAccountLogout()) throw staleSession();
    if (getAccessToken() && getAccessToken() !== previousToken) return getAccessToken()!;
    // All tabs share the same session and serialize cookie rotation.
    if (!ownsRefreshCookie()) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại tài khoản của tab này.');
    const csrfConfig = await getCsrfRequestConfig();
    if (getAuthSessionId() !== sessionId) throw staleSession();
    const { data } = await cookieAuthClient.post('/auth/refresh', undefined, csrfConfig);
    if (getAuthSessionId() !== sessionId) throw staleSession();
    const refreshed = data?.data ?? data;
    const refreshedId = refreshed.user?.id || refreshed.user?.userId || refreshed.user?.email;
    if (!refreshed.accessToken || !expectedUserId || refreshedId !== expectedUserId) {
      throw new Error('Phiên đăng nhập không khớp tài khoản hiện tại. Vui lòng đăng nhập lại.');
    }
    setAuthSession(refreshed.accessToken, refreshed.refreshToken, { ...user, ...refreshed.user });
    return refreshed.accessToken;
  }).catch(error => {
    if (getAuthSessionId() === sessionId) {
      clearAuthSession();
      redirectToCurrentAccount();
    }
    throw error;
  }).finally(() => { refreshes.delete(sessionId); });
  refreshes.set(sessionId, promise);
  return promise;
};

// ── Request Interceptor ──────────────────────────────
apiClient.interceptors.request.use(
  (config: SessionRequest) => {
    if (consumeAccountLogout()) {
      redirectToCurrentAccount();
      throw staleSession();
    }
    if (config._sessionId && config._sessionId !== getAuthSessionId()) throw staleSession();
    config._sessionId = getAuthSessionId();
    if (config.headers) {
      const lang = (typeof localStorage !== 'undefined' && localStorage.getItem('i18nextLng')) || 'vi';
      config.headers['Accept-Language'] = lang;
    }
    const token = getAccessToken();
    if (token && !token.startsWith('mock_') && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// ── Response Interceptor ─────────────────────────────
apiClient.interceptors.response.use(
  (response) => {
    if (consumeAccountLogout()) {
      redirectToCurrentAccount();
      throw staleSession();
    }
    const config = response.config as SessionRequest;
    if (config._sessionId !== getAuthSessionId()) throw staleSession();
    if ((response.data as { success?: boolean })?.success !== false) {
      invalidateDataManagerCacheForMutation(config.method, config.url);
      invalidateAdminCacheForMutation(config.method, config.url);
      invalidateBrandCacheForMutation(config.method, config.url);
      invalidateCreatorCacheForMutation(config.method, config.url);
    }
    return response;
  },
  async (error: AxiosError<ApiProblemDetails>) => {
    const originalRequest = error.config as SessionRequest | undefined;
    if (originalRequest?._sessionId && originalRequest._sessionId !== getAuthSessionId()) throw staleSession();

    // Không xử lý refresh hoặc tự động logout nếu đang ở chế độ mock demo token
    const currentToken = getAccessToken();
    if (currentToken?.startsWith('mock_')) {
      return Promise.reject(error);
    }

    // Handle 401 Unauthorized (Token expired)
    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      // Do not attempt refresh if the failed request was already login/refresh
      if (
        originalRequest.url?.includes('/auth/login') ||
        originalRequest.url?.includes('/auth/refresh') ||
        originalRequest.url?.includes('/auth/logout') ||
        originalRequest.url?.includes('/auth/google/')
      ) {
        return Promise.reject(error);
      }

      if (!currentToken || !originalRequest._sessionId) return Promise.reject(error);
      originalRequest._retry = true;
      const token = await refreshSession(originalRequest._sessionId);
      originalRequest.headers.Authorization = `Bearer ${token}`;
      return apiClient(originalRequest);
    }

    return Promise.reject(error);
  }
);

const KNOWN_ERROR_MESSAGES: Record<string, string> = {
  'Confirmation would exceed Campaign budget': 'Ngân sách còn lại không đủ để xác nhận hợp tác. Hãy liên hệ Brand để điều chỉnh ngân sách. Bản ký hai bên vẫn được lưu.',
  'Set a VND budget and resolve legacy commitment data first': 'Chưa thể đối chiếu ngân sách chiến dịch. Brand cần kiểm tra ngân sách VND và các khoản đã cam kết.',
  'Single Creator Campaign already has another Creator': 'Chiến dịch chỉ cho phép một Creator và đã xác nhận hợp tác với Creator khác.',
  'Campaign must be READY_FOR_DISCOVERY or ACTIVE': 'Chiến dịch phải ở trạng thái Sẵn sàng tìm kiếm hoặc Đang hoạt động để xác nhận hợp tác.',
  'Campaign is read only': 'Chiến dịch đã đóng hoặc kết thúc. Bạn chỉ có thể xem hồ sơ.',
  'Channel CRM state no longer permits confirmation': 'Trạng thái tiếp cận của kênh đã thay đổi. Hãy tải lại lời mời và kiểm tra với Brand.',
  'Acceptance owner is no longer valid': 'Tài khoản hiện tại không còn đủ điều kiện xác nhận lời mời này.',
  'Deal revision changed': 'Đề xuất đã có phiên bản mới. Hãy tải lại để xem và phản hồi bản mới nhất.',
  'Deal is no longer negotiable': 'Lời mời này đã được xử lý. Hãy tải lại để xem trạng thái hợp tác.',

  'Invalid invitation': 'Đường dẫn lời mời không hợp lệ. Hãy mở lại liên kết nhãn hàng đã gửi.',
  'Invitation expired, replaced or no longer open': 'Lời mời này không còn hiệu lực. Hãy kiểm tra xem nhãn hàng đã gửi lời mời mới chưa.',
  'Lời mời đã hết hạn hoặc đề xuất chưa được gửi.': 'Lời mời đã hết hạn hoặc đề xuất chưa được gửi. Hãy tải lại để xem trạng thái mới nhất.',
  'Recipient proof is no longer available; contact the Brand': 'Không còn thông tin người nhận lời mời; vui lòng liên hệ Thương hiệu.',
  'Recipient email is unavailable': 'Email người nhận lời mời không khả dụng.',
  'A cooperation invitation and target channel are required': 'Cần có lời mời hợp tác và kênh mục tiêu hợp lệ.',
  'An active, verified Creator account is required': 'Cần tài khoản Creator đang hoạt động và đã xác minh email.',
  'Target channel is not part of this invitation': 'Kênh đang chọn không còn thuộc lời mời hợp tác này. Vui lòng quay lại trang lời mời để kiểm tra lại.',
  'Invitation belongs to another account': 'Lời mời này thuộc về một tài khoản khác.',
  'Invitation belongs to another Creator': 'Lời mời này thuộc về một Creator khác.',
  'Verify control of every invited channel before continuing': 'Vui lòng xác minh quyền quản lý tất cả kênh được mời trước khi tiếp tục.',
  'Channels must belong to one Master': 'Các kênh trong lời mời phải thuộc cùng một hồ sơ Creator.',
  'The Brand already has another deal for these channels; ask the Brand to resolve it': 'Thương hiệu đã có một đề xuất hợp tác khác cho các kênh này; vui lòng liên hệ Thương hiệu để xử lý.',
  'Select active shortlist channels evaluated together in one completed recommendation run before outreach.': 'Vui lòng chọn các kênh trong danh sách rút gọn (Shortlist) đã được AI đánh giá trong cùng một lượt gợi ý hoàn tất trước khi gửi đề xuất.',
  'Deal has no channels': 'Thỏa thuận chưa có kênh nào.',
  'Master account is unavailable': 'Hồ sơ Creator chủ quản hiện không khả dụng.',
  'Channel ownership changed; recreate the deal': 'Quyền sở hữu kênh đã thay đổi; vui lòng tạo lại thỏa thuận mới.',
  'Positive VND fee, terms and deliverables required': 'Đề xuất cần có mức phí hợp lệ bằng đồng Việt Nam, điều khoản và ít nhất một hạng mục bàn giao.',
  'Invalid deliverable channel or content': 'Kênh hoặc nội dung bàn giao chưa hợp lệ. Hãy chọn lại kênh và kiểm tra nội dung của từng hạng mục.',
  'Every channel needs a deliverable': 'Mỗi kênh trong thỏa thuận cần có ít nhất một hạng mục bàn giao.',
  'Issue a Brand OFFER before sending an invitation': 'Thương hiệu cần phát hành đề xuất (OFFER) trước khi gửi lời mời.',
  'Verified active Creator required': 'Cần tài khoản Creator đang hoạt động và đã xác minh.',
  'Brand must issue an offer before acceptance': 'Thương hiệu cần gửi đề xuất trước khi bạn có thể đồng ý.',
  'Wait for a Brand offer before countering': 'Vui lòng chờ đề xuất từ Thương hiệu trước khi gửi đề xuất thay đổi.',
  'Current proposal has not been accepted': 'Đề xuất hiện tại chưa được Creator đồng ý.',
  'Creator already has a deal in this campaign': 'Nhà sáng tạo này đã có một thỏa thuận khác trong chiến dịch.',
  'No eligible candidates in selected source': 'Không có kênh nào đủ điều kiện chấm điểm AI trong nguồn đã chọn (có thể kênh thiếu dữ liệu chỉ số hoặc chưa đạt tiêu chí tối thiểu của chiến dịch).',
  'Shortlist is empty': 'Danh sách chọn lọc hiện chưa có kênh nào.',
  'No candidates found': 'Không tìm thấy kênh phù hợp để đánh giá.',
  'Campaign is not ready for recommendation': 'Chiến dịch chưa ở trạng thái sẵn sàng để chạy gợi ý AI.',
  'Phí đề xuất vượt ngân sách còn lại của chiến dịch.': 'Phí đề xuất vượt ngân sách còn lại. Hãy kiểm tra ngân sách hoặc trao đổi lại về mức phí.',
  'Một hồ sơ đang chờ ký dùng phần ngân sách này. Vui lòng thử lại sau.': 'Phần ngân sách này đang được giữ cho một hợp tác chờ ký. Hãy tải lại để kiểm tra ngân sách trước khi xác nhận.',
  'Chưa có ngân sách chiến dịch hợp lệ để gửi lời mời.': 'Chiến dịch chưa có ngân sách khả dụng. Hãy kiểm tra ngân sách trước khi gửi lời mời.',
  'Budget is below existing commitments': 'Ngân sách mới thấp hơn số tiền đã cam kết. Hãy điều chỉnh số tiền rồi lưu lại.',
  'Không thể hoàn tất yêu cầu với eContract. Vui lòng thử lại.': 'Dịch vụ ký hợp đồng điện tử đang gián đoạn. Hãy thử lại sau ít phút.',
  'eContract chưa trả bản xem trước.': 'Dịch vụ ký điện tử chưa gửi bản xem trước. Hãy thử tải lại hợp đồng.',
  'eContract chưa trả PDF đã ký.': 'Bản hợp đồng đã ký chưa được đồng bộ. Hãy tải lại sau ít phút.',
  'Chưa xác minh được PDF đã ký từ eContract.': 'Hệ thống chưa xác minh được bản hợp đồng đã ký. Hãy tải lại sau ít phút.',
  'Electronic contract not found': 'Chưa tìm thấy hợp đồng điện tử. Hãy tải lại hồ sơ hợp tác để kiểm tra.',
  'You already have a pending claim for this channel': 'Kênh này đã có yêu cầu đang chờ duyệt. Bạn có thể theo dõi kết quả trong mục Yêu cầu nhận kênh.',
  'Only a PENDING claim can be reviewed': 'Yêu cầu xác minh này đã được xử lý. Hãy tải lại danh sách để xem kết quả.',
  'Only the active approved claim can be revoked': 'Chỉ có thể thu hồi yêu cầu đã được duyệt và còn hiệu lực. Hãy tải lại hồ sơ để kiểm tra.',
  'Approval requires valid evidence': 'Chưa thể duyệt vì bằng chứng chưa hợp lệ. Hãy đối chiếu bằng chứng trước khi ghi nhận quyết định.',
  'You cannot review your own claim': 'Bạn không thể xét duyệt yêu cầu do chính mình gửi. Hãy nhờ một người xét duyệt khác xử lý.',
  'Channel already has an owner': 'Kênh này đã được liên kết với tài khoản khác. Hãy kiểm tra lại kênh hoặc liên hệ hỗ trợ nếu bạn đang quản lý kênh này.',
  'Network Error': 'Không thể kết nối đến máy chủ. Hãy kiểm tra kết nối mạng rồi thử lại.',
  'Access Denied': 'Bạn không có quyền thực hiện thao tác này.',
  'Access is denied': 'Bạn không có quyền thực hiện thao tác này.',
  'Forbidden': 'Bạn không có quyền thực hiện thao tác này.',
  'Unauthorized': 'Phiên đăng nhập đã hết hạn hoặc chưa được xác thực. Vui lòng đăng nhập lại.',
  'Bad credentials': 'Email hoặc mật khẩu không chính xác.',
  'Invalid credentials': 'Email hoặc mật khẩu không chính xác.',
  'Invalid email or password': 'Email hoặc mật khẩu không chính xác.',
  'User not found': 'Không tìm thấy tài khoản người dùng.',
  'Email already exists': 'Địa chỉ email này đã được đăng ký.',
  'Email not verified': 'Email chưa được xác minh. Vui lòng kiểm tra hộp thư để xác nhận.',
  'Invalid or expired OTP': 'Mã xác thực OTP không đúng hoặc đã hết hạn.',
  'Too many requests': 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
  'Campaign not found': 'Không tìm thấy chiến dịch yêu cầu.',
  'Creator not found': 'Không tìm thấy hồ sơ nhà sáng tạo.',
  'Shortlist item not found': 'Không tìm thấy kênh trong danh sách đã chọn.',
  'Bad Request': 'Dữ liệu gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.',
  'Conflict': 'Dữ liệu đã thay đổi trước đó. Vui lòng tải lại trang và thử lại.',
  'Not Found': 'Không tìm thấy dữ liệu yêu cầu.',
  'Internal Server Error': 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
};

const API_ERROR_CODE_MESSAGES: Record<string, string> = {
  DEAL_DRAFT_NOT_ALLOWED: 'Đề xuất đã được gửi trước đó. Bạn có thể chỉnh sửa và gửi đề xuất mới để tiếp tục thương lượng.',
  DEAL_REVISION_CONFLICT: KNOWN_ERROR_MESSAGES['Deal revision changed'],
  DEAL_BUDGET_EXCEEDED: 'Ngân sách còn lại của chiến dịch không đủ cho mức phí này. Hãy kiểm tra ngân sách hoặc trao đổi lại về mức phí.',
  DEAL_BUDGET_UNAVAILABLE: 'Chưa kiểm tra được ngân sách khả dụng. Hãy tải lại chiến dịch để xem ngân sách và các khoản đã cam kết.',
  INVITATION_BUDGET_EXPIRED: 'Lời mời đã hết hạn vì ngân sách còn lại của chiến dịch không đủ. Hãy mở lại hồ sơ để kiểm tra lời mời mới nhất.',
  INVITATION_EXPIRED: 'Lời mời đã hết hạn. Hãy mở liên kết mới nhất hoặc yêu cầu gửi một lời mời mới.',
  INVITATION_ALREADY_PROCESSED: 'Lời mời này đã được xử lý. Hãy tải lại để xem trạng thái hiện tại.',
  ECONTRACT_UNAVAILABLE: 'Dịch vụ ký hợp đồng điện tử đang gián đoạn. Hãy thử lại sau ít phút.',
  CREATOR_ALREADY_LINKED: 'Kênh này đã được liên kết. Hãy kiểm tra mục Kênh liên kết hoặc liên hệ hỗ trợ nếu bạn không tìm thấy kênh.',
  CHANNEL_PLATFORM_ALREADY_LINKED: 'Bạn đã liên kết một kênh trên nền tảng này. Hãy gỡ liên kết kênh hiện tại trước khi thêm kênh khác.',
  CHANNEL_UNLINK_BLOCKED: 'Kênh đang có lời mời hoặc hợp tác còn hiệu lực. Hãy xử lý hồ sơ liên quan trước khi gỡ liên kết.',
  IDENTITY_MISMATCH: 'Tài khoản đã cấp quyền quản lý một kênh khác. Hãy chọn đúng tài khoản quản lý kênh bạn muốn xác minh.',
  META_ACCOUNT_NOT_MATCHED: 'Chưa tìm thấy kênh khớp với tài khoản vừa cấp quyền. Hãy kiểm tra tài khoản hoặc gửi bằng chứng xác minh thủ công.',
  META_OAUTH_SESSION_EXPIRED: 'Phiên xác minh đã hết hạn. Hãy bắt đầu xác minh lại.',
  TIKTOK_SESSION_EXPIRED: 'Phiên xác minh TikTok đã hết hạn. Hãy bắt đầu xác minh lại.',
  META_OAUTH_INVALID_STATE: 'Không xác nhận được phiên xác minh hiện tại. Hãy quay lại trang Kênh liên kết và bắt đầu lại.',
  TIKTOK_INVALID_STATE: 'Không xác nhận được phiên xác minh TikTok. Hãy quay lại trang Kênh liên kết và bắt đầu lại.',
  META_OAUTH_ALREADY_PROCESSED: 'Phiên xác minh đã được xử lý. Hãy tải lại danh sách kênh liên kết để xem kết quả.',
  TIKTOK_ALREADY_PROCESSED: 'Phiên xác minh TikTok đã được xử lý. Hãy tải lại danh sách kênh liên kết để xem kết quả.',
  META_AUTHORIZATION_REJECTED: 'Facebook hoặc Instagram chưa cấp quyền. Hãy thử lại với tài khoản có quyền quản lý kênh.',
  TIKTOK_AUTHORIZATION_REJECTED: 'TikTok chưa cấp quyền. Hãy thử lại với đúng tài khoản quản lý kênh.',
  CAMPAIGN_DELETE_BLOCKED: 'Chiến dịch nháp này đã có dữ liệu liên kết nên không thể xóa vĩnh viễn. Hãy dùng thao tác Lưu trữ thay thế.',
  META_OAUTH_UNAVAILABLE: 'Xác minh qua Facebook đang tạm gián đoạn. Hãy thử lại sau hoặc gửi bằng chứng thủ công.',
  INSTAGRAM_OAUTH_UNAVAILABLE: 'Xác minh qua Instagram đang tạm gián đoạn. Hãy thử lại sau hoặc gửi bằng chứng thủ công.',
  META_PROVIDER_ERROR: 'Facebook hoặc Instagram chưa trả về kết quả xác minh. Hãy thử lại sau hoặc gửi bằng chứng thủ công.',
  TIKTOK_OAUTH_UNAVAILABLE: 'Xác minh qua TikTok đang tạm gián đoạn. Hãy thử lại sau hoặc gửi bằng chứng thủ công.',
  TIKTOK_PROVIDER_ERROR: 'TikTok chưa trả về kết quả xác minh. Hãy thử lại sau hoặc gửi bằng chứng thủ công.',
  TIKTOK_IDENTITY_RESOLUTION_FAILED: 'Chưa đối chiếu được kênh TikTok vừa cấp quyền. Hãy kiểm tra tài khoản hoặc gửi bằng chứng thủ công.',
};

export function getApiErrorCodeMessage(code: unknown): string | undefined {
  return typeof code === 'string' && Object.prototype.hasOwnProperty.call(API_ERROR_CODE_MESSAGES, code)
    ? API_ERROR_CODE_MESSAGES[code]
    : undefined;
}

const HAS_VIETNAMESE_DIACRITIC = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
const GENERIC_ERROR_TITLES = /^(bad request|unauthorized|forbidden|not found|conflict|internal server error)$/i;

const HTTP_STATUS_MESSAGES: Record<number, string> = {
  400: 'Thông tin gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.',
  401: 'Phiên đăng nhập đã hết hạn hoặc chưa được xác thực. Vui lòng đăng nhập lại.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy dữ liệu yêu cầu.',
  409: 'Thao tác chưa phù hợp với trạng thái hiện tại. Hãy tải lại để kiểm tra trước khi thử lại.',
  413: 'Tệp hoặc dữ liệu tải lên vượt quá dung lượng cho phép.',
  422: 'Dữ liệu chưa đáp ứng điều kiện xử lý. Vui lòng kiểm tra lại.',
  429: 'Bạn gửi quá nhiều yêu cầu. Vui lòng đợi một lát rồi thử lại.',
  500: 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
  502: 'Máy chủ tạm thời gián đoạn. Vui lòng thử lại sau.',
  503: 'Hệ thống đang bảo trì hoặc quá tải. Vui lòng thử lại sau.',
  504: 'Hết thời gian chờ phản hồi từ máy chủ. Vui lòng thử lại.',
};

function translateKnownError(message: string): string | undefined {
  const trimmed = message.trim();
  if (Object.prototype.hasOwnProperty.call(KNOWN_ERROR_MESSAGES, trimmed)) return KNOWN_ERROR_MESSAGES[trimmed];
  const lower = trimmed.toLowerCase();
  const matchedKey = Object.keys(KNOWN_ERROR_MESSAGES).find(key => key.toLowerCase() === lower);
  if (matchedKey) return KNOWN_ERROR_MESSAGES[matchedKey];
  if (/^timeout of \d+ms exceeded$/i.test(trimmed)) return 'Hết thời gian chờ phản hồi từ máy chủ. Vui lòng thử lại.';
  if (/^Request failed with status code 401$/i.test(trimmed)) return HTTP_STATUS_MESSAGES[401];
  if (/^Request failed with status code 403$/i.test(trimmed)) return HTTP_STATUS_MESSAGES[403];
  if (/^Request failed with status code 404$/i.test(trimmed)) return HTTP_STATUS_MESSAGES[404];
  if (/^Request failed with status code 409$/i.test(trimmed)) return HTTP_STATUS_MESSAGES[409];
  if (/^Request failed with status code 429$/i.test(trimmed)) return HTTP_STATUS_MESSAGES[429];
  if (/^Request failed with status code 5\d\d$/i.test(trimmed)) return HTTP_STATUS_MESSAGES[500];
  if (/^Request failed with status code \d+$/i.test(trimmed)) return 'Yêu cầu chưa thể thực hiện. Vui lòng thử lại.';
}

function vietnameseError(message: string): string | undefined {
  const trimmed = message.trim();
  return HAS_VIETNAMESE_DIACRITIC.test(trimmed) ? trimmed : undefined;
}

export const getErrorMessage = (error: unknown, defaultMessage = 'Đã có lỗi xảy ra. Vui lòng thử lại.'): string => {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const data = error.response?.data as (ApiProblemDetails & { message?: string }) | string | undefined;
    const problem = typeof data === 'string' ? undefined : data;
    const details = [problem?.detail, problem?.message, typeof data === 'string' ? data : undefined]
      .filter((value): value is string => typeof value === 'string');
    const knownMessage = details.filter(message => !GENERIC_ERROR_TITLES.test(message.trim()))
      .map(translateKnownError).find(Boolean) ?? getApiErrorCodeMessage(problem?.code);
    if (knownMessage) return knownMessage;
    const statusFallback = status ? HTTP_STATUS_MESSAGES[status] : undefined;
    if (status && status >= 500) return statusFallback ?? HTTP_STATUS_MESSAGES[500];
    const message = details.map(vietnameseError).find(Boolean);
    const title = typeof problem?.title === 'string'
      ? translateKnownError(problem.title) ?? vietnameseError(problem.title)
      : undefined;
    return message ?? title ?? statusFallback ?? details.map(translateKnownError).find(Boolean)
      ?? translateKnownError(error.message) ?? defaultMessage;
  }
  if (error instanceof Error) return translateKnownError(error.message) ?? vietnameseError(error.message) ?? defaultMessage;
  return defaultMessage;
};

export default apiClient;

