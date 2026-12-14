import type { Deal, Delivery } from '../../services/api/dealService';
import { budgetExpirationMessage } from '../../services/api/dealService';
export const deliveryMethodLabels: Record<string, string> = { PORTAL_EMAIL: 'Hệ thống & email', PORTAL_ONLY: 'Thông báo trên hệ thống', EMAIL_ONLY: 'Email liên hệ', MANUAL_LINK: 'Chia sẻ liên kết thủ công' };

export function emailResendState(deal: Deal, delivery: Delivery | null, readOnly = false) {
  if (deal.invitationExpirationReason === 'BUDGET_EXCEEDED' || delivery?.expirationReason === 'BUDGET_EXCEEDED')
    return { visible: false, reason: budgetExpirationMessage, enabled: false };
  const visible = !!delivery && !['MANUAL_REQUIRED', 'NOT_REQUESTED'].includes(delivery.emailStatus) && !['MANUAL_LINK', 'PORTAL_ONLY'].includes(delivery.deliveryMethod ?? '');
  let reason = '';
  if (['CONFIRMED', 'ACTIVE', 'COMPLETED'].includes(deal.status)) reason = 'Hai bên đã xác nhận hợp tác; lời mời không còn ở bước chờ phản hồi.';
  else if (readOnly || ['DECLINED', 'CANCELLED'].includes(deal.status)) reason = 'Chiến dịch hoặc thỏa thuận đã kết thúc, không gửi lại lời mời này.';
  else if (deal.proposal && deal.acceptedRevision === deal.proposal.revision) reason = 'Nhà sáng tạo đã đồng ý bản đề xuất này, không cần gửi lại.';
  else if (!delivery) reason = 'Chưa có lời mời để gửi lại.';
  else if (delivery.active === false) reason = 'Lời mời đã hết hiệu lực, bị hủy hoặc được thay thế.';
  else if (['QUEUED', 'PROCESSING'].includes(delivery.emailStatus)) reason = 'Email đang chờ hoặc đang được gửi.';
  else if (delivery.emailStatus === 'FAILED') reason = 'Email bị lỗi. Dùng thao tác thử gửi lại trong chi tiết lời mời.';
  else if (delivery.emailStatus !== 'SENT') reason = 'Lời mời này chưa có email đã gửi để gửi lại.';
  else if (delivery.resendUnavailableReason === 'PAYLOAD_UNAVAILABLE') reason = 'Dữ liệu gửi lại của lời mời cũ không còn được lưu. Cần tạo lời mời mới thay thế.';
  else if (delivery.resendUnavailableReason === 'PROPOSAL_ACCEPTED') reason = 'Nhà sáng tạo đã đồng ý bản đề xuất này, không cần gửi lại.';
  else if (delivery.resendUnavailableReason === 'HOURLY_LIMIT') reason = 'Đã đạt giới hạn 5 yêu cầu gửi lại trong một giờ. Hệ thống sẽ kiểm tra lại khi hết thời gian chờ.';
  else if (delivery.resendUnavailableReason === 'COOLDOWN') reason = 'Đang trong thời gian chờ sau lần gửi trước. Hệ thống sẽ tự kiểm tra lại.';
  else if (delivery.active !== true || delivery.canResend === undefined) reason = 'Chưa xác nhận được điều kiện gửi lại. Hãy tải lại trạng thái.';
  else if (!delivery.canResend) reason = 'Máy chủ chưa cho phép gửi lại. Hệ thống sẽ kiểm tra lại trạng thái; chưa xác định được lý do cụ thể.';
  const closed = readOnly || ['CONFIRMED', 'ACTIVE', 'COMPLETED', 'DECLINED', 'CANCELLED'].includes(deal.status)
    || (!!deal.proposal && deal.acceptedRevision === deal.proposal.revision) || delivery?.active === false
    || ['PAYLOAD_UNAVAILABLE', 'PROPOSAL_ACCEPTED', 'STATE_UNAVAILABLE'].includes(delivery?.resendUnavailableReason ?? '');
  return { visible: visible && !closed, reason, enabled: visible && !closed && !reason && delivery?.canResend === true };
}

