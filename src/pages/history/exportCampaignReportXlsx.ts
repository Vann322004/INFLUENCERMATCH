import type { WorkSheet, utils } from 'xlsx-js-style';
import type { CampaignFinancialSummary, HistoryDetail, HistoryMetric } from '../../types/api/campaignHistory.types';
import { historyDate } from './historyView';

export interface CampaignMetricRowExport {
  key: string;
  label: string;
  group: string;
  formattedValue: string;
  rawValue: number | string;
  coverageText: string;
  missingText: string;
}

const BORDER_THIN = {
  top: { style: 'thin', color: { rgb: 'E2E8F0' } },
  bottom: { style: 'thin', color: { rgb: 'E2E8F0' } },
  left: { style: 'thin', color: { rgb: 'E2E8F0' } },
  right: { style: 'thin', color: { rgb: 'E2E8F0' } },
};

const TITLE_STYLE = {
  font: { name: 'Calibri', sz: 13, bold: true, color: { rgb: 'FFFFFF' } },
  fill: { fgColor: { rgb: '6D28D9' } },
  alignment: { horizontal: 'left', vertical: 'center' },
};

const TABLE_HEADER_STYLE = {
  font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: 'FFFFFF' } },
  fill: { fgColor: { rgb: '6D28D9' } },
  border: {
    top: { style: 'thin', color: { rgb: '6D28D9' } },
    bottom: { style: 'thin', color: { rgb: '6D28D9' } },
    left: { style: 'thin', color: { rgb: '7C3AED' } },
    right: { style: 'thin', color: { rgb: '7C3AED' } },
  },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
};

const META_LABEL_STYLE = {
  font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: '4C1D95' } },
  fill: { fgColor: { rgb: 'F5F3FF' } },
  border: BORDER_THIN,
  alignment: { horizontal: 'left', vertical: 'center' },
};

const META_VALUE_STYLE = {
  font: { name: 'Calibri', sz: 10.5, bold: false, color: { rgb: '0F172A' } },
  fill: { fgColor: { rgb: 'FFFFFF' } },
  border: BORDER_THIN,
  alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
};

function groupBadgeStyle(group: string) {
  if (group === 'Tài chính') {
    return {
      font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '5B21B6' } },
      fill: { fgColor: { rgb: 'EDE9FE' } },
      border: BORDER_THIN,
      alignment: { horizontal: 'center', vertical: 'center' },
    };
  }
  if (group === 'Truyền thông') {
    return {
      font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '1D4ED8' } },
      fill: { fgColor: { rgb: 'EFF6FF' } },
      border: BORDER_THIN,
      alignment: { horizontal: 'center', vertical: 'center' },
    };
  }
  if (group === 'Hiệu quả') {
    return {
      font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '047857' } },
      fill: { fgColor: { rgb: 'ECFDF5' } },
      border: BORDER_THIN,
      alignment: { horizontal: 'center', vertical: 'center' },
    };
  }
  return {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '334155' } },
    fill: { fgColor: { rgb: 'F1F5F9' } },
    border: BORDER_THIN,
    alignment: { horizontal: 'center', vertical: 'center' },
  };
}

function setCellStyle(encodeCell: typeof utils.encode_cell, ws: WorkSheet, row: number, col: number, style: Record<string, unknown>, numFmt?: string) {
  const ref = encodeCell({ r: row, c: col });
  const cell = ws[ref];
  if (!cell) return;
  cell.s = style;
  if (numFmt && typeof cell.v === 'number') {
    cell.z = numFmt;
  }
}

