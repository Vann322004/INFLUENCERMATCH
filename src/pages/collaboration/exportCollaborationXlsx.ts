import type { WorkSheet, utils } from 'xlsx-js-style';
import type {
  Acceptance,
  CollaborationDetail,
  Deliverable,
  ExecutionSnapshot,
  OutcomeRevision,
} from '../../types/api/collaboration.types';
import { currentPublication, formatDate, measurementFor } from './ExecutionForms';

interface ExportCollaborationXlsxParams {
  summary: CollaborationDetail;
  snapshot: ExecutionSnapshot;
  brand: boolean;
  statusLabel: string;
  channelsText: string;
  deliverableLabel: (unit: Deliverable) => string;
  unitStatusLabel: (status: Deliverable['status']) => string;
  latest?: OutcomeRevision;
  accepted?: Acceptance;
}

function sanitizeFilenamePart(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function fitColumnWidths(rows: (string | number | null | undefined)[][], minWidth = 14) {
  const widths: number[] = [];
  for (const row of rows) {
    row.forEach((cell, colIdx) => {
      const len = cell == null ? 0 : typeof cell === 'number' ? cell.toLocaleString('vi-VN').length : String(cell).length;
      widths[colIdx] = Math.min(58, Math.max(widths[colIdx] ?? minWidth, len + 5));
    });
  }
  return widths.map(wch => ({ wch }));
}

const BORDER_THIN = {
  top: { style: 'thin', color: { rgb: 'E2E8F0' } },
  bottom: { style: 'thin', color: { rgb: 'E2E8F0' } },
  left: { style: 'thin', color: { rgb: 'E2E8F0' } },
  right: { style: 'thin', color: { rgb: 'E2E8F0' } },
};

const TITLE_STYLE = {
  font: { name: 'Calibri', sz: 14, bold: true, color: { rgb: 'FFFFFF' } },
  fill: { fgColor: { rgb: '6D28D9' } },
  alignment: { horizontal: 'left', vertical: 'center' },
};

const SECTION_STYLE = {
  font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '6D28D9' } },
  fill: { fgColor: { rgb: 'F5F3FF' } },
  border: {
    top: { style: 'thin', color: { rgb: 'DDD6FE' } },
    bottom: { style: 'thin', color: { rgb: 'DDD6FE' } },
    left: { style: 'thin', color: { rgb: 'DDD6FE' } },
    right: { style: 'thin', color: { rgb: 'DDD6FE' } },
  },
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

function styleSummarySheet(
  encodeCell: typeof utils.encode_cell,
  ws: WorkSheet,
  rows: (string | number)[][],
  decimalRows: Set<number>,
) {
  ws['!rows'] = rows.map((row, idx) => {
    if (idx === 0) return { hpt: 30 };
    if (!row.length) return { hpt: 10 };
    if (typeof row[0] === 'string' && /^\d+\.\s/.test(row[0])) return { hpt: 24 };
    return { hpt: 21 };
  });

  rows.forEach((row, r) => {
    if (!row.length) return;
    const isTitle = r === 0;
    const isSection = typeof row[0] === 'string' && /^\d+\.\s/.test(row[0]);
    for (let c = 0; c < 2; c++) {
      const addr = encodeCell({ r, c });
      const cell = ws[addr] ?? (ws[addr] = { t: 's', v: '' });
      if (isTitle) {
        cell.s = TITLE_STYLE;
      } else if (isSection) {
        cell.s = {
          ...SECTION_STYLE,
          alignment: { horizontal: c === 1 && row[1] ? 'right' : 'left', vertical: 'center' },
        };
      } else {
        const isNum = cell.t === 'n';
        if (isNum) cell.z = decimalRows.has(r) ? '#,##0.00' : '#,##0';
        cell.s = c === 0
          ? {
              font: { name: 'Calibri', sz: 10.5, bold: false, color: { rgb: '334155' } },
              fill: { fgColor: { rgb: 'F8FAFC' } },
              border: BORDER_THIN,
              alignment: { horizontal: 'left', vertical: 'center' },
            }
          : {
              font: { name: 'Calibri', sz: 10.5, bold: isNum, color: { rgb: '0F172A' } },
              fill: { fgColor: { rgb: 'FFFFFF' } },
              border: BORDER_THIN,
              alignment: { horizontal: isNum ? 'right' : 'left', vertical: 'center', wrapText: true },
            };
      }
    }
  });
}

