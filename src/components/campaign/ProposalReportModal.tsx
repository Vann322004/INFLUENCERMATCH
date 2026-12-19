import { useMemo, useRef, useState } from 'react';
import { Button, Modal } from 'antd';
import { DownloadOutlined, FilePdfOutlined, PrinterOutlined } from '@ant-design/icons';
import type { CampaignResponse } from '../../types/api/campaign.types';
import type { BudgetOptimizationResult, OptimizerCandidate, OptimizationStrategy } from '../../utils/budgetOptimizer';

const formatVnd = (value: number) => `${Math.round(value).toLocaleString('vi-VN')} ₫`;

const strategyLabelMap: Record<OptimizationStrategy, string> = {
  MATCH: 'Ưu tiên phù hợp nhất',
  CONFIDENCE: 'Ưu tiên độ tin cậy cao',
  VALUE: 'Ưu tiên tiết kiệm ngân sách',
};

const confidenceText = (cand: OptimizerCandidate) => {
  const tier = cand.item.scoreBreakdown?.confidenceTier ?? cand.item.reasoning?.confidenceTier;
  const raw = cand.item.scoreBreakdown?.confidenceScore ?? cand.item.reasoning?.confidenceScore;
  const tierVi = tier === 'HIGH' ? 'Cao' : tier === 'MEDIUM' ? 'Trung bình' : tier === 'LOW' ? 'Thấp' : 'Chưa rõ';
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const pct = Math.round(raw > 1 ? raw : raw * 100);
    return `${tierVi} (${pct}%)`;
  }
  return tierVi;
};

const pricingSourceText = (cand: OptimizerCandidate) => {
  if (cand.priceSource === 'RATE_CARD') {
    return cand.packageName ? `Bảng giá niêm yết (${cand.packageName})` : 'Bảng giá niêm yết (Rate Card)';
  }
  if (cand.priceSource === 'HISTORICAL_MEDIAN') {
    return 'Phí dự toán (Trung vị lịch sử)';
  }
  if (cand.priceSource === 'MARKET_BENCHMARK') {
    return cand.benchmarkLevel === 'GENERAL'
      ? 'Tham chiếu thị trường chung (Độ tin cậy giá: Thấp)'
      : 'Phí dự toán (Benchmark nền tảng · Độ tin cậy giá: Trung bình)';
  }
  if (cand.priceSource === 'CUSTOM_ESTIMATE') {
    return 'Phí tạm tính do Brand nhập';
  }
  return 'Yêu cầu báo giá (QUOTE_REQUIRED)';
};

interface ProposalReportModalProps {
  open: boolean;
  onClose: () => void;
  campaign: CampaignResponse;
  budgetVnd: number;
  optimization: BudgetOptimizationResult;
  allCandidates: OptimizerCandidate[];
  pinnedIds: Set<string>;
}

const thStyle: React.CSSProperties = {
  padding: '8px 9px',
  textAlign: 'left',
  fontSize: 11,
  fontWeight: 700,
  color: '#475569',
  background: '#F8FAFC',
  borderBottom: '1px solid #CBD5E1',
  textTransform: 'uppercase',
  letterSpacing: '0.03em',
  verticalAlign: 'bottom',
};

const tdStyle: React.CSSProperties = {
  padding: '8px 9px',
  fontSize: 11.5,
  color: '#1E293B',
  borderBottom: '1px solid #E2E8F0',
  verticalAlign: 'top',
  overflowWrap: 'anywhere',
  wordBreak: 'break-word',
};