function sanitizeFilenamePart(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function buildCampaignMetricRows(
  detail: HistoryDetail,
  metricLabels: Record<string, string>,
  metricGroup: (key: string) => string,
  formatMetric: (key: string, metric: HistoryMetric) => string,
  reasonMap: Record<string, string>,
): CampaignMetricRowExport[] {
  return Object.entries(detail.report.metrics).map(([key, metric]) => {
    const { coverage, unavailableReasons, availability, value } = metric;
    const coverageText = `${coverage.includedCollaborationCount}/${coverage.requiredCollaborationCount} hợp tác${
      coverage.distinctPostCount > 0 ? ` · ${coverage.distinctPostCount} bài đăng` : ''
    }`;
    const missingText = unavailableReasons.length
      ? unavailableReasons.map(r => reasonMap[r] ?? r).join('; ')
      : '—';
    return {
      key,
      label: metricLabels[key] ?? key,
      group: metricGroup(key),
      formattedValue: formatMetric(key, metric),
      rawValue: availability === 'AVAILABLE' && value != null ? (key === 'roi' ? Number((value * 100).toFixed(2)) : value) : '—',
      coverageText,
      missingText,
    };
  });
}

function styleRange(
  encodeCell: typeof utils.encode_cell,
  ws: WorkSheet,
  startRow: number,
  startCol: number,
  endRow: number,
  endCol: number,
  style: Record<string, unknown>,
) {
  for (let r = startRow; r <= endRow; r += 1) {
    for (let c = startCol; c <= endCol; c += 1) {
      const ref = encodeCell({ r, c });
      if (!ws[ref]) {
        ws[ref] = { t: 's', v: '' };
      }
      ws[ref].s = style;
    }
  }
}

function fitStyledColumnWidths(rows: (string | number | null | undefined)[][], skipTitleRow = true) {
  const widths: number[] = [];
  rows.forEach((row, rIdx) => {
    if (skipTitleRow && rIdx === 0) return;
    row.forEach((cell, colIdx) => {
      const len = cell == null ? 0 : typeof cell === 'number' ? cell.toLocaleString('vi-VN').length : String(cell).length;
      widths[colIdx] = Math.min(54, Math.max(widths[colIdx] ?? 14, len + 4));
    });
  });
  return widths.map(wch => ({ wch }));
}

function styleKeyValueBannerSheet(
  encodeCell: typeof utils.encode_cell,
  ws: WorkSheet,
  rows: (string | number)[][],
  totalCols: number,
  metaRowCount: number,
) {
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: totalCols - 1 } },
    ...Array.from({ length: metaRowCount }, (_, idx) => ({
      s: { r: idx + 1, c: 1 },
      e: { r: idx + 1, c: totalCols - 1 },
    })),
  ];

  styleRange(encodeCell, ws, 0, 0, 0, totalCols - 1, TITLE_STYLE);
  for (let r = 1; r <= metaRowCount; r += 1) {
    setCellStyle(encodeCell, ws, r, 0, META_LABEL_STYLE);
    styleRange(encodeCell, ws, r, 1, r, totalCols - 1, META_VALUE_STYLE);
  }

  ws['!rows'] = rows.map((row, idx) => {
    if (idx === 0) return { hpt: 32 };
    if (idx <= metaRowCount) return { hpt: 22 };
    if (!row.length) return { hpt: 10 };
    if (idx === metaRowCount + 2) return { hpt: 26 };
    return { hpt: 22 };
  });
}