function stylePostsSheet(encodeCell: typeof utils.encode_cell, ws: WorkSheet, rows: (string | number)[][]) {
  ws['!rows'] = rows.map((row, idx) => {
    if (idx === 0) return { hpt: 28 };
    if (row[1] === 'Tổng cộng') return { hpt: 24 };
    return { hpt: 22 };
  });

  rows.forEach((row, r) => {
    const isHeader = r === 0;
    const isTotal = row[1] === 'Tổng cộng';
    for (let c = 0; c < (rows[0]?.length ?? 13); c++) {
      const addr = encodeCell({ r, c });
      const cell = ws[addr] ?? (ws[addr] = { t: 's', v: '' });
      const isNum = cell.t === 'n';
      if (isNum) cell.z = '#,##0';
      if (isHeader) {
        cell.s = TABLE_HEADER_STYLE;
      } else if (isTotal) {
        cell.s = {
          font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: '6D28D9' } },
          fill: { fgColor: { rgb: 'F5F3FF' } },
          border: {
            top: { style: 'medium', color: { rgb: '6D28D9' } },
            bottom: { style: 'thin', color: { rgb: 'DDD6FE' } },
            left: { style: 'thin', color: { rgb: 'E2E8F0' } },
            right: { style: 'thin', color: { rgb: 'E2E8F0' } },
          },
          alignment: { horizontal: isNum ? 'right' : 'left', vertical: 'center' },
        };
      } else {
        cell.s = {
          font: { name: 'Calibri', sz: 10.5, color: { rgb: '0F172A' } },
          fill: { fgColor: { rgb: r % 2 === 0 ? 'F8FAFC' : 'FFFFFF' } },
          border: BORDER_THIN,
          alignment: {
            horizontal: c === 0 ? 'center' : isNum ? 'right' : 'left',
            vertical: 'center',
          },
        };
      }
    }
  });
}

function numOrDash(value: number | null | undefined): number | string {
  return value == null ? '—' : value;
}

