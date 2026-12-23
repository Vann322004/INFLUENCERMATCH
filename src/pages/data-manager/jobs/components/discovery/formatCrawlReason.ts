import type { LiveCrawlResult } from '../../../../../types/api/crawler.types';

export function formatCrawlReason(row: LiveCrawlResult, en = false): string {
  const codes = row.reason_codes || [];
  const raw = row.error || row.sync_error || '';
  const has = (code: string) => codes.includes(code) || raw.includes(code);

  if (row.status === 'error') return raw || (en ? 'Could not collect this profile. Please try again.' : 'Không thu thập được hồ sơ. Vui lòng thử lại.');
  if (row.decision === 'AUTO_ACCEPT_KOC' || row.decision === 'AUTO_ACCEPT_KOL' || row.decision === 'MANAGER_APPROVED') return en ? 'Profile meets the creator criteria.' : 'Hồ sơ đạt tiêu chí nhà sáng tạo.';
  if (has('TIER0_REJECT_LOW_FOLLOWERS') || has('DROP_LOW_FOLLOWERS')) return en ? 'Follower count is below the required minimum.' : 'Số người theo dõi chưa đạt mức tối thiểu.';
  if (has('BROI_REJECT_COMMERCIAL_STORE')) return en ? 'This is a store or sales channel.' : 'Đây là kênh cửa hàng hoặc bán hàng.';
  if (has('BROI_REJECT_ORGANIZATION') || has('BRAND_REJECT_ORGANIZATION')) return en ? 'This channel belongs to an organization.' : 'Kênh thuộc tổ chức hoặc cơ quan.';
  if (has('TOPIC_NOT_MATCHED')) return en ? 'Content does not match the selected topic.' : 'Nội dung chưa phù hợp với lĩnh vực đã chọn.';
  if (has('NO_CREATOR_EVIDENCE') || row.decision === 'SKIP_INSUFFICIENT') return en ? 'More content is needed to confirm this is a creator.' : 'Chưa đủ nội dung để xác nhận đây là nhà sáng tạo.';
  if (row.decision === 'AUTO_REJECT' || row.decision === 'MANAGER_REJECTED') return en ? 'Profile does not meet the creator criteria.' : 'Hồ sơ chưa đạt tiêu chí nhà sáng tạo.';
  return en ? 'Profile collected. Review the details for its status.' : 'Đã thu thập hồ sơ. Xem chi tiết để biết trạng thái kiểm định.';
}
