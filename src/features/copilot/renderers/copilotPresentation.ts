import type { CopilotFact } from '../types/contracts';

const MODEL_ID = /bkai-foundation-models\/[\w.-]+/gi;

export function presentCopilotText(value: string, en: boolean): string {
  let text = value
    .replace(new RegExp(`\\s+(?:with|using|via|với|dùng)\\s+(?:the\\s+)?(?:model|mô hình)\\s*${MODEL_ID.source}`, 'gi'), '')
    .replace(MODEL_ID, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  text = text.replace(/shortlists?/gi, en ? 'selected creator list' : 'danh sách nhà sáng tạo đã chọn');

  if (en) {
    text = text
      .replace(/embedding status/gi, 'campaign data preparation')
      .replace(/embedding model/gi, 'data preparation method')
      .replace(/embedding/gi, 'data preparation')
      .replace(/AI recommendations?/gi, 'creator suggestions')
      .replace(/\bREADY_FOR_DISCOVERY\b/gi, 'ready to find creators')
      .replace(/\bREADY\b/gi, 'ready')
      .replace(/\bPENDING\b/gi, 'waiting to start')
      .replace(/\bPROCESSING\b/gi, 'in progress')
      .replace(/\bFAILED\b/gi, 'needs another try')
      .replace(/Copilot/gi, 'AI assistant')
      .replace(/Creator suggestions require ready data preparation\.?/gi, 'Campaign data must be prepared before requesting creator suggestions.');
    return text;
  }

  text = text
    .replace(/trạng thái\s+embedding/gi, 'mức độ chuẩn bị dữ liệu')
    .replace(/embedding status/gi, 'mức độ chuẩn bị dữ liệu')
    .replace(/embedding model/gi, 'cách chuẩn bị dữ liệu')
    .replace(/embedding/gi, 'chuẩn bị dữ liệu')
    .replace(/AI recommendations?/gi, 'gợi ý nhà sáng tạo')
    .replace(/\bREADY_FOR_DISCOVERY\b/gi, 'sẵn sàng tìm nhà sáng tạo')
    .replace(/\bREADY\b/gi, 'đã sẵn sàng')
    .replace(/\bPENDING\b/gi, 'đang chờ xử lý')
    .replace(/\bPROCESSING\b/gi, 'đang chuẩn bị')
    .replace(/\bFAILED\b/gi, 'cần thử lại')
    .replace(/Copilot/gi, 'trợ lý AI')
    .replace(/Gợi ý nhà sáng tạo yêu cầu (?:chuẩn bị dữ liệu|mức độ chuẩn bị dữ liệu) (?:ở trạng thái )?đã sẵn sàng\.?/gi, 'Cần chuẩn bị xong dữ liệu chiến dịch trước khi có thể gợi ý nhà sáng tạo.');

  return text
    .replace(/Mức độ chuẩn bị dữ liệu hiện tại của chiến dịch là đã sẵn sàng\.?/gi, 'Chiến dịch đã chuẩn bị xong dữ liệu để gợi ý nhà sáng tạo.')
    .replace(/Trạng thái chuẩn bị dữ liệu hiện tại của chiến dịch là đã sẵn sàng\.?/gi, 'Chiến dịch đã chuẩn bị xong dữ liệu để gợi ý nhà sáng tạo.');
}

export function presentFactLabel(fact: CopilotFact, en: boolean): string {
  if (fact.id === 'embedding_status') return en ? 'Creator suggestion readiness' : 'Mức độ sẵn sàng để gợi ý';
  if (fact.id === 'campaign_status') return en ? 'Campaign status' : 'Trạng thái chiến dịch';
  return presentCopilotText(fact.label, en);
}

export function presentFactValue(fact: CopilotFact, en: boolean): string | null {
  if (fact.value == null) return null;
  const value = fact.value.trim().toUpperCase();
  if (fact.id === 'embedding_status') {
    const labels: Record<string, [string, string]> = {
      READY: ['Ready', 'Đã sẵn sàng'],
      PENDING: ['Waiting to start', 'Đang chờ xử lý'],
      PROCESSING: ['Preparing', 'Đang chuẩn bị'],
      FAILED: ['Needs another try', 'Cần thử lại'],
      NOT_REQUESTED: ['Not started', 'Chưa bắt đầu'],
    };
    return labels[value]?.[en ? 0 : 1] ?? presentCopilotText(fact.value, en);
  }
  if (fact.id === 'campaign_status') {
    const labels: Record<string, [string, string]> = {
      DRAFT: ['Draft', 'Bản nháp'],
      READY_FOR_DISCOVERY: ['Ready to find creators', 'Sẵn sàng tìm nhà sáng tạo'],
      ACTIVE: ['In progress', 'Đang triển khai'],
      COMPLETED: ['Completed', 'Đã hoàn thành'],
      ARCHIVED: ['Archived', 'Đã lưu trữ'],
      CLOSED: ['Closed', 'Đã đóng'],
    };
    return labels[value]?.[en ? 0 : 1] ?? presentCopilotText(fact.value, en);
  }
  return presentCopilotText(fact.value, en);
}

export function presentFactSource(sourceRef: string, en: boolean): string {
  if (sourceRef.startsWith('campaign')) return en ? 'Campaign details' : 'Thông tin chiến dịch';
  if (sourceRef.startsWith('recommendation')) return en ? 'Suggestion history' : 'Lịch sử gợi ý';
  return en ? 'Verified system information' : 'Thông tin hệ thống đã kiểm tra';
}

export function formatCopilotTimestamp(value: string, en: boolean): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(en ? 'en-US' : 'vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}