export function buildCollaborationReportData({
  summary,
  snapshot,
  brand,
  statusLabel,
  channelsText,
  deliverableLabel,
  unitStatusLabel,
  latest,
  accepted,
}: ExportCollaborationXlsxParams) {
  const isAccepted = !!(latest && accepted?.outcomeRevision === latest.revision);
  const currency = latest?.payload.currency || snapshot.currency || 'VND';

  const summaryRows: (string | number)[][] = [
    ['BÁO CÁO HỢP TÁC & HIỆU QUẢ', ''],
    ['Ngày xuất báo cáo', formatDate(new Date().toISOString())],
    [],
    ['1. THÔNG TIN CHUNG', ''],
    ['Chiến dịch', summary.campaignName || '—'],
    [brand ? 'Creator đối tác' : 'Nhãn hàng', (brand ? summary.creatorName : summary.brandName) || '—'],
    ['Kênh thực hiện', channelsText || '—'],
    ['Trạng thái hợp tác', statusLabel],
    ['Trạng thái nghiệm thu', isAccepted ? 'Đã nghiệm thu' : 'Chưa nghiệm thu'],
    ['Phí đã chốt (' + currency + ')', snapshot.agreedFee ?? '—'],
  ];

  const decimalRowIndices = new Set<number>();

  if (brand) {
    summaryRows.push(
      [],
      ['2. TÀI CHÍNH & HIỆU QUẢ', ''],
      ['Chi phí thực tế (' + currency + ')', numOrDash(latest?.calculation.actualCost)],
      ['Tổng giá trị đơn hàng - GMV (' + currency + ')', numOrDash(latest?.payload.gmv)],
      ['Doanh thu (' + currency + ')', numOrDash(latest?.payload.revenue)],
      ['Kỳ đo tài chính', latest?.payload.periodStart && latest?.payload.periodEnd
        ? `${formatDate(latest.payload.periodStart)} – ${formatDate(latest.payload.periodEnd)}`
        : '—'],
    );
    decimalRowIndices.add(summaryRows.length);
    summaryRows.push(['ROAS (x)', latest?.calculation.roas != null ? Number(latest.calculation.roas.toFixed(2)) : '—']);
    decimalRowIndices.add(summaryRows.length);
    summaryRows.push(['ROI (%)', latest?.calculation.roi != null ? Number((latest.calculation.roi * 100).toFixed(2)) : '—']);
    summaryRows.push(
      ['CPM (' + currency + ')', latest?.calculation.cpm != null ? Math.round(latest.calculation.cpm) : '—'],
      ['CPE (' + currency + ')', latest?.calculation.cpe != null ? Math.round(latest.calculation.cpe) : '—'],
    );

    if (latest?.payload.costs?.length) {
      summaryRows.push([], ['3. CHI TIẾT KHOẢN CHI', 'Số tiền (' + currency + ')']);
      for (const cost of latest.payload.costs) {
        summaryRows.push([cost.description, cost.amount]);
      }
    }
  }

  const postHeader = [
    'STT',
    'Ấn phẩm',
    'Loại nội dung',
    'Hạn nộp',
    'Trạng thái duyệt',
    'Link bài đăng',
    'Ngày ghi nhận bài',
    'Kỳ đo',
    'Lượt xem',
    'Lượt nhấp',
    'Lượt thích',
    'Bình luận',
    'Chia sẻ',
  ];

  const postRows: (string | number)[][] = [postHeader];
  let totalViews = 0;
  let totalClicks = 0;
  let totalLikes = 0;
  let totalComments = 0;
  let totalShares = 0;

  snapshot.deliverables.forEach((unit, idx) => {
    const pub = currentPublication(unit);
    const post = measurementFor(latest?.payload, unit);
    totalViews += post?.views ?? 0;
    totalClicks += post?.clicks ?? 0;
    totalLikes += post?.likes ?? 0;
    totalComments += post?.comments ?? 0;
    totalShares += post?.shares ?? 0;

    postRows.push([
      idx + 1,
      deliverableLabel(unit),
      unit.contentType || '—',
      formatDate(unit.dueAt),
      unitStatusLabel(unit.status),
      pub?.url || '—',
      pub?.receivedAt ? formatDate(pub.receivedAt) : '—',
      post?.periodStart && post?.periodEnd ? `${formatDate(post.periodStart)} – ${formatDate(post.periodEnd)}` : '—',
      numOrDash(post?.views),
      numOrDash(post?.clicks),
      numOrDash(post?.likes),
      numOrDash(post?.comments),
      numOrDash(post?.shares),
    ]);
  });

  if (snapshot.deliverables.length > 0) {
    postRows.push([
      '',
      'Tổng cộng',
      '',
      '',
      '',
      '',
      '',
      '',
      totalViews,
      totalClicks,
      totalLikes,
      totalComments,
      totalShares,
    ]);
  }

  const campaignSlug = sanitizeFilenamePart(summary.campaignName || 'campaign') || 'campaign';
  const partnerSlug = sanitizeFilenamePart((brand ? summary.creatorName : summary.brandName) || 'partner') || 'partner';
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `bao-cao-hop-tac-${campaignSlug}-${partnerSlug}-${dateStamp}.xlsx`;

  return { summaryRows, postRows, filename, decimalRowIndices };
}

/** Export collaboration summary, finance metrics (Brand only), and post metrics to an .xlsx workbook. */
export async function exportCollaborationXlsx(params: ExportCollaborationXlsxParams) {
  const { default: XLSX } = await import('xlsx-js-style');
  const { summaryRows, postRows, filename, decimalRowIndices } = buildCollaborationReportData(params);
  const wb = XLSX.utils.book_new();

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = fitColumnWidths(summaryRows, 22);
  wsSummary['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }];
  styleSummarySheet(XLSX.utils.encode_cell, wsSummary, summaryRows, decimalRowIndices);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Tong quan & Tai chinh');

  const wsPosts = XLSX.utils.aoa_to_sheet(postRows);
  wsPosts['!cols'] = fitColumnWidths(postRows, 13);
  stylePostsSheet(XLSX.utils.encode_cell, wsPosts, postRows);
  XLSX.utils.book_append_sheet(wb, wsPosts, 'Ket qua bai dang');

  XLSX.writeFile(wb, filename);
}
