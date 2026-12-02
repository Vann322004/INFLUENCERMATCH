import { Calendar, Clock } from 'lucide-react';
import type { CampaignResponse } from '../../../../types/api/campaign.types';

interface Props {
  rawCampaign: CampaignResponse | null;
}

type MilestoneState = 'done' | 'current' | 'upcoming';

interface TimelineMilestone {
  key: string;
  title: string;
  dateLabel: string;
  description: string;
  state: MilestoneState;
}

const formatDateVi = (value?: string | null) => {
  if (!value) return 'Chưa cập nhật';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'Chưa cập nhật';
  return parsed.toLocaleDateString('vi-VN');
};

export const CampaignTimelineTab = ({ rawCampaign }: Props) => {
  const now = Date.now();
  const startMs = rawCampaign?.startDate ? new Date(rawCampaign.startDate).getTime() : NaN;
  const endMs = rawCampaign?.endDate ? new Date(rawCampaign.endDate).getTime() : NaN;
  const isCompleted = rawCampaign?.status === 'COMPLETED';
  const isActive = rawCampaign?.status === 'ACTIVE';

  const hasStarted = isActive || isCompleted || (!Number.isNaN(startMs) && startMs <= now);
  const hasEnded = isCompleted || (!Number.isNaN(endMs) && endMs < now);

  const daysRemaining = !Number.isNaN(endMs)
    ? Math.ceil((endMs - now) / (1000 * 60 * 60 * 24))
    : null;

  let countdownText = 'Chưa đặt hạn kết thúc';
  let countdownTone: 'violet' | 'emerald' | 'amber' | 'slate' = 'slate';
  if (isCompleted) {
    countdownText = 'Chiến dịch đã hoàn thành';
    countdownTone = 'emerald';
  } else if (daysRemaining !== null) {
    if (daysRemaining > 0) {
      countdownText = `Còn ${daysRemaining} ngày đến hạn kết thúc`;
      countdownTone = daysRemaining <= 5 ? 'amber' : 'violet';
    } else if (daysRemaining === 0) {
      countdownText = 'Hôm nay là hạn kết thúc';
      countdownTone = 'amber';
    } else {
      countdownText = `Đã qua hạn ${Math.abs(daysRemaining)} ngày`;
      countdownTone = 'slate';
    }
  }

  const milestones: TimelineMilestone[] = [
    {
      key: 'created',
      title: 'Khởi tạo & thiết lập chiến dịch',
      dateLabel: formatDateVi(rawCampaign?.createdAt),
      description: 'Xác định mục tiêu, ngân sách, tệp khán giả và yêu cầu nội dung.',
      state: 'done',
    },
    {
      key: 'start',
      title: 'Bắt đầu triển khai & chọn lọc kênh',
      dateLabel: formatDateVi(rawCampaign?.startDate),
      description: hasStarted
        ? 'Chiến dịch đã mở tìm kiếm, đánh giá AI và kết nối nhà sáng tạo.'
        : 'Chờ đến ngày bắt đầu để kích hoạt tìm kiếm và mời hợp tác.',
      state: hasStarted ? 'done' : 'current',
    },
    {
      key: 'execution',
      title: 'Sản xuất nội dung & nghiệm thu',
      dateLabel:
        rawCampaign?.startDate && rawCampaign?.endDate
          ? `${formatDateVi(rawCampaign.startDate)} – ${formatDateVi(rawCampaign.endDate)}`
          : 'Trong thời gian chiến dịch',
      description: hasEnded
        ? 'Giai đoạn sản xuất và đăng tải nội dung đã khép lại.'
        : hasStarted
          ? 'Theo dõi tiến độ gửi bản nháp, duyệt bài và nghiệm thu KPI.'
          : 'Sẽ diễn ra sau khi chốt danh sách nhà sáng tạo tham gia.',
      state: hasEnded ? 'done' : hasStarted ? 'current' : 'upcoming',
    },
    {
      key: 'end',
      title: 'Hoàn thành & tổng kết hiệu quả',
      dateLabel: formatDateVi(rawCampaign?.endDate),
      description: hasEnded
        ? 'Tổng hợp lượt xem, tương tác và đối soát ngân sách chiến dịch.'
        : 'Đóng chiến dịch và xuất báo cáo hiệu quả tổng thể.',
      state: isCompleted ? 'done' : hasEnded ? 'current' : 'upcoming',
    },
  ];

  return (
    <div className="cdetail-card-modern">
      <div className="cdetail-card-header-modern">
        <div>
          <h3 className="cdetail-card-title-modern">Lộ trình triển khai</h3>
          <p className="cdetail-card-sub-modern">
            Theo dõi các mốc thời gian quan trọng và tiến độ vận hành chiến dịch
          </p>
        </div>
        <div className={`cdetail-timeline-countdown is-${countdownTone}`}>
          <Clock size={14} />
          <span>{countdownText}</span>
        </div>
      </div>

      <div className="cdetail-vtimeline">
        {milestones.map((item, idx) => (
          <div key={item.key} className={`cdetail-vtimeline-item is-${item.state}`}>
            <div className="cdetail-vtimeline-rail" aria-hidden="true">
              <span className={`cdetail-vtimeline-dot is-${item.state}`} />
              {idx < milestones.length - 1 && (
                <span className={`cdetail-vtimeline-line is-${item.state}`} />
              )}
            </div>
            <div className="cdetail-vtimeline-body">
              <div className="cdetail-vtimeline-head">
                <span className="cdetail-vtimeline-title">{item.title}</span>
                <span className="cdetail-vtimeline-date">
                  <Calendar size={12} />
                  {item.dateLabel}
                </span>
              </div>
              <p className="cdetail-vtimeline-desc">{item.description}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
