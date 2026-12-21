import type { CreatorRecommendationItemDto, RecommendationRunMetadata } from '../../types/api/aiRecommendation.types';

export function recommendationHelp(item: CreatorRecommendationItemDto, metadata?: RecommendationRunMetadata | null, isEn = false): Record<string, string[]> {
  const b = item.scoreBreakdown;
  const valid = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
  const evidence = b?.m1EvidenceWarnings ?? [];
  const coverage = (prefix: string) => evidence.find(text => text.startsWith(prefix))?.match(/(\d+)\/(\d+)/)?.[0];
  const t = coverage('T_COVERAGE:');
  const k = coverage('K_COVERAGE:');
  const missing = [
    b?.rAvailability === 'UNAVAILABLE' ? (isEn ? 'collaboration reviews' : 'đánh giá hợp tác') : '',
    b?.tAvailability === 'UNAVAILABLE' ? (isEn ? 'submission timestamps' : 'thời điểm nộp bài') : '',
    b?.kAvailability === 'UNAVAILABLE' ? (isEn ? 'committed deliverables' : 'kết quả đã cam kết') : '',
    b?.kAvailability === 'NOT_APPLICABLE' ? (isEn ? 'result commitments' : 'cam kết kết quả') : '',
  ].filter(Boolean);
  const gateMissing = b?.m1Availability === 'UNAVAILABLE'
    && ((b.eligibleEvaluatedCollaborations ?? 0) < 3 || (b.distinctBrandCount ?? 0) < 2);
  const m4Source = ({
    DIRECT_BRAND_CREATOR: isEn
      ? 'Based on prior collaborations between your brand and this creator.'
      : 'Dựa trên các hợp tác trước giữa bạn và nhà sáng tạo.',
    COHORT_PLATFORM_NICHE: isEn
      ? 'Referenced from your past reviews on the same platform and niche.'
      : 'Tham khảo các đánh giá của bạn cùng nền tảng và ngành hàng.',
    COHORT_PLATFORM_ONLY: isEn
      ? 'Referenced from your past reviews on the same platform.'
      : 'Tham khảo các đánh giá của bạn trên cùng nền tảng.',
    EXPLICIT_FALLBACK: isEn
      ? 'Using current campaign criteria due to limited matching history.'
      : 'Đang dùng tiêu chí hiện tại vì chưa đủ lịch sử phù hợp.',
  } as Record<string, string>)[b?.m4Source ?? ''] ?? (isEn ? 'No evaluation source details available.' : 'Chưa có thông tin nguồn đánh giá.');
  const result: Record<string, string[]> = {
    M1: [
      isEn
        ? 'Reflects how reliably the creator collaborates, delivers on time, and meets campaign goals.'
        : 'Cho biết nhà sáng tạo từng hợp tác tốt, nộp bài đúng hạn và đạt mục tiêu ra sao.',
      b?.m1Availability === 'AVAILABLE' ? (isEn ? 'Sufficient data available for scoring.' : 'Đã đủ dữ liệu để tính điểm.')
        : b?.m1Availability === 'UNAVAILABLE' ? gateMissing ? (isEn ? 'Requires at least 3 collaborations across 2 brands in 24 months.' : 'Cần ít nhất 3 hợp tác từ 2 thương hiệu trong 24 tháng.')
          : missing.length ? (isEn ? `Missing data for ${missing.join(', ')}.` : `Chưa đủ dữ liệu về ${missing.join(', ')}.`) : (isEn ? 'Insufficient evidence to compute score.' : 'Chưa đủ bằng chứng để tính điểm.')
        : (isEn ? 'M1 score is unavailable for this run.' : 'Lượt này chưa có kết quả M1.'),
      t || k ? (isEn
        ? `Available data: ${[t ? `timeliness ${t} collabs` : '', k ? `outcomes ${k} collabs` : ''].filter(Boolean).join(' · ')}.`
        : `Có dữ liệu: ${[t ? `thời hạn ${t} hợp tác` : '', k ? `kết quả ${k} hợp tác` : ''].filter(Boolean).join(' · ')}.`) : '',
    ],
    M2: [
      isEn
        ? 'Reflects channel traction through views, engagement, and recent posts.'
        : 'Cho biết sức hút của kênh qua lượt xem, tương tác và các bài đăng gần đây.',
      valid(b?.m2Score) ? (isEn ? 'Higher scores indicate stronger public performance.' : 'Điểm cao hơn cho thấy hiệu quả công khai tốt hơn.') : (isEn ? 'Insufficient channel data to display score.' : 'Chưa đủ dữ liệu kênh để hiển thị điểm.'),
    ],
    M3: [
      isEn
        ? 'Measures how closely the channel content aligns with your product and campaign brief.'
        : 'Cho biết nội dung kênh có phù hợp với sản phẩm và yêu cầu chiến dịch của bạn không.',
      valid(b?.m3Score) ? (isEn ? 'Higher scores indicate stronger content relevance.' : 'Điểm cao hơn nghĩa là nội dung phù hợp hơn.') : (isEn ? 'Score unavailable. Check channel and campaign content data.' : 'Chưa có điểm. Cần kiểm tra dữ liệu nội dung kênh và chiến dịch.'),
    ],
    M4: [
      isEn
        ? 'Measures alignment with your brand preferences and criteria.'
        : 'Cho biết mức phù hợp với tiêu chí và sở thích của thương hiệu bạn.',
      metadata?.m4HistoryReadStatus === 'READ_FAILED' ? (isEn ? 'Temporarily unable to read review history.' : 'Tạm thời không đọc được lịch sử đánh giá.') : metadata?.m4HistoryReadStatus === 'EMPTY' ? (isEn ? 'No historical reviews in this run scope.' : 'Chưa có đánh giá lịch sử trong phạm vi lượt này.') : '',
      m4Source,
      valid(b?.m4EffectiveScore ?? b?.m4Score) ? '' : (isEn ? 'M4 score is unavailable for this run.' : 'Lượt này chưa có điểm M4.'),
    ],
  };
  for (const key of Object.keys(result)) {
    result[key].push(isEn ? '100-point scale; does not guarantee sales.' : 'Thang điểm 100, không đảm bảo doanh số.');
    result[key] = [...new Set(result[key].filter(Boolean))];
  }
  return result;
}
