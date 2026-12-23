import type { CopilotDomain, CopilotPageContext } from '../types/contracts';

export interface CopilotDomainDescriptor {
  domain: CopilotDomain;
  workflow: string;
  owner: string;
  implemented: boolean;
  labelVi: string;
  labelEn: string;
  welcomeVi: string;
  welcomeEn: string;
  suggestedQuestionsVi: string[];
  suggestedQuestionsEn: string[];
  limitationsVi: string[];
  limitationsEn: string[];
}

export const COPILOT_DOMAIN_METADATA: Record<CopilotDomain, CopilotDomainDescriptor> = {
  COMMERCIAL: {
    domain: 'COMMERCIAL',
    workflow: 'WF-02',
    owner: 'Khải',
    implemented: true,
    labelVi: 'Thương mại & Ngân sách',
    labelEn: 'Commercial & Budget',
    welcomeVi: 'Hỏi về tổng ngân sách chiến dịch, phần đã cam kết, chờ ký hợp đồng và số dư khả dụng.',
    welcomeEn: 'Ask about campaign total budget, committed fees, pending signatures, and available invite balance.',
    suggestedQuestionsVi: [
      'Ngân sách còn lại của chiến dịch là bao nhiêu?',
      'Có bao nhiêu ngân sách đang chờ ký hợp đồng?',
      'Số dư khả dụng để gửi lời mời mới là bao nhiêu?',
    ],
    suggestedQuestionsEn: [
      'What is the remaining campaign budget?',
      'How much budget is pending contract signature?',
      'How much balance is available to send new invitations?',
    ],
    limitationsVi: ['Chỉ đọc: không tự động gửi lời mời hoặc chỉnh sửa ngân sách.'],
    limitationsEn: ['Read-only: cannot send invitations or modify budgets.'],
  },
  MARKETING_RECOMMENDATION: {
    domain: 'MARKETING_RECOMMENDATION',
    workflow: 'WF-01',
    owner: 'Vy',
    implemented: true,
    labelVi: 'Chiến dịch & Gợi ý AI',
    labelEn: 'Campaign & AI Discovery',
    welcomeVi: 'Hỏi về mức độ sẵn sàng của chiến dịch, dữ liệu phân tích và lịch sử gợi ý AI.',
    welcomeEn: 'Ask about campaign readiness, embedding status, and AI recommendation run history.',
    suggestedQuestionsVi: [
      'Chiến dịch này đã sẵn sàng chạy Gợi ý AI chưa?',
      'Dữ liệu phân tích chiến dịch đã sẵn sàng chưa?',
      'Chiến dịch đã có bao nhiêu lượt chạy Gợi ý AI?',
    ],
    suggestedQuestionsEn: [
      'Is this campaign ready to run AI Recommendation?',
      'What is the current campaign embedding status?',
      'How many AI Recommendation runs have been completed for this campaign?',
    ],
    limitationsVi: ['Chỉ đọc: không tự động chạy AI Recommendation hoặc chỉnh sửa shortlist/chiến dịch.'],
    limitationsEn: ['Read-only: cannot trigger AI Recommendation or modify shortlist/campaign fields.'],
  },
  COLLABORATION_PERFORMANCE: {
    domain: 'COLLABORATION_PERFORMANCE',
    workflow: 'WF-03',
    owner: 'Văn',
    implemented: true,
    labelVi: 'Hợp tác & Hiệu quả Nghiệm thu',
    labelEn: 'Collaboration & Performance',
    welcomeVi: 'Giải thích tiến độ ấn phẩm, chỉ số KPI & nguồn thu thập, bằng chứng bài đăng, trạng thái nghiệm thu và hướng dẫn thao tác xử lý vấn đề phát sinh.',
    welcomeEn: 'Explain deliverable progress, KPI metrics & provenance, publication evidence, acceptance status, and issue/dispute action guidance.',
    suggestedQuestionsVi: [
      'Tiến độ các ấn phẩm và trạng thái nghiệm thu hiện tại ra sao?',
      'Chỉ số bài đăng có nguồn từ đâu và còn trường nào thiếu dữ liệu?',
      'Có vấn đề phát sinh hoặc bước nào cần thực hiện tiếp theo?',
    ],
    suggestedQuestionsEn: [
      'What is the current deliverable progress and acceptance status?',
      'What is the provenance of the post metrics and which fields are missing?',
      'Are there any open issues or next actions required?',
    ],
    limitationsVi: [
      'Chỉ đọc: không tự tính lại ROI/KPI, không duyệt nội dung, không nghiệm thu và không phân xử khiếu nại.',
    ],
    limitationsEn: [
      'Read-only: does not recalculate ROI/KPIs, approve content, accept outcomes, or adjudicate disputes.',
    ],
  },
  DATA_OPERATIONS: {
    domain: 'DATA_OPERATIONS',
    workflow: 'WF-05',
    owner: 'Ngọc',
    implemented: false,
    labelVi: 'Vận hành & Chất lượng dữ liệu',
    labelEn: 'Data Ops & Quality',
    welcomeVi: 'Hỏi về tiến trình thu thập và chất lượng dữ liệu nhà sáng tạo.',
    welcomeEn: 'Ask about creator data collection progress and quality.',
    suggestedQuestionsVi: [],
    suggestedQuestionsEn: [],
    limitationsVi: ['Trợ lý chưa hỗ trợ thao tác trực tiếp với dữ liệu trong phân hệ này.'],
    limitationsEn: ['The assistant cannot make changes to data in this section yet.'],
  },
  ACCOUNT_SUBSCRIPTION: {
    domain: 'ACCOUNT_SUBSCRIPTION',
    workflow: 'WF-06',
    owner: 'Ngọc',
    implemented: false,
    labelVi: 'Tài khoản & Gói dịch vụ',
    labelEn: 'Account & Subscription',
    welcomeVi: 'Phân hệ Tài khoản & Gói dịch vụ (WF-06) đang chờ adapter chuyên biệt.',
    welcomeEn: 'Account & Subscription (WF-06) adapter is registered as an extension point and not yet implemented.',
    suggestedQuestionsVi: [],
    suggestedQuestionsEn: [],
    limitationsVi: ['Adapter WF-06 chưa được kích hoạt.'],
    limitationsEn: ['This section is not yet supported by the assistant.'],
  },
  UNSUPPORTED: {
    domain: 'UNSUPPORTED',
    workflow: 'UNSUPPORTED',
    owner: 'Core',
    implemented: false,
    labelVi: 'Ngữ cảnh chưa hỗ trợ',
    labelEn: 'Unsupported Context',
    welcomeVi: 'Mở một chiến dịch để hỏi về số liệu và tiến độ cụ thể nhé.',
    welcomeEn: 'Open a campaign to ask about specific metrics and progress.',
    suggestedQuestionsVi: [
      'Tôi nên bắt đầu từ đâu?',
      'Giúp tôi lên kế hoạch chiến dịch',
      'Làm sao tìm nhà sáng tạo phù hợp?',
    ],
    suggestedQuestionsEn: [
      'Where should I start?',
      'Help me plan a campaign',
      'How do I find the right creators?',
    ],
    limitationsVi: [],
    limitationsEn: [],
  },
};