export default function ProposalReportModal({
  open,
  onClose,
  campaign,
  budgetVnd,
  optimization,
  allCandidates,
  pinnedIds,
}: ProposalReportModalProps) {
  const fullReportRef = useRef<HTMLDivElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [showFullInPreview, setShowFullInPreview] = useState(false);

  const reportData = useMemo(() => {
    const selectedIds = new Set(optimization.selected.map(c => c.item.creatorId));
    const backupCandidates = allCandidates
      .filter(c => !selectedIds.has(c.item.creatorId) && c.selectableForOutreach)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    const avgMatch = optimization.selected.length > 0
      ? optimization.totalScore / optimization.selected.length
      : 0;

    let confirmedVnd = 0;
    let confirmedCount = 0;
    let estimatedVnd = 0;
    let estimatedCount = 0;
    let missingPriceSelectedCount = 0;

    for (const cand of optimization.selected) {
      if (cand.costVnd != null && cand.costVnd > 0) {
        if (cand.priceSource === 'RATE_CARD') {
          confirmedVnd += cand.costVnd;
          confirmedCount += 1;
        } else {
          estimatedVnd += cand.costVnd;
          estimatedCount += 1;
        }
      } else {
        missingPriceSelectedCount += 1;
      }
    }

    const pricedSelected = optimization.selected
      .filter(c => c.costVnd != null && c.costVnd > 0)
      .sort((a, b) => (b.costVnd ?? 0) - (a.costVnd ?? 0));
    const referenceSelected = pricedSelected[0] ?? null;

    const budgetConsumedPct = budgetVnd > 0
      ? Math.round((optimization.allocatedVnd / budgetVnd) * 100)
      : 0;
    const hasIncompletePricing = missingPriceSelectedCount > 0;
    const isOverBudget = budgetVnd > 0 && optimization.remainingVnd < 0;
    const isFullBudgetConsumed = !hasIncompletePricing && budgetVnd > 0 && optimization.remainingVnd === 0 && optimization.allocatedVnd > 0;

    const warningsList = optimization.selected.flatMap(cand => {
      const items: string[] = [];
      const name = cand.item.displayName || cand.item.userName;
      if (
        cand.priceSource === 'HISTORICAL_MEDIAN' ||
        cand.priceSource === 'MARKET_BENCHMARK' ||
        cand.priceSource === 'CUSTOM_ESTIMATE'
      ) {
        items.push(
          `${name}: đang dùng phí dự toán (${formatVnd(cand.costVnd ?? 0)} — ${pricingSourceText(cand)}), chưa phải phí hợp đồng đã xác nhận.`
        );
      } else if (cand.costVnd == null || cand.costVnd <= 0) {
        items.push(`${name}: yêu cầu báo giá chính thức (QUOTE_REQUIRED).`);
      }
      if (cand.item.isProvisional) {
        items.push(`${name}: thuộc nhóm tham khảo (dữ liệu lịch sử hợp tác còn hạn chế).`);
      }
      for (const w of cand.item.reasoning?.evidenceWarnings ?? []) {
        if (w) items.push(`${name}: ${w}`);
      }
      return items;
    });

    const costMixParts: string[] = [];
    if (confirmedCount > 0) costMixParts.push(`${confirmedCount} bảng giá`);
    if (estimatedCount > 0) costMixParts.push(`${estimatedCount} tạm tính`);
    if (missingPriceSelectedCount > 0) costMixParts.push(`${missingPriceSelectedCount} chưa có giá`);
    const costMixLabel = costMixParts.join(', ');

    const headerSourceSummary =
      confirmedCount > 0 && estimatedCount === 0 && missingPriceSelectedCount === 0
        ? 'Nguồn giá: Bảng giá niêm yết (Rate Card)'
        : estimatedCount > 0 && confirmedCount === 0 && missingPriceSelectedCount === 0
          ? 'Nguồn giá: Phí dự toán (Chưa xác nhận hợp đồng)'
          : missingPriceSelectedCount > 0 && confirmedCount === 0 && estimatedCount === 0
            ? 'Nguồn giá: Yêu cầu báo giá (QUOTE_REQUIRED)'
            : 'Nguồn giá: Kết hợp bảng giá niêm yết & phí dự toán';

    return {
      backupCandidates,
      avgMatch,
      confirmedVnd,
      confirmedCount,
      estimatedVnd,
      estimatedCount,
      missingPriceSelectedCount,
      costMixLabel,
      headerSourceSummary,
      referenceSelected,
      budgetConsumedPct,
      isOverBudget,
      isFullBudgetConsumed,
      hasIncompletePricing,
      warningsList,
    };
  }, [optimization, allCandidates, budgetVnd]);

  const reportDate = new Date().toLocaleDateString('vi-VN');

  const handleDownloadPdf = async () => {
    const container = fullReportRef.current;
    if (!container) return;
    setExporting(true);
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);
      const canvas = await html2canvas(container, {
        scale: 2,
        backgroundColor: '#FFFFFF',
        useCORS: true,
      });

      const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const marginX = 28;
      const marginTop = 28;
      const footerHeight = 28;
      const usableWidth = pageWidth - marginX * 2;
      const usableHeight = pageHeight - marginTop - footerHeight - 10;

      const domHeight = container.scrollHeight || 1;
      const scaleY = canvas.height / domHeight;
      const pxPerPt = canvas.width / usableWidth;
      const maxSliceHeightPx = Math.floor(usableHeight * pxPerPt);

      const containerTop = container.getBoundingClientRect().top;
      const blocks = Array.from(container.querySelectorAll<HTMLElement>('[data-pdf-block="true"]'))
        .map(el => {
          const rect = el.getBoundingClientRect();
          const topPx = Math.max(0, Math.round((rect.top - containerTop) * scaleY));
          const bottomPx = Math.min(canvas.height, Math.round((rect.bottom - containerTop) * scaleY));
          const noBreakAfter = el.getAttribute('data-pdf-keep-with-next') === 'true';
          return { topPx, bottomPx, noBreakAfter };
        })
        .sort((a, b) => a.topPx - b.topPx);

      const tables = Array.from(container.querySelectorAll<HTMLElement>('[data-pdf-table="true"]'))
        .map(tableEl => {
          const tableRect = tableEl.getBoundingClientRect();
          const theadEl = tableEl.querySelector<HTMLElement>('[data-pdf-thead="true"]');
          const theadRect = theadEl?.getBoundingClientRect();
          const topPx = Math.max(0, Math.round((tableRect.top - containerTop) * scaleY));
          const bottomPx = Math.min(canvas.height, Math.round((tableRect.bottom - containerTop) * scaleY));
          const theadTopPx = theadRect ? Math.max(0, Math.round((theadRect.top - containerTop) * scaleY)) : topPx;
          const theadBottomPx = theadRect ? Math.min(canvas.height, Math.round((theadRect.bottom - containerTop) * scaleY)) : topPx;
          const theadHeightPx = Math.max(0, theadBottomPx - theadTopPx);
          return { topPx, bottomPx, theadTopPx, theadBottomPx, theadHeightPx };
        });

      const slices: Array<{
        startY: number;
        endY: number;
        repeatThead?: { theadTopPx: number; theadHeightPx: number };
      }> = [];
      let cursorY = 0;

      while (cursorY < canvas.height - 2) {
        const activeTable = tables.find(
          t => t.theadHeightPx > 0 && cursorY >= t.theadBottomPx && cursorY < t.bottomPx - 4
        );
        const reservedTheadPx = activeTable ? activeTable.theadHeightPx : 0;
        const availableContentPx = Math.max(80, maxSliceHeightPx - reservedTheadPx);
        const targetEndY = cursorY + availableContentPx;

        if (targetEndY >= canvas.height) {
          slices.push({
            startY: cursorY,
            endY: canvas.height,
            repeatThead: activeTable
              ? { theadTopPx: activeTable.theadTopPx, theadHeightPx: activeTable.theadHeightPx }
              : undefined,
          });
          break;
        }

        // Find the last block bottom that fits cleanly before targetEndY and is not marked keep-with-next
        let safeCutY = cursorY;
        for (const block of blocks) {
          if (!block.noBreakAfter && block.bottomPx <= targetEndY && block.bottomPx > safeCutY) {
            safeCutY = block.bottomPx;
          }
        }

        if (safeCutY <= cursorY + 20) {
          safeCutY = targetEndY;
        }

        slices.push({
          startY: cursorY,
          endY: safeCutY,
          repeatThead: activeTable
            ? { theadTopPx: activeTable.theadTopPx, theadHeightPx: activeTable.theadHeightPx }
            : undefined,
        });
        cursorY = safeCutY;
      }

      const totalPages = Math.max(1, slices.length);

      slices.forEach((slice, idx) => {
        if (idx > 0) pdf.addPage();
        const theadPx = slice.repeatThead ? slice.repeatThead.theadHeightPx : 0;
        const sliceHeightPx = Math.max(1, slice.endY - slice.startY);
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = theadPx + sliceHeightPx;
        const ctx = pageCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
          if (slice.repeatThead && theadPx > 0) {
            ctx.drawImage(
              canvas,
              0,
              slice.repeatThead.theadTopPx,
              canvas.width,
              theadPx,
              0,
              0,
              canvas.width,
              theadPx
            );
          }
          ctx.drawImage(
            canvas,
            0,
            slice.startY,
            canvas.width,
            sliceHeightPx,
            0,
            theadPx,
            canvas.width,
            sliceHeightPx
          );
          const sliceImg = pageCanvas.toDataURL('image/jpeg', 0.92);
          const renderedHeightPt = (theadPx + sliceHeightPx) / pxPerPt;
          pdf.addImage(sliceImg, 'JPEG', marginX, marginTop, usableWidth, renderedHeightPt, undefined, 'FAST');
        }

        pdf.setDrawColor(226, 232, 240);
        pdf.line(marginX, pageHeight - footerHeight, pageWidth - marginX, pageHeight - footerHeight);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8.5);
        pdf.setTextColor(100, 116, 139);
        pdf.text('InfluencerMatch - Bao cao de xuat doi ngu', marginX, pageHeight - 13);
        pdf.text(`Trang ${idx + 1} / ${totalPages}`, pageWidth - marginX, pageHeight - 13, { align: 'right' });
      });

      pdf.save(`bao-cao-de-xuat-${campaign.id.slice(0, 8)}.pdf`);
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    const container = fullReportRef.current;
    if (!container) {
      window.print();
      return;
    }
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }

    doc.open();
    doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>Báo cáo đề xuất - ${campaign.name || 'Chiến dịch'}</title><style>body{margin:0;padding:16px;font-family:Inter,system-ui,-apple-system,sans-serif;background:#fff;color:#0F172A;} table{border-collapse:collapse;width:100%;} thead{display:table-header-group;} tr{page-break-inside:avoid;} @page{size:A4;margin:12mm;}</style></head><body>${container.innerHTML}</body></html>`);
    doc.close();
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    }, 1000);
  };

  const renderReportContent = (isPreview: boolean) => {
    const showFullSections = !isPreview || showFullInPreview;
    return (
      <div
        style={{
          background: '#FFFFFF',
          color: '#0F172A',
          fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
          lineHeight: 1.48,
        }}
      >
        {/* Header */}
        <div
          data-pdf-block="true"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 16,
            borderBottom: '2px solid #6D28D9',
            paddingBottom: 12,
            marginBottom: 14,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.06em', color: '#6D28D9', textTransform: 'uppercase' }}>
              INFLUENCERMATCH · BÁO CÁO ĐỀ XUẤT ĐỘI NGŨ NHÀ SÁNG TẠO
            </div>
            <h2 style={{ margin: '4px 0 3px', fontSize: 18, fontWeight: 700, color: '#0F172A', overflowWrap: 'anywhere' }}>
              {campaign.name || 'Chiến dịch Influencer Marketing'}
            </h2>
            <div style={{ fontSize: 12, color: '#475569' }}>
              Mục tiêu: <strong>{campaign.objective || 'Chưa cập nhật'}</strong> · Chiến lược:{' '}
              <strong>{strategyLabelMap[optimization.strategy]}</strong> · Ngày lập: {reportDate}
            </div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0, fontSize: 11.5, color: '#64748B' }}>
            <div>Số kênh đề xuất: <strong style={{ color: '#0F172A' }}>{optimization.selected.length}</strong></div>
            <div>Độ phù hợp TB: <strong style={{ color: '#6D28D9' }}>{reportData.avgMatch.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100</strong></div>
          </div>
        </div>

        {/* 1. Tóm tắt ngân sách & cơ cấu chi phí (4 cột gọn trong 1 dải) */}
        <div data-pdf-block="true" style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A', marginBottom: 8 }}>
            1. Tổng hợp ngân sách &amp; cơ cấu chi phí
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              border: '1px solid #E2E8F0',
              borderRadius: 10,
              overflow: 'hidden',
              background: '#FFFFFF',
            }}
          >
            <div style={{ padding: '10px 14px', borderRight: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                NGÂN SÁCH MỤC TIÊU
              </div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#0F172A', marginTop: 3 }}>
                {formatVnd(budgetVnd)}
              </div>
            </div>

            <div style={{ padding: '10px 14px', borderRight: '1px solid #E2E8F0', background: '#FAF5FF' }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#6D28D9', textTransform: 'uppercase' }}>
                {reportData.hasIncompletePricing
                  ? `TẠM TÍNH PHẦN ĐÃ CÓ GIÁ (THIẾU ${reportData.missingPriceSelectedCount} BÁO GIÁ)`
                  : `TỔNG DỰ KIẾN CHI ${reportData.costMixLabel ? `(${reportData.costMixLabel})` : ''}`}
              </div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#6D28D9', marginTop: 3 }}>
                {formatVnd(optimization.allocatedVnd)} ({reportData.budgetConsumedPct}%)
              </div>
            </div>

            <div style={{ padding: '10px 14px', borderRight: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                ĐÃ CHỐT HỢP ĐỒNG
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#0F172A', marginTop: 3 }}>
                0 ₫ <span style={{ fontSize: 12, fontWeight: 500, color: '#475569' }}>(Chưa ký kết)</span>
              </div>
            </div>

            <div
              style={{
                padding: '10px 14px',
                background: reportData.isOverBudget ? '#FEF2F2' : reportData.hasIncompletePricing ? '#FFFBEB' : '#F0FDF4',
              }}
            >
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: reportData.isOverBudget ? '#DC2626' : reportData.hasIncompletePricing ? '#92400E' : '#047857',
                  textTransform: 'uppercase',
                }}
              >
                {reportData.hasIncompletePricing ? 'TRẠNG THÁI NGÂN SÁCH' : 'NGÂN SÁCH CÒN LẠI'}
              </div>
              <div
                style={{
                  fontSize: reportData.hasIncompletePricing ? 13 : 16,
                  fontWeight: 700,
                  color: reportData.isOverBudget ? '#DC2626' : reportData.hasIncompletePricing ? '#92400E' : '#047857',
                  marginTop: 3,
                }}
              >
                {reportData.hasIncompletePricing
                  ? `Chưa đủ dữ liệu (${reportData.missingPriceSelectedCount} kênh cần báo giá)`
                  : formatVnd(optimization.remainingVnd)}
              </div>
            </div>
          </div>
        </div>

        {/* Cảnh báo ngân sách */}
        {(reportData.isFullBudgetConsumed || reportData.isOverBudget) && (
          <div
            data-pdf-block="true"
            style={{
              padding: '8px 12px',
              marginBottom: 14,
              background: reportData.isOverBudget ? '#FEF2F2' : '#FFFBEB',
              border: `1px solid ${reportData.isOverBudget ? '#FCA5A5' : '#FCD34D'}`,
              borderRadius: 8,
              fontSize: 12,
              color: reportData.isOverBudget ? '#991B1B' : '#92400E',
            }}
          >
            <strong>{reportData.isOverBudget ? 'Cảnh báo vượt ngân sách:' : 'Cảnh báo sử dụng 100% ngân sách:'}</strong>{' '}
            {reportData.isOverBudget
              ? `Tổng chi phí dự kiến vượt ngân sách mục tiêu ${formatVnd(Math.abs(optimization.remainingVnd))}. Cần điều chỉnh danh sách kênh hoặc bổ sung ngân sách trước khi gửi lời mời.`
              : 'Danh sách đề xuất đã dùng hết 100% ngân sách mục tiêu (còn lại 0 ₫), không còn biên dự phòng nếu phát sinh chi phí khi thương lượng.'}
          </div>
        )}

        {/* 2. Bảng đối chiếu kênh đề xuất */}
        <div style={{ marginBottom: showFullSections ? 14 : 10 }}>
          <div
            data-pdf-block="true"
            data-pdf-keep-with-next="true"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}
          >
            <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
              2. Bảng đối chiếu nhà sáng tạo đề xuất ({optimization.selected.length} kênh)
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: '#92400E' }}>
              {reportData.headerSourceSummary}
            </div>
          </div>

          <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
            <table
              data-pdf-table="true"
              style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}
            >
              <colgroup>
                <col style={{ width: '5%' }} />
                <col style={{ width: '24%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '14%' }} />
                <col style={{ width: '25%' }} />
              </colgroup>
              <thead data-pdf-block="true" data-pdf-keep-with-next="true" data-pdf-thead="true">
                <tr>
                  <th style={thStyle}>#</th>
                  <th style={thStyle}>Kênh / Nền tảng</th>
                  <th style={thStyle}>Vai trò</th>
                  <th style={thStyle}>Phù hợp</th>
                  <th style={thStyle}>Độ tin cậy</th>
                  <th style={thStyle}>Chi phí ({reportData.budgetConsumedPct}%)</th>
                  <th style={thStyle}>Cơ sở lựa chọn</th>
                </tr>
              </thead>
              <tbody>
                {optimization.selected.map((cand, index) => {
                  const sharePct = optimization.allocatedVnd > 0 && cand.costVnd
                    ? Math.round((cand.costVnd / optimization.allocatedVnd) * 100)
                    : 0;
                  const isLast = index === optimization.selected.length - 1;
                  const rowTdStyle: React.CSSProperties = isLast ? { ...tdStyle, borderBottom: 'none' } : tdStyle;
                  return (
                    <tr key={cand.item.creatorId} data-pdf-block="true">
                      <td style={{ ...rowTdStyle, color: '#64748B', fontWeight: 600 }}>{index + 1}</td>
                      <td style={rowTdStyle}>
                        <div style={{ fontWeight: 700, color: '#0F172A' }}>
                          {cand.item.displayName || cand.item.userName}
                          {pinnedIds.has(cand.item.creatorId) && (
                            <span style={{ marginLeft: 4, fontSize: 10, fontWeight: 700, color: '#6D28D9' }}>[Ưu tiên]</span>
                          )}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748B', marginTop: 1 }}>
                          @{cand.item.userName.replace(/^@+/, '')} · {cand.item.platform}
                        </div>
                      </td>
                      <td style={rowTdStyle}>{cand.item.creatorType?.trim() || '—'}</td>
                      <td style={{ ...rowTdStyle, fontWeight: 700, color: '#6D28D9' }}>
                        {cand.score.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100
                      </td>
                      <td style={rowTdStyle}>{confidenceText(cand)}</td>
                      <td style={rowTdStyle}>
                        <div style={{ fontWeight: 700, color: '#0F172A' }}>
                          {cand.costVnd ? formatVnd(cand.costVnd) : 'Yêu cầu báo giá'}
                        </div>
                        <div style={{ fontSize: 10.5, color: cand.priceSource === 'RATE_CARD' ? '#047857' : '#64748B' }}>
                          {cand.costVnd ? `${sharePct}% tổng chi · ` : ''}
                          {pricingSourceText(cand)}
                        </div>
                        {cand.minFeeVnd != null && cand.maxFeeVnd != null && (
                          <div style={{ fontSize: 10, color: '#64748B' }}>
                            Khoảng tham chiếu: {formatVnd(cand.minFeeVnd)} – {formatVnd(cand.maxFeeVnd)}
                          </div>
                        )}
                        {cand.feeBasis && (
                          <div style={{ fontSize: 10, color: '#64748B', marginTop: 2 }}>
                            {cand.feeBasis}
                          </div>
                        )}
                      </td>
                      <td style={{ ...rowTdStyle, color: '#334155' }}>
                        {cand.item.reasoning?.summary?.trim() || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Dòng chuyển xem nhanh trên Modal Preview */}
        {isPreview && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              paddingTop: 8,
              borderTop: '1px solid #F1F5F9',
              fontSize: 12,
              color: '#475569',
            }}
          >
            <span>
              {reportData.backupCandidates.length > 0
                ? <>Kèm <strong>{reportData.backupCandidates.length} kênh dự phòng</strong> &amp; lưu ý báo giá trong file PDF.</>
                : 'Kèm lưu ý dữ liệu & phạm vi sử dụng trong file PDF.'}
            </span>
            <button
              type="button"
              onClick={() => setShowFullInPreview(prev => !prev)}
              style={{
                border: 'none',
                background: 'transparent',
                padding: 0,
                color: '#6D28D9',
                fontWeight: 600,
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {showFullInPreview ? 'Thu gọn bản xem trước ↑' : 'Xem đầy đủ bản PDF →'}
            </button>
          </div>
        )}

        {/* 3. Phương án thay thế dự phòng (hiển thị trong PDF/Print hoặc khi bấm Xem đầy đủ) */}
        {showFullSections && reportData.backupCandidates.length > 0 && (
          <div style={{ marginTop: isPreview ? 14 : 0, marginBottom: 12 }}>
            <div
              data-pdf-block="true"
              data-pdf-keep-with-next="true"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}
            >
              <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                3. Phương án thay thế dự phòng ({reportData.backupCandidates.length} kênh)
              </div>
              {reportData.referenceSelected?.costVnd ? (
                <div style={{ fontSize: 11.5, color: '#64748B' }}>
                  So sánh khi thay cho{' '}
                  <strong style={{ color: '#334155' }}>
                    {reportData.referenceSelected.item.displayName || reportData.referenceSelected.item.userName}
                  </strong>{' '}
                  ({formatVnd(reportData.referenceSelected.costVnd)})
                </div>
              ) : null}
            </div>
            <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
              <table
                data-pdf-table="true"
                style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}
              >
                <colgroup>
                  <col style={{ width: '34%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '20%' }} />
                  <col style={{ width: '22%' }} />
                </colgroup>
                <thead data-pdf-block="true" data-pdf-keep-with-next="true" data-pdf-thead="true">
                  <tr>
                    <th style={thStyle}>Kênh dự phòng</th>
                    <th style={thStyle}>Nền tảng</th>
                    <th style={thStyle}>Phù hợp</th>
                    <th style={thStyle}>Chi phí dự kiến</th>
                    <th style={thStyle}>Chênh lệch ngân sách</th>
                  </tr>
                </thead>
                <tbody>
                  {reportData.backupCandidates.map((cand, idx) => {
                    let diffText = 'Cần yêu cầu báo giá';
                    let diffColor = '#64748B';
                    if (cand.costVnd && cand.costVnd > 0 && reportData.referenceSelected?.costVnd) {
                      const diff = cand.costVnd - reportData.referenceSelected.costVnd;
                      if (diff === 0) {
                        diffText = 'Tương đương chi phí';
                        diffColor = '#475569';
                      } else if (diff < 0) {
                        diffText = `Tiết kiệm ${formatVnd(Math.abs(diff))}`;
                        diffColor = '#047857';
                      } else {
                        diffText = `Tăng thêm ${formatVnd(diff)}`;
                        diffColor = '#B45309';
                      }
                    } else if (cand.costVnd && cand.costVnd > 0) {
                      diffText = `Bổ sung ${formatVnd(cand.costVnd)}`;
                      diffColor = '#334155';
                    }

                    const isLast = idx === reportData.backupCandidates.length - 1;
                    const rowTdStyle: React.CSSProperties = {
                      ...tdStyle,
                      padding: '6px 9px',
                      borderBottom: isLast ? 'none' : '1px solid #E2E8F0',
                    };

                    return (
                      <tr key={cand.item.creatorId} data-pdf-block="true">
                        <td style={rowTdStyle}>
                          <strong>{cand.item.displayName || cand.item.userName}</strong>{' '}
                          <span style={{ fontSize: 10.5, color: '#64748B' }}>@{cand.item.userName.replace(/^@+/, '')}</span>
                        </td>
                        <td style={rowTdStyle}>{cand.item.platform}</td>
                        <td style={{ ...rowTdStyle, fontWeight: 600, color: '#6D28D9' }}>
                          {cand.score.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100
                        </td>
                        <td style={rowTdStyle}>
                          <span style={{ fontWeight: 600 }}>{cand.costVnd ? formatVnd(cand.costVnd) : 'Chưa có giá'}</span>
                          {cand.priceSource === 'RATE_CARD' && (
                            <span style={{ marginLeft: 4, fontSize: 10, color: '#047857' }}>(Bảng giá)</span>
                          )}
                        </td>
                        <td style={{ ...rowTdStyle, fontWeight: 600, color: diffColor }}>{diffText}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 4. Lưu ý dữ liệu & phạm vi báo cáo */}
        {showFullSections && (
          <div data-pdf-block="true" style={{ borderTop: '1px solid #CBD5E1', paddingTop: 8, fontSize: 11, color: '#475569' }}>
            <div style={{ fontWeight: 700, color: '#0F172A', marginBottom: 3 }}>
              {reportData.backupCandidates.length > 0 ? '4.' : '3.'} Lưu ý dữ liệu &amp; phạm vi sử dụng
            </div>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {reportData.warningsList.map((item, i) => (
                <li key={i} style={{ marginBottom: 1.5 }}>{item}</li>
              ))}
              {optimization.unpriced.length > 0 && (
                <li style={{ marginBottom: 1.5 }}>
                  Còn {optimization.unpriced.length} kênh chưa công bố bảng giá nên chưa được đưa vào phép tính ngân sách tự động.
                </li>
              )}
              <li>
                Các khoản phí tạm tính chỉ phục vụ bước lập dự toán nội bộ; chi phí chốt cuối cùng phụ thuộc vào báo giá chính thức và thỏa thuận hợp đồng với từng nhà sáng tạo.
              </li>
            </ul>
          </div>
        )}
      </div>
    );
  };

  return (
    <Modal
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
          <FilePdfOutlined style={{ color: '#6D28D9' }} />
          <span>Xem trước báo cáo đề xuất đội ngũ</span>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: 999,
              background: '#ECFDF5',
              color: '#047857',
              fontSize: 11.5,
              fontWeight: 600,
            }}
          >
            {optimization.selected.length <= 4 ? '1 trang A4 gọn' : 'Báo cáo A4'}
          </span>
        </span>
      }
      open={open}
      onCancel={onClose}
      width={940}
      centered
      destroyOnHidden
      styles={{
        wrapper: { overflow: 'hidden' },
        body: { overflowY: 'auto', maxHeight: 'calc(100dvh - 150px)', padding: '12px 18px' },
      }}
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, color: '#64748B' }}>
            Tài liệu A4 gọn, không cắt bảng giữa trang.
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button key="close" onClick={onClose}>
              Đóng
            </Button>
            <Button key="print" icon={<PrinterOutlined />} onClick={handlePrint}>
              In trang
            </Button>
            <Button
              key="pdf"
              type="primary"
              icon={<DownloadOutlined />}
              loading={exporting}
              onClick={() => void handleDownloadPdf()}
            >
              Tải file PDF
            </Button>
          </div>
        </div>
      }
    >
      {/* Bản xem trước gọn trong khung giấy bo nhẹ */}
      <div
        style={{
          border: '1px solid #E2E8F0',
          borderRadius: 12,
          padding: '14px 18px',
          background: '#FFFFFF',
        }}
      >
        {renderReportContent(true)}
      </div>

      {/* Bản chụp xuất PDF A4 chuẩn chiều rộng cố định — luôn đầy đủ 4 mục */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: -99999,
          top: 0,
          width: 794,
          background: '#FFFFFF',
          pointerEvents: 'none',
        }}
      >
        <div ref={fullReportRef} style={{ padding: '4px 8px', background: '#FFFFFF' }}>
          {renderReportContent(false)}
        </div>
      </div>
    </Modal>
  );
}
