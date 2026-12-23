import type { CopilotFact } from '../types/contracts';

const MODEL_ID = /bkai-foundation-models\/[\w.-]+/gi;

const SOURCE_LABELS: Record<string, [en: string, vi: string]> = {
  'cooperation.budget_summary': ['Campaign budget', 'Ngân sách chiến dịch'],
  crm: ['Campaign budget', 'Ngân sách chiến dịch'],
  'cooperation.collaboration_execution': ['Collaboration progress', 'Thông tin hợp tác'],
  'cooperation.post_metric_collections': ['Public post data', 'Số liệu từ bài đăng'],
  'campaign.history_report': ['Campaign report', 'Báo cáo hiệu quả chiến dịch'],
};

const CODE_VALUE_LABELS: Record<string, [en: string, vi: string]> = {
  AVAILABLE: ['Available', 'Đã có dữ liệu'],
  UNAVAILABLE: ['Not available yet', 'Chưa đủ dữ liệu'],
  READY: ['Ready', 'Đã sẵn sàng'],
  PENDING: ['Waiting to process', 'Đang chờ xử lý'],
  PROCESSING: ['Preparing', 'Đang chuẩn bị'],
  FAILED: ['Could not fetch automatically', 'Chưa lấy được tự động'],
  SUCCEEDED: ['Collected automatically', 'Đã lấy tự động'],
  NOT_REQUESTED: ['Not collected yet', 'Chưa lấy số liệu tự động'],
  HISTORY_UNAVAILABLE: ['Temporarily unavailable', 'Tạm thời chưa tải được'],
  DRAFT: ['Draft', 'Bản nháp'],
  READY_FOR_DISCOVERY: ['Ready to find creators', 'Sẵn sàng tìm nhà sáng tạo'],
  ACTIVE: ['In progress', 'Đang triển khai'],
  PLANNED: ['Waiting to start', 'Chờ bắt đầu'],
  IN_PROGRESS: ['In progress', 'Đang thực hiện'],
  AWAITING_REVIEW: ['Accepted, awaiting final review', 'Đã nghiệm thu, chờ đánh giá cuối'],
  COMPLETED: ['Completed', 'Đã hoàn thành'],
  ARCHIVED: ['Archived', 'Đã lưu trữ'],
  CLOSED: ['Closed', 'Đã đóng'],
  CANCELLED: ['Cancelled', 'Đã hủy'],
  TERMINATED: ['Ended early', 'Đã dừng sớm'],
  SUBMITTED: ['Draft awaiting approval', 'Đã nộp nháp, chờ duyệt'],
  CHANGES_REQUESTED: ['Changes requested', 'Cần chỉnh sửa theo góp ý'],
  APPROVED: ['Approved', 'Đã duyệt nội dung'],
  CREATOR_COLLABORATIVE: ['Collaborating with creator', 'Phối hợp cùng Nhà sáng tạo'],
  BRAND_MANAGED: ['Recorded directly by brand', 'Thương hiệu tự ghi nhận'],
  BRAND_REPORTED: ['Payment reported by brand', 'Thương hiệu đã báo chuyển khoản'],
  PARTIALLY_PAID: ['Partially paid', 'Đã thanh toán một phần'],
  PAID: ['Paid', 'Đã thanh toán'],
  DISPUTED: ['Payment under review', 'Đang cần đối soát thanh toán'],
  REFUNDED: ['Refunded', 'Đã hoàn tiền'],
  ACCEPTED: ['Accepted', 'Đã nghiệm thu'],
  PENDING_ACCEPTANCE: ['Awaiting brand acceptance', 'Đã gửi kết quả, chờ nghiệm thu'],
  NO_OUTCOME_RECORDED: ['Results not submitted yet', 'Chưa gửi số liệu kết quả'],
  PUBLIC_POST_CRAWL: ['Auto-collected from public post', 'Lấy tự động từ bài đăng công khai'],
  SELF_REPORTED: ['Entered by creator', 'Nhà sáng tạo tự kê khai'],
  BRAND_EXTERNAL_REPORTED: ['Recorded by brand', 'Thương hiệu ghi nhận'],
  MIXED: ['Auto-collected & manual supplement', 'Kết hợp lấy tự động & nhập bổ sung'],
  COLLECTION_TIMEOUT: ['Auto-collection timed out', 'Quá thời gian chờ lấy số liệu tự động'],
  UPSTREAM_TIMEOUT: ['Auto-collection timed out', 'Quá thời gian chờ lấy số liệu tự động'],
  CRAWLER_UNAVAILABLE: ['Auto-collection temporarily busy', 'Hệ thống lấy số liệu tự động tạm bận'],
  UPSTREAM_UNAVAILABLE: ['Auto-collection temporarily busy', 'Hệ thống lấy số liệu tự động tạm bận'],
  POST_PRIVATE_OR_UNAVAILABLE: ['Post is private or unavailable', 'Bài đăng đang để riêng tư hoặc không mở công khai'],
  POST_NOT_FOUND: ['Post link not found', 'Không tìm thấy bài đăng từ đường dẫn'],
  RATE_LIMITED: ['Temporarily rate-limited by social platform', 'Nền tảng mạng xã hội tạm giới hạn truy cập'],
  NO_METRICS_AVAILABLE: ['No public metrics shown on post', 'Bài đăng chưa hiển thị số liệu công khai'],
  NONE: ['None', 'Không có'],
  TRUE: ['Yes', 'Đã xác nhận'],
  FALSE: ['No', 'Chưa xác nhận'],
};

