const labels: Record<string, string> = {
  BROI_REJECT_ORGANIZATION: 'Kênh thuộc tổ chức hoặc cơ quan',
  BRAND_REJECT_ORGANIZATION: 'Kênh thuộc tổ chức hoặc cơ quan',
  TOPIC_NOT_MATCHED: 'Nội dung chưa phù hợp chủ đề',
  NO_CREATOR_EVIDENCE: 'Chưa đủ bằng chứng là nhà sáng tạo nội dung',
  EXPLORE_NO_CREATOR_EVIDENCE: 'Chưa đủ bằng chứng là nhà sáng tạo nội dung',
  SKIP_INSUFFICIENT: 'Chưa đủ dữ liệu để kiểm định',
  AUTO_REJECT: 'Kênh không đạt tiêu chí',
};

export function formatCrawlReason(value: string | undefined): string {
  if (!value) return '';
  return value.replace(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g, code =>
    labels[code] || (/^DROP_LOW_FOLLOWERS_/.test(code) ? 'Chưa đủ người theo dõi' : 'Không đạt một tiêu chí kiểm định'));
}
