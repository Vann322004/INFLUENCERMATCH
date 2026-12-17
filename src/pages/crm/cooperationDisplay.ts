import type { ExcludedCandidate } from '../../types/api/aiRecommendation.types';

export const dealLabel = (status: string) => ({ CONTACTED: 'Lời mời bản nháp', NEGOTIATING: 'Đang trao đổi', DECLINED: 'Đã từ chối', CONFIRMED: 'Đã xác nhận', ACTIVE: 'Đang hợp tác', COMPLETED: 'Hoàn thành', CANCELLED: 'Đã hủy' }[status] ?? 'Cần kiểm tra trạng thái');

const exclusionReasons = new Map(Object.entries({
  PLATFORM_MISMATCH: 'Nền tảng của kênh không khớp với chiến dịch.',
  MISSING_PLATFORM: 'Chưa xác định được nền tảng của kênh.',
  ACCOUNT_INACTIVE: 'Tài khoản của kênh không còn hoạt động.',
  UNKNOWN_ACCOUNT_STATUS: 'Chưa xác định được trạng thái tài khoản của kênh.',
  UNRECOGNIZED_ACCOUNT_STATUS: 'Chưa xác định được trạng thái tài khoản của kênh.',
  EXCLUDED_BY_FEEDBACK: 'Kênh đã bị loại theo phản hồi của nhãn hàng trong chiến dịch này.',
  MISSING_VIEW_METRICS: 'Chưa thu thập được lượt xem của video.',
  UNSUPPORTED_METRIC_VIEWS: 'Nền tảng hoặc loại nội dung này không cung cấp lượt xem cần cho đánh giá.',
  SHORT_WINDOW_INSUFFICIENT_POSTS: 'Chưa có đủ bài đăng gần đây để đánh giá kênh.',
  NO_POST_EVIDENCE: 'Chưa có dữ liệu bài đăng để đánh giá kênh.',
  UNSUPPORTED_OR_MISSING_ER: 'Chưa đủ số liệu người theo dõi hoặc lượt tương tác để tính tỷ lệ tương tác.',
  VR_UNAVAILABLE_MISSING_FOLLOWER_DENOMINATOR: 'Thiếu số người theo dõi để đối chiếu với lượt xem.',
  ER_UNAVAILABLE_ZERO_VIEWS_DENOMINATOR: 'Tổng lượt xem bằng 0 nên chưa tính được tỷ lệ tương tác theo lượt xem.',
  ZERO_VIEWS_FOR_STABILITY: 'Chưa đánh giá được độ ổn định vì lượt xem trung bình bằng 0.',
  INVALID_ER_FEATURE: 'Số liệu tỷ lệ tương tác chưa hợp lệ.',
  INVALID_VR_FEATURE: 'Số liệu lượt xem so với người theo dõi chưa hợp lệ.',
  INVALID_METRICS: 'Chỉ số của kênh chưa hợp lệ.',
  DATA_QUALITY_ERROR: 'Dữ liệu của kênh chưa đủ tin cậy để đánh giá.',
}));

export function outreachExclusionMessage(candidate: ExcludedCandidate | undefined): string {
  // Older recommendation results may contain a combined message without a reasons array.
  const reasons = candidate?.reasons?.length ? candidate.reasons : candidate?.message?.split(';') ?? [];
  const translated = reasons
    .map(reason => exclusionReasons.get(reason.split(':', 1)[0].trim().toUpperCase()))
    .filter((reason): reason is string => Boolean(reason));
  if (translated.length) return [...new Set(translated)].join(' ');
  return candidate?.exclusionType === 'INELIGIBLE'
    ? 'Kênh chưa đáp ứng tiêu chí của chiến dịch. Hãy kiểm tra tiêu chí hoặc chọn kênh khác.'
    : 'Chưa đủ dữ liệu phù hợp để đánh giá kênh. Hãy xem lại hồ sơ kênh hoặc chọn kênh khác.';
}