const METRIC_KEY_LABELS: Record<string, [en: string, vi: string]> = {
  views: ['views', 'lượt xem'],
  clicks: ['clicks', 'lượt nhấp'],
  likes: ['likes', 'lượt thích'],
  comments: ['comments', 'bình luận'],
  shares: ['shares', 'lượt chia sẻ'],
};

export function presentCopilotText(value: string, en: boolean): string {
  if (!value) return value;
  let text = value
    .replace(new RegExp(`\\s+(?:with|using|via|với|dùng)\\s+(?:the\\s+)?(?:model|mô hình)\\s*${MODEL_ID.source}`, 'gi'), '')
    .replace(MODEL_ID, '')
    // Strip parenthetical technical null markers like "(NULL_UNAVAILABLE)" completely
    .replace(/\s*[\(\[]\s*NULL_UNAVAILABLE\s*[\)\]]/gi, '')
    .replace(/\bNULL_UNAVAILABLE\b/gi, en ? 'not available yet' : 'chưa có dữ liệu')
    .replace(/\s*\(WF-0\d\)/g, '')
    .replace(/\bcooperation\.[a-z_]+\b/gi, en ? 'collaboration records' : 'dữ liệu hợp tác')
    .replace(/\bcampaign\.history_report\b/gi, en ? 'campaign report' : 'báo cáo chiến dịch')
    .replace(/\s{2,}/g, ' ')
    .trim();

  text = text.replace(/shortlists?/gi, en ? 'selected creator list' : 'danh sách nhà sáng tạo đã chọn');

  if (en) {
    text = text
      .replace(/embedding status/gi, 'campaign data preparation')
      .replace(/embedding model/gi, 'data preparation method')
      .replace(/embedding/gi, 'data preparation')
      .replace(/AI recommendations?/gi, 'creator suggestions')
      .replace(/\bREADY_FOR_DISCOVERY\b/g, 'ready to find creators')
      .replace(/\bPUBLIC_POST_CRAWL\b/g, 'auto-collected from public post')
      .replace(/\bBRAND_EXTERNAL_REPORTED\b/g, 'recorded by brand')
      .replace(/\bSELF_REPORTED\b/g, 'entered by creator')
      .replace(/\bNO_OUTCOME_RECORDED\b/g, 'results not submitted yet')
      .replace(/\bPENDING_ACCEPTANCE\b/g, 'awaiting brand acceptance')
      .replace(/\bAWAITING_REVIEW\b/g, 'accepted and awaiting final review')
      .replace(/\bCREATOR_COLLABORATIVE\b/g, 'collaborating with creator')
      .replace(/\bBRAND_MANAGED\b/g, 'recorded directly by brand')
      .replace(/\bCOLLECTION_TIMEOUT\b|\bUPSTREAM_TIMEOUT\b/g, 'auto-collection timed out')
      .replace(/\bCRAWLER_UNAVAILABLE\b|\bUPSTREAM_UNAVAILABLE\b/g, 'auto-collection temporarily unavailable')
      .replace(/\bPOST_PRIVATE_OR_UNAVAILABLE\b/g, 'post is private or unavailable')
      .replace(/\bRATE_LIMITED\b/g, 'temporarily rate-limited by platform')
      .replace(/\bNO_METRICS_AVAILABLE\b/g, 'no public metrics visible')
      .replace(/\bIN_PROGRESS\b/g, 'in progress')
      .replace(/\bDISPUTED\b/g, 'under payment review')
      .replace(/\bBRAND_REPORTED\b/g, 'payment reported by brand')
      .replace(/\bREADY\b/g, 'ready')
      .replace(/\bPENDING\b/g, 'waiting to process')
      .replace(/\bPROCESSING\b/g, 'in progress')
      .replace(/\bFAILED\b/g, 'could not complete automatically')
      .replace(/\bCopilot\b/gi, 'Match Assistant')
      .replace(/Creator suggestions require ready data preparation\.?/gi, 'Campaign data must be prepared before requesting creator suggestions.');
    return text.replace(/\s+([.,;:!?])/g, '$1');
  }

  text = text
    .replace(/trạng thái\s+embedding/gi, 'mức độ chuẩn bị dữ liệu')
    .replace(/embedding status/gi, 'mức độ chuẩn bị dữ liệu')
    .replace(/embedding model/gi, 'cách chuẩn bị dữ liệu')
    .replace(/embedding/gi, 'chuẩn bị dữ liệu')
    .replace(/AI recommendations?/gi, 'gợi ý nhà sáng tạo')
    .replace(/\bREADY_FOR_DISCOVERY\b/g, 'sẵn sàng tìm nhà sáng tạo')
    .replace(/\bPUBLIC_POST_CRAWL\b/g, 'lấy tự động từ bài đăng công khai')
    .replace(/\bBRAND_EXTERNAL_REPORTED\b/g, 'do Thương hiệu ghi nhận')
    .replace(/\bSELF_REPORTED\b/g, 'do Nhà sáng tạo tự kê khai')
    .replace(/\bMIXED\b/g, 'kết hợp lấy tự động và nhập bổ sung')
    .replace(/\bNO_OUTCOME_RECORDED\b/g, 'chưa gửi số liệu kết quả')
    .replace(/\bPENDING_ACCEPTANCE\b/g, 'đã gửi kết quả, chờ nghiệm thu')
    .replace(/\bAWAITING_REVIEW\b/g, 'đã nghiệm thu, chờ đánh giá cuối')
    .replace(/\bCREATOR_COLLABORATIVE\b/g, 'phối hợp cùng Nhà sáng tạo')
    .replace(/\bBRAND_MANAGED\b/g, 'Thương hiệu tự ghi nhận')
    .replace(/\bCOLLECTION_TIMEOUT\b|\bUPSTREAM_TIMEOUT\b/g, 'quá thời gian lấy số liệu tự động')
    .replace(/\bCRAWLER_UNAVAILABLE\b|\bUPSTREAM_UNAVAILABLE\b/g, 'hệ thống lấy số liệu tự động tạm bận')
    .replace(/\bPOST_PRIVATE_OR_UNAVAILABLE\b/g, 'bài đăng đang để riêng tư hoặc không mở công khai')
    .replace(/\bRATE_LIMITED\b/g, 'nền tảng mạng xã hội tạm giới hạn truy cập')
    .replace(/\bNO_METRICS_AVAILABLE\b/g, 'bài đăng chưa hiển thị số liệu công khai')
    .replace(/\bIN_PROGRESS\b/g, 'đang thực hiện')
    .replace(/\bPLANNED\b/g, 'chờ bắt đầu')
    .replace(/\bCOMPLETED\b/g, 'đã hoàn thành')
    .replace(/\bCANCELLED\b/g, 'đã hủy')
    .replace(/\bTERMINATED\b/g, 'đã dừng sớm')
    .replace(/\bDISPUTED\b/g, 'đang cần đối soát thanh toán')
    .replace(/\bBRAND_REPORTED\b/g, 'thương hiệu đã báo chuyển khoản')
    .replace(/\bREADY\b/g, 'đã sẵn sàng')
    .replace(/\bPENDING\b/g, 'đang chờ xử lý')
    .replace(/\bPROCESSING\b/g, 'đang chuẩn bị')
    .replace(/\bFAILED\b/g, 'chưa lấy được tự động')
    .replace(/\bCopilot\b/gi, 'Trợ lý Match')
    .replace(/\bMatchScore\b/gi, 'Điểm phù hợp')
    .replace(/\bConfidence\b/gi, 'Độ tin cậy')
    .replace(/\bPrimary\b/gi, 'Phù hợp cao')
    .replace(/\bProvisional\b/gi, 'Tiềm năng')
    .replace(/\bExcluded\b/gi, 'Chưa đạt điều kiện')
    .replace(/\bCreators?\b/gi, 'Nhà sáng tạo')
    .replace(/\bBrands?\b/gi, 'Thương hiệu')
    .replace(/\bPreflight\b/gi, 'Kiểm tra điều kiện')
    .replace(/Gợi ý nhà sáng tạo yêu cầu (?:chuẩn bị dữ liệu|mức độ chuẩn bị dữ liệu) (?:ở trạng thái )?đã sẵn sàng\.?/gi, 'Cần chuẩn bị xong dữ liệu chiến dịch trước khi có thể gợi ý nhà sáng tạo.');

  const cleaned = text
    .replace(/(?:Copilot|Trợ lý Match) chưa được triển khai cho phân hệ này\s*\(UNSUPPORTED\)\.?/gi, 'Trang này chưa có dữ liệu chiến dịch cụ thể. Bạn hãy mở một chiến dịch để mình hỗ trợ chi tiết nhé!')
    .replace(/Lõi (?:Copilot|Trợ lý Match) dùng chung chỉ định tuyến tới các domain adapter đã được triển khai\.?/gi, '')
    .replace(/Shared (?:Copilot|Match Assistant) core only routes to implemented domain adapters\.?/gi, '')
    .replace(/:\s*MatchScore thể hiện độ phù hợp tổng thể[\s\S]*$/i, '.')
    .replace(/:\s*MatchScore reflects overall fit[\s\S]*$/i, '.')
    .replace(/Mức độ chuẩn bị dữ liệu hiện tại của chiến dịch là đã sẵn sàng\.?/gi, 'Chiến dịch đã chuẩn bị xong dữ liệu để gợi ý nhà sáng tạo.')
    .replace(/Trạng thái chuẩn bị dữ liệu hiện tại của chiến dịch là đã sẵn sàng\.?/gi, 'Chiến dịch đã chuẩn bị xong dữ liệu để gợi ý nhà sáng tạo.')
    .replace(/\s*\(AI diễn giải tạm thời không khả dụng\)\.?/gi, '')
    .replace(/Đang dùng chế độ tổng hợp xác thực\.?/gi, '')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim();

  if (cleaned.length > 260) {
    const sentences = cleaned.split(/(?<=[.!?])\s+/).filter(Boolean);
    if (sentences.length > 2) {
      return sentences.slice(0, 2).join(' ');
    }
  }
  return cleaned;
}