/** Export campaign-level outcome metrics and Brand-reconciled campaign finance summary to .xlsx. */
export async function exportCampaignReportXlsx(
  detail: HistoryDetail,
  rows: CampaignMetricRowExport[],
  latestSummary?: CampaignFinancialSummary,
) {
  const { default: XLSX } = await import('xlsx-js-style');
  const wb = XLSX.utils.book_new();
  const { currentCampaign, report } = detail;

  const sheet1Rows: (string | number)[][] = [
    ['BÁO CÁO HIỆU SUẤT CHIẾN DỊCH'],
    ['Chiến dịch', currentCampaign.name || '—'],
    ['Trạng thái', currentCampaign.status || '—'],
    ['Ngày xuất báo cáo', historyDate(new Date().toISOString(), true)],
    ['Hoàn tất / Đang chạy / Đã hủy / Dừng giữa chừng',
      `${report.completedCount} / ${report.unfinishedCount} / ${report.cancelledCount} / ${report.terminatedCount ?? 0}`],
    [],
    ['Nhóm chỉ số', 'Chỉ số', 'Giá trị hiển thị', 'Giá trị số', 'Độ phủ', 'Dữ liệu còn thiếu'],
    ...rows.map(row => [row.group, row.label, row.formattedValue, row.rawValue, row.coverageText, row.missingText]),
  ];

  const wsMetrics = XLSX.utils.aoa_to_sheet(sheet1Rows);
  wsMetrics['!cols'] = fitStyledColumnWidths(sheet1Rows);
  styleKeyValueBannerSheet(XLSX.utils.encode_cell, wsMetrics, sheet1Rows, 6, 4);

  const headerRow = 6;
  for (let c = 0; c < 6; c += 1) {
    setCellStyle(XLSX.utils.encode_cell, wsMetrics, headerRow, c, TABLE_HEADER_STYLE);
  }

  for (let r = headerRow + 1; r < sheet1Rows.length; r += 1) {
    const isAlt = (r - headerRow) % 2 === 0;
    const rowBg = isAlt ? 'FAF5FF' : 'FFFFFF';
    const groupVal = String(sheet1Rows[r][0] ?? '');
    const formattedVal = String(sheet1Rows[r][2] ?? '');
    const rawVal = sheet1Rows[r][3];
    const missingVal = String(sheet1Rows[r][5] ?? '');

    setCellStyle(XLSX.utils.encode_cell, wsMetrics, r, 0, groupBadgeStyle(groupVal));
    setCellStyle(XLSX.utils.encode_cell, wsMetrics, r, 1, {
      font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: '0F172A' } },
      fill: { fgColor: { rgb: rowBg } },
      border: BORDER_THIN,
      alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
    });
    setCellStyle(XLSX.utils.encode_cell, wsMetrics, r, 2, {
      font: {
        name: 'Calibri',
        sz: 10.5,
        bold: formattedVal !== '—',
        color: { rgb: formattedVal === '—' ? '94A3B8' : '6D28D9' },
      },
      fill: { fgColor: { rgb: rowBg } },
      border: BORDER_THIN,
      alignment: { horizontal: 'right', vertical: 'center' },
    });
    setCellStyle(
      XLSX.utils.encode_cell,
      wsMetrics,
      r,
      3,
      {
        font: {
          name: 'Calibri',
          sz: 10.5,
          color: { rgb: rawVal === '—' ? '94A3B8' : '334155' },
        },
        fill: { fgColor: { rgb: rowBg } },
        border: BORDER_THIN,
        alignment: { horizontal: 'right', vertical: 'center' },
      },
      typeof rawVal === 'number' && !Number.isInteger(rawVal) ? '#,##0.##' : '#,##0',
    );
    setCellStyle(XLSX.utils.encode_cell, wsMetrics, r, 4, {
      font: { name: 'Calibri', sz: 10, color: { rgb: '334155' } },
      fill: { fgColor: { rgb: rowBg } },
      border: BORDER_THIN,
      alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    });
    setCellStyle(XLSX.utils.encode_cell, wsMetrics, r, 5, {
      font: {
        name: 'Calibri',
        sz: 10,
        color: { rgb: missingVal === '—' ? '94A3B8' : '475569' },
      },
      fill: { fgColor: { rgb: rowBg } },
      border: BORDER_THIN,
      alignment: { horizontal: missingVal === '—' ? 'center' : 'left', vertical: 'center', wrapText: true },
    });
  }

  XLSX.utils.book_append_sheet(wb, wsMetrics, 'Chi so doi soat');

  if (latestSummary) {
    const sheet2Rows: (string | number)[][] = [
      ['TỔNG TÀI CHÍNH CAMPAIGN DO THƯƠNG HIỆU ĐỐI SOÁT'],
      ['Phiên bản', `Phiên bản ${latestSummary.revision}`],
      ['Thời điểm ghi nhận', historyDate(latestSummary.recordedAt, true)],
      ['Nguồn số liệu', latestSummary.sourceDescription],
      ['Kỳ đối soát', `${historyDate(latestSummary.periodStart)} – ${historyDate(latestSummary.periodEnd)}`],
      ['GMV tổng Campaign (' + latestSummary.currency + ')', latestSummary.gmv ?? '—'],
      ['Doanh thu tổng Campaign (' + latestSummary.currency + ')', latestSummary.revenue ?? '—'],
      ['Chi phí hợp tác đủ điều kiện (' + latestSummary.currency + ')', latestSummary.actualCost ?? '—'],
      ['ROAS Campaign (x)', latestSummary.roas != null ? Number(latestSummary.roas.toFixed(2)) : '—'],
      ['ROI Campaign (%)', latestSummary.roi != null ? Number((latestSummary.roi * 100).toFixed(2)) : '—'],
      ['Bằng chứng đối soát', latestSummary.evidenceUrl || '—'],
    ];
    const wsFinance = XLSX.utils.aoa_to_sheet(sheet2Rows);
    wsFinance['!cols'] = fitStyledColumnWidths(sheet2Rows);
    wsFinance['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }];
    styleRange(XLSX.utils.encode_cell, wsFinance, 0, 0, 0, 1, TITLE_STYLE);
    wsFinance['!rows'] = sheet2Rows.map((_, idx) => ({ hpt: idx === 0 ? 32 : 22 }));
    for (let r = 1; r < sheet2Rows.length; r += 1) {
      const isAlt = r % 2 === 0;
      const val = sheet2Rows[r][1];
      setCellStyle(XLSX.utils.encode_cell, wsFinance, r, 0, META_LABEL_STYLE);
      setCellStyle(
        XLSX.utils.encode_cell,
        wsFinance,
        r,
        1,
        {
          font: {
            name: 'Calibri',
            sz: 10.5,
            bold: typeof val === 'number',
            color: { rgb: val === '—' ? '94A3B8' : typeof val === 'number' ? '6D28D9' : '0F172A' },
          },
          fill: { fgColor: { rgb: isAlt ? 'FAF5FF' : 'FFFFFF' } },
          border: BORDER_THIN,
          alignment: { horizontal: typeof val === 'number' ? 'right' : 'left', vertical: 'center', wrapText: true },
        },
        typeof val === 'number' && !Number.isInteger(val) ? '#,##0.##' : '#,##0',
      );
    }
    XLSX.utils.book_append_sheet(wb, wsFinance, 'Tai chinh Campaign');
  }

  const slug = sanitizeFilenamePart(currentCampaign.name || 'campaign') || 'campaign';
  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `bao-cao-chien-dich-${slug}-${dateStamp}.xlsx`);
}

