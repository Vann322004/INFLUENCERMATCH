import { useRef, useState } from 'react';
import { Button, Modal, Tag } from 'antd';
import { DownloadOutlined, FilePdfOutlined, PrinterOutlined } from '@ant-design/icons';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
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

interface ProposalReportModalProps {
  open: boolean;
  onClose: () => void;
  campaign: CampaignResponse;
  budgetVnd: number;
  optimization: BudgetOptimizationResult;
  allCandidates: OptimizerCandidate[];
  pinnedIds: Set<string>;
}

export default function ProposalReportModal({
  open,
  onClose,
  campaign,
  budgetVnd,
  optimization,
  allCandidates,
  pinnedIds,
}: ProposalReportModalProps) {
  const reportRef = useRef<HTMLDivElement | null>(null);
  const [exporting, setExporting] = useState(false);

  const selectedIds = new Set(optimization.selected.map(c => c.item.creatorId));
  const backupCandidates = allCandidates
    .filter(c => !selectedIds.has(c.item.creatorId) && c.selectableForOutreach)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  const avgMatch = optimization.selected.length > 0
    ? optimization.totalScore / optimization.selected.length
    : 0;

  const warningsList = optimization.selected.flatMap(cand => {
    const items: string[] = [];
    const name = cand.item.displayName || cand.item.userName;
    if (cand.priceSource === 'CUSTOM_ESTIMATE') {
      items.push(`${name}: đang dùng mức giá dự toán nhập tay (${formatVnd(cand.costVnd ?? 0)}), cần xác nhận báo giá chính thức.`);
    }
    if (cand.item.isProvisional) {
      items.push(`${name}: thuộc nhóm dữ liệu tham khảo (lịch sử hợp tác còn hạn chế).`);
    }
    for (const w of cand.item.reasoning?.evidenceWarnings ?? []) {
      if (w) items.push(`${name}: ${w}`);
    }
    return items;
  });

  const handleDownloadPdf = async () => {
    if (!reportRef.current) return;
    setExporting(true);
    try {
      const canvas = await html2canvas(reportRef.current, {
        scale: 2,
        backgroundColor: '#FFFFFF',
        useCORS: true,
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 24;
      const imgWidth = pageWidth - margin * 2;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      let heightLeft = imgHeight;
      let position = margin;

      pdf.addImage(imgData, 'PNG', margin, position, imgWidth, imgHeight);
      heightLeft -= pageHeight - margin * 2;

      while (heightLeft > 0) {
        position = heightLeft - imgHeight + margin;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', margin, position, imgWidth, imgHeight);
        heightLeft -= pageHeight - margin * 2;
      }

      pdf.save(`bao-cao-de-xuat-${campaign.id.slice(0, 8)}.pdf`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <FilePdfOutlined style={{ color: '#6D28D9' }} />
          Báo cáo đề xuất đội ngũ nhà sáng tạo
        </span>
      }
      open={open}
      onCancel={onClose}
      width={880}
      centered
      destroyOnHidden
      footer={[
        <Button key="close" onClick={onClose}>
          Đóng
        </Button>,
        <Button key="print" icon={<PrinterOutlined />} onClick={() => window.print()}>
          In trang
        </Button>,
        <Button
          key="pdf"
          type="primary"
          icon={<DownloadOutlined />}
          loading={exporting}
          onClick={() => void handleDownloadPdf()}
        >
          Tải file PDF
        </Button>,
      ]}
    >
      <div
        ref={reportRef}
        style={{
          background: '#FFFFFF',
          color: '#0F172A',
          padding: '24px 28px',
          borderRadius: 12,
          border: '1px solid #E2E8F0',
          fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
          lineHeight: 1.55,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #6D28D9', paddingBottom: 14, marginBottom: 18 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', color: '#6D28D9', textTransform: 'uppercase' }}>
              INFLUENCERMATCH · BÁO CÁO ĐỀ XUẤT TRÌNH DUYỆT NGÂN SÁCH
            </div>
            <h2 style={{ margin: '4px 0 2px', fontSize: 20, fontWeight: 700, color: '#0F172A' }}>
              {campaign.name || 'Chiến dịch Influencer Marketing'}
            </h2>
            <div style={{ fontSize: 12.5, color: '#475569' }}>
              Mục tiêu: <strong>{campaign.objective || 'Chưa cập nhật mục tiêu'}</strong> · Ngày lập: {new Date().toLocaleDateString('vi-VN')}
            </div>
          </div>
          <Tag color="purple" style={{ margin: 0, fontWeight: 600 }}>
            {strategyLabelMap[optimization.strategy]}
          </Tag>
        </div>

        {/* 1. Tóm tắt phân bổ ngân sách */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10, marginBottom: 18 }}>
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>NGÂN SÁCH MỤC TIÊU</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#0F172A', marginTop: 2 }}>{formatVnd(budgetVnd)}</div>
          </div>
          <div style={{ background: '#F5F3FF', border: '1px solid #DDD6FE', borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: '#6D28D9', fontWeight: 600 }}>CHI PHÍ DỰ KIẾN</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#6D28D9', marginTop: 2 }}>{formatVnd(optimization.allocatedVnd)}</div>
          </div>
          <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: '#047857', fontWeight: 600 }}>NGÂN SÁCH CÒN DƯ</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#047857', marginTop: 2 }}>{formatVnd(optimization.remainingVnd)}</div>
          </div>
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>ĐỘ PHÙ HỢP TB</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#0F172A', marginTop: 2 }}>
              {avgMatch.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} / 100 ({optimization.selected.length} kênh)
            </div>
          </div>
        </div>

        {/* 2. Danh sách Creator đề xuất */}
        <h3 style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', marginBottom: 8 }}>
          1. Danh sách Creator đề xuất & Lý do lựa chọn
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
          {optimization.selected.map((cand, index) => {
            const sharePct = optimization.allocatedVnd > 0 && cand.costVnd
              ? Math.round((cand.costVnd / optimization.allocatedVnd) * 100)
              : 0;
            return (
              <div
                key={cand.item.creatorId}
                style={{
                  border: '1px solid #E2E8F0',
                  borderRadius: 8,
                  padding: '10px 14px',
                  background: '#FFFFFF',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5, color: '#0F172A' }}>
                    {index + 1}. {cand.item.displayName || cand.item.userName}{' '}
                    <span style={{ fontWeight: 400, color: '#64748B', fontSize: 12 }}>
                      (@{cand.item.userName.replace(/^@+/, '')} · {cand.item.platform})
                    </span>
                    {pinnedIds.has(cand.item.creatorId) && (
                      <Tag color="purple" style={{ marginLeft: 6, fontSize: 10.5 }}>Được ghim ưu tiên</Tag>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 }}>
                    <span style={{ fontWeight: 600, color: '#6D28D9' }}>
                      Phù hợp: {cand.score.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100
                    </span>
                    <span style={{ color: '#94A3B8' }}>·</span>
                    <span>Tin cậy: {confidenceText(cand)}</span>
                    <span style={{ color: '#94A3B8' }}>·</span>
                    <span style={{ fontWeight: 700, color: '#0F172A' }}>
                      {cand.costVnd ? formatVnd(cand.costVnd) : 'Chưa có giá'} ({sharePct}%)
                    </span>
                  </div>
                </div>
                {cand.item.reasoning?.summary && (
                  <p style={{ margin: '6px 0 0', fontSize: 12, color: '#334155' }}>
                    <strong>Lý do chọn:</strong> {cand.item.reasoning.summary}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* 3. Ứng viên dự phòng & Đánh đổi */}
        {backupCandidates.length > 0 && (
          <div style={{ marginBottom: 18 }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', marginBottom: 6 }}>
              2. Ứng viên dự phòng & Phương án thay thế
            </h3>
            <div style={{ border: '1px solid #E2E8F0', borderRadius: 8, overflow: 'hidden' }}>
              {backupCandidates.map((cand, idx) => (
                <div
                  key={cand.item.creatorId}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '7px 12px',
                    fontSize: 12,
                    borderTop: idx > 0 ? '1px solid #F1F5F9' : 'none',
                    background: '#FAFBFD',
                  }}
                >
                  <span>
                    <strong>{cand.item.displayName || cand.item.userName}</strong> ({cand.item.platform}) · Phù hợp{' '}
                    {cand.score.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100
                  </span>
                  <span style={{ color: '#475569' }}>
                    {cand.costVnd ? `Chi phí: ${formatVnd(cand.costVnd)}` : 'Chưa công bố bảng giá (chưa thể tự động xếp vào ngân sách)'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. Rủi ro & Dữ liệu còn thiếu */}
        <div style={{ marginBottom: 20 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', marginBottom: 6 }}>
            3. Rủi ro & Dữ liệu cần lưu ý
          </h3>
          {warningsList.length > 0 || optimization.unpriced.length > 0 ? (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#B45309' }}>
              {warningsList.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
              {optimization.unpriced.length > 0 && (
                <li>
                  Có {optimization.unpriced.length} ứng viên khác chưa có bảng giá công bố nên chưa được đưa vào phép tính phân bổ tự động.
                </li>
              )}
            </ul>
          ) : (
            <p style={{ margin: 0, fontSize: 12, color: '#047857' }}>
              Tất cả ứng viên trong đội hình đề xuất đều đã có báo giá và dữ liệu đánh giá hợp lệ.
            </p>
          )}
        </div>

        {/* 5. Phê duyệt của quản lý */}
        <div style={{ borderTop: '1px dashed #CBD5E1', paddingTop: 14, display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#475569' }}>
          <div>
            <strong>Trạng thái phê duyệt:</strong> Chờ quản lý duyệt ngân sách
          </div>
          <div>
            <strong>Người duyệt ký tên:</strong> _________________________ &nbsp;&nbsp; <strong>Ngày:</strong> ____/____/2026
          </div>
        </div>
      </div>
    </Modal>
  );
}