export function inferDomainFromRoute(pathname: string): CopilotDomain {
  if (/^\/(outreach|crm|outreach-crm)(\/|$)/.test(pathname)) return 'COMMERCIAL';
  if (/^\/(campaigns|campaign-management|discovery|creators|recommendations|ai-recommendations)(\/|$)/.test(pathname)) {
    return 'MARKETING_RECOMMENDATION';
  }
  if (/^\/(collaboration|collab|operations|performance|reports|analytics|campaign-history|history)(\/|$)/.test(pathname)) {
    return 'COLLABORATION_PERFORMANCE';
  }
  if (/^\/creator\/bookings(\/|$)/.test(pathname)) {
    return 'COLLABORATION_PERFORMANCE';
  }
  if (/^\/(data-manager|admin)(\/|$)/.test(pathname)) return 'DATA_OPERATIONS';
  if (/^\/(subscription|billing|plans|brand-profile|profile|creator)(\/|$)/.test(pathname)) {
    return 'ACCOUNT_SUBSCRIPTION';
  }
  return 'UNSUPPORTED';
}

export function resolveFallbackPageContext(
  pathname: string,
  campaignId?: string,
): CopilotPageContext {
  const domain = inferDomainFromRoute(pathname);
  const descriptor = COPILOT_DOMAIN_METADATA[domain];
  return {
    domain: descriptor.domain,
    workflow: descriptor.workflow,
    pageKey: pathname,
    campaignId: campaignId || undefined,
  };
}
