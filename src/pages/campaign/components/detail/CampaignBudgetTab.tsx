import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Drawer, InputNumber, Slider, Tag, Tooltip } from 'antd';
import { AlertTriangle, BarChart3, Info, RotateCcw } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import type { CampaignCreatorRow } from './campaignDetailTypes';

interface Props {
  campaignBudgetFormatted: string;
  plannedBudget?: number | null;
  allocatedBudget: number | null;
  remainingBudget: number | null;
  confirmedCreatorCount?: number | null;
  participatingCreators: CampaignCreatorRow[];
  campaignTitle: string;
  collaborationsError?: string | null;
  isCompleted?: boolean;
}

interface BulletSegment {
  id: string;
  label: string;
  handle: string;
  amount: number;
  currency: string;
  color: string;
  isUncommitted?: boolean;
  isProposed?: boolean;
  isGroup?: boolean;
}

const SEGMENT_PALETTE = ['#6D28D9', '#7C3AED', '#8B5CF6', '#9333EA', '#A78BFA', '#B6A0E5'];

const parseNumericFee = (row: CampaignCreatorRow): number | null => {
  if (typeof row.agreedFee === 'number' && !Number.isNaN(row.agreedFee)) {
    return row.agreedFee;
  }
  if (!row.fee) return null;
  const digits = row.fee.replace(/[^\d]/g, '');
  if (!digits) return null;
  const parsed = Number(digits);
  return Number.isNaN(parsed) ? null : parsed;
};