export function presentFactLabel(fact: CopilotFact, en: boolean): string {
  if (fact.id === 'embedding_status') return en ? 'Creator suggestion readiness' : 'Mức độ sẵn sàng để gợi ý';
  if (fact.id === 'campaign_status') return en ? 'Campaign status' : 'Trạng thái chiến dịch';
  return presentCopilotText(fact.label.replace(/\s*\(Revision\)/gi, ''), en);
}

function translateMetricList(raw: string, en: boolean): string {
  const parts = raw.split(',').map(s => s.trim()).filter(Boolean);
  if (!parts.length) return raw;
  // Handle key=SOURCE pairs like "views=PUBLIC_POST_CRAWL, comments=SELF_REPORTED"
  if (parts.every(p => p.includes('='))) {
    return parts
      .map(pair => {
        const [k, v] = pair.split('=', 2).map(s => s.trim());
        const mLabel = METRIC_KEY_LABELS[k.toLowerCase()]?.[en ? 0 : 1] ?? k;
        const vLabel = CODE_VALUE_LABELS[v.toUpperCase()]?.[en ? 0 : 1] ?? presentCopilotText(v, en);
        return `${mLabel}: ${vLabel.toLowerCase()}`;
      })
      .join(' · ');
  }
  // Handle comma-separated metric keys like "shares, clicks"
  if (parts.every(p => p.toLowerCase() in METRIC_KEY_LABELS)) {
    return parts.map(p => METRIC_KEY_LABELS[p.toLowerCase()][en ? 0 : 1]).join(', ');
  }
  return presentCopilotText(raw, en);
}