export interface AllCampaignComparisonRowExport {
  name: string;
  statusLabel: string;
  platformsText: string;
  collaborationProgress: string;
  budget: number | string;
  committedFee: number | string;
  actualCost: number | string;
  views: number | string;
  engagements: number | string;
  erPercent: string;
  gmv: number | string;
  revenue: number | string;
  roasText: string;
  roiText: string;
}

export interface PortfolioSummaryRowExport {
  group: string;
  label: string;
  formattedValue: string;
  coverageText: string;
}

/** Export portfolio-wide aggregated metrics and per-campaign comparison table to .xlsx. */
export async function exportAllCampaignsReportXlsx(
  summaryRows: PortfolioSummaryRowExport[],
  campaignRows: AllCampaignComparisonRowExport[],
  campaignCount: number,
) {
  const { default: XLSX } = await import('xlsx-js-style');
  const wb = XLSX.utils.book_new();
  const nowText = historyDate(new Date().toISOString(), true);

  const sheet1Rows: (string | number)[][] = [
    ['BÁO CÁO TỔNG HỢP HIỆU SUẤT TOÀN BỘ CHIẾN DỊCH'],
    ['Phạm vi tổng hợp', `${campaignCount} chiến dịch`],
    ['Ngày xuất báo cáo', nowText],
    [],
    ['Nhóm chỉ số', 'Chỉ số tổng hợp', 'Giá trị hiển thị', 'Phạm vi dữ liệu'],
    ...summaryRows.map(row => [row.group, row.label, row.formattedValue, row.coverageText]),
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(sheet1Rows);
  wsSummary['!cols'] = fitStyledColumnWidths(sheet1Rows);
  styleKeyValueBannerSheet(XLSX.utils.encode_cell, wsSummary, sheet1Rows, 4, 2);
  for (let c = 0; c < 4; c += 1) {
    setCellStyle(XLSX.utils.encode_cell, wsSummary, 4, c, TABLE_HEADER_STYLE);
  }
  for (let r = 5; r < sheet1Rows.length; r += 1) {
    const isAlt = (r - 4) % 2 === 0;
    const rowBg = isAlt ? 'FAF5FF' : 'FFFFFF';
    const groupVal = String(sheet1Rows[r][0] ?? '');
    const formattedVal = String(sheet1Rows[r][2] ?? '');

    setCellStyle(XLSX.utils.encode_cell, wsSummary, r, 0, groupBadgeStyle(groupVal));
    setCellStyle(XLSX.utils.encode_cell, wsSummary, r, 1, {
      font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: '0F172A' } },
      fill: { fgColor: { rgb: rowBg } },
      border: BORDER_THIN,
      alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
    });
    setCellStyle(XLSX.utils.encode_cell, wsSummary, r, 2, {
      font: {
        name: 'Calibri',
        sz: 10.5,
        bold: formattedVal !== '—',
        color: { rgb: formattedVal === '—' ? '94A3B8' : '6D28D9' },
      },
      fill: { fgColor: { rgb: rowBg } },
      border: BORDER_THIN,
      alignment: { horizontal: 'right', vertical: 'center' },
    });
    setCellStyle(XLSX.utils.encode_cell, wsSummary, r, 3, {
      font: { name: 'Calibri', sz: 10, color: { rgb: '334155' } },
      fill: { fgColor: { rgb: rowBg } },
      border: BORDER_THIN,
      alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    });
  }
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Tong hop toan bo');

  const sheet2Rows: (string | number)[][] = [
    [
      'Chiến dịch',
      'Trạng thái',
      'Nền tảng',
      'Hợp tác (Đủ ĐK / Hoàn tất / Tổng)',
      'Ngân sách (VND)',
      'Phí cam kết (VND)',
      'Chi phí thực tế (VND)',
      'Lượt xem',
      'Lượt tương tác',
      'ER (%)',
      'GMV (VND)',
      'Doanh thu thuần (VND)',
      'ROAS',
      'ROI',
    ],
    ...campaignRows.map(r => [
      r.name,
      r.statusLabel,
      r.platformsText,
      r.collaborationProgress,
      r.budget,
      r.committedFee,
      r.actualCost,
      r.views,
      r.engagements,
      r.erPercent,
      r.gmv,
      r.revenue,
      r.roasText,
      r.roiText,
    ]),
  ];

  const wsCampaigns = XLSX.utils.aoa_to_sheet(sheet2Rows);
  wsCampaigns['!cols'] = fitStyledColumnWidths(sheet2Rows, false);
  wsCampaigns['!rows'] = sheet2Rows.map((_, idx) => ({ hpt: idx === 0 ? 28 : 22 }));
  for (let c = 0; c < 14; c += 1) {
    setCellStyle(XLSX.utils.encode_cell, wsCampaigns, 0, c, TABLE_HEADER_STYLE);
  }
  for (let r = 1; r < sheet2Rows.length; r += 1) {
    const isAlt = r % 2 === 0;
    const rowBg = isAlt ? 'FAF5FF' : 'FFFFFF';
    for (let c = 0; c < 14; c += 1) {
      const val = sheet2Rows[r][c];
      const isNumericCol = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13].includes(c);
      const isHighlightCol = c === 10 || c === 11 || c === 12 || c === 13;
      setCellStyle(
        XLSX.utils.encode_cell,
        wsCampaigns,
        r,
        c,
        {
          font: {
            name: 'Calibri',
            sz: 10.5,
            bold: c === 0 || (isHighlightCol && val !== '—'),
            color: { rgb: val === '—' ? '94A3B8' : isHighlightCol ? '6D28D9' : '0F172A' },
          },
          fill: { fgColor: { rgb: rowBg } },
          border: BORDER_THIN,
          alignment: {
            horizontal: c === 0 ? 'left' : isNumericCol ? 'right' : 'center',
            vertical: 'center',
            wrapText: c === 0,
          },
        },
        typeof val === 'number' && !Number.isInteger(val) ? '#,##0.##' : '#,##0',
      );
    }
  }
  XLSX.utils.book_append_sheet(wb, wsCampaigns, 'So sanh chien dich');

  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `bao-cao-toan-bo-chien-dich-${dateStamp}.xlsx`);
}