export const CampaignBudgetTab = ({
  campaignBudgetFormatted,
  plannedBudget,
  allocatedBudget,
  participatingCreators,
  collaborationsError,
  isCompleted = false,
}: Props) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language === 'en';
  const prefersReducedMotion = useReducedMotion();

  const basePlanned = typeof plannedBudget === 'number' && !Number.isNaN(plannedBudget) ? plannedBudget : 0;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [expandedGroup, setExpandedGroup] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // What-if simulator overrides (null means follow real campaign data)
  const [simPlannedOverride, setSimPlannedOverride] = useState<number | null>(null);
  const [simProposedCost, setSimProposedCost] = useState<number>(0);

  const chartWrapRef = useRef<HTMLDivElement | null>(null);
  const [chartWidth, setChartWidth] = useState<number>(880);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const el = chartWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width;
      if (next && next > 0) setChartWidth(Math.round(next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const effectivePlanned = simPlannedOverride ?? basePlanned;
  const isSimulated =
    (simPlannedOverride !== null && simPlannedOverride !== basePlanned) || simProposedCost > 0;

  const formatMoney = (value: number | null | undefined, currency = '₫') => {
    if (value == null || Number.isNaN(value)) {
      return isEn ? 'Price not finalized' : 'Chưa có báo giá';
    }
    const suffix = currency === 'VND' ? '₫' : currency;
    return `${Math.round(value).toLocaleString('vi-VN')} ${suffix}`;
  };

  const {
    pricedBranches,
    totalCommitted,
    remaining,
    excess,
    ratio,
    hasMixedCurrencies,
  } = useMemo(() => {
    const currencies = new Set<string>();
    const priced: BulletSegment[] = [];

    participatingCreators.forEach((row, idx) => {
      const numeric = parseNumericFee(row);
      const cur = row.currency || 'VND';
      if (numeric !== null && numeric > 0) {
        currencies.add(cur);
        priced.push({
          id: row.id,
          label: row.name,
          handle: row.username !== '—' ? `@${row.username.replace(/^@/, '')}` : row.platform,
          amount: numeric,
          currency: cur,
          color: SEGMENT_PALETTE[idx % SEGMENT_PALETTE.length],
        });
      }
    });

    if (simProposedCost > 0) {
      priced.push({
        id: 'sim-proposed',
        label: isEn ? 'Simulated Proposal' : 'Đề xuất mô phỏng',
        handle: isEn ? 'Hypothetical' : 'Giả định',
        amount: simProposedCost,
        currency: 'VND',
        color: '#A855F7',
        isProposed: true,
      });
    }

    const derivedSum = priced.reduce((acc, item) => acc + item.amount, 0);
    const committedSum =
      !isSimulated && typeof allocatedBudget === 'number' && allocatedBudget > 0 && priced.length === 0
        ? allocatedBudget
        : derivedSum;

    const rem = Math.max(0, effectivePlanned - committedSum);
    const over = effectivePlanned > 0 ? Math.max(0, committedSum - effectivePlanned) : 0;
    const pct = effectivePlanned > 0
      ? (committedSum / effectivePlanned) * 100
      : committedSum > 0
        ? 100
        : 0;

    return {
      pricedBranches: priced,
      totalCommitted: committedSum,
      remaining: rem,
      excess: over,
      ratio: pct,
      hasMixedCurrencies: currencies.size > 1,
    };
  }, [participatingCreators, simProposedCost, isSimulated, allocatedBudget, effectivePlanned, isEn]);

  const segments = useMemo(() => {
    let visible = [...pricedBranches];
    if (pricedBranches.length > 4 && !expandedGroup) {
      const sorted = [...pricedBranches].sort((a, b) => b.amount - a.amount);
      const top3 = sorted.slice(0, 3);
      const rest = sorted.slice(3);
      const restSum = rest.reduce((s, r) => s + r.amount, 0);
      visible = [
        ...top3,
        {
          id: 'grouped-others',
          label: isEn ? `Other Agreements (${rest.length})` : `Nhóm thỏa thuận khác (${rest.length})`,
          handle: rest.map((r) => r.label).join(', '),
          amount: restSum,
          currency: 'VND',
          color: '#B6A0E5',
          isGroup: true,
        },
      ];
    }

    if (remaining > 0) {
      visible.push({
        id: 'uncommitted',
        label: isEn ? 'Uncommitted Budget' : 'Ngân sách chưa cam kết',
        handle: `${effectivePlanned > 0 ? ((remaining / effectivePlanned) * 100).toFixed(1) : '0.0'}%`,
        amount: remaining,
        currency: 'VND',
        color: 'var(--im-surface-2)',
        isUncommitted: true,
      });
    }
    return visible;
  }, [pricedBranches, expandedGroup, remaining, effectivePlanned, isEn]);

  const activeHoverSegment = useMemo(
    () => segments.find((s) => s.id === hoveredId) ?? null,
    [segments, hoveredId],
  );

  const activeHighlightId = hoveredId || selectedId;
  const hasHighlight = Boolean(activeHighlightId);

  const resetSimulation = () => {
    setSimPlannedOverride(null);
    setSimProposedCost(0);
  };

  // SVG Bullet & Threshold Bar geometry
  const svgWidth = Math.max(320, chartWidth);
  const svgHeight = 112;
  const padL = 12;
  const padR = 16;
  const trackW = Math.max(120, svgWidth - padL - padR);
  const barY = 34;
  const barH = 30;
  const scaleMax = Math.max(effectivePlanned, totalCommitted, 1);
  const plannedX = effectivePlanned > 0 ? padL + (effectivePlanned / scaleMax) * trackW : padL;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const pillW = Math.min(204, Math.max(140, trackW * 0.45));
  const pillX = Math.min(svgWidth - pillW - 4, Math.max(padL, plannedX - pillW / 2));

  const handleToggleSelect = (id: string) => {
    setSelectedId((prev) => (prev === id ? null : id));
  };

  const renderSvgSegments = () => {
    let curX = padL;
    return segments.map((seg) => {
      const segW = Math.max(6, (seg.amount / scaleMax) * trackW);
      const segEnd = curX + segW;
      const inBudgetW = effectivePlanned > 0
        ? Math.max(0, Math.min(segEnd, plannedX) - curX)
        : segW;
      const excessW = effectivePlanned > 0
        ? Math.max(0, segEnd - Math.max(curX, plannedX))
        : 0;
      const startX = curX;
      curX += segW;

      const isSelected = selectedId === seg.id;
      const isHovered = hoveredId === seg.id;
      const pct = effectivePlanned > 0 ? ((seg.amount / effectivePlanned) * 100).toFixed(1) : '—';
      const dimmed = hasHighlight && !isSelected && !isHovered;

      return (
        <g
          key={seg.id}
          className={`cdetail-bi-branch ${isSelected ? 'is-selected' : ''} ${isHovered ? 'is-hovered' : ''}`}
          style={{ opacity: dimmed ? 0.34 : 1 }}
          tabIndex={0}
          role="button"
          aria-pressed={isSelected}
          aria-label={`${seg.label}: ${formatMoney(seg.amount, seg.currency)} (${pct}%)`}
          onMouseEnter={(e) => {
            setHoveredId(seg.id);
            const rect = chartWrapRef.current?.getBoundingClientRect();
            if (rect) {
              setTooltipPos({
                x: Math.min(rect.width - 230, Math.max(12, e.clientX - rect.left - 100)),
                y: Math.max(6, e.clientY - rect.top - 96),
              });
            }
          }}
          onMouseLeave={() => {
            setHoveredId(null);
            setTooltipPos(null);
          }}
          onClick={() => handleToggleSelect(seg.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleToggleSelect(seg.id);
            }
          }}
        >
          {inBudgetW > 0 && (
            <motion.rect
              x={startX}
              y={barY}
              height={barH}
              rx={5}
              fill={seg.isUncommitted ? 'var(--im-surface-2)' : seg.color}
              fillOpacity={seg.isUncommitted ? 0.65 : isSelected || isHovered ? 1 : 0.9}
              stroke={seg.isProposed ? '#FFFFFF' : 'var(--im-surface)'}
              strokeWidth={1.5}
              strokeDasharray={seg.isProposed ? '4 3' : undefined}
              initial={prefersReducedMotion ? false : { width: 0 }}
              animate={{ width: inBudgetW }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
            />
          )}
          {excessW > 0 && (
            <motion.rect
              x={Math.max(startX, plannedX)}
              y={barY}
              height={barH}
              rx={5}
              fill="url(#cdetail-overbudget-hatch)"
              stroke="#DC2626"
              strokeWidth={1.5}
              initial={prefersReducedMotion ? false : { width: 0 }}
              animate={{ width: excessW }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
            />
          )}
          {inBudgetW > 96 && !seg.isUncommitted && (
            <text
              x={startX + inBudgetW / 2}
              y={barY + barH / 2 + 4}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="11.5"
              fontWeight="700"
              style={{ pointerEvents: 'none' }}
            >
              {`${seg.label.split(' ').slice(0, 2).join(' ')} · ${pct}%`}
            </text>
          )}
        </g>
      );
    });
  };

  return (
    <div className="cdetail-card-modern cdetail-bi-surface">
      {/* A. Compact Section Header */}
      <div className="cdetail-card-header-modern cdetail-bi-header">
        <div>
          <h3 className="cdetail-card-title-modern" style={{ fontSize: 18 }}>
            {isEn ? 'Budget & Agreements' : 'Ngân sách & thỏa thuận'}
          </h3>
          <p className="cdetail-card-sub-modern" style={{ marginTop: 4 }}>
            {isEn
              ? 'Track planned budget allocation and committed collaboration fees.'
              : 'Theo dõi phân bổ ngân sách và chi phí hợp tác đã cam kết.'}
          </p>
        </div>

        <Button
          className="cdetail-bi-sim-btn"
          icon={<BarChart3 size={15} />}
          onClick={() => setDrawerOpen(true)}
        >
          {isEn ? 'Budget Simulator' : 'Mô phỏng ngân sách'}
        </Button>
      </div>

      {/* Hypothetical Simulation Banner */}
      {isSimulated && (
        <div className="cdetail-bi-banner is-hypo">
          <span>
            {isEn
              ? `Viewing hypothetical simulation: Planned ${formatMoney(effectivePlanned)} · Proposed addition ${formatMoney(simProposedCost)}. Live agreements remain unchanged.`
              : `Đang xem kịch bản mô phỏng (Giả định): Ngân sách ${formatMoney(effectivePlanned)} · Đề xuất thêm ${formatMoney(simProposedCost)}. Hợp đồng thật không bị thay đổi.`}
          </span>
          <Button type="link" size="small" onClick={resetSimulation}>
            {isEn ? 'Reset to actuals' : 'Khôi phục số liệu thật'}
          </Button>
        </div>
      )}

      {/* Over-budget Indicator (never forced into negative remaining flow) */}
      {excess > 0 && (
        <div className="cdetail-bi-banner is-overbudget" role="alert">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={16} />
            {isEn
              ? `Over-budget warning: Total commitments exceed planned budget by ${formatMoney(excess)}. Excess is isolated past the 100% threshold.`
              : `Cảnh báo vượt ngân sách: Tổng cam kết vượt ${formatMoney(excess)} so với ngân sách kế hoạch. Phần vượt được hiển thị tách biệt qua vạch 100%.`}
          </span>
        </div>
      )}

      {hasMixedCurrencies && (
        <div className="cdetail-bi-banner is-hypo">
          <span>
            {isEn
              ? 'Multiple currencies detected across agreements. Ratios are calculated against nominal planned budget.'
              : 'Phát hiện nhiều đơn vị tiền tệ giữa các thỏa thuận. Tỷ lệ được tham chiếu theo giá trị ngân sách kế hoạch.'}
          </span>
        </div>
      )}

      {/* B. Interactive Financial Bullet & Threshold Bar */}
      <div className="cdetail-bi-flow-panel">
        <div className="cdetail-bi-meta-strip">
          <div className="cdetail-bi-headline">
            <span className="cdetail-bi-eyebrow">{isEn ? 'Planned Budget' : 'Ngân sách kế hoạch'}</span>
            <span className="cdetail-bi-planned-val im-tabular">
              {simPlannedOverride !== null ? formatMoney(effectivePlanned) : campaignBudgetFormatted}
            </span>
          </div>
          <div className="cdetail-bi-ratio-chip im-tabular">
            <span className="cdetail-bi-ratio-dot" />
            <span>
              {isEn ? 'Commitment ratio' : 'Tỷ lệ cam kết'}: {ratio.toFixed(1)}% ({formatMoney(totalCommitted)})
            </span>
          </div>
        </div>

        {pricedBranches.length === 0 ? (
          <div className="cdetail-bi-empty">
            <strong>{isEn ? 'No priced agreements recorded yet' : 'Chưa có thỏa thuận có mức phí xác định'}</strong>
            <p>
              {isEn
                ? 'Agreements without finalized quotes are not coerced to 0 VND to preserve financial accuracy.'
                : 'Các thỏa thuận chưa có báo giá chính thức không bị quy đổi thành 0 ₫ để đảm bảo độ chính xác tài chính.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop / Tablet SVG Bullet & Threshold Bar */}
            <div className="cdetail-bi-svg-wrap" ref={chartWrapRef}>
              <svg
                className="cdetail-bi-svg"
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                role="img"
                aria-label={isEn ? 'Budget allocation bullet chart' : 'Biểu đồ thanh phân bổ ngân sách'}
              >
                <defs>
                  <pattern
                    id="cdetail-overbudget-hatch"
                    width="8"
                    height="8"
                    patternTransform="rotate(45 0 0)"
                    patternUnits="userSpaceOnUse"
                  >
                    <rect width="8" height="8" fill="#DC2626" fillOpacity="0.22" />
                    <line x1="0" y1="0" x2="0" y2="8" stroke="#DC2626" strokeWidth="2.5" strokeOpacity="0.65" />
                  </pattern>
                </defs>

                {effectivePlanned > 0 && (
                  <>
                    <rect
                      x={padL}
                      y={barY}
                      width={Math.max(4, plannedX - padL)}
                      height={barH}
                      rx={10}
                      fill="var(--im-surface-2)"
                      stroke="var(--im-border-strong)"
                      strokeWidth={1}
                    />
                    {ticks.map((tk) => {
                      const tx = padL + (plannedX - padL) * tk;
                      return (
                        <g key={tk}>
                          <line
                            x1={tx}
                            y1={barY + barH + 4}
                            x2={tx}
                            y2={barY + barH + 11}
                            stroke="var(--im-border-strong)"
                            strokeWidth={1.2}
                          />
                          <text
                            x={tx}
                            y={barY + barH + 22}
                            textAnchor={tk === 0 ? 'start' : tk === 1 ? 'end' : 'middle'}
                            fill="var(--im-text-muted)"
                            fontSize="11"
                            fontWeight="600"
                          >
                            {`${Math.round(tk * 100)}%`}
                          </text>
                        </g>
                      );
                    })}
                  </>
                )}

                {renderSvgSegments()}

                {effectivePlanned > 0 && (
                  <g>
                    <line
                      x1={plannedX}
                      y1={barY - 10}
                      x2={plannedX}
                      y2={barY + barH + 6}
                      stroke={excess > 0 ? '#DC2626' : 'var(--im-accent-action)'}
                      strokeWidth={2.2}
                      strokeDasharray="4 3"
                    />
                    <rect
                      x={pillX}
                      y={2}
                      width={pillW}
                      height={22}
                      rx={999}
                      fill={excess > 0 ? 'var(--im-danger-bg, #FEF2F2)' : 'var(--im-accent-soft)'}
                      stroke={excess > 0 ? 'var(--im-danger-border, #FECACA)' : 'var(--im-border-strong)'}
                    />
                    <text
                      x={pillX + pillW / 2}
                      y={16.5}
                      textAnchor="middle"
                      fill={excess > 0 ? 'var(--im-danger, #B91C1C)' : 'var(--im-accent-text)'}
                      fontSize="10.5"
                      fontWeight="700"
                    >
                      {`${isEn ? 'Planned' : 'Ngân sách kế hoạch'}: ${formatMoney(effectivePlanned)}`}
                    </text>
                  </g>
                )}
              </svg>

              {activeHoverSegment && tooltipPos && (
                <div
                  className="cdetail-bi-tooltip"
                  style={{ left: tooltipPos.x, top: tooltipPos.y }}
                  role="status"
                >
                  <div className="cdetail-bi-tooltip-title">{activeHoverSegment.label}</div>
                  <div className="cdetail-bi-tooltip-row">
                    <span>{isEn ? 'Amount' : 'Số tiền'}</span>
                    <strong className="im-tabular">{formatMoney(activeHoverSegment.amount, activeHoverSegment.currency)}</strong>
                  </div>
                  <div className="cdetail-bi-tooltip-row">
                    <span>{isEn ? 'Planned Share' : 'Tỷ trọng kế hoạch'}</span>
                    <strong className="im-tabular">
                      {effectivePlanned > 0
                        ? `${((activeHoverSegment.amount / effectivePlanned) * 100).toFixed(1)}%`
                        : '—'}
                    </strong>
                  </div>
                  <div className="cdetail-bi-tooltip-row">
                    <span>{isEn ? 'Detail' : 'Chi tiết'}</span>
                    <strong>{activeHoverSegment.handle}</strong>
                  </div>
                </div>
              )}
            </div>

            {/* Mobile 390px Compact Accessible Allocation Bar */}
            <div className="cdetail-bi-mobile-bar-wrap">
              <div className="cdetail-bi-mobile-bar" role="img" aria-label={isEn ? 'Budget allocation bar' : 'Thanh phân bổ ngân sách'}>
                {segments.map((seg) => {
                  const w = Math.max(4, (seg.amount / scaleMax) * 100);
                  return (
                    <div
                      key={seg.id}
                      style={{
                        width: `${w}%`,
                        background: seg.isUncommitted ? 'var(--im-border-strong)' : seg.color,
                        height: '100%',
                      }}
                      onClick={() => handleToggleSelect(seg.id)}
                    />
                  );
                })}
              </div>
            </div>

            {/* Interactive Legend Pills (Desktop + Mobile) */}
            <div className="cdetail-bi-legend">
              {segments.map((seg) => {
                const pct = effectivePlanned > 0 ? ((seg.amount / effectivePlanned) * 100).toFixed(1) : '—';
                const isSelected = selectedId === seg.id;
                return (
                  <button
                    key={seg.id}
                    type="button"
                    className={`cdetail-bi-legend-pill ${isSelected ? 'is-selected' : ''}`}
                    onMouseEnter={() => setHoveredId(seg.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => handleToggleSelect(seg.id)}
                  >
                    <span
                      className="cdetail-bi-legend-dot"
                      style={{ background: seg.isUncommitted ? 'var(--im-border-strong)' : seg.color }}
                    />
                    <span>{seg.label}</span>
                    <strong className="im-tabular">
                      {formatMoney(seg.amount, seg.currency)} ({pct}%)
                    </strong>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* C. Compact Agreement Ledger (Single table below visualization, no redundant summary sidebar) */}
      <div className="cdetail-bi-ledger">
        <div className="cdetail-bi-ledger-head">
          <div className="cdetail-bi-ledger-title-wrap">
            <h4>{isEn ? 'Agreement Ledger' : 'Sổ thỏa thuận hợp tác'}</h4>
            <Tooltip
              title={
                isEn
                  ? 'Committed amounts reflect agreed collaboration fees and do not represent verified payment receipts.'
                  : 'Số tiền cam kết phản ánh chi phí thỏa thuận trong hợp tác, không đồng nghĩa chứng từ đã thanh toán thực tế.'
              }
            >
              <button
                type="button"
                className="cdetail-bi-info-btn"
                aria-label={isEn ? 'Committed amount clarification' : 'Lưu ý về số tiền cam kết'}
              >
                <Info size={13} />
              </button>
            </Tooltip>
          </div>
          <span className="cdetail-bi-ledger-count im-tabular">
            {isEn ? `${participatingCreators.length} agreements` : `${participatingCreators.length} thỏa thuận`}
          </span>
        </div>

        {collaborationsError ? (
          <Alert
            type="error"
            showIcon
            title={isEn ? 'Unable to load collaborations.' : 'Không tải được danh sách hợp tác.'}
            description={collaborationsError}
          />
        ) : (
          <div className="cdetail-bi-table-wrap">
            <table className="cdetail-bi-table">
              <thead>
                <tr>
                  <th>{isEn ? 'Creator' : 'Nhà sáng tạo'}</th>
                  <th>{isEn ? 'Committed Amount' : 'Chi phí cam kết'}</th>
                  <th>{isEn ? 'Collaboration Status' : 'Trạng thái hợp tác'}</th>
                </tr>
              </thead>
              <tbody>
                {participatingCreators.length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ textAlign: 'center', color: 'var(--im-text-muted)', padding: 20 }}>
                      {isEn ? 'No confirmed agreements yet' : 'Chưa có thỏa thuận nào được chốt'}
                    </td>
                  </tr>
                ) : (
                  participatingCreators.map((row, idx) => {
                    const numeric = parseNumericFee(row);
                    const isSelected = selectedId === row.id || hoveredId === row.id;
                    const share = numeric !== null && effectivePlanned > 0
                      ? `(${((numeric / effectivePlanned) * 100).toFixed(1)}%)`
                      : null;
                    const dotColor = SEGMENT_PALETTE[idx % SEGMENT_PALETTE.length];

                    return (
                      <tr
                        key={row.id}
                        tabIndex={0}
                        className={`cdetail-bi-row ${isSelected ? 'is-selected' : ''}`}
                        onMouseEnter={() => setHoveredId(row.id)}
                        onMouseLeave={() => setHoveredId(null)}
                        onClick={() => handleToggleSelect(row.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleToggleSelect(row.id);
                          }
                        }}
                      >
                        <td>
                          <div className="cdetail-bi-creator-cell">
                            <span className="cdetail-bi-legend-dot" style={{ background: dotColor }} />
                            <div>
                              <div className="cdetail-bi-creator-name">{row.name}</div>
                              <div className="cdetail-bi-creator-sub">
                                {row.username !== '—' ? `@${row.username.replace(/^@/, '')}` : row.platform}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="im-tabular">
                          <strong>
                            {numeric !== null
                              ? formatMoney(numeric, row.currency || 'VND')
                              : (isEn ? 'Price not finalized' : 'Chưa có báo giá')}
                          </strong>
                          {share && <span className="cdetail-bi-share">{share}</span>}
                        </td>
                        <td>
                          <Tag color={row.stageColor || 'purple'} style={{ margin: 0, borderRadius: 999 }}>
                            {row.stageText}
                          </Tag>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            {pricedBranches.length > 4 && (
              <div className="cdetail-bi-disclosure">
                <span>
                  {expandedGroup
                    ? (isEn ? 'Showing all agreements on chart.' : 'Đang hiển thị toàn bộ thỏa thuận trên biểu đồ.')
                    : (isEn ? 'Grouping smaller agreements on chart to reduce clutter.' : 'Đang gom nhóm các thỏa thuận nhỏ trên biểu đồ cho gọn.')}
                </span>
                <Button type="link" size="small" onClick={() => setExpandedGroup((v) => !v)}>
                  {expandedGroup ? (isEn ? 'Collapse' : 'Thu gọn') : (isEn ? 'Show all' : 'Xem tất cả')}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* D. On-demand What-if Budget Simulator Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={420}
        title={isEn ? 'What-if Budget Simulator' : 'Mô phỏng ngân sách (What-if)'}
        footer={
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Button icon={<RotateCcw size={14} />} onClick={resetSimulation}>
              {isEn ? 'Reset to actuals' : 'Đặt lại số liệu thật'}
            </Button>
            <Button type="primary" onClick={() => setDrawerOpen(false)}>
              {isEn ? 'Done & inspect chart' : 'Đóng & xem biểu đồ'}
            </Button>
          </div>
        }
      >
        <div className="cdetail-bi-drawer-body">
          <Alert
            type="info"
            showIcon
            title={
              isCompleted
                ? (isEn ? 'Completed Campaign — Isolated Analysis' : 'Chiến dịch đã Hoàn thành — Phân tích giả định')
                : (isEn ? 'Hypothetical Scenario Only' : 'Mô phỏng giả định độc lập')
            }
            description={
              isEn
                ? 'Existing committed agreements are read-only. Adjustments here do not mutate contracts or campaign records.'
                : 'Các thỏa thuận đã cam kết ở chế độ chỉ đọc. Mọi điều chỉnh tại đây không thay đổi hợp đồng hay dữ liệu chiến dịch.'
            }
          />

          <div className="cdetail-bi-sim-box">
            <div className="cdetail-bi-sim-row">
              <span>{isEn ? 'Hypothetical Planned Budget (VND)' : 'Ngân sách kế hoạch giả định (VND)'}</span>
              <strong className="im-tabular">{formatMoney(effectivePlanned)}</strong>
            </div>
            <InputNumber
              style={{ width: '100%' }}
              min={0}
              step={500000}
              value={effectivePlanned}
              onChange={(val) => setSimPlannedOverride(typeof val === 'number' ? Math.max(0, val) : 0)}
            />
            <Slider
              min={0}
              max={Math.max(40000000, basePlanned * 2)}
              step={500000}
              value={effectivePlanned}
              onChange={(val) => setSimPlannedOverride(val)}
            />
          </div>

          <div className="cdetail-bi-sim-box">
            <div className="cdetail-bi-sim-row">
              <span>{isEn ? 'Proposed Additional Creator Cost' : 'Chi phí đề xuất thêm (Nhà sáng tạo mới)'}</span>
              <strong className="im-tabular">{formatMoney(simProposedCost)}</strong>
            </div>
            <InputNumber
              style={{ width: '100%' }}
              min={0}
              step={500000}
              value={simProposedCost}
              onChange={(val) => setSimProposedCost(typeof val === 'number' ? Math.max(0, val) : 0)}
            />
            <div className="cdetail-bi-presets">
              {[
                { label: '+0 ₫', val: 0 },
                { label: '+3.5M (Rate Card Nano)', val: 3500000 },
                { label: '+6.0M (Rate Card Micro)', val: 6000000 },
              ].map((preset) => (
                <button
                  key={preset.val}
                  type="button"
                  className={`cdetail-bi-preset-chip ${simProposedCost === preset.val ? 'is-active' : ''}`}
                  onClick={() => setSimProposedCost(preset.val)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="cdetail-bi-sim-box">
            <div className="cdetail-bi-sim-row">
              <span>{isEn ? 'Existing Committed Agreements (Read-only)' : 'Cam kết hợp đồng hiện hữu (Chỉ đọc)'}</span>
            </div>
            {participatingCreators.length === 0 ? (
              <span style={{ fontSize: 12.5, color: 'var(--im-text-muted)' }}>
                {isEn ? 'No existing agreements' : 'Chưa có hợp đồng hiện hữu'}
              </span>
            ) : (
              participatingCreators.map((row) => {
                const numeric = parseNumericFee(row);
                return (
                  <div key={row.id} className="cdetail-bi-readonly-row">
                    <span>{row.name}</span>
                    <strong className="im-tabular">{formatMoney(numeric, row.currency || 'VND')}</strong>
                  </div>
                );
              })
            )}
          </div>

          <div className="cdetail-bi-sim-box">
            <div className="cdetail-bi-sim-row">
              <span>{isEn ? 'Simulated Uncommitted Budget' : 'Ngân sách chưa phân bổ sau mô phỏng'}</span>
              <strong className="im-tabular">{formatMoney(remaining)}</strong>
            </div>
            {excess > 0 && (
              <span style={{ fontSize: 12, color: 'var(--im-danger, #DC2626)', fontWeight: 600 }}>
                {isEn
                  ? `Exceeds planned budget by ${formatMoney(excess)}`
                  : `Vượt ngân sách kế hoạch ${formatMoney(excess)}`}
              </span>
            )}
          </div>
        </div>
      </Drawer>
    </div>
  );
};