export function presentFactValue(fact: CopilotFact, en: boolean): string | null {
  if (fact.value == null) return null;
  const trimmed = fact.value.trim();
  const upper = trimmed.toUpperCase();

  if (fact.id === 'budget_status') {
    return upper === 'AVAILABLE'
      ? (en ? 'Available' : 'Có dữ liệu')
      : (en ? 'Unavailable' : 'Chưa đủ dữ liệu');
  }

  if (upper in CODE_VALUE_LABELS) {
    return CODE_VALUE_LABELS[upper][en ? 0 : 1];
  }

  if (fact.id === 'kpi_unavailable_metrics' || fact.id === 'per_metric_provenance') {
    return translateMetricList(trimmed, en);
  }

  return presentCopilotText(trimmed, en);
}

export function presentFactSource(sourceRef: string, en: boolean): string {
  if (!sourceRef) return en ? 'Verified information' : 'Dữ liệu hệ thống';
  const exact = SOURCE_LABELS[sourceRef];
  if (exact) return exact[en ? 0 : 1];
  if (sourceRef.startsWith('campaign')) return en ? 'Campaign details' : 'Thông tin chiến dịch';
  if (sourceRef.startsWith('recommendation')) return en ? 'Creator suggestions' : 'Lịch sử gợi ý';
  if (sourceRef.startsWith('cooperation')) return en ? 'Collaboration information' : 'Thông tin hợp tác';
  return en ? 'System information' : 'Dữ liệu hệ thống';
}

export function formatCopilotTimestamp(value: string, en: boolean): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(en ? 'en-US' : 'vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
}
