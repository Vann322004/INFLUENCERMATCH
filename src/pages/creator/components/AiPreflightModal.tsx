import { useTranslation } from 'react-i18next';
import { Button, Modal } from 'antd';
import { ArrowRightOutlined } from '@ant-design/icons';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { RecommendationPreflightDto } from '../../../types/api/aiRecommendation.types';

interface AiPreflightModalProps {
  open: boolean;
  data: RecommendationPreflightDto | null;
  quotaText?: string | null;
  creatorNames?: Record<string, string>;
  onExcludeCreator?: (creatorId: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function AiPreflightModal({
  open,
  data,
  quotaText,
  creatorNames,
  onExcludeCreator,
  onCancel,
  onConfirm,
}: AiPreflightModalProps) {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en') ?? false;
  const total = data?.totalCandidates ?? 0;
  const eligiblePct = total > 0 && data ? (data.eligibleCount / total) * 100 : 0;
  const pendingPct = total > 0 && data ? (data.pendingDataCount / total) * 100 : 0;
  const ineligiblePct = total > 0 && data ? (data.ineligibleCount / total) * 100 : 0;
  const flagged = data ? data.items.filter(it => it.status !== 'ELIGIBLE') : [];
  const ineligibleItems = flagged.filter(it => it.status === 'INELIGIBLE');
  const canBulkExcludeIneligible =
    !!onExcludeCreator &&
    ineligibleItems.length > 1 &&
    total - ineligibleItems.length >= 1;
  const allReady = !!data && data.pendingDataCount === 0 && data.ineligibleCount === 0 && flagged.length === 0;

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      footer={null}
      width={760}
      centered
      destroyOnHidden
      styles={{
        body: { paddingTop: 4 },
      }}
      title={
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 700, color: '#0F172A' }}>
          <CheckCircle2 size={18} color="#6D28D9" />
          <span>{isEn ? 'Pre-run eligibility check' : 'Kiểm tra điều kiện trước khi chạy AI'}</span>
        </div>
      }
    >
      {data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {/* Hero strip đồng bộ CreateCampaignPreviewModal */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              padding: '8px 12px',
              borderRadius: 12,
              background: 'linear-gradient(135deg, #FAFBFD 0%, #F5F3FF 100%)',
              border: '1px solid #DDD6FE',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <strong style={{ fontSize: 24, fontWeight: 800, color: '#6D28D9', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>
                  {data.totalCandidates}
                </strong>
                <span style={{ fontSize: 13.5, fontWeight: 600, color: '#0F172A' }}>
                  {isEn ? 'candidates selected' : 'ứng viên đã chọn'}
                </span>
              </div>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '2px 9px',
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 600,
                  background: allReady ? '#ECFDF5' : '#F1F5F9',
                  color: allReady ? '#059669' : '#475569',
                  border: `1px solid ${allReady ? '#A7F3D0' : '#E2E8F0'}`,
                }}
              >
                {allReady ? (isEn ? 'Ready for AI run' : 'Đạt chuẩn sẵn sàng chạy AI') : (isEn ? 'Preliminary check (no credit used)' : 'Kiểm tra sơ bộ (không tốn lượt)')}
              </span>
            </div>

            <div
              aria-label={isEn ? 'AI readiness ratio' : 'Tỷ lệ sẵn sàng chạy AI'}
              style={{
                display: 'flex',
                height: 7,
                width: '100%',
                borderRadius: 999,
                overflow: 'hidden',
                background: '#E2E8F0',
                gap: 2,
              }}
            >
              {eligiblePct > 0 && <div style={{ width: `${eligiblePct}%`, background: '#059669', height: '100%' }} />}
              {pendingPct > 0 && <div style={{ width: `${pendingPct}%`, background: '#D97706', height: '100%' }} />}
              {ineligiblePct > 0 && <div style={{ width: `${ineligiblePct}%`, background: '#DC2626', height: '100%' }} />}
            </div>
          </div>

          {/* 3-Column KPI Strip đồng bộ palette */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ fontSize: 10, fontWeight: 600, color: '#047857', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
                {isEn ? 'Eligible' : 'Đủ điều kiện sơ bộ'}
              </span>
              <span style={{ fontSize: 18, fontWeight: 800, color: '#059669', fontVariantNumeric: 'tabular-nums' }}>
                {data.eligibleCount}
              </span>
            </div>
            <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ fontSize: 10, fontWeight: 600, color: '#B45309', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
                {isEn ? 'Needs data check' : 'Cần kiểm tra dữ liệu'}
              </span>
              <span style={{ fontSize: 18, fontWeight: 800, color: '#D97706', fontVariantNumeric: 'tabular-nums' }}>
                {data.pendingDataCount}
              </span>
            </div>
            <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ fontSize: 10, fontWeight: 600, color: '#B91C1C', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
                {isEn ? 'Ineligible' : 'Không đáp ứng'}
              </span>
              <span style={{ fontSize: 18, fontWeight: 800, color: '#DC2626', fontVariantNumeric: 'tabular-nums' }}>
                {data.ineligibleCount}
              </span>
            </div>
          </div>

          {/* Cảnh báo & Danh sách ứng viên cần chú ý */}
          {(data.pendingDataCount > 0 || data.ineligibleCount > 0 || flagged.length > 0) && (
            <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: '#0F172A' }}>
                  <AlertTriangle size={14} color="#D97706" />
                  <span>{isEn ? `Needs attention before continuing (${flagged.length})` : `Cần chú ý trước khi tiếp tục (${flagged.length})`}</span>
                </div>
                {canBulkExcludeIneligible && (
                  <button
                    type="button"
                    onClick={() => ineligibleItems.forEach(it => onExcludeCreator?.(it.creatorId))}
                    style={{
                      border: '1px solid #FECACA',
                      background: '#FEF2F2',
                      color: '#DC2626',
                      borderRadius: 6,
                      padding: '2px 8px',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {isEn ? `Remove all "Ineligible" (${ineligibleItems.length})` : `Bỏ tất cả "Không đáp ứng" (${ineligibleItems.length})`}
                  </button>
                )}
              </div>
              <div style={{ fontSize: 11.5, color: '#475569', lineHeight: 1.4 }}>
                {data.pendingDataCount > 0 && (
                  <div>• {isEn ? `${data.pendingDataCount} candidates need further data check.` : `${data.pendingDataCount} ứng viên có dữ liệu cần kiểm tra thêm (chưa thể kết luận tất cả đều không đủ điều kiện).`}</div>
                )}
                {data.ineligibleCount > 0 && (
                  <div>• {isEn ? `${data.ineligibleCount} candidates do not meet mandatory campaign criteria and will be skipped.` : `${data.ineligibleCount} ứng viên chưa đáp ứng điều kiện bắt buộc của chiến dịch và sẽ được bỏ qua khi chấm điểm.`}</div>
                )}
              </div>

              {flagged.length > 0 && (
                <div
                  style={{
                    borderTop: '1px solid #F1F5F9',
                    paddingTop: 6,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    maxHeight: 168,
                    overflowY: 'auto',
                    paddingRight: 4,
                  }}
                >
                  {flagged.map(it => {
                    const displayName = it.creatorName?.trim() || creatorNames?.[it.creatorId] || (isEn ? 'Unnamed channel' : 'Kênh chưa có tên');
                    return (
                      <div key={it.creatorId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 12 }}>
                        <span style={{ fontWeight: 600, color: '#0F172A', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {displayName}
                        </span>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                          <span
                            style={{
                              fontSize: 11.5,
                              fontWeight: 600,
                              color: it.status === 'INELIGIBLE' ? '#DC2626' : '#D97706',
                            }}
                          >
                            {it.status === 'INELIGIBLE' ? (isEn ? 'Ineligible' : 'Không đáp ứng') : (isEn ? 'Missing / needs data check' : 'Thiếu / cần kiểm tra dữ liệu')}
                          </span>
                          {onExcludeCreator && data.totalCandidates > 1 && (
                            <button
                              type="button"
                              onClick={() => onExcludeCreator(it.creatorId)}
                              title={isEn ? 'Remove this channel from current AI run' : 'Xóa kênh này khỏi lượt chạy AI hiện tại'}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 2,
                                border: '1px solid #E2E8F0',
                                background: '#F8FAFC',
                                color: '#475569',
                                borderRadius: 6,
                                padding: '1px 6px',
                                fontSize: 11,
                                fontWeight: 500,
                                cursor: 'pointer',
                              }}
                            >
                              <X size={11} /> {isEn ? 'Remove' : 'Xóa khỏi lượt'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div
            style={{
              background: '#F8FAFC',
              border: '1px solid #DDD6FE',
              borderRadius: 10,
              padding: '8px 10px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
            }}
          >
            <Info size={15} color="#6D28D9" style={{ marginTop: 2, flexShrink: 0 }} />
            <div style={{ fontSize: 11.5, color: '#334155', lineHeight: 1.4 }}>
              <div style={{ fontWeight: 700, color: '#0F172A' }}>
                {isEn ? 'Create new evaluation run · Uses 1 AI credit' : 'Tạo lượt đánh giá mới · Dùng 1 lượt AI'}
              </div>
              <div>
                {isEn
                  ? <>On confirmation, the system will <strong>create a new evaluation run</strong> and <strong>deduct 1 credit from your plan</strong>.</>
                  : <>Khi xác nhận, hệ thống sẽ <strong>tạo một lượt đánh giá mới</strong> và <strong>trừ 1 lượt trong hạn mức gói</strong>.</>}
                {quotaText ? <span style={{ color: '#6D28D9', fontWeight: 600 }}> ({quotaText})</span> : null}
              </div>
            </div>
          </div>

          {/* Footer 1 hàng gọn gàng */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 8,
              paddingTop: 7,
              marginTop: 2,
              borderTop: '1px solid #F1F5F9',
              flexWrap: 'wrap',
            }}
          >
            <Button onClick={onCancel}>
              {isEn ? 'Back to adjust' : 'Quay lại điều chỉnh'}
            </Button>
            <Button
              type="primary"
              disabled={data.eligibleCount === 0 && data.pendingDataCount === 0}
              onClick={onConfirm}
            >
              {isEn ? 'Confirm AI run · Use 1 credit' : 'Xác nhận chạy AI · Trừ 1 lượt'} <ArrowRightOutlined />
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
