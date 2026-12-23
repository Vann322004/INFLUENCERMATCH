import KpiProgress from './KpiProgress';
import EvidenceImages from './EvidenceImages';
import { Alert, App, Avatar, Button, Card, Checkbox, Collapse, Descriptions, Empty, Form, Input, Modal, Space, Spin, Tag, Typography } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { outcomeSourceLabel } from './lifecyclePresentation';
import { CheckCircleOutlined, DeleteOutlined, DownloadOutlined, EditOutlined, LinkOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { AlertCircle, Calendar, CheckCircle2, Clapperboard, ClipboardCheck, Film, History, Layers, Sparkles, Wallet } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import axios from 'axios';
import { collaborationService, uploadDraftVideo, type VideoUploadGrant } from '../../services/api/collaborationService';
import { getErrorMessage } from '../../services/apiClient';
import type {
  CollaborationDetail, CollaborationStatus, Deliverable, ExecutionSnapshot,
  Acceptance, OutcomeRevision, PaymentStatus, PostMetricCollection, RatioName, ReviewValues, SubmissionComment,
} from '../../types/api/collaboration.types';
import {
  channelLabel, currentPublication, formatDate, formatMoney, formatNumber, httpsRule, initialOutcome, initialFinance, financePayload, FinanceFields,
  gmvLabel, hasFinance, LegacyPlanFields, legacyPlanPayload, measurementFor, measurementMetric, metricLabels, metrics, OutcomeFields, outcomePayload,
  required, requiredText, ReviewFields, reviewPayload,
} from './ExecutionForms';
import type { FinanceForm, LegacyPlanForm, OutcomeForm } from './ExecutionForms';
import { FeesOverview, HttpsLink, OutcomeTable } from './OperationsTables';
import { acceptanceReadiness, sortDeliverables } from './collaborationProgress';
import { DraftVideoField, DraftVideoPlayer, formatVideoSize, MAX_DRAFT_VIDEO_FILES } from './DraftVideo';
import { formatTimestampFeedbackReason, resolveSubmissionUrls, resolveSubmissionVideos, sortSubmissionComments } from './videoFeedbackUtils';
import { OutcomeCollectionPicker, PostMetricsPanel } from './PostMetricsPanel';
import { buildStableCollectKey, resolveEffectiveCollectionId } from './automatedOutcomePreparation';
import { FlexibleLifecycleControls } from './FlexibleLifecycleControls';
import { buildCollaborationReportData, exportCollaborationXlsx } from './exportCollaborationXlsx';
import { emitRealtimeSync, useRealtimePageSync } from '../../hooks/useRealtimePageSync';
import { useRegisterCopilotContext } from '../../features/copilot';
import { DatePicker } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { disableFutureDate, disableFutureTime } from '../../components/common/FormDatePickers';
import './CollaborationPage.css';

type StatusTone = 'gray' | 'blue' | 'orange' | 'green' | 'red';
type StatusStyle = [label: string, tone: StatusTone];

const statuses: Record<CollaborationStatus, StatusStyle> = {
  PLANNED: ['Đã lên kế hoạch', 'gray'],
  IN_PROGRESS: ['Đang thực hiện', 'blue'],
  AWAITING_REVIEW: ['Đã nghiệm thu · Chờ hoàn tất', 'orange'],
  COMPLETED: ['Đã hoàn tất', 'green'],
  CANCELLED: ['Đã hủy', 'red'],
  TERMINATED: ['Đã kết thúc giữa chừng', 'orange'],
};

export function collaborationReadError(error: unknown) {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  if (status === 403) return { message: 'Bạn không có quyền xem hợp tác này.', retryable: false };
  if (status === 404) return { message: 'Không tìm thấy hợp tác.', retryable: false };
  return { message: getErrorMessage(error, 'Không tải được chi tiết hợp tác.'), retryable: true };
}

const unitStatuses: Record<Deliverable['status'], StatusStyle> = {
  PENDING: ['Chờ nộp', 'gray'],
  SUBMITTED: ['Chờ duyệt', 'orange'],
  CHANGES_REQUESTED: ['Yêu cầu sửa', 'red'],
  APPROVED: ['Đã duyệt', 'green'],
};

export const statusOptions = (Object.keys(statuses) as CollaborationStatus[]).map(value => ({ value, label: statuses[value][0] }));

function ColoredStatus({ style }: { style: StatusStyle }) {
  const [text, tone] = style;
  return <Tag className={`collab-status-tag collab-status-${tone}`}>{text}</Tag>;
}

export function StatusTag({ status }: { status: CollaborationStatus }) {
  return <ColoredStatus style={statuses[status] ?? [status, 'gray']} />;
}

export function RetryAlert({ error, retry }: { error: string; retry: () => void }) {
  return <Alert type="error" showIcon title={error} action={<Button size="small" onClick={retry}>Thử lại</Button>} />;
}

type ActionKind = 'start' | 'cancel' | 'setup' | 'submit' | 'approve' | 'changes'
  | 'publish' | 'exception' | 'outcome' | 'finance' | 'accept' | 'reopen' | 'review' | 'legacyReview';

const actionLabels: Record<ActionKind, string> = {
  start: 'Bắt đầu hợp tác', cancel: 'Hủy hợp tác', setup: 'Ghi kế hoạch thực thi',
  submit: 'Nộp bản nháp', approve: 'Phê duyệt', changes: 'Yêu cầu chỉnh sửa',
  publish: 'Báo bài đã đăng sớm', exception: 'Xác nhận ngoại lệ',
  outcome: 'Lưu số liệu', finance: 'Lưu tài chính', accept: 'Nghiệm thu', reopen: 'Mở lại nghiệm thu',
  review: 'Gửi đánh giá cuối', legacyReview: 'Đánh giá hợp tác cũ',
};

type Action = {
  kind: ActionKind;
  unit?: Deliverable;
  outcomeRevision?: number;
  editing?: boolean;
  prepareOutcomeAfterPublish?: boolean;
  preloadedCollections?: PostMetricCollection[];
  initialCollectionError?: string;
};

type ActionValues = OutcomeForm & FinanceForm & LegacyPlanForm & ReviewValues & {
  url: string;
  extraUrls?: string[];
  checklist: string[];
  sourceDescription?: string;
  receivedAt?: Dayjs;
};

const ratios: RatioName[] = ['roas', 'roi', 'cpm', 'cpe'];
const unavailable: Record<string, string> = {
  INCONSISTENT_MEASUREMENT_PERIOD: 'Kỳ đo chưa nhất quán',
  MISSING_INPUT: 'Thiếu đầu vào',
  INVALID_DENOMINATOR: 'Mẫu số không hợp lệ',
};

const ratioMeta: Record<RatioName, { label: string; hint: string }> = {
  roas: { label: 'ROAS', hint: 'Doanh thu GMV / Chi phí' },
  roi: { label: 'ROI', hint: 'Tỷ suất sinh lời ròng' },
  cpm: { label: 'CPM', hint: 'Chi phí / 1.000 lượt xem' },
  cpe: { label: 'CPE', hint: 'Chi phí / 1 tương tác' },
};

function OutcomeFinance({ outcome }: { outcome: OutcomeRevision }) {
  return <div className="finance-outcome-wrap">
    <div className="finance-kpi-grid-3">
      <div className="finance-kpi-tile">
        <span className="finance-kpi-label">Chi phí thực tế</span>
        <strong className="finance-kpi-val">{formatMoney(outcome.calculation.actualCost, outcome.payload.currency)}</strong>
        <small className="finance-kpi-hint">Tổng ngân sách đã chi cho Creator</small>
      </div>
      <div className="finance-kpi-tile">
        <span className="finance-kpi-label">{gmvLabel}</span>
        <strong className="finance-kpi-val">{formatMoney(outcome.payload.gmv, outcome.payload.currency)}</strong>
        <small className="finance-kpi-hint">Giá trị đơn hàng ghi nhận từ bài đăng</small>
      </div>
      <div className="finance-kpi-tile finance-kpi-tile--highlight">
        <span className="finance-kpi-label">Doanh thu</span>
        <strong className="finance-kpi-val" style={{ color: '#6D28D9' }}>{formatMoney(outcome.payload.revenue, outcome.payload.currency)}</strong>
        <small className="finance-kpi-hint">Doanh thu thuần Brand đối soát</small>
      </div>
    </div>

    <div className="finance-kpi-grid-4">
      {ratios.map(ratio => {
        const value = outcome.calculation[ratio];
        const reason = outcome.calculation[`${ratio}UnavailableReason`];
        const meta = ratioMeta[ratio];
        const exactTitle = value == null
          ? undefined
          : ratio === 'roi'
            ? `${formatNumber(value * 100)}%`
            : ratio === 'roas'
              ? `${formatNumber(value)}x`
              : `${formatNumber(value)} đ`;
        const formatted = value == null
          ? '—'
          : ratio === 'roi'
            ? `${formatNumber(value * 100)}%`
            : ratio === 'roas'
              ? `${formatNumber(value)}x`
              : Math.round(value) >= 1_000_000
                ? `${(value / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr đ`
                : `${Math.round(value).toLocaleString('vi-VN')} đ`;
        return (
          <div key={ratio} className="finance-kpi-tile finance-kpi-tile--ratio">
            <span className="finance-kpi-label">{meta.label}</span>
            <strong className="finance-kpi-val" title={exactTitle}>{formatted}</strong>
            <small className="finance-kpi-hint">
              {value == null && reason ? (unavailable[reason] ?? meta.hint) : meta.hint}
            </small>
          </div>
        );
      })}
    </div>

    {!!outcome.payload.costs?.length && (
      <div className="finance-cost-breakdown">
        <span className="finance-cost-breakdown-title">Chi tiết khoản chi đã xác nhận:</span>
        <ul>
          {outcome.payload.costs.map((cost, index) => (
            <li key={index}>{cost.description} · <strong>{formatMoney(cost.amount, outcome.payload.currency)}</strong></li>
          ))}
        </ul>
      </div>
    )}
    {outcome.payload.financialEvidence && <HttpsLink url={outcome.payload.financialEvidence}>Mở bằng chứng đối soát</HttpsLink>}
  </div>;
}

function AcceptanceHistory({ entries }: { entries: Acceptance[] }) {
  return <>{entries.map(entry => <p key={entry.id} style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>
    Nghiệm thu lúc {formatDate(entry.acceptedAt)}
    {entry.reopenedAt && <> · Mở lại lúc {formatDate(entry.reopenedAt)} · {entry.reopenReason}</>}
  </p>)}</>;
}

function OutcomeHistory({ snapshot, brand, label }: {
  snapshot: ExecutionSnapshot;
  brand: boolean;
  label: (unit: Deliverable) => string;
}) {
  const earlier = snapshot.outcomeRevisions.slice(0, -1).reverse();
  if (!earlier.length) return null;
  return (
    <Card
      className="collab-deliverables-card"
      styles={{ header: { background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' } }}
      title={`Lịch sử kết quả (${earlier.length})`}
    >
      <Collapse
        ghost
        size="small"
        className="collab-post-metrics-collapse"
        items={earlier.map(outcome => ({
          key: outcome.id,
          label: (
            <Space wrap size={8}>
              <strong>Phiên bản {outcome.revision}</strong>
              <Tag style={{ margin: 0 }}>{outcomeSourceLabel(outcome.calculation.metricSource || outcome.source)}</Tag>
              <span className="collab-muted">{formatDate(outcome.createdAt)}</span>
            </Space>
          ),
          children: (
            <Space orientation="vertical" className="execution-stack">
              {outcome.reason && <p style={{ margin: 0 }}>{outcome.reason}</p>}
              {outcome.payload.resultNote && <p style={{ margin: 0 }}>{outcome.payload.resultNote}</p>}
              {outcome.payload.posts.map(post => {
                const unit = snapshot.deliverables.find(d => d.id === post.deliverableId);
                return (
                  <Descriptions
                    key={post.deliverableId}
                    size="small"
                    bordered
                    column={{ xs: 1, sm: 2, lg: 3 }}
                    title={
                      <Space wrap>
                        <span>{unit ? label(unit) : 'Ấn phẩm'} · Bản {post.submissionRevision}</span>
                        {post.evidenceUrl && <HttpsLink url={post.evidenceUrl}>Bằng chứng</HttpsLink>}
                      </Space>
                    }
                    items={[
                      { key: 'period', label: 'Kỳ đo', children: `${formatDate(post.periodStart)} – ${formatDate(post.periodEnd)}` },
                      ...metrics.map(metric => ({ key: metric, label: metricLabels[metric], children: measurementMetric(post, metric) })),
                    ]}
                  />
                );
              })}
              {brand && <OutcomeFinance outcome={outcome} />}
              <AcceptanceHistory entries={snapshot.acceptances.filter(a => a.outcomeRevision === outcome.revision)} />
            </Space>
          ),
        }))}
      />
    </Card>
  );
}

function InsertTimestampFeedbackHelper({ comments, videoCount = 1 }: { comments: SubmissionComment[]; videoCount?: number }) {
  const form = Form.useFormInstance<ActionValues>();
  if (!comments.length) return null;
  const sorted = sortSubmissionComments(comments);
  return <div className="video-feedback-reason-helper">
    <span>Đã gắn <strong>{sorted.length}</strong> góp ý theo mốc giờ trên bản nháp hiện hành.</span>
    <Button
      size="small"
      type="link"
      onClick={() => {
        const current = form.getFieldValue('reason') as string | undefined;
        form.setFieldsValue({ reason: formatTimestampFeedbackReason(sorted, current, videoCount) });
      }}
    >
      Chèn các mốc góp ý vào lý do
    </Button>
  </div>;
}

function DeliverableHistory({
  collaborationId,
  unit,
  brand,
  canComment,
  criteriaNode,
  onSubmissionCommentsChange,
}: {
  collaborationId: string;
  unit: Deliverable;
  brand: boolean;
  canComment: boolean;
  criteriaNode?: ReactNode;
  onSubmissionCommentsChange?: (submissionId: string, comments: SubmissionComment[]) => void;
}) {
  const [selectedSubId, setSelectedSubId] = useState<string>();
  const [selectedVideoIdx, setSelectedVideoIdx] = useState(0);
  if (!unit.submissions.length) {
    return (
      <div className="execution-stack">
        {criteriaNode}
        <div className="ux-empty-draft">
          <strong>Chưa có bản nháp nào được nộp cho hạng mục này.</strong>
          <span>Khi Nhà sáng tạo gửi bản nháp, video xem trước và khung duyệt sẽ hiển thị tại đây.</span>
        </div>
      </div>
    );
  }
  const sortedSubmissions = [...unit.submissions].sort((a, b) => b.revision - a.revision);
  const latestSubmission = sortedSubmissions[0];
  const activeSubmission = sortedSubmissions.find(sub => sub.id === selectedSubId) ?? latestSubmission;
  const activeVideos = resolveSubmissionVideos(activeSubmission);
  const activeUrls = resolveSubmissionUrls(activeSubmission);
  const activeVideo = activeVideos.find(v => v.index === selectedVideoIdx) ?? activeVideos[0];
  const decision = unit.reviews.find(r => r.submissionRevision === activeSubmission.revision);
  const publication = unit.publications.find(p => p.submissionRevision === activeSubmission.revision);
  const allowPinning = canComment && activeSubmission.id === latestSubmission.id;

  const provenanceFooter = (activeSubmission.sourceDescription || activeSubmission.source === 'BRAND_EXTERNAL') ? (
    <div className="ux-submission-provenance">
      {activeSubmission.sourceDescription && <span>Nguồn: {activeSubmission.sourceDescription}</span>}
      {activeSubmission.source === 'BRAND_EXTERNAL' && (
        <span>Nhận nội dung · {activeSubmission.receivedAt ? formatDate(activeSubmission.receivedAt) : 'Chưa ghi nhận'}</span>
      )}
    </div>
  ) : undefined;

  const decisionNode = decision ? (
    <div className={'ux-decision-banner ' + (decision.decision === 'APPROVE' ? 'is-approved' : 'is-changes')}>
      {decision.decision === 'APPROVE'
        ? <CheckCircle2 size={18} style={{ marginTop: 2, flexShrink: 0 }} aria-hidden="true" />
        : <AlertCircle size={18} style={{ marginTop: 2, flexShrink: 0 }} aria-hidden="true" />}
      <div className="ux-decision-banner-body">
        <div>
          <strong>{decision.decision === 'APPROVE' ? 'Đã phê duyệt bản nháp' : 'Yêu cầu chỉnh sửa'}</strong>
          {' · '}
          <span>{formatDate(decision.createdAt)}</span>
        </div>
        {decision.reason && <p className="ux-decision-reason">{decision.reason}</p>}
        {decision.decision === 'APPROVE' && decision.checklist.length > 0 && (
          <p className="ux-decision-reason">
            Đạt đủ {decision.checklist.length} tiêu chí kiểm duyệt &amp; nghiệm thu.
          </p>
        )}
      </div>
    </div>
  ) : null;

  const inspectorTopNode = (decisionNode || criteriaNode) ? (
    <>
      {decisionNode}
      {criteriaNode}
    </>
  ) : undefined;

  return (
    <div className="ux-submission-section">
      <div className="ux-version-bar">
        <div className="ux-version-pills" role="tablist" aria-label="Phiên bản bản nháp">
          {sortedSubmissions.map(sub => {
            const subDecision = unit.reviews.find(r => r.submissionRevision === sub.revision);
            const dotClass = subDecision
              ? subDecision.decision === 'APPROVE' ? 'is-approved' : 'is-changes'
              : 'is-pending';
            const subVideosCount = resolveSubmissionVideos(sub).length;
            const commentCount = sub.comments?.length ?? 0;
            const isSelected = sub.id === activeSubmission.id;
            return (
              <button
                key={sub.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={'ux-version-pill' + (isSelected ? ' active' : '')}
                onClick={() => {
                  setSelectedSubId(sub.id);
                  setSelectedVideoIdx(0);
                }}
              >
                <span className={`ux-version-dot ${dotClass}`} aria-hidden="true" />
                <span>
                  Bản {sub.revision}
                  {sub.id === latestSubmission.id ? ' · Hiện hành' : ''}
                  {subVideosCount > 1 ? ` · ${subVideosCount} video` : ''}
                </span>
                {commentCount > 0 && <span className="ux-version-comment-count">{commentCount}</span>}
              </button>
            );
          })}
        </div>

        <div className="ux-submission-provenance">
          <span>
            {activeSubmission.source === 'CREATOR_PORTAL' ? 'Nhà sáng tạo nộp' : 'Thương hiệu ghi nhận bên ngoài'}
            {' · '}
            {formatDate(activeSubmission.createdAt)}
          </span>
        </div>
      </div>

      {activeVideo ? (
        <DraftVideoPlayer
          key={`${activeSubmission.id}:${activeVideo.index}`}
          name={activeVideo.fileName}
          size={activeVideo.sizeBytes}
          videoIndex={activeVideo.index}
          videoCount={activeVideos.length}
          videoSelectorNode={activeVideos.length > 1 ? (
            <div className="ux-multi-video-strip" role="tablist" aria-label="Danh sách video trong bản nháp">
              {activeVideos.map((clip, clipPos) => {
                const isClipActive = clip.index === activeVideo.index;
                const clipComments = (activeSubmission.comments ?? []).filter(c => (c.videoIndex ?? 0) === clip.index).length;
                return (
                  <button
                    key={clip.index}
                    type="button"
                    role="tab"
                    aria-selected={isClipActive}
                    className={'ux-multi-video-chip' + (isClipActive ? ' active' : '')}
                    onClick={() => setSelectedVideoIdx(clip.index)}
                    title={`${clip.fileName}${clip.sizeBytes != null ? ` (${formatVideoSize(clip.sizeBytes)})` : ''}`}
                  >
                    <Film size={13} aria-hidden="true" />
                    <span className="ux-multi-video-chip-order">Video {clipPos + 1}</span>
                    <span className="ux-multi-video-chip-name">{clip.fileName}</span>
                    {clipComments > 0 && <span className="ux-version-comment-count">{clipComments}</span>}
                  </button>
                );
              })}
            </div>
          ) : undefined}
          request={signal => collaborationService.video(collaborationId, unit.id, activeSubmission.id, signal, activeVideo.index)}
          initialComments={activeSubmission.comments}
          loadComments={signal => collaborationService.submissionComments(collaborationId, unit.id, activeSubmission.id, signal)}
          addComment={(body, key) => collaborationService.addSubmissionComment(collaborationId, unit.id, activeSubmission.id, body, key)}
          canComment={allowPinning}
          brand={brand}
          unitStatus={unit.status}
          inspectorTopNode={inspectorTopNode}
          mediaFooterNode={provenanceFooter}
          onCommentsChange={updated => onSubmissionCommentsChange?.(activeSubmission.id, updated)}
        />
      ) : (
        <div className="ux-video-studio-wrap">
          <div className={'ux-video-studio' + (inspectorTopNode ? ' has-inspector-col' : '')}>
            <div className="ux-video-media-col">
              {activeUrls.map((draftUrl, urlIdx) => (
                <div key={`${draftUrl}-${urlIdx}`} className="ux-draft-link-card">
                  <div className="ux-draft-link-meta">
                    <span className="ux-draft-link-icon" aria-hidden="true">
                      <LinkOutlined />
                    </span>
                    <div className="ux-draft-link-text">
                      <strong>{activeUrls.length > 1 ? `Link video nháp ${urlIdx + 1}` : 'Link bản nháp đã nộp'}</strong>
                      <span title={draftUrl}>{draftUrl}</span>
                    </div>
                  </div>
                  <HttpsLink url={draftUrl}>Mở bản nháp xem trước</HttpsLink>
                </div>
              ))}
              {provenanceFooter}
            </div>
            {inspectorTopNode && (
              <div className="ux-video-inspector-col">
                {inspectorTopNode}
              </div>
            )}
          </div>
        </div>
      )}

      {publication && (publication.earlyPublication || publication.source === 'BRAND_EXTERNAL' || publication.exceptionReason) && (
        <Space wrap>
          {publication.source === 'BRAND_EXTERNAL' && (
            <span className="collab-muted">
              Brand ghi nhận bên ngoài · {publication.sourceDescription} · {publication.receivedAt ? formatDate(publication.receivedAt) : 'Chưa ghi nhận'}
            </span>
          )}
          {publication.earlyPublication && (
            <Tag color={publication.exceptionAcknowledged ? 'default' : 'warning'}>
              {publication.exceptionAcknowledged ? 'Ngoại lệ đã xác nhận' : 'Đăng trước khi duyệt'}
            </Tag>
          )}
          {publication.exceptionReason && <span className="collab-muted">{publication.exceptionReason}</span>}
        </Space>
      )}
    </div>
  );
}

const tabs = [
  { value: 'progress', label: 'Công việc', icon: <ClipboardCheck size={15} strokeWidth={2} aria-hidden="true" /> },
  { value: 'kpi', label: 'Bài đăng & kết quả', icon: <Clapperboard size={15} strokeWidth={2} aria-hidden="true" /> },
  { value: 'finance', label: 'Chi phí & nghiệm thu', icon: <Wallet size={15} strokeWidth={2} aria-hidden="true" /> },
  { value: 'history', label: 'Lịch sử', icon: <History size={15} strokeWidth={2} aria-hidden="true" /> },
] as const;

type CollaborationTab = typeof tabs[number]['value'];

const TAB_INDEX: Record<CollaborationTab, number> = {
  progress: 0,
  kpi: 1,
  finance: 2,
  history: 3,
};

function snapshotFingerprint(s: ExecutionSnapshot): string {
  return JSON.stringify([
    s.status,
    s.executionRevision,
    s.dealRevision,
    s.assignmentStatus,
    s.campaignStatus,
    s.econtractPending,
    s.hasFinalContract,
    s.review?.id ?? null,
    (s.exitRequests ?? []).map(e => [e.id, e.resolution ?? null, e.resolvedAt ?? null]),
    s.outcomeRevisions.map(o => [o.revision, o.calculation.actualCost, o.payload.gmv, o.payload.revenue]),
    s.acceptances.map(a => [a.id, a.outcomeRevision, a.reopenedAt]),
    s.deliverables.map(d => [
      d.id,
      d.status,
      d.revision,
      d.submissionRevision,
      d.revisionRounds,
      d.reviews.length,
      d.publications.map(p => [p.id, p.url, p.exceptionAcknowledged]),
      d.submissions.map(sub => [sub.id, sub.revision, sub.comments?.length ?? 0]),
    ]),
  ]);
}

const PAYMENT_STATUS_META: Record<PaymentStatus, { label: string; color: string }> = {
  PENDING: { label: 'Chờ thanh toán', color: 'default' },
  BRAND_REPORTED: { label: 'Thương hiệu đã báo chuyển khoản', color: 'processing' },
  PARTIALLY_PAID: { label: 'Đã thanh toán một phần', color: 'warning' },
  PAID: { label: 'Nhà sáng tạo xác nhận đã nhận', color: 'success' },
  DISPUTED: { label: 'Nhà sáng tạo báo chưa nhận được tiền', color: 'error' },
  FAILED: { label: 'Thanh toán thất bại', color: 'error' },
  REFUNDED: { label: 'Đã hoàn tiền', color: 'default' },
};

function OffPlatformPaymentCard({
  snapshot,
  brand,
  disabled,
  onUpdated,
}: {
  snapshot: ExecutionSnapshot;
  brand: boolean;
  disabled: boolean;
  onUpdated: (next: ExecutionSnapshot) => void;
}) {
  const { message } = App.useApp();
  const [submitting, setSubmitting] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [reportForm] = Form.useForm<{ reference?: string; note?: string }>();
  const [disputeForm] = Form.useForm<{ note: string }>();

  if (['CANCELLED', 'TERMINATED'].includes(snapshot.status)) return null;
  const readyForPayment = ['AWAITING_REVIEW', 'COMPLETED'].includes(snapshot.status);
  const paymentStatus: PaymentStatus = snapshot.paymentStatus ?? 'PENDING';
  const meta = readyForPayment
    ? (PAYMENT_STATUS_META[paymentStatus] ?? PAYMENT_STATUS_META.PENDING)
    : { label: 'Chờ nghiệm thu', color: 'default' };
  const canBrandReport = readyForPayment && brand && ['PENDING', 'DISPUTED', 'PARTIALLY_PAID', 'FAILED'].includes(paymentStatus);
  const canCreatorRespond = readyForPayment && !brand && paymentStatus === 'BRAND_REPORTED';

  const submitReport = async (values: { reference?: string; note?: string }) => {
    setSubmitting(true);
    try {
      const next = await collaborationService.reportPayment(snapshot.id, values, `pay-rep-${snapshot.id}-${Date.now()}`);
      onUpdated(next);
      setReportOpen(false);
      reportForm.resetFields();
      message.success('Đã thông báo chuyển khoản cho Nhà sáng tạo.');
    } catch (error) {
      message.error(getErrorMessage(error, 'Không thể ghi nhận thông báo thanh toán.'));
    } finally {
      setSubmitting(false);
    }
  };

  const submitConfirm = async (received: boolean, note?: string) => {
    setSubmitting(true);
    try {
      const next = await collaborationService.confirmPayment(
        snapshot.id,
        { received, note },
        `pay-cfm-${snapshot.id}-${Date.now()}`,
      );
      onUpdated(next);
      setDisputeOpen(false);
      disputeForm.resetFields();
      message.success(received ? 'Đã xác nhận nhận đủ thanh toán.' : 'Đã gửi phản hồi chưa nhận được tiền.');
    } catch (error) {
      message.error(getErrorMessage(error, 'Không thể cập nhật xác nhận thanh toán.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card
      size="small"
      className="collab-sidebar-payment-card"
      title={
        <div className="collab-sidebar-payment-head">
          <span>Thanh toán trực tiếp</span>
          <Tag color={meta.color} style={{ margin: 0 }}>{meta.label}</Tag>
        </div>
      }
    >
      <div className="collab-sidebar-payment-body">
        <div className="collab-sidebar-payment-box">
          <div className="collab-sidebar-payment-row">
            <span>Thù lao hợp đồng</span>
            <strong>{formatMoney(snapshot.agreedFee, snapshot.currency).replace(/\s*VND$/, ' đ')}</strong>
          </div>
          <div className="collab-sidebar-payment-row">
            <span>Hình thức</span>
            <strong>Chuyển khoản trực tiếp</strong>
          </div>
        </div>
        <Typography.Text type="secondary" style={{ fontSize: 12, lineHeight: 1.5 }}>
          {readyForPayment
            ? 'Chuyển khoản trực tiếp theo hợp đồng. Trạng thái này tách biệt với nghiệm thu và dữ liệu M1.'
            : 'Chuyển khoản trực tiếp theo hợp đồng. Xác nhận thanh toán sẽ mở sau khi hoàn tất nghiệm thu.'}
        </Typography.Text>
        <div className="collab-sidebar-payment-actions">
          {canBrandReport && (
            <Button type="primary" block disabled={disabled || submitting} onClick={() => setReportOpen(true)}>
              Báo đã thanh toán
            </Button>
          )}
          {canCreatorRespond && (
            <>
              <Button type="primary" block loading={submitting} disabled={disabled} onClick={() => void submitConfirm(true)}>
                Xác nhận đã nhận tiền
              </Button>
              <Button danger block disabled={disabled || submitting} onClick={() => setDisputeOpen(true)}>
                Chưa nhận được tiền
              </Button>
            </>
          )}
        </div>
      </div>

      <Modal
        title="Thông báo đã thanh toán ngoài hệ thống"
        open={reportOpen}
        onCancel={() => { if (!submitting) setReportOpen(false); }}
        onOk={() => reportForm.submit()}
        okText="Xác nhận đã chuyển"
        cancelText="Hủy"
        confirmLoading={submitting}
        destroyOnHidden
      >
        <Form form={reportForm} layout="vertical" onFinish={values => void submitReport(values)}>
          <Form.Item name="reference" label="Mã giao dịch / Số bút toán (tuỳ chọn)" rules={[{ max: 200 }]}>
            <Input placeholder="VD: FT2635100123" />
          </Form.Item>
          <Form.Item name="note" label="Ghi chú chuyển khoản (tuỳ chọn)" rules={[{ max: 500 }]}>
            <Input.TextArea rows={3} placeholder="VD: Đã chuyển khoản 100% thù lao qua Vietcombank" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Báo chưa nhận được thanh toán"
        open={disputeOpen}
        onCancel={() => { if (!submitting) setDisputeOpen(false); }}
        onOk={() => disputeForm.submit()}
        okText="Gửi phản hồi"
        okButtonProps={{ danger: true }}
        cancelText="Đóng"
        confirmLoading={submitting}
        destroyOnHidden
      >
        <Form form={disputeForm} layout="vertical" onFinish={values => void submitConfirm(false, values.note)}>
          <Form.Item
            name="note"
            label="Lý do / Chi tiết đối soát"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập lý do chưa nhận được tiền.' }, { max: 500 }]}
          >
            <Input.TextArea rows={3} placeholder="VD: Kiểm tra sao kê đến 17:00 chưa thấy khoản chuyển." />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

export default function CollaborationExecutionPanel({ summary, brand, permissions, onReviewCompleted, showResults, contractReady, contractSection }: {
  summary: CollaborationDetail;
  brand: boolean;
  permissions: ReadonlySet<string>;
  onReviewCompleted: (campaignId: string) => void;
  showResults?: boolean;
  contractReady?: boolean;
  contractSection?: ReactNode;
}) {
  const id = summary.id;
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [snapshot, setSnapshot] = useState<ExecutionSnapshot>();
  const [loadError, setLoadError] = useState<ReturnType<typeof collaborationReadError>>();
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action>();
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [failure, setFailure] = useState('');
  const [refreshed, setRefreshed] = useState(false);
  const [videoFiles, setVideoFiles] = useState<File[]>([]);
  const [uploadPercent, setUploadPercent] = useState<number>();
  const [uploadStatusText, setUploadStatusText] = useState<string>();
  const videoUploads = useRef<Map<File, { revision: number; grant: VideoUploadGrant; uploaded: boolean }>>(new Map());
  const uploadRequest = useRef<AbortController>(null);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const publishOnlyRef = useRef(false);
  const selectedObservationRef = useRef<PostMetricCollection | undefined>(undefined);
  const pending = useRef(false);
  const deliverablesRef = useRef<HTMLDivElement>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string>();
  const [tabState, setTabState] = useState<{ active: CollaborationTab; direction: 1 | -1 }>(() => ({
    active: showResults ? 'kpi' : 'progress',
    direction: 1,
  }));
  const [hoveredTab, setHoveredTab] = useState<CollaborationTab | null>(null);
  const tabButtonRefs = useRef<Partial<Record<CollaborationTab, HTMLButtonElement | null>>>({});
  const shouldReduceMotion = useReducedMotion();
  const tab = tabState.active;
  const tabDirection = tabState.direction;

  const selectTab = useCallback((next: CollaborationTab) => {
    setTabState(prev => {
      if (prev.active === next) return prev;
      const dir: 1 | -1 = TAB_INDEX[next] >= TAB_INDEX[prev.active] ? 1 : -1;
      return { active: next, direction: dir };
    });
    requestAnimationFrame(() => {
      tabButtonRefs.current[next]?.scrollIntoView({
        behavior: shouldReduceMotion ? 'auto' : 'smooth',
        inline: 'nearest',
        block: 'nearest',
      });
    });
  }, [shouldReduceMotion]);

  useEffect(() => { if (showResults) selectTab('kpi'); }, [showResults, selectTab]);
  const legacyOutcome = snapshot?.executionSource === 'LEGACY' && snapshot.status === 'COMPLETED'
    ? summary.outcome : undefined;
  const manage = brand && permissions.has('MANAGE_OWN_COLLABORATION');
  const canRespond = !brand && permissions.has('RESPOND_OWN_COOPERATION');
  const canReadDeal = manage && permissions.has('MANAGE_OWN_RELATIONSHIP');
  const canRecord = brand && permissions.has('RECORD_OWN_OUTCOME');
  const canReview = brand && permissions.has('RECORD_OWN_CREATOR_REVIEW');

  const silentSyncController = useRef<AbortController | null>(null);
  const activeIdRef = useRef(id);

  useEffect(() => {
    activeIdRef.current = id;
    return () => {
      activeIdRef.current = '';
      silentSyncController.current?.abort();
      silentSyncController.current = null;
    };
  }, [id]);

  const read = useCallback(async (isCurrent: () => boolean = () => true) => {
    silentSyncController.current?.abort();
    silentSyncController.current = null;
    setLoading(true);
    setLoadError(undefined);
    try {
      const current = await collaborationService.execution(id);
      if (!isCurrent()) return false;
      setSnapshot(current);
      return isCurrent();
    } catch (error) {
      if (isCurrent()) {
        setSnapshot(undefined);
        setLoadError(collaborationReadError(error));
      }
      return false;
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [id]);

  const silentRead = useCallback(async () => {
    if (pending.current || silentSyncController.current || activeIdRef.current !== id) return;
    const controller = new AbortController();
    silentSyncController.current = controller;
    try {
      const next = await collaborationService.execution(id, controller.signal);
      if (controller.signal.aborted || pending.current || activeIdRef.current !== id) return;
      setSnapshot(prev => {
        if (!prev) return next;
        return snapshotFingerprint(prev) === snapshotFingerprint(next) ? prev : next;
      });
      setLoadError(undefined);
    } catch {
      // Keep current rendered snapshot untouched on background sync hiccups
    } finally {
      if (silentSyncController.current === controller) {
        silentSyncController.current = null;
      }
    }
  }, [id]);

  useEffect(() => {
    let current = true;
    void read(() => current);
    return () => { current = false; };
  }, [read]);

  const isActiveLifecycle = !snapshot || !['COMPLETED', 'CANCELLED', 'TERMINATED'].includes(snapshot.status);
  useRealtimePageSync(
    () => { if (!action && !busy) void silentRead(); },
    !busy && !action && isActiveLifecycle,
    { pollIntervalMs: 4000, syncOnFocus: true },
  );

  useEffect(() => () => uploadRequest.current?.abort(), []);

  const latest = snapshot?.outcomeRevisions[snapshot.outcomeRevisions.length - 1];
  const accepted = snapshot?.acceptances.find(a => !a.reopenedAt);
  const awaitingReview = snapshot?.status === 'AWAITING_REVIEW';
  const acceptedOutcome = snapshot?.outcomeRevisions.find(outcome => outcome.revision === accepted?.outcomeRevision);
  const canSendReview = canReview && awaitingReview && !!acceptedOutcome && !snapshot?.review;
  const planned = snapshot?.status === 'PLANNED';
  const brandManaged = brand && snapshot?.managementMode === 'BRAND_MANAGED';
  const canManagePlannedDeal = planned && canReadDeal && !!snapshot?.dealId && snapshot.dealRevision != null;
  const canCancel = canManagePlannedDeal && !snapshot?.hasFinalContract && !contractReady;
  const contractPending = snapshot?.econtractPending === true && !contractReady;
  const canStart = canManagePlannedDeal && !contractPending && snapshot.campaignStatus === 'ACTIVE' && (brandManaged || snapshot.assignmentStatus === 'READY');
  const publishedUnits = snapshot?.deliverables.filter(unit => !!currentPublication(unit)) ?? [];
  const canSaveFinance = !!latest?.payload.posts.length && latest.payload.posts.every(post =>
    publishedUnits.some(unit => unit.id === post.deliverableId && unit.submissionRevision === post.submissionRevision));
  const inProgress = snapshot?.status === 'IN_PROGRESS' && snapshot.campaignStatus === 'ACTIVE';
  const canPost = inProgress && (brand ? manage : canRespond);
  const readiness = snapshot ? acceptanceReadiness(snapshot, latest) : undefined;
  const canAccept = !!readiness && readiness.issues.length === 0;
  const channels = summary.channels ?? [];
  const label = (unit: Deliverable) => {
    const channel = channels.find(item => item.creatorId === unit.creatorId);
    const sameType = snapshot?.deliverables.filter(item => item.contentType === unit.contentType && item.creatorId === unit.creatorId);
    const number = sameType && sameType.length > 1 ? ' #' + (sameType.indexOf(unit) + 1) : '';
    return unit.contentType + number + (channel ? ' · ' + channelLabel(channel) : '');
  };

  const startAction = useCallback((next: Action) => {
    attempt.current = null;
    publishOnlyRef.current = false;
    selectedObservationRef.current = undefined;
    videoUploads.current.clear();
    setVideoFiles([]);
    setUploadPercent(undefined);
    setUploadStatusText(undefined);
    setFailure('');
    setConflict(false);
    setRefreshed(false);
    setAction(next.kind === 'outcome' ? { ...next, outcomeRevision: latest?.revision } : next);
  }, [latest?.revision]);

  function actionStillValid(current: ExecutionSnapshot, target: Action) {
    const unit = current.deliverables.find(item => item.id === target.unit?.id);
    if (target.unit && (!unit || unit.submissionRevision !== target.unit.submissionRevision)) return false;
    switch (target.kind) {
      case 'start':
        return canStart;
      case 'cancel':
        return canCancel;
      case 'setup':
        return manage && current.executionSource === 'LEGACY' && ['PLANNED', 'IN_PROGRESS'].includes(current.status);
      case 'submit':
        return canPost && !!unit && unit.status !== 'SUBMITTED';
      case 'approve':
        return inProgress && manage && unit?.status === 'SUBMITTED';
      case 'changes':
        return inProgress && manage && unit?.status === 'SUBMITTED' && unit.revisionRounds < unit.maxRevisionRounds;
      case 'publish':
        return canPost && !!unit?.submissionRevision && !currentPublication(unit);
      case 'exception': {
        const post = unit && currentPublication(unit);
        return inProgress && manage && !!post?.earlyPublication && !post.exceptionAcknowledged;
      }
      case 'outcome':
        return canPost && (!brand || canRecord) && unit?.status === 'APPROVED'
          && target.outcomeRevision === latest?.revision
          && !!measurementFor(latest?.payload, unit) === target.editing
          && currentPublication(unit)?.url === currentPublication(target.unit!)?.url;
      case 'finance':
        return inProgress && canRecord && canSaveFinance && latest?.revision === target.outcomeRevision;
      case 'accept':
        return inProgress && canRecord && !!latest && canAccept && target.outcomeRevision === latest.revision;
      case 'reopen':
        return canRecord && current.status === 'AWAITING_REVIEW' && accepted?.outcomeRevision === target.outcomeRevision;
      case 'review':
        return canSendReview && acceptedOutcome.revision === target.outcomeRevision;
      case 'legacyReview':
        return canReview && current.status === 'COMPLETED' && current.executionSource === 'LEGACY' && legacyOutcome && !current.review;
    }
  }

  const allowed = !!(action && snapshot && actionStillValid(snapshot, action));
  const videoSubmission = action?.kind === 'submit' && !brand && snapshot?.videoSubmissionRequired;

  async function prepareDrafts(unit: Deliverable, files: File[]): Promise<string[]> {
    const controller = new AbortController();
    uploadRequest.current = controller;
    const totalBytes = Math.max(1, files.reduce((sum, item) => sum + item.size, 0));
    let completedBytes = 0;
    const ids: string[] = [];

    for (let idx = 0; idx < files.length; idx++) {
      const file = files[idx];
      let saved = videoUploads.current.get(file);
      if (
        !saved
        || saved.revision !== unit.revision
        || (!saved.uploaded && Date.parse(saved.grant.expiresAt) <= Date.now())
      ) {
        setUploadStatusText(
          files.length > 1
            ? `Đang khởi tạo phiên tải video ${idx + 1}/${files.length} · ${file.name}…`
            : 'Đang khởi tạo phiên tải video…',
        );
        const grant = await collaborationService.prepareVideo(id, unit.id, {
          expectedRevision: unit.revision, fileName: file.name, sizeBytes: file.size,
        }, controller.signal);
        saved = { revision: unit.revision, grant, uploaded: false };
        videoUploads.current.set(file, saved);
      }
      if (!saved.uploaded) {
        const baseBytes = completedBytes;
        setUploadPercent(Math.floor((baseBytes / totalBytes) * 100));
        await uploadDraftVideo(
          saved.grant,
          file,
          filePct => {
            const overall = Math.min(99, Math.floor(((baseBytes + (file.size * filePct) / 100) / totalBytes) * 100));
            setUploadPercent(overall);
            setUploadStatusText(
              files.length > 1
                ? `Đang tải video ${idx + 1}/${files.length} · ${file.name} (${filePct}%)…`
                : `Đang tải video (${filePct}%)…`,
            );
          },
          controller.signal,
        );
        saved.uploaded = true;
      }
      completedBytes += file.size;
      ids.push(saved.grant.uploadId);
    }

    setUploadPercent(100);
    setUploadStatusText('Đang xác nhận bản nộp…');
    return ids;
  }

  async function submit(values: ActionValues) {
    if (!snapshot || !action || !allowed || conflict || pending.current || loading
      || (videoSubmission && videoFiles.length === 0)) return;
    pending.current = true;
    setBusy(true);
    setFailure('');
    try {
      const revision = { expectedRevision: snapshot.executionRevision };
      const reason = values.reason?.trim() ?? '';
      const unit = snapshot.deliverables.find(item => item.id === action.unit?.id);
      const unitRevision = unit && { expectedRevision: unit.revision, submissionRevision: unit.submissionRevision };
      const keyFor = (body: object) => {
        const fingerprint = JSON.stringify(body);
        if (attempt.current?.fingerprint !== fingerprint) {
          attempt.current = { fingerprint, key: crypto.randomUUID() };
        }
        return attempt.current.key;
      };
      let result: ExecutionSnapshot | undefined;
      switch (action.kind) {
        case 'start':
        case 'cancel': {
          const body = {
            expectedRevision: snapshot.dealRevision!, reason: action.kind === 'cancel' ? reason : undefined,
          };
          await collaborationService.transition(snapshot.campaignId, snapshot.dealId!, action.kind, body, keyFor(body));
          break;
        }
        case 'setup': {
          const body = { ...revision, ...legacyPlanPayload(values) };
          result = await collaborationService.setup(id, body, keyFor(body));
          break;
        }
        case 'submit': {
          if (brand) {
            const body = {
              expectedRevision: unit!.revision, url: values.url.trim(),
              sourceDescription: values.sourceDescription?.trim(), receivedAt: values.receivedAt?.toISOString()
            };
            result = await collaborationService.submitExternal(id, unit!.id, body, keyFor(body));
            break;
          }
          if (videoSubmission && videoFiles.length > 0) {
            const uploadIds = await prepareDrafts(unit!, videoFiles);
            const body = uploadIds.length === 1
              ? { expectedRevision: unit!.revision, uploadId: uploadIds[0] }
              : { expectedRevision: unit!.revision, uploadId: uploadIds[0], uploadIds };
            result = await collaborationService.submit(id, unit!.id, body, keyFor(body));
          } else {
            const extra = (values.extraUrls ?? []).map(u => u?.trim()).filter((u): u is string => Boolean(u));
            const allUrls = Array.from(new Set([values.url.trim(), ...extra]));
            const body = allUrls.length > 1
              ? { expectedRevision: unit!.revision, url: allUrls[0], urls: allUrls, source: 'CREATOR_PORTAL' as const }
              : { expectedRevision: unit!.revision, url: allUrls[0], source: 'CREATOR_PORTAL' as const };
            result = await collaborationService.submit(id, unit!.id, body, keyFor(body));
          }
          break;
        }
        case 'approve':
        case 'changes': {
          const body = {
            ...unitRevision!,
            decision: action.kind === 'approve' ? 'APPROVE' as const : 'REQUEST_CHANGES' as const,
            completedChecklist: action.kind === 'approve' ? values.checklist : [],
            reason: action.kind === 'changes' ? reason : undefined,
          };
          result = await collaborationService.decide(id, unit!.id, body, keyFor(body));
          break;
        }
        case 'publish':
        case 'exception': {
          if (brand && action.kind === 'publish') {
            const body = { ...unitRevision!, url: values.url.trim(), sourceDescription: values.sourceDescription?.trim(), receivedAt: values.receivedAt?.toISOString() };
            result = await collaborationService.publishExternal(id, unit!.id, body, keyFor(body));
          } else {
            const body = {
              ...unitRevision!,
              url: action.kind === 'exception' ? currentPublication(unit!)!.url : values.url.trim(),
              acknowledgeException: action.kind === 'exception',
              exceptionReason: action.kind === 'exception' ? reason : undefined,
            };
            result = await collaborationService.publish(id, unit!.id, body, keyFor(body));
          }
          if (
            action.kind === 'publish'
            && action.prepareOutcomeAfterPublish
            && !publishOnlyRef.current
            && result
          ) {
            setSnapshot(result);
            emitRealtimeSync();
            const updatedUnit = result.deliverables.find(item => item.id === unit!.id);
            const createdPub = updatedUnit ? currentPublication(updatedUnit) : undefined;
            if (updatedUnit && createdPub) {
              let preloadedCollections: PostMetricCollection[] = [];
              let initialCollectionError = '';
              try {
                const collectKey = buildStableCollectKey(
                  id,
                  updatedUnit.id,
                  createdPub.id,
                  result.executionRevision,
                  0,
                );
                const raw = await collaborationService.collectPostMetrics(
                  id,
                  updatedUnit.id,
                  result.executionRevision,
                  collectKey,
                );
                preloadedCollections = Array.isArray(raw) ? raw : [raw];
              } catch (collectReason) {
                initialCollectionError = getErrorMessage(
                  collectReason,
                  brand
                    ? 'Đã ghi nhận link bài đăng, nhưng chưa thu thập được chỉ số tự động. Bạn có thể nhập thủ công bên dưới.'
                    : 'Đã nộp link bài đăng, nhưng chưa thu thập được chỉ số tự động. Bạn có thể nhập thủ công bên dưới.',
                );
              }
              const nextLatest = result.outcomeRevisions[result.outcomeRevisions.length - 1];
              attempt.current = null;
              publishOnlyRef.current = false;
              selectedObservationRef.current = preloadedCollections.find(
                item => item?.publicationId === createdPub.id && item.status === 'SUCCEEDED',
              );
              setAction({
                kind: 'outcome',
                unit: updatedUnit,
                outcomeRevision: nextLatest?.revision,
                editing: Boolean(measurementFor(nextLatest?.payload, updatedUnit)),
                preloadedCollections,
                initialCollectionError,
              });
              message.success(
                brand
                  ? 'Đã ghi nhận link bài đăng và chuẩn bị sẵn hồ sơ kết quả.'
                  : 'Đã nộp link bài đăng và chuẩn bị sẵn hồ sơ kết quả.',
              );
              return;
            }
          }
          break;
        }
        case 'outcome': {
          const effectiveCollectionId = selectedObservationRef.current
            ? resolveEffectiveCollectionId(values, values.unavailable, selectedObservationRef.current)
            : values.collectionId;
          const body = {
            ...revision,
            ...outcomePayload({ ...values, collectionId: effectiveCollectionId }, unit!),
            ...(brand ? { sourceDescription: values.sourceDescription?.trim(), receivedAt: values.receivedAt?.toISOString() } : {}),
          };
          result = brand ? await collaborationService.outcomeExternal(id, unit!.id, body, keyFor(body))
            : await collaborationService.saveDeliverableOutcome(id, unit!.id, body, keyFor(body));
          break;
        }
        case 'finance': {
          const body = { ...revision, ...financePayload(values) };
          result = await collaborationService.saveFinance(id, body, keyFor(body));
          break;
        }
        case 'accept': {
          const body = { ...revision, outcomeRevision: action.outcomeRevision! };
          result = await collaborationService.accept(id, body, keyFor(body));
          break;
        }
        case 'reopen': {
          const body = { ...revision, reason };
          result = await collaborationService.reopen(id, body, keyFor(body));
          break;
        }
        case 'review': {
          const body = { ...revision, ...reviewPayload(values), outcomeRevision: action.outcomeRevision! };
          result = await collaborationService.review(id, body, keyFor(body));
          if (result.status === 'COMPLETED') {
            message.success('Đã gửi đánh giá và hoàn tất hợp tác');
            onReviewCompleted(result.campaignId);
            return;
          }
          break;
        }
        case 'legacyReview': {
          const body = { ...revision, ...reviewPayload(values) };
          result = await collaborationService.reviewLegacy(id, body, keyFor(body));
          break;
        }
      }
      if (result) setSnapshot(result);
      emitRealtimeSync();
      const submittedDraftCount = videoSubmission
        ? videoFiles.length
        : 1 + (values.extraUrls?.filter(u => Boolean(u?.trim())).length ?? 0);
      message.success(
        action.kind === 'submit'
          ? (brand
            ? 'Đã ghi nhận nội dung nhận bên ngoài.'
            : submittedDraftCount > 1
              ? `Đã nộp ${submittedDraftCount} video bản nháp.`
              : 'Đã nộp bản nháp.')
          : action.kind === 'publish'
            ? (brand ? 'Đã ghi nhận link bài đăng.' : 'Đã nộp link bài đăng.')
            : 'Đã lưu thay đổi.',
      );
      if (action.kind === 'submit') {
        setVideoFiles([]);
        videoUploads.current.clear();
      }
      setAction(undefined);
      await read();
    } catch (error) {
      const changed = axios.isAxiosError(error) && error.response?.status === 409;
      setConflict(changed);
      setFailure(getErrorMessage(error, 'Thao tác chưa thành công. Vui lòng thử lại.'));
    } finally {
      uploadRequest.current = null;
      setUploadPercent(undefined);
      setUploadStatusText(undefined);
      pending.current = false;
      setBusy(false);
    }
  }

  function closeAction() {
    if (pending.current) return;
    setVideoFiles([]);
    videoUploads.current.clear();
    setAction(undefined);
  }

  const handleSubmissionCommentsChange = useCallback((unitId: string, submissionId: string, updated: SubmissionComment[]) => {
    setSnapshot(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        deliverables: prev.deliverables.map(item => item.id !== unitId ? item : {
          ...item,
          submissions: item.submissions.map(sub => sub.id !== submissionId ? sub : { ...sub, comments: updated }),
        }),
      };
    });
  }, []);

  const reviewUnit = action?.unit && snapshot?.deliverables.find(item => item.id === action.unit?.id);
  const latestReviewSub = reviewUnit?.submissions.length
    ? [...reviewUnit.submissions].sort((a, b) => b.revision - a.revision)[0]
    : undefined;
  const latestReviewComments = latestReviewSub?.comments ?? [];
  const latestReviewVideoCount = latestReviewSub ? resolveSubmissionVideos(latestReviewSub).length : 1;

  const ordered = sortDeliverables(snapshot?.deliverables ?? []);
  const selectedUnit = ordered.find(unit => unit.id === selectedUnitId) ?? ordered[0];

  useRegisterCopilotContext({
    domain: 'COLLABORATION_PERFORMANCE',
    workflow: 'WF-03',
    pageKey: brand ? '/collaboration/detail' : '/creator/bookings/detail',
    campaignId: snapshot?.campaignId ?? summary.campaignId,
    entityType: selectedUnit ? 'DELIVERABLE' : 'COLLABORATION',
    entityId: selectedUnit ? `${id}:${selectedUnit.id}` : id,
    label: summary.campaignName
      ? `Hợp tác & Nghiệm thu · ${summary.campaignName}`
      : 'Chi tiết Hợp tác & Nghiệm thu',
  });
  const financeButtonLabel = readiness?.hasPositiveCost ? 'Xác nhận chi phí' : 'Ghi tài chính';
  const openFinance = () => startAction({ kind: 'finance', outcomeRevision: latest?.revision, editing: hasFinance(latest?.payload) });
  const [excelPreviewOpen, setExcelPreviewOpen] = useState(false);
  const [excelPreviewTab, setExcelPreviewTab] = useState<'summary' | 'posts'>('summary');
  const [exportingXlsx, setExportingXlsx] = useState(false);

  const excelParams = snapshot ? {
    summary,
    snapshot,
    brand,
    statusLabel: statuses[snapshot.status]?.[0] ?? snapshot.status,
    channelsText: channels.map(channelLabel).join(', ') || summary.platform || '—',
    deliverableLabel: label,
    unitStatusLabel: (status: Deliverable['status']) => unitStatuses[status]?.[0] ?? status,
    latest,
    accepted,
  } : null;

  const excelPreviewData = excelPreviewOpen && excelParams ? buildCollaborationReportData(excelParams) : null;

  const handleExportXlsx = () => {
    if (!excelParams) return;
    setExcelPreviewTab('summary');
    setExcelPreviewOpen(true);
  };

  const confirmDownloadXlsx = async () => {
    if (!excelParams) return;
    setExportingXlsx(true);
    try {
      await exportCollaborationXlsx(excelParams);
    } catch {
      message.error('Không thể xuất file Excel. Vui lòng thử lại.');
      return;
    } finally {
      setExportingXlsx(false);
    }
    setExcelPreviewOpen(false);
    message.success('Đã tải file Excel (.xlsx)');
  };
  const canSetup = manage && snapshot?.executionSource === 'LEGACY' && channels.length > 0
    && ['PLANNED', 'IN_PROGRESS'].includes(snapshot.status);
  const canLegacyReview = canReview && !!legacyOutcome && !snapshot?.review;
  const reviewUnavailable = brand && awaitingReview && !snapshot.review
    ? !canReview ? 'Bạn chưa có quyền gửi đánh giá cuối.'
      : !acceptedOutcome ? 'Chưa có phiên bản kết quả đã nghiệm thu còn hiệu lực. Hãy tải lại để kiểm tra.' : undefined
    : undefined;

  function renderNextAction() {
    if (!snapshot || ['COMPLETED', 'CANCELLED', 'TERMINATED'].includes(snapshot.status)) return null;
    let title = 'Theo dõi tiến độ hợp tác';
    let description = '';
    let control: ReactNode;
    const openUnit = (unit: Deliverable) => {
      setSelectedUnitId(unit.id);
      selectTab('progress');
      setTimeout(() => {
        deliverablesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    };
    if (planned) {
      title = 'Hợp tác chưa bắt đầu';
      if (contractPending) { title = 'Chờ hợp đồng'; description = 'Cần lưu hợp đồng đã ký đủ hai bên trước khi bắt đầu.'; }
      else if (!brand) description = 'Thương hiệu sẽ bắt đầu hợp tác sau khi chiến dịch và người thực hiện đủ điều kiện.';
      else if (!brandManaged && snapshot.assignmentStatus !== 'READY') { description = snapshot.assignmentStatus === 'WAITING_FOR_ACCEPTANCE' ? 'Đang chờ nhà sáng tạo xác nhận nhận việc theo điều khoản đã chốt.' : 'Cần kiểm tra xác minh và quyền của nhà sáng tạo trước khi bắt đầu.'; control = <Button onClick={() => selectTab('progress')}>Xem điều kiện bắt đầu</Button>; }
      else if (snapshot.campaignStatus !== 'ACTIVE') { description = 'Chiến dịch cần được kích hoạt trước khi bắt đầu thực hiện.'; control = <Button onClick={() => navigate('/campaigns/detail', { state: { campaignId: snapshot.campaignId } })}>Xem chiến dịch</Button>; }
      else if (canStart) { title = 'Đã sẵn sàng thực hiện'; description = brandManaged ? 'Bắt đầu để thương hiệu ghi nhận nội dung nhận bên ngoài.' : 'Bắt đầu để nhà sáng tạo có thể nộp bản nháp.'; control = <Button type="primary" disabled={busy || loading} onClick={() => startAction({ kind: 'start' })}>Bắt đầu hợp tác</Button>; }
    } else if (awaitingReview) {
      title = 'Kết quả đã được nghiệm thu'; description = brand ? 'Bạn có thể đánh giá Nhà sáng tạo hoặc hoàn tất không đánh giá.' : 'Đang chờ thương hiệu hoàn tất hợp tác.';
    } else if (inProgress && brand) {
      const pendingUnit = ordered.find(unit => unit.status === 'SUBMITTED');
      const externalDraft = brandManaged && ordered.find(unit => ['PENDING', 'CHANGES_REQUESTED'].includes(unit.status));
      const externalResult = brandManaged && ordered.find(unit => unit.status === 'APPROVED' && !measurementFor(latest?.payload, unit));
      if (pendingUnit && manage) { title = 'Có bản nháp đang chờ bạn duyệt'; description = label(pendingUnit); control = <Button type="primary" onClick={() => openUnit(pendingUnit)}>Duyệt bản nháp</Button>; }
      else if (externalDraft && manage) { title = 'Ghi nhận nội dung nhận từ Nhà sáng tạo'; description = label(externalDraft); control = <Button type="primary" onClick={() => startAction({ kind: 'submit', unit: externalDraft })}>Ghi nhận nội dung</Button>; }
      else if (externalResult && manage) { title = 'Ghi nhận bài đăng và kết quả'; description = label(externalResult); control = <Button type="primary" disabled={!!currentPublication(externalResult) && !canRecord} onClick={() => startAction(currentPublication(externalResult) ? { kind: 'outcome', unit: externalResult, editing: false } : { kind: 'publish', unit: externalResult, prepareOutcomeAfterPublish: canRecord })}>{currentPublication(externalResult) ? 'Ghi nhận kết quả' : (canRecord ? 'Ghi nhận link và chuẩn bị kết quả' : 'Ghi nhận bài đăng')}</Button>; }
      else if (canAccept && canRecord && latest) { title = 'Đã đủ điều kiện nghiệm thu'; control = <Button type="primary" disabled={busy || loading} onClick={() => startAction({ kind: 'accept', outcomeRevision: latest.revision })}>Nghiệm thu kết quả</Button>; }
      else {
        const firstIssue = readiness?.issues?.[0];
        title = firstIssue?.unit ? 'Đang chờ hoàn tất ấn phẩm' : 'Theo dõi công việc còn lại';
        description = firstIssue
          ? (firstIssue.unit ? `${label(firstIssue.unit)}: ${firstIssue.message}` : firstIssue.message)
          : 'Xem ấn phẩm, kết quả đã ghi nhận và điều kiện nghiệm thu.';
        control = <Button onClick={() => selectTab('finance')}>Xem điều kiện nghiệm thu</Button>;
      }
    } else if (canPost) {
      const draft = ordered.find(unit => ['PENDING', 'CHANGES_REQUESTED'].includes(unit.status));
      const result = ordered.find(unit => unit.status === 'APPROVED' && !measurementFor(latest?.payload, unit));
      if (draft) { title = draft.status === 'CHANGES_REQUESTED' ? 'Có nội dung cần chỉnh sửa' : 'Bắt đầu nộp bản nháp'; description = label(draft); control = <Button type="primary" disabled={busy || loading} onClick={() => startAction({ kind: 'submit', unit: draft })}>{draft.status === 'CHANGES_REQUESTED' ? 'Nộp bản chỉnh sửa' : 'Nộp bản nháp'}</Button>; }
      else if (result && !currentPublication(result)) { title = 'Ấn phẩm đã duyệt, hãy nộp link bài đăng'; description = label(result); control = <Button type="primary" disabled={busy || loading} onClick={() => startAction({ kind: 'publish', unit: result, prepareOutcomeAfterPublish: true })}>Nộp link và chuẩn bị kết quả</Button>; }
      else if (result) { title = 'Đã nộp link bài đăng'; description = 'Bạn có thể lấy chỉ số công khai, rồi kiểm tra và lưu kết quả.'; control = <Button type="primary" disabled={busy || loading} onClick={() => startAction({ kind: 'outcome', unit: result, editing: false })}>Ghi nhận kết quả</Button>; }
      else { title = 'Đang chờ thương hiệu xử lý'; description = 'Bạn có thể xem lại bản nộp và kết quả đã khai báo bên dưới.'; }
    }
    return <section className="collab-next-action">
      <span className="collab-next-action-icon" aria-hidden="true">
        <Sparkles size={17} />
      </span>
      <div className="collab-next-action-body">
        <strong>{title}</strong>
        {description && <p>{description}</p>}
      </div>
      {control}
    </section>;
  }

  function renderDeliverable(unit: Deliverable, splitView: boolean) {
    const post = currentPublication(unit);
    const measurement = measurementFor(latest?.payload, unit);
    const buttons = (
      <Space wrap className="execution-actions">
        {canPost && unit.status !== 'SUBMITTED' && <Button type={unit.status === 'APPROVED' ? 'default' : 'primary'} disabled={loading}
          onClick={() => startAction({ kind: 'submit', unit })}>{brand ? (unit.status === 'APPROVED' ? 'Ghi nhận lại nội dung' : 'Ghi nhận nội dung từ bên ngoài') : (unit.status === 'CHANGES_REQUESTED' || unit.status === 'APPROVED' ? 'Nộp lại bản nháp' : 'Nộp bản nháp')}</Button>}
        {inProgress && manage && unit.status === 'SUBMITTED' && <>
          <Button type="primary" disabled={loading} onClick={() => startAction({ kind: 'approve', unit })}>Phê duyệt</Button>
          <Button danger={splitView} disabled={loading || unit.revisionRounds >= unit.maxRevisionRounds}
            onClick={() => startAction({ kind: 'changes', unit })}>Yêu cầu chỉnh sửa</Button>
          {unit.revisionRounds >= unit.maxRevisionRounds && <Typography.Text type="secondary">Đã hết lượt sửa.</Typography.Text>}
        </>}
        {canPost && unit.status !== 'APPROVED' && unit.submissionRevision > 0 && !post && <Button size="small" disabled={loading}
          onClick={() => startAction({ kind: 'publish', unit })}>
          Báo bài đã đăng sớm
        </Button>}
        {canPost && (!brand || canRecord) && unit.status === 'APPROVED' && post && <Button type="primary" disabled={loading || busy}
          onClick={() => startAction({ kind: 'outcome', unit, editing: !!measurement })}>
          {measurement ? 'Chỉnh sửa kết quả' : 'Nhập kết quả'}
        </Button>}
        {canPost && unit.status === 'APPROVED' && !post && <Button type="primary" disabled={loading || busy}
          onClick={() => startAction({ kind: 'publish', unit, prepareOutcomeAfterPublish: !brand || canRecord })}>
          {brand ? (canRecord ? 'Ghi nhận link và chuẩn bị kết quả' : 'Ghi nhận bài đăng') : 'Nộp link và chuẩn bị kết quả'}
        </Button>}
        {inProgress && manage && post?.earlyPublication && !post.exceptionAcknowledged && <Button disabled={loading}
          onClick={() => startAction({ kind: 'exception', unit })}>Xác nhận ngoại lệ</Button>}
      </Space>
    );

    return <section key={unit.id} className="ux-deliverable-workspace">
      <div className="ux-deliverable-head">
        <div>
          <div className="ux-deliverable-title-row">
            <strong className="ux-deliverable-title">{label(unit)}</strong>
            <ColoredStatus style={unitStatuses[unit.status] ?? [unit.status, 'gray']} />
          </div>
          <div className="ux-deliverable-submeta">
            <span className="ux-submeta-item">
              <Calendar size={13} aria-hidden="true" />
              <span>Hạn nộp {formatDate(unit.dueAt)}</span>
            </span>
            <span className="ux-submeta-item">
              <Layers size={13} aria-hidden="true" />
              <span>Đã dùng {unit.revisionRounds}/{unit.maxRevisionRounds} vòng sửa</span>
            </span>
          </div>
        </div>
        <div className="ux-deliverable-head-right">
          {post && <HttpsLink url={post.url}>Mở bài đăng chính thức</HttpsLink>}
          {splitView && buttons}
        </div>
      </div>

      <DeliverableHistory
        collaborationId={id}
        unit={unit}
        brand={brand}
        canComment={!!canPost}
        criteriaNode={unit.acceptanceChecklist.length > 0 ? (
          <div className="ux-criteria-box" aria-label="Tiêu chí nghiệm thu ấn phẩm">
            <div className="ux-criteria-box-head">
              <span className="ux-criteria-label">Tiêu chí nghiệm thu</span>
              <span className={`ux-criteria-pill ${unit.status === 'APPROVED' ? 'is-done' : ''}`}>
                {unit.status === 'APPROVED'
                  ? `Đạt ${unit.acceptanceChecklist.length}/${unit.acceptanceChecklist.length} tiêu chí`
                  : `${unit.acceptanceChecklist.length} tiêu chí`}
              </span>
            </div>
            <div className="ux-criteria-list">
              {unit.acceptanceChecklist.map(item => (
                <div key={item} className="ux-criteria-row">
                  <CheckCircle2 size={14} className={unit.status === 'APPROVED' ? 'is-done' : ''} aria-hidden="true" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        ) : undefined}
        onSubmissionCommentsChange={(submissionId, updated) => handleSubmissionCommentsChange(unit.id, submissionId, updated)}
      />
      {!splitView && <div className="execution-unit-footer">{buttons}</div>}
    </section>;
  }

  return <div className="execution-stack">
    {loadError && (loadError.retryable
      ? <RetryAlert error={loadError.message} retry={() => void read()} />
      : <Alert showIcon type="error" title={loadError.message} />)}
    {loading && !snapshot && <Spin />}
    {snapshot && <>
      <header className="collab-detail-heading">
        <div className="collab-hero-top">
          <div className="collab-hero-title-group">
            <h1 className="collab-main-title">Chi tiết hợp tác &amp; Nghiệm thu</h1>
            <StatusTag status={snapshot.status} />
            <span className="collab-mode-pill">
              {snapshot.managementMode === 'BRAND_MANAGED'
                ? 'Thương hiệu quản lý bên ngoài' : 'Cùng Nhà sáng tạo thực hiện'}
            </span>
          </div>
          <Space wrap className="collab-heading-actions">
            <Button size="small" icon={<ReloadOutlined />} aria-label="Tải lại" loading={loading} disabled={busy} onClick={() => void read()} />
            <Button size="small" icon={<DownloadOutlined />} disabled={loading} onClick={handleExportXlsx}>Xuất Excel (.xlsx)</Button>
            {canCancel && <Button size="small" danger disabled={loading || busy} onClick={() => startAction({ kind: 'cancel' })}>
              Hủy hợp tác
            </Button>}
            {canLegacyReview && <Button size="small" type="primary" disabled={loading || busy}
              onClick={() => startAction({ kind: 'legacyReview' })}>
              Đánh giá hợp tác cũ
            </Button>}
          </Space>
        </div>
        {summary.campaignName && <p className="collab-detail-subtitle">{summary.campaignName}</p>}
      </header>
      <KpiProgress data={snapshot} />
      {['LEGACY', 'BRAND_LEGACY_PLAN'].includes(snapshot.executionSource) && <Alert showIcon type="info"
        title="Hợp tác lịch sử" description={snapshot.executionSource === 'BRAND_LEGACY_PLAN'
          ? 'Kế hoạch do Brand ghi lại từ điều khoản cũ.'
          : 'Các lần nộp, duyệt và nghiệm thu chỉ hiển thị khi có dữ liệu đã lưu.'} />}
      <div className="collab-detail-workspace-grid">
        <div className="collab-detail-left-col">
          {<div className="collab-tabs-card">
            <LayoutGroup id={`collab-detail-tabs-${id}`}>
              <div
                className="collab-tabs-bar"
                role="tablist"
                aria-label="Mục chi tiết hợp tác"
                onMouseLeave={() => setHoveredTab(null)}
              >
                {tabs.map((item, idx) => {
                  const isActive = tab === item.value;
                  const approvedUnitsCount = ordered.filter(unit => unit.status === 'APPROVED').length;
                  const historyItemsCount = Math.max(0, snapshot.outcomeRevisions.length - 1) + (brand && snapshot.review ? 1 : 0);
                  const badgeText = item.value === 'progress' && ordered.length > 0
                    ? `${approvedUnitsCount}/${ordered.length}`
                    : item.value === 'kpi' && publishedUnits.length > 0
                      ? String(publishedUnits.length)
                      : item.value === 'history' && historyItemsCount > 0
                        ? String(historyItemsCount)
                        : null;
                  const badgeComplete = item.value === 'progress' && ordered.length > 0 && approvedUnitsCount === ordered.length;

                  return (
                    <motion.button
                      key={item.value}
                      ref={el => { tabButtonRefs.current[item.value] = el; }}
                      type="button"
                      role="tab"
                      id={`collab-tab-${item.value}`}
                      aria-selected={isActive}
                      aria-controls={`collab-tabpanel-${item.value}`}
                      tabIndex={isActive ? 0 : -1}
                      className={'collab-tab-btn' + (isActive ? ' active' : '')}
                      whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}
                      transition={{ type: 'spring', stiffness: 550, damping: 32 }}
                      onMouseEnter={() => setHoveredTab(item.value)}
                      onClick={() => selectTab(item.value)}
                      onKeyDown={event => {
                        let nextIdx: number | null = null;
                        if (event.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
                        else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
                        else if (event.key === 'Home') nextIdx = 0;
                        else if (event.key === 'End') nextIdx = tabs.length - 1;
                        if (nextIdx !== null) {
                          event.preventDefault();
                          const nextTab = tabs[nextIdx].value;
                          selectTab(nextTab);
                          tabButtonRefs.current[nextTab]?.focus();
                        }
                      }}
                    >
                      {hoveredTab === item.value && !isActive && (
                        <motion.span
                          layoutId="collab-detail-tab-hover"
                          className="collab-tab-hover-bg"
                          aria-hidden="true"
                          transition={shouldReduceMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 500, damping: 40 }}
                        />
                      )}
                      {isActive && (
                        <motion.span
                          layoutId="collab-detail-tab-pill"
                          className="collab-tab-active-pill"
                          aria-hidden="true"
                          transition={shouldReduceMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 380, damping: 32, mass: 0.9 }}
                        />
                      )}
                      <span className="collab-tab-btn-inner">
                        <span className="collab-tab-icon">{item.icon}</span>
                        <span className="collab-tab-label">{item.label}</span>
                        {badgeText && (
                          <span className={`collab-tab-count${badgeComplete && !isActive ? ' is-complete' : ''}`}>
                            {badgeText}
                          </span>
                        )}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </LayoutGroup>
            <div className="collab-tab-content-wrap">
              <AnimatePresence mode="wait" initial={false} custom={tabDirection}>
                <motion.div
                  key={tab}
                  id={`collab-tabpanel-${tab}`}
                  role="tabpanel"
                  aria-labelledby={`collab-tab-${tab}`}
                  className="collab-tab-panel"
                  custom={tabDirection}
                  variants={{
                    enter: (dir: number) => ({
                      opacity: 0,
                      x: shouldReduceMotion ? 0 : dir * 20,
                      filter: shouldReduceMotion ? 'none' : 'blur(2.5px)',
                    }),
                    center: {
                      opacity: 1,
                      x: 0,
                      filter: 'blur(0px)',
                      transition: shouldReduceMotion
                        ? { duration: 0.14 }
                        : { duration: 0.25, ease: [0.22, 1, 0.36, 1] },
                      transitionEnd: {
                        filter: 'none',
                        transform: 'none',
                      },
                    },
                    exit: (dir: number) => ({
                      opacity: 0,
                      x: shouldReduceMotion ? 0 : dir * -16,
                      filter: shouldReduceMotion ? 'none' : 'blur(2px)',
                      transition: shouldReduceMotion
                        ? { duration: 0.08 }
                        : { duration: 0.13, ease: [0.32, 0, 0.67, 0] },
                    }),
                  }}
                  initial="enter"
                  animate="center"
                  exit="exit"
                >
              {tab === 'progress' && (() => {
                const approvedCount = ordered.filter(unit => unit.status === 'APPROVED').length;
                let totalViews = 0;
                let totalLikes = 0;
                let totalComments = 0;
                let totalEngagements = 0;
                for (const unit of ordered) {
                  const m = measurementFor(latest?.payload, unit);
                  if (!m) continue;
                  totalViews += m.views ?? 0;
                  totalLikes += m.likes ?? 0;
                  totalComments += m.comments ?? 0;
                  totalEngagements += (m.likes ?? 0) + (m.comments ?? 0) + (m.shares ?? 0) + (m.clicks ?? 0);
                }
                const compactCount = (val: number) => {
                  if (val >= 1_000_000) return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(val / 1_000_000)} tr`;
                  if (val >= 1_000) return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(val / 1_000)}k`;
                  return new Intl.NumberFormat('vi-VN').format(val);
                };
                const erVal = totalViews > 0 ? (totalEngagements / totalViews) * 100 : null;
                const erText = erVal == null
                  ? '—'
                  : erVal >= 100
                    ? `${Math.round(erVal).toLocaleString('vi-VN')}%`
                    : `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(erVal)}%`;
                const cpmVal = totalViews > 0 && snapshot.agreedFee != null ? (snapshot.agreedFee / totalViews) * 1000 : null;
                const cpmText = cpmVal != null ? `${compactCount(Math.round(cpmVal))} đ` : '—';
                const viewSourceText = channels[0]?.username
                  ? `@${channels[0].username.replace(/^@/, '')}`
                  : (channels[0] ? channelLabel(channels[0]) : (summary.platform || 'Công khai'));

                return (
                  <>
                    <section className="ux-ops-strip ux-ops-strip-4" aria-label="Tiến độ thực hiện">
                      <div className="ux-ops-cell">
                        <span className="ux-ops-label">Ấn phẩm đạt chuẩn</span>
                        <strong className="ux-ops-val is-green">{ordered.length ? `${approvedCount}/${ordered.length}` : '—'}</strong>
                        <span className="ux-ops-sub is-green">{publishedUnits.length}/{ordered.length} đã đăng</span>
                      </div>
                      <div className="ux-ops-cell">
                        <span className="ux-ops-label">Lượt xem thực tế</span>
                        <strong className="ux-ops-val">{totalViews > 0 ? compactCount(totalViews) : '—'}</strong>
                        <span className="ux-ops-sub" title={channels[0] ? channelLabel(channels[0]) : undefined}>{viewSourceText}</span>
                      </div>
                      <div className="ux-ops-cell">
                        <span className="ux-ops-label">Tỷ lệ tương tác</span>
                        <strong className="ux-ops-val is-purple">{erText}</strong>
                        <span className="ux-ops-sub" title={totalLikes > 0 || totalComments > 0 ? `${compactCount(totalLikes)} thích · ${compactCount(totalComments)} bình luận` : undefined}>
                          {totalLikes > 0 || totalComments > 0 ? `${compactCount(totalEngagements)} tương tác` : 'Chưa có số liệu'}
                        </span>
                      </div>
                      <div className="ux-ops-cell">
                        <span className="ux-ops-label">Hiệu quả CPM</span>
                        <strong className="ux-ops-val">{cpmText}</strong>
                        <span className="ux-ops-sub">Trên 1.000 lượt xem</span>
                      </div>
                    </section>

                    {planned && canReadDeal && !loading && (
                      <>
                        {!snapshot.dealId && <Alert type="info" showIcon title="Chưa có Deal liên kết để bắt đầu hợp tác." />}
                        {!brandManaged && snapshot.assignmentStatus === 'WAITING_FOR_VERIFICATION' && <Alert type="info" showIcon title="Chờ nhà sáng tạo xác minh kênh." />}
                        {!brandManaged && snapshot.assignmentStatus === 'WAITING_FOR_ACCEPTANCE' && <Alert type="info" showIcon title="Chờ nhà sáng tạo xác nhận điều khoản." />}
                        {snapshot.assignmentStatus === 'NO_CONFIRMED_PROPOSAL' && <Alert type="warning" showIcon title="Hợp tác chưa có proposal đã chốt." />}
                        {(brandManaged || snapshot.assignmentStatus === 'READY') && snapshot.campaignStatus !== 'ACTIVE' && <Alert type="info" showIcon title="Chờ chiến dịch hoạt động." />}
                      </>
                    )}
                    {canSetup && (
                      <div>
                        <Button disabled={loading || busy} onClick={() => startAction({ kind: 'setup' })}>
                          Ghi kế hoạch thực thi
                        </Button>
                      </div>
                    )}
                  </>
                );
              })()}
              {tab === 'progress' && (
                !ordered.length ? (
                  <div className="ux-empty-draft">
                    <span>Chưa có ấn phẩm nào trong kế hoạch thực hiện.</span>
                  </div>
                ) : brand && ordered.length > 1 && selectedUnit ? (
                  <div ref={deliverablesRef} className="collab-review-grid">
                    <aside className="review-sidebar-card" aria-label="Danh sách ấn phẩm">
                      <strong className="sidebar-header-title">Danh sách ấn phẩm ({ordered.length})</strong>
                      <div className="deliverable-items-list">
                        {ordered.map(unit => (
                          <button
                            key={unit.id}
                            type="button"
                            className={'deliverable-card-item' + (unit.id === selectedUnit.id ? ' active' : '')}
                            aria-pressed={unit.id === selectedUnit.id}
                            onClick={() => setSelectedUnitId(unit.id)}
                          >
                            <span className="item-title-preview">{label(unit)}</span>
                            <span className="item-bottom-meta">
                              <span>{unit.submissionRevision > 0 ? 'Bản ' + unit.submissionRevision : 'Chưa có bản nháp'}</span>
                              <ColoredStatus style={unitStatuses[unit.status] ?? [unit.status, 'gray']} />
                            </span>
                          </button>
                        ))}
                      </div>
                    </aside>
                    {renderDeliverable(selectedUnit, true)}
                  </div>
                ) : (
                  <div ref={deliverablesRef} className="execution-stack">
                    {ordered.map(unit => renderDeliverable(unit, true))}
                  </div>
                )
              )}
              {['kpi', 'finance', 'history'].includes(tab) && <>
                {reviewUnavailable && <Alert showIcon type="warning" title={reviewUnavailable} />}
                {legacyOutcome ? <Card title="Kết quả lịch sử">
                  <Descriptions size="small" bordered column={{ xs: 1, sm: 2, lg: 3 }}
                    title={<Tag>{outcomeSourceLabel(legacyOutcome.source || 'LEGACY')}</Tag>}
                    items={[
                      ...metrics.map(metric => ({ key: metric, label: metricLabels[metric], children: formatNumber(legacyOutcome[metric]) })),
                      { key: 'time', label: 'Ghi nhận', children: formatDate(legacyOutcome.recordedAt) },
                      { key: 'note', label: 'Ghi chú', children: legacyOutcome.resultNote || '—' },
                      {
                        key: 'link', label: 'Bài đăng', children: legacyOutcome.publishedContentUrl
                          ? <HttpsLink url={legacyOutcome.publishedContentUrl}>Mở bài đăng</HttpsLink> : '—'
                      },
                    ]} />
                </Card> : <>
                  {tab === 'kpi' && <>
                    <OutcomeTable snapshot={snapshot} latest={latest} label={label} />
                    {publishedUnits.map(unit => {
                      const hasMeasurement = !!measurementFor(latest?.payload, unit);
                      return (
                        <Card
                          key={unit.id}
                          className="collab-deliverables-card"
                          styles={{ header: { background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' } }}
                          title={label(unit)}
                          extra={canPost && unit.status === 'APPROVED' && (!brand || canRecord) ? (
                            <Button
                              size="small"
                              type={hasMeasurement ? 'default' : 'primary'}
                              onClick={() => startAction({ kind: 'outcome', unit, editing: hasMeasurement })}
                            >
                              {hasMeasurement ? 'Cập nhật kết quả' : 'Ghi nhận kết quả'}
                            </Button>
                          ) : undefined}
                        >
                          <PostMetricsPanel
                            id={id}
                            unitId={unit.id}
                            publicationId={currentPublication(unit)!.id}
                            revision={snapshot.executionRevision}
                            canCollect={unit.status === 'APPROVED' && ['IN_PROGRESS', 'AWAITING_REVIEW', 'COMPLETED'].includes(snapshot.status)
                              && ['ACTIVE', 'COMPLETED'].includes(snapshot.campaignStatus) && !busy && !loading}
                          />
                        </Card>
                      );
                    })}
                  </>}
                  {brand && tab === 'finance' && <FeesOverview snapshot={snapshot} latest={latest} />}
                  {tab === 'finance' && latest && (
                    <Card
                      className="collab-deliverables-card"
                      styles={{ header: { background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' } }}
                      title={
                        <div className="collab-finance-card-header-bar">
                          <div className="collab-finance-card-title">
                            <span>{brand ? 'Tài chính & nghiệm thu' : 'Trạng thái nghiệm thu'}</span>
                            <Tag color={accepted?.outcomeRevision === latest.revision ? 'success' : 'warning'} style={{ margin: 0 }}>
                              {accepted?.outcomeRevision === latest.revision ? 'Đã nghiệm thu' : 'Chưa nghiệm thu'}
                            </Tag>
                          </div>
                          <div className="collab-finance-card-actions">
                            <Button size="small" icon={<DownloadOutlined />} disabled={loading} onClick={handleExportXlsx}>
                              Xuất Excel
                            </Button>
                            {snapshot.status === 'AWAITING_REVIEW' && accepted && canRecord && (
                              <Button size="small" disabled={loading} onClick={() => startAction({ kind: 'reopen', outcomeRevision: accepted.outcomeRevision })}>
                                Mở lại nghiệm thu
                              </Button>
                            )}
                            {inProgress && canRecord && canSaveFinance && (
                              <>
                                <Button
                                  size="small"
                                  icon={<EditOutlined />}
                                  type={readiness?.costConfirmed ? 'default' : 'primary'}
                                  disabled={loading || busy}
                                  onClick={openFinance}
                                >
                                  {readiness?.costConfirmed ? 'Sửa tài chính' : financeButtonLabel}
                                </Button>
                                {canAccept && (
                                  <Button
                                    size="small"
                                    type="primary"
                                    icon={<CheckCircleOutlined />}
                                    disabled={loading || busy}
                                    onClick={() => startAction({ kind: 'accept', outcomeRevision: latest.revision })}
                                  >
                                    Nghiệm thu
                                  </Button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      }
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        {brand && (
                          latest.calculation.actualCost != null ? (
                            <>
                              <OutcomeFinance outcome={latest} />
                              {latest.payload.gmv == null && latest.payload.revenue == null && inProgress && canRecord && canSaveFinance && (
                                <Alert
                                  type="info"
                                  showIcon
                                  title="Chưa có dữ liệu doanh thu / GMV"
                                  description="Nếu đây là chiến dịch bán hàng, bạn có thể bổ sung GMV/Doanh thu (chỉ Brand xem được) để tự động tính ROAS, ROI và xuất báo cáo Excel."
                                  action={<Button size="small" onClick={openFinance}>Bổ sung ngay</Button>}
                                />
                              )}
                              {ratios.some(ratio => latest.calculation[`${ratio}UnavailableReason`] === 'INCONSISTENT_MEASUREMENT_PERIOD') && (
                                <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
                                  Các tỷ số cần cùng kỳ đo cho bài đăng và tài chính. Điều kiện nghiệm thu được hiển thị riêng.
                                </Typography.Paragraph>
                              )}
                            </>
                          ) : (
                            <Alert
                              type="info"
                              showIcon
                              title="Chưa ghi nhận chi phí & doanh thu thực tế"
                              description="Bấm 'Ghi / xác nhận chi phí' ở góc phải để nhập chi phí thực tế, GMV/doanh thu (nếu có) và tính các chỉ số ROI, ROAS, CPM, CPE."
                            />
                          )
                        )}
                        <AcceptanceHistory entries={snapshot.acceptances.filter(a => a.outcomeRevision === latest.revision)} />
                        {latest.payload.resultNote && <p style={{ margin: 0, color: '#475569' }}>{latest.payload.resultNote}</p>}
                      </div>
                    </Card>
                  )}
                  {tab === 'finance' && inProgress && brand && readiness && !canAccept && <Alert showIcon type="info" title="Cần bổ sung trước khi nghiệm thu"
                    description={<ul className="collab-readiness-list">
                      {readiness.issues.map(issue => <li key={issue.unit?.id ?? issue.message}>
                        <span>{issue.unit && <><strong>{label(issue.unit)}</strong><span> · </span></>}{issue.message}</span>
                        <Button size="small" type="link" disabled={issue.target === 'finance' && (!canRecord || !canSaveFinance)} title={issue.target === 'finance' && !canSaveFinance ? 'Cần ghi kết quả bài đăng hiện hành trước khi ghi tài chính.' : undefined} onClick={() => {
                          if (issue.unit) { setSelectedUnitId(issue.unit.id); selectTab('progress'); }
                          else if (issue.target === 'finance' && canRecord && canSaveFinance) openFinance();
                          else selectTab(issue.target === 'plan' ? 'progress' : 'kpi');
                        }}>{issue.unit ? 'Xem ấn phẩm' : issue.target === 'finance' ? canRecord && canSaveFinance ? 'Ghi / xác nhận chi phí' : canRecord ? 'Chờ kết quả bài đăng' : 'Cần quyền ghi chi phí' : 'Xem kế hoạch'}</Button>
                      </li>)}
                    </ul>} />}
                  {tab === 'history' && <OutcomeHistory snapshot={snapshot} brand={brand} label={label} />}
                  {tab === 'history' && snapshot.outcomeRevisions.length <= 1 && !(brand && snapshot.review) && (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có lịch sử chỉnh sửa kết quả hoặc đánh giá." />
                  )}
                </>}
              </>}
              {brand && snapshot.review && tab === 'history' && (
                <Card
                  className="collab-deliverables-card"
                  styles={{ header: { background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' } }}
                  title="Đánh giá sau hợp tác"
                  extra={
                    <Tag color={snapshot.review.wouldCollaborateAgain ? 'success' : 'default'} style={{ margin: 0 }}>
                      {snapshot.review.wouldCollaborateAgain ? 'Sẵn sàng hợp tác lại' : 'Không ưu tiên hợp tác lại'}
                    </Tag>
                  }
                >
                  <div className="collab-review-summary">
                    <div className="collab-review-scores-row">
                      <div className="collab-review-score-box">
                        <span>Điểm tổng thể</span>
                        <strong>{snapshot.review.overallRating}/5</strong>
                      </div>
                      <div className="collab-review-score-box">
                        <span>Độ phù hợp thương hiệu</span>
                        <strong>{snapshot.review.brandFitRating}/5</strong>
                      </div>
                      <div className="collab-review-score-box">
                        <span>Ngày đánh giá</span>
                        <strong>{formatDate(snapshot.review.reviewedAt)}</strong>
                      </div>
                    </div>
                    <div className="collab-review-meta-row">
                      <span className="collab-review-meta-label">Nguồn đối soát</span>
                      <strong>
                        {snapshot.review.acceptedOutcomeRevision
                          ? `Kết quả đã nghiệm thu · Phiên bản ${snapshot.review.acceptedOutcomeRevision}`
                          : 'Dữ liệu lịch sử'}
                      </strong>
                    </div>
                    {snapshot.review.note && (
                      <div className="collab-review-meta-row">
                        <span className="collab-review-meta-label">Nhận xét</span>
                        <span>{snapshot.review.note}</span>
                      </div>
                    )}
                    {!!snapshot.review.reviewTags?.length && (
                      <div className="collab-review-meta-row">
                        <span className="collab-review-meta-label">Nhãn đánh giá</span>
                        <Space wrap size={6}>
                          {snapshot.review.reviewTags.map(tag => (
                            <Tag key={tag} color="purple" style={{ margin: 0 }}>{tag}</Tag>
                          ))}
                        </Space>
                      </div>
                    )}
                  </div>
                </Card>
              )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>}
        </div>
        <aside className="collab-detail-right-col" aria-label="Thông tin đối tác, hợp đồng và thanh toán">
          <div className="collab-sidebar-card">
            <div className="collab-sidebar-partner">
              <Avatar size={42} src={summary.avatarUrl} className="collab-creator-avatar">
                {((brand ? summary.creatorName : summary.brandName) || 'Đ')[0]}
              </Avatar>
              <div className="collab-sidebar-partner-meta">
                <strong>{(brand ? summary.creatorName : summary.brandName) || 'Đối tác'}</strong>
                <span>{channels.map(channelLabel).join(', ') || summary.platform || '—'}</span>
              </div>
            </div>
            <div className="collab-sidebar-fee-row">
              <div>
                <span className="collab-sidebar-fee-label">Phí đã chốt</span>
                <span className="collab-sidebar-fee-sub">Phí cố định theo hợp đồng</span>
              </div>
              <strong className="collab-sidebar-fee-value">{formatMoney(snapshot.agreedFee, snapshot.currency).replace(/\s*VND$/, ' đ')}</strong>
            </div>
            {contractSection}
          </div>
          {renderNextAction()}
          <FlexibleLifecycleControls
            key={id}
            snapshot={snapshot}
            brand={brand}
            permissions={permissions}
            reviewAction={canSendReview && (
              <Button
                type="primary"
                disabled={busy || loading}
                onClick={() => startAction({ kind: 'review', outcomeRevision: acceptedOutcome!.revision })}
              >
                Đánh giá &amp; hoàn tất (Khuyến nghị)
              </Button>
            )}
            onChanged={next => { setSnapshot(next); emitRealtimeSync(); }}
          />
          <div className="collab-sidebar-payment-wrap">
            <OffPlatformPaymentCard
              snapshot={snapshot}
              brand={brand}
              disabled={busy || loading}
              onUpdated={next => { setSnapshot(next); emitRealtimeSync(); }}
            />
          </div>
          <div className="collab-sidebar-card collab-cinema-companion-card">
            <div className="collab-cinema-companion-head">
              <strong>Tóm tắt hợp tác &amp; nghiệm thu</strong>
              <Tag
                color={
                  statuses[snapshot.status][1] === 'green' ? 'success'
                    : statuses[snapshot.status][1] === 'blue' ? 'processing'
                      : statuses[snapshot.status][1] === 'orange' ? 'warning'
                        : statuses[snapshot.status][1] === 'red' ? 'error'
                          : 'default'
                }
                style={{ margin: 0 }}
              >
                {statuses[snapshot.status][0]}
              </Tag>
            </div>
            <div className="collab-cinema-companion-list">
              <div className="collab-cinema-companion-row">
                <span>Phương thức</span>
                <strong>{snapshot.managementMode === 'BRAND_MANAGED' ? 'Thương hiệu tự quản lý' : 'Cùng Nhà sáng tạo'}</strong>
              </div>
              <div className="collab-cinema-companion-row">
                <span>Ấn phẩm</span>
                <strong>{snapshot.deliverables.filter(u => u.status === 'APPROVED').length}/{snapshot.deliverables.length} đã duyệt</strong>
              </div>
              {snapshot.deliverables[0]?.dueAt && (
                <div className="collab-cinema-companion-row">
                  <span>Hạn bàn giao</span>
                  <strong>{formatDate(snapshot.deliverables[0].dueAt)}</strong>
                </div>
              )}
              {accepted && (
                <div className="collab-cinema-companion-row">
                  <span>Nghiệm thu</span>
                  <strong>{formatDate(accepted.acceptedAt)} · Bản {accepted.outcomeRevision}</strong>
                </div>
              )}
              {brand && snapshot.review && (
                <div className="collab-cinema-companion-row">
                  <span>Đánh giá</span>
                  <strong>{snapshot.review.overallRating}/5 ★ · {snapshot.review.wouldCollaborateAgain ? 'Sẵn sàng hợp tác lại' : 'Đã đánh giá'}</strong>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
      {tab === 'progress' && (
        <div className="collab-evidence-outer-card">
          <EvidenceImages key={id} id={id} canUpload={!!canPost} />
        </div>
      )}
    </>}
    {action && <Modal open title={action.kind === 'submit' && brand ? 'Ghi nhận nội dung nhận bên ngoài'
      : action.kind === 'publish' && action.unit?.status === 'APPROVED'
        ? (action.prepareOutcomeAfterPublish
          ? (brand ? 'Ghi nhận link và chuẩn bị kết quả' : 'Nộp link và chuẩn bị kết quả')
          : (brand ? 'Ghi nhận bài đăng' : 'Nộp link bài đăng'))
        : action.kind === 'finance' ? 'Ghi nhận chi phí thực tế'
          : action.kind === 'outcome' ? (action.editing ? 'Chỉnh sửa kết quả bài đăng' : 'Chuẩn bị & lưu kết quả bài đăng') : actionLabels[action.kind]}
      okText={action.kind === 'submit' && brand ? 'Lưu nội dung'
        : action.kind === 'publish' && action.unit?.status === 'APPROVED'
          ? (action.prepareOutcomeAfterPublish
            ? (brand ? 'Ghi nhận link và chuẩn bị kết quả' : 'Nộp link và chuẩn bị kết quả')
            : (brand ? 'Lưu bài đăng' : 'Nộp link bài đăng'))
          : actionLabels[action.kind]} cancelText="Đóng"
      onCancel={closeAction} confirmLoading={busy}
      footer={(_, { OkBtn, CancelBtn }) => (
        <Space wrap>
          <CancelBtn />
          {action.kind === 'publish' && action.prepareOutcomeAfterPublish && (
            <Button
              disabled={!allowed || conflict || loading || busy}
              onClick={() => {
                publishOnlyRef.current = true;
                const formEl = document.getElementById('collaboration-execution-form') as HTMLFormElement | null;
                formEl?.requestSubmit();
              }}
            >
              {brand ? 'Chỉ ghi nhận link' : 'Chỉ nộp link'}
            </Button>
          )}
          <OkBtn />
        </Space>
      )}
      okButtonProps={{
        htmlType: 'submit', form: 'collaboration-execution-form',
        onClick: () => { publishOnlyRef.current = false; },
        disabled: !allowed || conflict || loading || (videoSubmission && videoFiles.length === 0)
      }} cancelButtonProps={{ disabled: busy }}
      closable={!busy} mask={{ closable: !busy }} keyboard={!busy}
      centered
      className="collab-execution-modal"
      styles={{ body: { maxHeight: 'calc(100dvh - 150px)', overflowY: 'auto', paddingRight: 4 } }}
      width={['outcome', 'finance', 'setup', 'review', 'legacyReview'].includes(action.kind) ? 840 : (action.kind === 'submit' && !brand ? 620 : 560)}>
      <Form<ActionValues> key={`${action.kind}:${action.unit?.id ?? 'collab'}:${action.outcomeRevision ?? '0'}`} id="collaboration-execution-form" layout="vertical" onFinish={submit} disabled={busy}
        onKeyDown={event => {
          if (event.key === 'Enter' && event.target instanceof HTMLInputElement
            && event.target.type !== 'file') event.preventDefault();
        }}
        initialValues={action.kind === 'outcome' && action.unit ? initialOutcome(measurementFor(latest?.payload, action.unit))
          : action.kind === 'finance' ? initialFinance(latest?.payload, snapshot?.agreedFee) : undefined}>
        {failure && <Alert showIcon type={conflict ? 'warning' : 'error'} title={failure}
          description={conflict ? 'Nội dung đang nhập được giữ lại. Tải bản mới và đối chiếu trước khi gửi lại.' : undefined}
          action={conflict ? <Button loading={loading} onClick={async () => {
            if (await read()) {
              setConflict(false);
              setFailure('');
              setRefreshed(true);
              attempt.current = null;
              videoUploads.current.clear();
            }
          }}>Tải bản mới</Button> : undefined} />}
        {refreshed && <Alert showIcon type={allowed ? 'info' : 'warning'} title={allowed
          ? `Đã tải phiên bản thực thi ${snapshot?.executionRevision}. Kiểm tra nội dung trước khi gửi lại.`
          : 'Bản nộp hoặc trạng thái đã thay đổi. Hãy đối chiếu chi tiết trước khi mở lại thao tác.'} />}
        {action.kind === 'start' && <p>Chuyển hợp tác sang đang thực hiện để bắt đầu nhận bản nháp.</p>}
        {action.kind === 'setup' && <LegacyPlanFields channels={channels} />}
        {['cancel', 'changes', 'exception', 'reopen'].includes(action.kind) && (
          <>
            {action.kind === 'changes' && <InsertTimestampFeedbackHelper comments={latestReviewComments} videoCount={latestReviewVideoCount} />}
            <Form.Item name="reason" label="Lý do" rules={[requiredText]}><Input.TextArea maxLength={action.kind === 'cancel' ? 1000 : 2000} /></Form.Item>
          </>
        )}
        {videoSubmission && <DraftVideoField files={videoFiles} disabled={busy} percent={uploadPercent} uploadStatusText={uploadStatusText}
          onChange={nextFiles => {
            setVideoFiles(nextFiles);
            setFailure('');
            const kept = new Set(nextFiles);
            for (const existing of videoUploads.current.keys()) {
              if (!kept.has(existing)) videoUploads.current.delete(existing);
            }
          }} />}
        {(action.kind === 'publish' || (action.kind === 'submit' && !videoSubmission)) && (
          <>
            {action.kind === 'submit' && !brand && (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 14, borderRadius: 10 }}
                title="Hướng dẫn gửi bản nháp cho Thương hiệu xem trước"
                description="Dán một hoặc nhiều link Google Drive (bật quyền Ai có đường dẫn đều xem được) hoặc link video xem trước để Thương hiệu kiểm tra và duyệt."
              />
            )}
            <Form.Item
              name="url"
              label={action.kind === 'submit' ? brand ? 'Link nội dung nhận được' : 'Link video bản nháp 1' : 'Link bài đăng'}
              rules={[requiredText, httpsRule]}
            >
              <Input
                prefix={<LinkOutlined style={{ color: '#64748B' }} />}
                maxLength={2000}
                placeholder={action.kind === 'submit' && !brand
                  ? 'https://drive.google.com/... hoặc link video xem trước'
                  : 'https://…'}
              />
            </Form.Item>
            {action.kind === 'submit' && !brand && (
              <Form.List name="extraUrls">
                {(fields, { add, remove }) => (
                  <>
                    {fields.map((field, idx) => (
                      <Form.Item
                        key={field.key}
                        label={`Link video bản nháp ${idx + 2}`}
                        required
                      >
                        <div style={{ display: 'flex', gap: 8 }}>
                          <Form.Item
                            {...field}
                            noStyle
                            rules={[requiredText, httpsRule]}
                          >
                            <Input
                              prefix={<LinkOutlined style={{ color: '#64748B' }} />}
                              maxLength={2000}
                              placeholder="https://drive.google.com/... hoặc link video xem trước tiếp theo"
                            />
                          </Form.Item>
                          <Button
                            danger
                            icon={<DeleteOutlined />}
                            aria-label={`Xóa link video nháp ${idx + 2}`}
                            onClick={() => remove(field.name)}
                          />
                        </div>
                      </Form.Item>
                    ))}
                    {fields.length < MAX_DRAFT_VIDEO_FILES - 1 && (
                      <Form.Item style={{ marginBottom: 8 }}>
                        <Button
                          type="dashed"
                          block
                          icon={<PlusOutlined />}
                          onClick={() => add('')}
                        >
                          Thêm link video nháp khác ({fields.length + 1}/{MAX_DRAFT_VIDEO_FILES})
                        </Button>
                      </Form.Item>
                    )}
                  </>
                )}
              </Form.List>
            )}
          </>
        )}
        {brand && ['submit', 'publish', 'outcome'].includes(action.kind) && <>
          <Form.Item name="sourceDescription" label="Nguồn thông tin bên ngoài" rules={[requiredText]}>
            <Input maxLength={2000} placeholder="Ví dụ: nội dung nhận qua email, trao đổi qua Zalo…" />
          </Form.Item>
          <Form.Item
            name="receivedAt"
            label="Thời điểm nhận từ bên ngoài"
            rules={[
              required,
              {
                validator: async (_, value?: Dayjs) => {
                  if (value && value.isValid() && value.isAfter(dayjs())) {
                    throw new Error('Thời điểm nhận không được ở tương lai.');
                  }
                },
              },
            ]}
          >
            <DatePicker
              style={{ width: '100%' }}
              showTime={{ format: 'HH:mm' }}
              format="DD/MM/YYYY HH:mm"
              placeholder="Chọn ngày & giờ nhận"
              disabledDate={disableFutureDate}
              disabledTime={disableFutureTime}
            />
          </Form.Item>
        </>}
        {action.kind === 'exception' && action.unit && currentPublication(action.unit) && (
          <HttpsLink url={currentPublication(action.unit)!.url}>Mở bài đăng</HttpsLink>
        )}
        {action.kind === 'approve' && (
          <Form.Item
            name="checklist"
            label="Xác nhận bản nháp đáp ứng yêu cầu để cho phép đăng bài"
            rules={[required, {
              validator: async (_, value?: string[]) => {
                if (value?.length !== reviewUnit?.acceptanceChecklist.length) {
                  throw new Error('Vui lòng tích xác nhận tất cả tiêu chí trước khi phê duyệt.');
                }
              },
            }]}
          >
            <Checkbox.Group style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '10px 12px', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 10 }}>
              {reviewUnit?.acceptanceChecklist.map(item => (
                <Checkbox key={item} value={item} style={{ marginInlineStart: 0, fontSize: 13.5, color: '#0F172A' }}>
                  {item}
                </Checkbox>
              ))}
            </Checkbox.Group>
          </Form.Item>
        )}
        {action.kind === 'publish' && reviewUnit?.status !== 'APPROVED' && <Alert type="warning" showIcon
          title="Bài đăng sẽ được ghi là đăng trước khi duyệt." />}
        {action.kind === 'outcome' && action.unit && <>
          {currentPublication(action.unit) && (
            <OutcomeCollectionPicker
              id={id}
              unitId={action.unit.id}
              publicationId={currentPublication(action.unit)!.id}
              revision={snapshot?.executionRevision}
              initialMeasurement={measurementFor(latest?.payload, action.unit)}
              preloadedCollections={action.preloadedCollections}
              initialCollectionError={action.initialCollectionError}
              onSelectedObservationChange={row => { selectedObservationRef.current = row; }}
            />
          )}
          <OutcomeFields unit={action.unit} label={label(action.unit)} editing={!!action.editing} />
        </>}
        {action.kind === 'finance' && <FinanceFields editing={!!action.editing} />}
        {action.kind === 'accept' && <p>Nghiệm thu kết quả phiên bản {action.outcomeRevision} và chuyển sang chờ hoàn tất.</p>}
        {action.kind === 'review' && <p>Kết quả đã nghiệm thu · Phiên bản {action.outcomeRevision}</p>}
        {['review', 'legacyReview'].includes(action.kind) && <ReviewFields />}
      </Form>
    </Modal>}
    {excelPreviewOpen && excelPreviewData && (
      <Modal
        open
        centered
        width={920}
        title="Xem trước báo cáo Excel (.xlsx)"
        onCancel={() => setExcelPreviewOpen(false)}
        styles={{ body: { maxHeight: 'calc(100dvh - 160px)', overflowY: 'auto' } }}
        footer={
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span className="collab-muted" style={{ fontSize: 12 }}>{excelPreviewData.filename}</span>
            <Space>
              <Button onClick={() => setExcelPreviewOpen(false)}>Đóng</Button>
              <Button type="primary" icon={<DownloadOutlined />} loading={exportingXlsx} onClick={confirmDownloadXlsx}>
                Tải xuống (.xlsx)
              </Button>
            </Space>
          </div>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Space size={8}>
            <Button
              size="small"
              type={excelPreviewTab === 'summary' ? 'primary' : 'default'}
              onClick={() => setExcelPreviewTab('summary')}
            >
              Tổng quan & Tài chính
            </Button>
            <Button
              size="small"
              type={excelPreviewTab === 'posts' ? 'primary' : 'default'}
              onClick={() => setExcelPreviewTab('posts')}
            >
              Kết quả bài đăng
            </Button>
          </Space>

          {excelPreviewTab === 'summary' ? (
            <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <tbody>
                  {excelPreviewData.summaryRows.map((row, rIdx) => {
                    if (!row.length) {
                      return <tr key={rIdx} style={{ height: 10, background: '#F8FAFC' }}><td colSpan={2} /></tr>;
                    }
                    const isSection = rIdx === 0 || (typeof row[0] === 'string' && /^\d+\.\s/.test(row[0]));
                    const val = row[1];
                    const formattedVal = typeof val === 'number'
                      ? (excelPreviewData.decimalRowIndices.has(rIdx)
                        ? val.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                        : val.toLocaleString('vi-VN'))
                      : (val ?? '');
                    return (
                      <tr key={rIdx} style={{ background: isSection ? '#F1F5F9' : '#FFFFFF', borderBottom: '1px solid #F1F5F9' }}>
                        <td style={{ padding: '8px 12px', fontWeight: isSection ? 700 : 500, color: '#0F172A' }}>{row[0]}</td>
                        <td style={{ padding: '8px 12px', textAlign: typeof val === 'number' ? 'right' : 'left', fontWeight: isSection ? 700 : 600, color: '#334155', fontVariantNumeric: 'tabular-nums' }}>
                          {formattedVal}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                <thead>
                  <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                    {excelPreviewData.postRows[0]?.map((header, cIdx) => (
                      <th key={cIdx} style={{ padding: '8px 10px', textAlign: cIdx >= 8 ? 'right' : 'left', whiteSpace: 'nowrap', color: '#475569' }}>
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {excelPreviewData.postRows.slice(1).map((row, rIdx) => {
                    const isTotal = row[1] === 'Tổng cộng';
                    return (
                      <tr key={rIdx} style={{ background: isTotal ? '#F8FAFC' : '#FFFFFF', borderBottom: '1px solid #F1F5F9', fontWeight: isTotal ? 700 : 400 }}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} style={{ padding: '8px 10px', textAlign: typeof cell === 'number' ? 'right' : 'left', whiteSpace: cIdx === 5 ? 'normal' : 'nowrap', maxWidth: cIdx === 5 ? 200 : undefined, wordBreak: cIdx === 5 ? 'break-all' : undefined, fontVariantNumeric: 'tabular-nums' }}>
                            {typeof cell === 'number' ? cell.toLocaleString('vi-VN') : (cell ?? '')}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>
    )}
  </div>;
}