export function invitationDisplay(deal: Deal, delivery: Delivery | null) {
  const accepted = !!deal.proposal && deal.acceptedRevision === deal.proposal.revision;
  const final = ['CONFIRMED', 'ACTIVE', 'COMPLETED', 'DECLINED', 'CANCELLED'].includes(deal.status);
  const route = !delivery && deal.availableDeliveryMethods?.length ? deal.availableDeliveryMethods.length > 1 ? `Thương hiệu chọn khi gửi · ${deal.availableDeliveryMethods.length} cách` : deliveryMethodLabels[deal.availableDeliveryMethods[0]] ?? 'Cần kiểm tra cách gửi'
    : delivery?.deliveryMethod && deliveryMethodLabels[delivery.deliveryMethod] ? deliveryMethodLabels[delivery.deliveryMethod] : delivery?.emailStatus === 'MANUAL_REQUIRED' ? 'Chia sẻ thủ công'
    : delivery && !['CANCELLED'].includes(delivery.emailStatus) ? deal.masterId ? 'Hệ thống & email' : 'Email liên hệ'
    : deal.plannedContactChannel === 'IN_APP_PORTAL' || deal.masterId ? 'Hệ thống & email'
    : deal.plannedContactChannel === 'SYSTEM_EMAIL_OUTBOX' ? 'Email liên hệ'
    : deal.plannedContactChannel === 'MANUAL_SOCIAL_LINK' ? 'Chia sẻ thủ công' : 'Cần kiểm tra cách gửi';
  if (!final && (deal.invitationExpirationReason === 'BUDGET_EXCEEDED' || delivery?.expirationReason === 'BUDGET_EXCEEDED'))
    return { route, dispatch: 'Lời mời đã hết hạn', hint: budgetExpirationMessage, response: 'Hết hạn do ngân sách', action: 'Xem và sửa lời mời' };
  let dispatch = !deal.proposal ? 'Chưa soạn nội dung' : 'Chưa gửi bản đề xuất này';
  let hint = !deal.proposal ? 'Hoàn thiện phí, điều khoản và ấn phẩm trước khi gửi.' : 'Bản đề xuất đã lưu, chưa có lời mời cho phiên bản này.';
  let action = deal.proposal ? 'Xem lại & gửi' : 'Soạn lời mời';
  if (delivery) {
    switch (delivery.emailStatus) {
      case 'QUEUED': dispatch = 'Email đang chờ gửi'; hint = 'Hệ thống đã nhận yêu cầu, chưa xác nhận email được gửi.'; break;
      case 'PROCESSING': dispatch = 'Đang gửi email'; hint = 'Kiểm tra lại trạng thái sau ít phút.'; break;
      case 'SENT': dispatch = 'Email đã gửi'; hint = 'Chưa xác nhận người nhận đã đọc hoặc đồng ý.'; break;
      case 'FAILED': dispatch = 'Gửi email thất bại'; hint = delivery.canRetry ? 'Có thể thử gửi lại email cho lời mời này.' : 'Mở lời mời để kiểm tra điều kiện thử gửi lại.'; break;
      case 'MANUAL_REQUIRED': dispatch = 'Cần bạn chia sẻ liên kết'; hint = 'Hệ thống không tự nhắn tin mạng xã hội. Lấy liên kết và tự gửi cho người nhận.'; break;
      case 'NOT_REQUESTED': dispatch = 'Đã tạo thông báo hệ thống'; hint = 'Không gửi email theo lựa chọn của Thương hiệu. Chưa xác nhận Nhà sáng tạo đã đọc hoặc đồng ý.'; break;
      case 'CANCELLED': dispatch = 'Đã dừng gửi email'; hint = 'Kiểm tra phiên bản đề xuất hiện hành trước khi gửi lại.'; break;
      default: dispatch = 'Chưa xác định trạng thái gửi'; hint = 'Mở lời mời để kiểm tra trạng thái mới nhất.';
    }
    action = delivery.emailStatus === 'MANUAL_REQUIRED' ? 'Chia sẻ lời mời' : delivery.emailStatus === 'FAILED' ? 'Xử lý gửi lỗi' : 'Xem trạng thái gửi';
    if (delivery.active === false && !final && !accepted) { dispatch = 'Lời mời không còn hiệu lực'; hint = 'Kiểm tra phiên bản hiện hành và tạo lời mời mới khi cần.'; action = 'Kiểm tra lời mời'; }
  }
  const response = final ? ({ CONFIRMED: 'Đã xác nhận hợp tác', ACTIVE: 'Đang hợp tác', COMPLETED: 'Đã hoàn thành', DECLINED: 'Nhà sáng tạo đã từ chối', CANCELLED: 'Đã hủy thỏa thuận' }[deal.status] ?? 'Cần kiểm tra trạng thái')
    : deal.proposal?.kind === 'COUNTEROFFER' ? 'Nhà sáng tạo đề xuất thay đổi' : accepted ? 'Nhà sáng tạo đã đồng ý · Chờ Thương hiệu xác nhận'
    : delivery ? 'Chưa ghi nhận Nhà sáng tạo đồng ý' : 'Chưa yêu cầu phản hồi';
  if (final) { action = 'Xem thỏa thuận'; hint = deal.status === 'CONFIRMED' ? 'Thỏa thuận đã được xác nhận; trạng thái gửi không thay đổi kết quả này.' : 'Thỏa thuận đã kết thúc bước trao đổi. Xem chi tiết để tra cứu.'; }
  else if (deal.proposal?.kind === 'COUNTEROFFER') action = 'Xem đề xuất thay đổi';
  else if (accepted) action = 'Xác nhận hợp tác';
  return { route, dispatch, hint, response, action };
}
