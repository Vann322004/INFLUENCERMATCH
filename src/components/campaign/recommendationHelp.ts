import type { CreatorRecommendationItemDto, RecommendationRunMetadata } from '../../types/api/aiRecommendation.types';

export function recommendationHelp(item: CreatorRecommendationItemDto, metadata?: RecommendationRunMetadata | null): Record<string, string[]> {
  const b = item.scoreBreakdown;
  const valid = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
  const evidence = b?.m1EvidenceWarnings ?? [];
  const coverage = (prefix: string) => evidence.find(text => text.startsWith(prefix))?.match(/(\d+)\/(\d+)/)?.[0];
  const t = coverage('T_COVERAGE:');
  const k = coverage('K_COVERAGE:');
  const missing = [b?.rAvailability === 'UNAVAILABLE' ? 'đánh giá hợp tác' : '',
    b?.tAvailability === 'UNAVAILABLE' ? 'thời điểm nộp bài' : '',
    b?.kAvailability === 'UNAVAILABLE' ? 'kết quả đã cam kết' : '',
    b?.kAvailability === 'NOT_APPLICABLE' ? 'cam kết kết quả' : ''].filter(Boolean);
  const gateMissing = b?.m1Availability === 'UNAVAILABLE'
    && ((b.eligibleEvaluatedCollaborations ?? 0) < 3 || (b.distinctBrandCount ?? 0) < 2);
  const m4Source = ({
    DIRECT_BRAND_CREATOR: 'Dựa trên các hợp tác trước giữa bạn và nhà sáng tạo.',
    COHORT_PLATFORM_NICHE: 'Tham khảo các đánh giá của bạn cùng nền tảng và ngành hàng.',
    COHORT_PLATFORM_ONLY: 'Tham khảo các đánh giá của bạn trên cùng nền tảng.',
    EXPLICIT_FALLBACK: 'Đang dùng tiêu chí hiện tại vì chưa đủ lịch sử phù hợp.',
  } as Record<string, string>)[b?.m4Source ?? ''] ?? 'Chưa có thông tin nguồn đánh giá.';
  const result: Record<string, string[]> = {
    M1: [
      'Cho biết nhà sáng tạo từng hợp tác tốt, nộp bài đúng hạn và đạt mục tiêu ra sao.',
      b?.m1Availability === 'AVAILABLE' ? 'Đã đủ dữ liệu để tính điểm.'
        : b?.m1Availability === 'UNAVAILABLE' ? gateMissing ? 'Cần ít nhất 3 hợp tác từ 2 thương hiệu trong 24 tháng.'
          : missing.length ? `Chưa đủ dữ liệu về ${missing.join(', ')}.` : 'Chưa đủ bằng chứng để tính điểm.'
        : 'Lượt này chưa có kết quả M1.',
      t || k ? `Có dữ liệu: ${[t ? `thời hạn ${t} hợp tác` : '', k ? `kết quả ${k} hợp tác` : ''].filter(Boolean).join(' · ')}.` : '',
    ],
    M2: [
      'Cho biết sức hút của kênh qua lượt xem, tương tác và các bài đăng gần đây.',
      valid(b?.m2Score) ? 'Điểm cao hơn cho thấy hiệu quả công khai tốt hơn.' : 'Chưa đủ dữ liệu kênh để hiển thị điểm.',
    ],
    M3: [
      'Cho biết nội dung kênh có phù hợp với sản phẩm và yêu cầu chiến dịch của bạn không.',
      valid(b?.m3Score) ? 'Điểm cao hơn nghĩa là nội dung phù hợp hơn.' : 'Chưa có điểm. Cần kiểm tra dữ liệu nội dung kênh và chiến dịch.',
    ],
    M4: [
      'Cho biết mức phù hợp với tiêu chí và sở thích của thương hiệu bạn.',
      metadata?.m4HistoryReadStatus === 'READ_FAILED' ? 'Tạm thời không đọc được lịch sử đánh giá.' : metadata?.m4HistoryReadStatus === 'EMPTY' ? 'Chưa có đánh giá lịch sử trong phạm vi lượt này.' : '',
      m4Source,
      valid(b?.m4EffectiveScore ?? b?.m4Score) ? '' : 'Lượt này chưa có điểm M4.',
    ],
  };
  for (const key of Object.keys(result)) {
    result[key].push('Thang điểm 100, không đảm bảo doanh số.');
    result[key] = [...new Set(result[key].filter(Boolean))];
  }
  return result;
}
