import { useMemo, useState } from 'react';
import {
  BarChart2,
  Calendar,
  CalendarRange,
  Check,
  ChevronDown,
  Clock,
  Layers,
  Play,
  PlaySquare,
  Search,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import type { CampaignResponse } from '../../../../types/api/campaign.types';

interface Props {
  rawCampaign: CampaignResponse | null;
}

type MilestoneState = 'done' | 'current' | 'upcoming';

interface TimelineMilestone {
  key: 'created' | 'start' | 'execution' | 'end';
  shortLabel: string;
  title: string;
  dateLabel: string;
  description: string;
  detailNote: string;
  state: MilestoneState;
  startMs: number;
  endMs: number;
  isRange?: boolean;
}

interface WeekColumn {
  key: string;
  monthLabel: string;
  dayRangeLabel: string;
  startMs: number;
  endMs: number;
}

const DAY_MS = 86_400_000;

export const CampaignTimelineTab = ({ rawCampaign }: Props) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language === 'en';
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const formatDateLoc = (value?: string | null) => {
    if (!value) return isEn ? 'Not updated' : 'Chưa cập nhật';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return isEn ? 'Not updated' : 'Chưa cập nhật';
    return parsed.toLocaleDateString(isEn ? 'en-US' : 'vi-VN');
  };

  const now = Date.now();
  const createdMs = rawCampaign?.createdAt ? new Date(rawCampaign.createdAt).getTime() : NaN;
  const startMs = rawCampaign?.startDate ? new Date(rawCampaign.startDate).getTime() : NaN;
  const endMs = rawCampaign?.endDate ? new Date(rawCampaign.endDate).getTime() : NaN;
  const isCompleted = rawCampaign?.status === 'COMPLETED';
  const isActive = rawCampaign?.status === 'ACTIVE';

  const hasStarted = isActive || isCompleted || (!Number.isNaN(startMs) && startMs <= now);
  const hasEnded = isCompleted || (!Number.isNaN(endMs) && endMs < now);

  const daysRemaining = !Number.isNaN(endMs)
    ? Math.ceil((endMs - now) / DAY_MS)
    : null;

  const schedulePct = (() => {
    if (isCompleted) return 100;
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      return isActive ? 50 : 0;
    }
    if (now <= startMs) return 0;
    if (now >= endMs) return 100;
    return Math.round(((now - startMs) / (endMs - startMs)) * 100);
  })();

  const totalDays =
    !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs >= startMs
      ? Math.max(1, Math.round((endMs - startMs) / DAY_MS) + 1)
      : null;

  let countdownText = isEn ? 'No end date set' : 'Chưa đặt hạn kết thúc';
  let countdownTone: 'violet' | 'emerald' | 'amber' | 'slate' = 'slate';
  if (isCompleted) {
    countdownText = isEn ? 'Campaign completed' : 'Chiến dịch đã hoàn thành';
    countdownTone = 'emerald';
  } else if (daysRemaining !== null) {
    if (daysRemaining > 0) {
      countdownText = isEn ? `${daysRemaining} days left until end date` : `Còn ${daysRemaining} ngày đến hạn kết thúc`;
      countdownTone = daysRemaining <= 5 ? 'amber' : 'violet';
    } else if (daysRemaining === 0) {
      countdownText = isEn ? 'Ends today' : 'Hôm nay là hạn kết thúc';
      countdownTone = 'amber';
    } else {
      countdownText = isEn ? `Past end date by ${Math.abs(daysRemaining)} days` : `Đã qua hạn ${Math.abs(daysRemaining)} ngày`;
      countdownTone = 'slate';
    }
  }

  const milestones: TimelineMilestone[] = [
    {
      key: 'created',
      shortLabel: isEn ? 'Created' : 'Khởi tạo',
      title: isEn ? 'Campaign created & configured' : 'Khởi tạo & thiết lập chiến dịch',
      dateLabel: formatDateLoc(rawCampaign?.createdAt),
      description: isEn
        ? 'Defined campaign objective, budget, target audience, and content brief.'
        : 'Xác định mục tiêu, ngân sách, tệp khán giả và yêu cầu nội dung.',
      detailNote: isEn
        ? `Recorded creation timestamp: ${formatDateLoc(rawCampaign?.createdAt)}`
        : `Mốc khởi tạo ghi nhận trên hệ thống: ${formatDateLoc(rawCampaign?.createdAt)}`,
      state: 'done',
      startMs: createdMs,
      endMs: createdMs,
    },
    {
      key: 'start',
      shortLabel: isEn ? 'Launch' : 'Bắt đầu',
      title: isEn ? 'Launch & creator discovery' : 'Bắt đầu triển khai & chọn lọc kênh',
      dateLabel: formatDateLoc(rawCampaign?.startDate),
      description: hasStarted
        ? (isEn ? 'Campaign opened for creator discovery, AI matching, and outreach.' : 'Chiến dịch đã mở tìm kiếm, đánh giá AI và kết nối nhà sáng tạo.')
        : (isEn ? 'Waiting for start date to activate creator discovery and outreach.' : 'Chờ đến ngày bắt đầu để kích hoạt tìm kiếm và mời hợp tác.'),
      detailNote: isEn
        ? `Official launch date: ${formatDateLoc(rawCampaign?.startDate)}`
        : `Ngày mở chiến dịch chính thức: ${formatDateLoc(rawCampaign?.startDate)}`,
      state: hasStarted ? 'done' : 'current',
      startMs,
      endMs: startMs,
    },
    {
      key: 'execution',
      shortLabel: isEn ? 'Execution' : 'Triển khai',
      title: isEn ? 'Content production & review' : 'Sản xuất nội dung & nghiệm thu',
      dateLabel:
        rawCampaign?.startDate && rawCampaign?.endDate
          ? `${formatDateLoc(rawCampaign.startDate)} – ${formatDateLoc(rawCampaign.endDate)}`
          : (isEn ? 'During campaign window' : 'Trong thời gian chiến dịch'),
      description: hasEnded
        ? (isEn ? 'Content production and publishing window has closed.' : 'Giai đoạn sản xuất và đăng tải nội dung đã khép lại.')
        : hasStarted
          ? (isEn ? 'Tracking draft submissions, approvals, and KPI acceptance.' : 'Theo dõi tiến độ gửi bản nháp, duyệt bài và nghiệm thu KPI.')
          : (isEn ? 'Starts after participating creators are confirmed.' : 'Sẽ diễn ra sau khi chốt danh sách nhà sáng tạo tham gia.'),
      detailNote: totalDays !== null
        ? (isEn ? `Execution window: ${totalDays} days (${schedulePct}% elapsed)` : `Thời lượng triển khai: ${totalDays} ngày (tiến độ lịch ${schedulePct}%)`)
        : (isEn ? 'Execution window follows campaign start and end dates.' : 'Thời lượng triển khai tính theo ngày bắt đầu và kết thúc.'),
      state: hasEnded ? 'done' : hasStarted ? 'current' : 'upcoming',
      startMs,
      endMs,
      isRange: true,
    },
    {
      key: 'end',
      shortLabel: isEn ? 'Wrap-up' : 'Tổng kết',
      title: isEn ? 'Completion & performance wrap-up' : 'Hoàn thành & tổng kết hiệu quả',
      dateLabel: formatDateLoc(rawCampaign?.endDate),
      description: hasEnded
        ? (isEn ? 'Aggregating views, engagement, and budget reconciliation.' : 'Tổng hợp lượt xem, tương tác và đối soát ngân sách chiến dịch.')
        : (isEn ? 'Close campaign and export overall performance report.' : 'Đóng chiến dịch và xuất báo cáo hiệu quả tổng thể.'),
      detailNote: isEn
        ? `Scheduled completion date: ${formatDateLoc(rawCampaign?.endDate)}`
        : `Mốc kết thúc & tổng kết: ${formatDateLoc(rawCampaign?.endDate)}`,
      state: isCompleted ? 'done' : hasEnded ? 'current' : 'upcoming',
      startMs: endMs,
      endMs,
    },
  ];

  const ganttData = useMemo(() => {
    const validTimes = [createdMs, startMs, endMs].filter((t) => !Number.isNaN(t));
    if (validTimes.length < 2) {
      return null;
    }

    const minT = Math.min(...validTimes);
    const maxT = Math.max(...validTimes);
    const spanT = Math.max(DAY_MS, maxT - minT);

    // Build 5 clean chronological columns across [minT, maxT]
    const bucketCount = 5;
    const bucketSpan = spanT / bucketCount;
    const columns: WeekColumn[] = Array.from({ length: bucketCount }, (_, i) => {
      const bStart = minT + i * bucketSpan;
      const bEnd = i === bucketCount - 1 ? maxT : minT + (i + 1) * bucketSpan;
      const d1 = new Date(bStart);
      const d2 = new Date(bEnd);
      const pad2 = (n: number) => String(n).padStart(2, '0');
      const monthLabel = isEn
        ? d1.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
        : `Tháng ${pad2(d1.getMonth() + 1)}, ${d1.getFullYear()}`;
      return {
        key: `col-${i}`,
        monthLabel,
        dayRangeLabel: `${pad2(d1.getDate())}–${pad2(d2.getDate())}`,
        startMs: bStart,
        endMs: bEnd,
      };
    });

    // Group contiguous columns sharing the same monthLabel
    const monthGroups: { label: string; span: number }[] = [];
    columns.forEach((col) => {
      const last = monthGroups[monthGroups.length - 1];
      if (last && last.label === col.monthLabel) {
        last.span += 1;
      } else {
        monthGroups.push({ label: col.monthLabel, span: 1 });
      }
    });

    const getBarGeometry = (m: TimelineMilestone) => {
      if (Number.isNaN(m.startMs)) return null;
      const clampedStart = Math.max(minT, Math.min(maxT, m.startMs));
      const leftRatio = (clampedStart - minT) / spanT;
      if (m.isRange && !Number.isNaN(m.endMs) && m.endMs > m.startMs) {
        const clampedEnd = Math.max(clampedStart, Math.min(maxT, m.endMs));
        const widthRatio = Math.max(0.14, (clampedEnd - clampedStart) / spanT);
        return {
          leftPct: Math.min(86, leftRatio * 100),
          widthPct: Math.min(100 - leftRatio * 100, widthRatio * 100),
        };
      }
      // Point milestone rendered as a crisp capsule at its exact position
      const capsuleW = 16;
      const leftPct = Math.min(100 - capsuleW, Math.max(0, leftRatio * (100 - capsuleW)));
      return { leftPct, widthPct: capsuleW };
    };

    return { columns, monthGroups, getBarGeometry };
  }, [createdMs, startMs, endMs, isEn]);

  const renderMilestoneIcon = (key: TimelineMilestone['key']) => {
    switch (key) {
      case 'created':
        return <Layers size={16} />;
      case 'start':
        return <Search size={16} />;
      case 'execution':
        return <PlaySquare size={16} />;
      case 'end':
        return <BarChart2 size={16} />;
    }
  };

  return (
    <div className="cdetail-card-modern">
      <div className="cdetail-card-header-modern">
        <div>
          <span className="cdetail-ov-title-row">
            <span className="cdetail-ov-icon" aria-hidden="true"><Calendar size={15} /></span>
            <h3 className="cdetail-card-title-modern">{isEn ? 'Campaign Timeline' : 'Lộ trình triển khai'}</h3>
          </span>
          <p className="cdetail-card-sub-modern" style={{ marginTop: 4 }}>
            {isEn ? 'Track key schedule milestones and campaign execution progress' : 'Theo dõi các mốc thời gian quan trọng và tiến độ vận hành chiến dịch'}
          </p>
        </div>
        <div className={`cdetail-timeline-countdown is-${countdownTone}`}>
          <Clock size={14} />
          <span>{countdownText}</span>
        </div>
      </div>

      {/* 2-Column Editorial Timeline: Milestone Rail + Detailed Gantt */}
      <div className="cdetail-tl-split">
        {/* Left: Milestone Accordion Rail */}
        <div className="cdetail-tl-rail">
          {milestones.map((item, idx) => {
            const isHovered = hoveredKey === item.key;
            const isExpanded = expandedKey === item.key;
            return (
              <div key={item.key} className="cdetail-tl-rail-row">
                <div className="cdetail-tl-rail-track" aria-hidden="true">
                  <span className={`cdetail-tl-badge is-${item.state}`}>
                    {item.state === 'done'
                      ? <Check size={12} strokeWidth={3} />
                      : item.state === 'current'
                        ? <Play size={10} fill="currentColor" />
                        : idx + 1}
                  </span>
                  {idx < milestones.length - 1 && <span className="cdetail-tl-rail-line" />}
                </div>

                <motion.button
                  type="button"
                  className={`cdetail-tl-card is-${item.state} ${isHovered ? 'is-hovered' : ''} ${isExpanded ? 'is-expanded' : ''}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: idx * 0.04 }}
                  onMouseEnter={() => setHoveredKey(item.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onFocus={() => setHoveredKey(item.key)}
                  onBlur={() => setHoveredKey(null)}
                  onClick={() => setExpandedKey(isExpanded ? null : item.key)}
                  aria-expanded={isExpanded}
                >
                  <div className="cdetail-tl-card-main">
                    <div className="cdetail-tl-card-left">
                      <span className="cdetail-tl-icon-box" aria-hidden="true">
                        {renderMilestoneIcon(item.key)}
                      </span>
                      <div className="cdetail-tl-card-copy">
                        <div className="cdetail-vtimeline-title">{item.title}</div>
                        <p className="cdetail-vtimeline-desc">{item.description}</p>
                      </div>
                    </div>

                    <div className="cdetail-tl-card-right">
                      <span className="cdetail-vtimeline-date im-tabular">
                        <Calendar size={12} />
                        {item.dateLabel}
                      </span>
                      <ChevronDown
                        size={16}
                        className={`cdetail-tl-chevron ${isExpanded ? 'is-open' : ''}`}
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div
                        className="cdetail-tl-card-detail"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18 }}
                      >
                        <span>{item.detailNote}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.button>
              </div>
            );
          })}
        </div>

        {/* Right: Detailed Schedule Gantt */}
        <aside className="cdetail-tl-gantt-card" aria-label={isEn ? 'Detailed Timeline' : 'Timeline chi tiết'}>
          <div className="cdetail-tl-gantt-head">
            <span className="cdetail-tl-gantt-icon" aria-hidden="true">
              <CalendarRange size={15} />
            </span>
            <h4 className="cdetail-tl-gantt-title">
              {isEn ? 'Detailed Timeline' : 'Timeline chi tiết'}
            </h4>
          </div>

          {ganttData ? (
            <div className="cdetail-tl-gantt-grid">
              {/* Month Header */}
              <div className="cdetail-tl-gantt-months">
                <div className="cdetail-tl-gantt-stage-hdr">{isEn ? 'Stage' : 'Giai đoạn'}</div>
                <div className="cdetail-tl-gantt-month-cells">
                  {ganttData.monthGroups.map((mg, idx) => (
                    <div
                      key={`${mg.label}-${idx}`}
                      className="cdetail-tl-gantt-month"
                      style={{ flex: mg.span }}
                    >
                      {mg.label}
                    </div>
                  ))}
                </div>
              </div>

              {/* Day Range Subheader */}
              <div className="cdetail-tl-gantt-days">
                <div className="cdetail-tl-gantt-stage-spacer" />
                <div className="cdetail-tl-gantt-day-cells">
                  {ganttData.columns.map((col) => (
                    <div key={col.key} className="cdetail-tl-gantt-day im-tabular">
                      {col.dayRangeLabel}
                    </div>
                  ))}
                </div>
              </div>

              {/* Milestone Bars */}
              <div className="cdetail-tl-gantt-rows">
                {milestones.map((m) => {
                  const geom = ganttData.getBarGeometry(m);
                  const isHovered = hoveredKey === m.key;
                  return (
                    <div
                      key={m.key}
                      className={`cdetail-tl-gantt-row ${isHovered ? 'is-hovered' : ''}`}
                      onMouseEnter={() => setHoveredKey(m.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      onClick={() => setExpandedKey(expandedKey === m.key ? null : m.key)}
                    >
                      <div className="cdetail-tl-gantt-row-label">{m.shortLabel}</div>
                      <div className="cdetail-tl-gantt-track">
                        <div className="cdetail-tl-gantt-vlines" aria-hidden="true">
                          {ganttData.columns.map((col) => (
                            <span key={col.key} className="cdetail-tl-gantt-vline" />
                          ))}
                        </div>
                        {geom && (
                          <motion.div
                            className={`cdetail-tl-gantt-bar is-${m.state}`}
                            style={{ left: `${geom.leftPct}%`, width: `${geom.widthPct}%` }}
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                            title={`${m.shortLabel}: ${m.dateLabel}`}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="cdetail-tl-gantt-empty">
              {isEn
                ? 'Schedule bars will appear once campaign start and end dates are configured.'
                : 'Biểu đồ tiến độ sẽ hiển thị khi chiến dịch có đủ ngày bắt đầu và kết thúc.'}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
