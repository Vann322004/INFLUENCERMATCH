type AuditAssessment = {
  status?: string; decision?: string; creatorType?: string; verdict?: string;
  isJunk?: boolean; isJunkOrShop?: boolean; requiresHumanReview?: boolean;
  actionTaken?: string;
};

export function auditOutcome(item: AuditAssessment) {
  if (item.requiresHumanReview || item.status === 'PROPOSED_RECLASSIFICATION') return 'review';
  if (['SKIP_INSUFFICIENT', 'NEEDS_MANAGER_REVIEW', 'RETRY_PREFLIGHT'].includes(item.decision || '')
      || item.status === 'NEEDS_REVIEW') return 'review';
  if (item.status === 'VALID_KOC' || item.status === 'VALID_KOL') return 'valid';
  if (item.status === 'JUNK_SHOP_CATALOG' && ['BRAND', 'SPAM', 'ORGANIZATION'].includes(item.creatorType || '')) return 'excluded';
  return 'review';
}

// A content recommendation is separate from an approved classification.
export function auditRecommendation(item: AuditAssessment) {
  if (item.verdict === 'NEEDS_REVIEW' || item.status === 'NEEDS_REVIEW'
      || ['SKIP_INSUFFICIENT', 'NEEDS_MANAGER_REVIEW', 'RETRY_PREFLIGHT'].includes(item.decision || '')) return 'review';
  if (item.isJunk || item.isJunkOrShop || item.verdict === 'JUNK_SHOP_OR_SPAM'
      || item.status === 'JUNK_SHOP_CATALOG') return 'excluded';
  if (['KOC', 'KOL'].includes(item.verdict || '') || ['VALID_KOC', 'VALID_KOL'].includes(item.status || '')) return 'valid';
  return 'review';
}

export function auditActionLabel(item: AuditAssessment, dryRun = false) {
  if (dryRun) return 'Chưa thay đổi dữ liệu';
  switch (item.actionTaken) {
    case 'QUARANTINED_IN_STAGING': return 'Đã cách ly ở kho chờ duyệt';
    case 'UPDATED_JAVA_BACKEND': return 'Đã cập nhật hồ sơ';
    case 'QUEUED_FOR_MANAGER_REVIEW': return 'Đã đưa vào hàng chờ duyệt';
    case 'PRESERVED_MANAGER_DECISION': return 'Giữ quyết định đã duyệt';
    case 'PROPOSED_RECLASSIFICATION': return 'Chỉ đề xuất, chưa áp dụng';
    case 'CONTENT_REVIEW_REQUIRED': return 'Cần đối chiếu nội dung';
    default: return 'Chưa ghi nhận thay đổi';
  }
}

export function auditHttpUrl(value?: string) {
  try {
    const url = new URL(value || '');
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
  } catch { return undefined; }
}

export function auditProfileUrl(item?: { platform?: string; username?: string; profileUrl?: string } | null) {
  const saved = auditHttpUrl(item?.profileUrl);
  if (saved) return saved;
  const username = item?.username?.trim().replace(/^@+/, '');
  if (!username) return undefined;
  const handle = encodeURIComponent(username);
  switch (item?.platform?.toUpperCase()) {
    case 'TIKTOK': return `https://www.tiktok.com/@${handle}`;
    case 'INSTAGRAM': return `https://www.instagram.com/${handle}/`;
    case 'FACEBOOK': return /^\d+$/.test(username)
      ? `https://www.facebook.com/profile.php?id=${handle}` : `https://www.facebook.com/${handle}`;
    case 'YOUTUBE': return `https://www.youtube.com/@${handle}`;
    default: return undefined;
  }
}
