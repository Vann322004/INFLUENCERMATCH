import EvidenceImages from './EvidenceImages';
import { Alert, App, Button, Card, Checkbox, Collapse, Descriptions, Form, Input, Modal, Space, Spin, Tag, Typography } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { outcomeSourceLabel } from './lifecyclePresentation';
import { BarChartOutlined, DownloadOutlined, FileDoneOutlined, LinkOutlined, ReloadOutlined, VideoCameraOutlined } from '@ant-design/icons';
import { AlertCircle, Calendar, CheckCircle2, Layers, Sparkles } from 'lucide-react';
import axios from 'axios';
import { collaborationService, uploadDraftVideo, type VideoUploadGrant } from '../../services/api/collaborationService';
import { getErrorMessage } from '../../services/apiClient';
import type {
  CollaborationDetail, CollaborationStatus, Deliverable, ExecutionSnapshot,
  Acceptance, OutcomeRevision, RatioName, ReviewValues, SubmissionComment,
} from '../../types/api/collaboration.types';
import {
  channelLabel, currentPublication, formatDate, formatMoney, formatNumber, httpsRule, initialOutcome, initialFinance, financePayload, FinanceFields,
  gmvLabel, hasFinance, LegacyPlanFields, legacyPlanPayload, measurementFor, measurementMetric, metricLabels, metrics, OutcomeFields, outcomePayload,
  required, requiredText, ReviewFields, reviewPayload,
} from './ExecutionForms';
import type { FinanceForm, LegacyPlanForm, OutcomeForm } from './ExecutionForms';
import { FeesOverview, HttpsLink, OutcomeTable } from './OperationsTables';
import { acceptanceReadiness, sortDeliverables } from './collaborationProgress';
import { DraftVideoField, DraftVideoPlayer } from './DraftVideo';
import { formatTimestampFeedbackReason, sortSubmissionComments } from './videoFeedbackUtils';
import { OutcomeCollectionPicker, PostMetricsPanel } from './PostMetricsPanel';
import { FlexibleLifecycleControls } from './FlexibleLifecycleControls';
import { exportCollaborationXlsx } from './exportCollaborationXlsx';
import { emitRealtimeSync, useRealtimePageSync } from '../../hooks/useRealtimePageSync';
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
};

type ActionValues = OutcomeForm & FinanceForm & LegacyPlanForm & ReviewValues & {
  url: string;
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
        const formatted = value == null
          ? '—'
          : ratio === 'roi'
            ? `${formatNumber(value * 100)}%`
            : ratio === 'roas'
              ? `${formatNumber(value)}x`
              : `${formatNumber(value)} ₫`;
        return (
          <div key={ratio} className="finance-kpi-tile finance-kpi-tile--ratio">
            <span className="finance-kpi-label">{meta.label}</span>
            <strong className="finance-kpi-val">{formatted}</strong>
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
  return <>{entries.map(entry => <p key={entry.id}>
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
  return <Collapse items={[{
    key: 'history',
    label: 'Lịch sử kết quả (' + earlier.length + ')',
    children: <Collapse items={earlier.map(outcome => ({
      key: outcome.id,
      label: <Space wrap>
        <strong>Phiên bản {outcome.revision}</strong>
        <Tag>{outcomeSourceLabel(outcome.calculation.metricSource || outcome.source)}</Tag>
        <span>{formatDate(outcome.createdAt)}</span>
      </Space>,
      children: <Space orientation="vertical" className="execution-stack">
        <p>{outcome.reason}</p>
        {outcome.payload.resultNote && <p>{outcome.payload.resultNote}</p>}
        {outcome.payload.posts.map(post => {
          const unit = snapshot.deliverables.find(d => d.id === post.deliverableId);
          return <Descriptions key={post.deliverableId} size="small" bordered column={{ xs: 1, sm: 2, lg: 3 }}
            title={<Space wrap><span>{unit ? label(unit) : 'Ấn phẩm'} · Bản {post.submissionRevision}</span>
              {post.evidenceUrl && <HttpsLink url={post.evidenceUrl}>Bằng chứng</HttpsLink>}</Space>}
            items={[
              { key: 'period', label: 'Kỳ đo', children: `${formatDate(post.periodStart)} – ${formatDate(post.periodEnd)}` },
              ...metrics.map(metric => ({ key: metric, label: metricLabels[metric], children: measurementMetric(post, metric) })),
            ]} />;
        })}
        {brand && <OutcomeFinance outcome={outcome} />}
        <AcceptanceHistory entries={snapshot.acceptances.filter(a => a.outcomeRevision === outcome.revision)} />
      </Space>,
    }))} />,
  }]} />;
}

function InsertTimestampFeedbackHelper({ comments }: { comments: SubmissionComment[] }) {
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
        form.setFieldsValue({ reason: formatTimestampFeedbackReason(sorted, current) });
      }}
    >
      Chèn các mốc góp ý vào lý do
    </Button>
  </div>;
}

function DeliverableHistory({
  collaborationId,
  unit,
  canComment,
  onSubmissionCommentsChange,
}: {
  collaborationId: string;
  unit: Deliverable;
  canComment: boolean;
  onSubmissionCommentsChange?: (submissionId: string, comments: SubmissionComment[]) => void;
}) {
  const [selectedSubId, setSelectedSubId] = useState<string>();
  if (!unit.submissions.length) {
    return (
      <div className="ux-empty-draft">
        <span>Chưa có bản nháp nào được nộp cho hạng mục này.</span>
      </div>
    );
  }
  const sortedSubmissions = [...unit.submissions].sort((a, b) => b.revision - a.revision);
  const latestSubmission = sortedSubmissions[0];
  const activeSubmission = sortedSubmissions.find(sub => sub.id === selectedSubId) ?? latestSubmission;
  const decision = unit.reviews.find(r => r.submissionRevision === activeSubmission.revision);
  const publication = unit.publications.find(p => p.submissionRevision === activeSubmission.revision);
  const allowPinning = canComment && activeSubmission.id === latestSubmission.id;

  return (
    <div className="ux-submission-section">
      <div className="ux-version-bar">
        <div className="ux-version-pills" role="tablist" aria-label="Phiên bản bản nháp">
          {sortedSubmissions.map(sub => {
            const subDecision = unit.reviews.find(r => r.submissionRevision === sub.revision);
            const dotClass = subDecision
              ? subDecision.decision === 'APPROVE' ? 'is-approved' : 'is-changes'
              : 'is-pending';
            const commentCount = sub.comments?.length ?? 0;
            const isSelected = sub.id === activeSubmission.id;
            return (
              <button
                key={sub.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={'ux-version-pill' + (isSelected ? ' active' : '')}
                onClick={() => setSelectedSubId(sub.id)}
              >
                <span className={`ux-version-dot ${dotClass}`} aria-hidden="true" />
                <span>Bản {sub.revision}{sub.id === latestSubmission.id ? ' · Hiện hành' : ''}</span>
                {commentCount > 0 && <span className="ux-version-comment-count">{commentCount}</span>}
              </button>
            );
          })}
        </div>

        <div className="ux-submission-provenance">
          <span>
            {activeSubmission.source === 'CREATOR_PORTAL' ? 'Creator nộp' : 'Brand ghi nhận bên ngoài'}
            {' · '}
            {formatDate(activeSubmission.createdAt)}
          </span>
          {publication && <HttpsLink url={publication.url}>Mở bài đăng chính thức</HttpsLink>}
        </div>
      </div>

      {activeSubmission.videoFileName ? (
        <DraftVideoPlayer
          key={activeSubmission.id}
          name={activeSubmission.videoFileName}
          size={activeSubmission.videoSizeBytes}
          request={signal => collaborationService.video(collaborationId, unit.id, activeSubmission.id, signal)}
          initialComments={activeSubmission.comments}
          loadComments={signal => collaborationService.submissionComments(collaborationId, unit.id, activeSubmission.id, signal)}
          addComment={(body, key) => collaborationService.addSubmissionComment(collaborationId, unit.id, activeSubmission.id, body, key)}
          canComment={allowPinning}
          onCommentsChange={updated => onSubmissionCommentsChange?.(activeSubmission.id, updated)}
        />
      ) : activeSubmission.url ? (
        <div><HttpsLink url={activeSubmission.url}>Mở link bản nháp</HttpsLink></div>
      ) : null}

      {(activeSubmission.sourceDescription || activeSubmission.source === 'BRAND_EXTERNAL') && (
        <div className="ux-submission-provenance">
          {activeSubmission.sourceDescription && <span>Nguồn: {activeSubmission.sourceDescription}</span>}
          {activeSubmission.source === 'BRAND_EXTERNAL' && (
            <span>Nhận nội dung · {activeSubmission.receivedAt ? formatDate(activeSubmission.receivedAt) : 'Chưa ghi nhận'}</span>
          )}
        </div>
      )}

      {decision && (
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
              <Space wrap size={4}>
                {decision.checklist.map(check => (
                  <Tag key={check} color="success" style={{ margin: 0 }}>{check}</Tag>
                ))}
              </Space>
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
  { value: 'progress', label: 'Công việc', icon: <FileDoneOutlined /> },
  { value: 'kpi', label: 'Bài đăng & kết quả', icon: <VideoCameraOutlined /> },
  { value: 'finance', label: 'Chi phí & nghiệm thu', icon: <BarChartOutlined /> },
  { value: 'history', label: 'Lịch sử', icon: <FileDoneOutlined /> },
] as const;

type CollaborationTab = typeof tabs[number]['value'];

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

export default function CollaborationExecutionPanel({ summary, brand, permissions, onReviewCompleted, showResults, contractReady }: {
  summary: CollaborationDetail;
  brand: boolean;
  permissions: ReadonlySet<string>;
  onReviewCompleted: (campaignId: string) => void;
  showResults?: boolean;
  contractReady?: boolean;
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
  const [videoFile, setVideoFile] = useState<File>();
  const [uploadPercent, setUploadPercent] = useState<number>();
  const videoUpload = useRef<{ revision: number; file: File; grant: VideoUploadGrant; uploaded: boolean }>(null);
  const uploadRequest = useRef<AbortController>(null);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const pending = useRef(false);
  const deliverablesRef = useRef<HTMLDivElement>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string>();
  const [tab, setTab] = useState<CollaborationTab>(showResults ? 'kpi' : 'progress');
  useEffect(() => { if (showResults) setTab('kpi'); }, [showResults]);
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
    videoUpload.current = null;
    setVideoFile(undefined);
    setUploadPercent(undefined);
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

  async function prepareDraft(unit: Deliverable, file: File) {
    const controller = new AbortController();
    uploadRequest.current = controller;
    let saved = videoUpload.current;
    if (!saved || saved.revision !== unit.revision || saved.file !== file
        || (!saved.uploaded && Date.parse(saved.grant.expiresAt) <= Date.now())) {
      const grant = await collaborationService.prepareVideo(id, unit.id, {
        expectedRevision: unit.revision, fileName: file.name, sizeBytes: file.size,
      }, controller.signal);
      saved = { revision: unit.revision, file, grant, uploaded: false };
      videoUpload.current = saved;
    }
    if (!saved.uploaded) {
      setUploadPercent(0);
      await uploadDraftVideo(saved.grant, file, setUploadPercent, controller.signal);
      saved.uploaded = true;
    }
    setUploadPercent(100);
    return saved.grant.uploadId;
  }

  async function submit(values: ActionValues) {
    if (!snapshot || !action || !allowed || conflict || pending.current || loading
        || (videoSubmission && !videoFile)) return;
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
            const body = { expectedRevision: unit!.revision, url: values.url.trim(),
              sourceDescription: values.sourceDescription?.trim(), receivedAt: values.receivedAt?.toISOString() };
            result = await collaborationService.submitExternal(id, unit!.id, body, keyFor(body));
            break;
          }
          const body = videoSubmission && videoFile
            ? { expectedRevision: unit!.revision, uploadId: await prepareDraft(unit!, videoFile) }
            : { expectedRevision: unit!.revision, url: values.url.trim(), source: 'CREATOR_PORTAL' as const };
          result = await collaborationService.submit(id, unit!.id, body, keyFor(body));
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
            break;
          }
          const body = {
            ...unitRevision!,
            url: action.kind === 'exception' ? currentPublication(unit!)!.url : values.url.trim(),
            acknowledgeException: action.kind === 'exception',
            exceptionReason: action.kind === 'exception' ? reason : undefined,
          };
          result = await collaborationService.publish(id, unit!.id, body, keyFor(body));
          break;
        }
        case 'outcome': {
          const body = { ...revision, ...outcomePayload(values, unit!), ...(brand ? { sourceDescription: values.sourceDescription?.trim(), receivedAt: values.receivedAt?.toISOString() } : {}) };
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
      message.success(action.kind === 'submit' ? brand ? 'Đã ghi nhận nội dung nhận bên ngoài.' : 'Đã nộp bản nháp.' : 'Đã lưu thay đổi.');
      if (action.kind === 'submit') {
        setVideoFile(undefined);
        videoUpload.current = null;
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
      pending.current = false;
      setBusy(false);
    }
  }

  function closeAction() {
    if (pending.current) return;
    setVideoFile(undefined);
    videoUpload.current = null;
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
  const latestReviewComments = reviewUnit?.submissions.length
    ? [...reviewUnit.submissions].sort((a, b) => b.revision - a.revision)[0]?.comments ?? []
    : [];

  const ordered = sortDeliverables(snapshot?.deliverables ?? []);
  const selectedUnit = ordered.find(unit => unit.id === selectedUnitId) ?? ordered[0];
  const financeButtonLabel = readiness?.hasPositiveCost ? 'Xác nhận chi phí' : 'Ghi tài chính';
  const openFinance = () => startAction({ kind: 'finance', outcomeRevision: latest?.revision, editing: hasFinance(latest?.payload) });
  const handleExportXlsx = () => {
    if (!snapshot) return;
    exportCollaborationXlsx({
      summary,
      snapshot,
      brand,
      statusLabel: statuses[snapshot.status]?.[0] ?? snapshot.status,
      channelsText: channels.map(channelLabel).join(', ') || summary.platform || '—',
      deliverableLabel: label,
      unitStatusLabel: status => unitStatuses[status]?.[0] ?? status,
      latest,
      accepted,
    });
    message.success('Đã xuất file Excel (.xlsx)');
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
      setTab('progress');
      setTimeout(() => {
        deliverablesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    };
    if (planned) {
      title = 'Hợp tác chưa bắt đầu';
      if (contractPending) { title = 'Chờ hợp đồng'; description = 'Cần lưu hợp đồng đã ký đủ hai bên trước khi bắt đầu.'; }
      else if (!brand) description = 'Thương hiệu sẽ bắt đầu hợp tác sau khi chiến dịch và người thực hiện đủ điều kiện.';
      else if (!brandManaged && snapshot.assignmentStatus !== 'READY') { description = snapshot.assignmentStatus === 'WAITING_FOR_ACCEPTANCE' ? 'Đang chờ Creator xác nhận nhận việc theo điều khoản đã chốt.' : 'Cần kiểm tra xác minh và quyền của Creator trước khi bắt đầu.'; control = <Button onClick={() => setTab('progress')}>Xem điều kiện bắt đầu</Button>; }
      else if (snapshot.campaignStatus !== 'ACTIVE') { description = 'Chiến dịch cần được kích hoạt trước khi bắt đầu thực hiện.'; control = <Button onClick={() => navigate('/campaigns/detail', { state: { campaignId: snapshot.campaignId } })}>Xem chiến dịch</Button>; }
      else if (canStart) { title = 'Đã sẵn sàng thực hiện'; description = brandManaged ? 'Bắt đầu để Brand ghi nhận nội dung nhận bên ngoài.' : 'Bắt đầu để Creator có thể nộp bản nháp.'; control = <Button type="primary" disabled={busy || loading} onClick={() => startAction({ kind: 'start' })}>Bắt đầu hợp tác</Button>; }
    } else if (awaitingReview) {
      title = 'Kết quả đã được nghiệm thu'; description = brand ? 'Bạn có thể đánh giá Nhà sáng tạo hoặc hoàn tất không đánh giá.' : 'Đang chờ thương hiệu hoàn tất hợp tác.';
    } else if (inProgress && brand) {
      const pendingUnit = ordered.find(unit => unit.status === 'SUBMITTED');
      const externalDraft = brandManaged && ordered.find(unit => ['PENDING', 'CHANGES_REQUESTED'].includes(unit.status));
      const externalResult = brandManaged && ordered.find(unit => unit.status === 'APPROVED' && !measurementFor(latest?.payload, unit));
      if (pendingUnit && manage) { title = 'Có bản nháp đang chờ bạn duyệt'; description = label(pendingUnit); control = <Button type="primary" onClick={() => openUnit(pendingUnit)}>Duyệt bản nháp</Button>; }
      else if (externalDraft && manage) { title = 'Ghi nhận nội dung nhận từ Nhà sáng tạo'; description = label(externalDraft); control = <Button type="primary" onClick={() => startAction({ kind: 'submit', unit: externalDraft })}>Ghi nhận nội dung</Button>; }
      else if (externalResult && manage) { title = 'Ghi nhận bài đăng và kết quả'; description = label(externalResult); control = <Button type="primary" disabled={!!currentPublication(externalResult) && !canRecord} onClick={() => startAction({ kind: currentPublication(externalResult) ? 'outcome' : 'publish', unit: externalResult, editing: false })}>{currentPublication(externalResult) ? 'Ghi nhận kết quả' : 'Ghi nhận bài đăng'}</Button>; }
      else if (canAccept && canRecord && latest) { title = 'Đã đủ điều kiện nghiệm thu'; control = <Button type="primary" disabled={busy || loading} onClick={() => startAction({ kind: 'accept', outcomeRevision: latest.revision })}>Nghiệm thu kết quả</Button>; }
      else { title = 'Theo dõi công việc còn lại'; description = 'Xem ấn phẩm, kết quả đã ghi nhận và điều kiện nghiệm thu.'; control = <Button onClick={() => setTab('finance')}>Xem điều kiện nghiệm thu</Button>; }
    } else if (canPost) {
      const draft = ordered.find(unit => ['PENDING', 'CHANGES_REQUESTED'].includes(unit.status));
      const result = ordered.find(unit => unit.status === 'APPROVED' && !measurementFor(latest?.payload, unit));
      if (draft) { title = draft.status === 'CHANGES_REQUESTED' ? 'Có nội dung cần chỉnh sửa' : 'Bắt đầu nộp bản nháp'; description = label(draft); control = <Button type="primary" disabled={busy || loading} onClick={() => startAction({ kind: 'submit', unit: draft })}>{draft.status === 'CHANGES_REQUESTED' ? 'Nộp bản chỉnh sửa' : 'Nộp bản nháp'}</Button>; }
      else if (result && !currentPublication(result)) { title = 'Ấn phẩm đã duyệt, hãy thêm link bài đăng'; description = label(result); control = <Button type="primary" disabled={busy || loading} onClick={() => startAction({ kind: 'publish', unit: result })}>Ghi nhận bài đăng</Button>; }
      else if (result) { title = 'Bài đăng đã được ghi nhận'; description = 'Bạn có thể lấy chỉ số công khai, rồi kiểm tra và lưu kết quả.'; control = <Button type="primary" disabled={busy || loading} onClick={() => startAction({ kind: 'outcome', unit: result, editing: false })}>Ghi nhận kết quả</Button>; }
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
        {canPost && unit.status !== 'SUBMITTED' && <Button type="primary" disabled={loading}
          onClick={() => startAction({ kind: 'submit', unit })}>{brand ? 'Ghi nhận nội dung từ bên ngoài' : unit.status === 'CHANGES_REQUESTED' ? 'Nộp lại bản nháp' : 'Nộp bản nháp'}</Button>}
        {inProgress && manage && unit.status === 'SUBMITTED' && <>
          <Button type="primary" disabled={loading} onClick={() => startAction({ kind: 'approve', unit })}>Phê duyệt</Button>
          <Button danger={splitView} disabled={loading || unit.revisionRounds >= unit.maxRevisionRounds}
            onClick={() => startAction({ kind: 'changes', unit })}>Yêu cầu chỉnh sửa</Button>
          {unit.revisionRounds >= unit.maxRevisionRounds && <Typography.Text type="secondary">Đã hết lượt sửa.</Typography.Text>}
        </>}
        {canPost && unit.status !== 'APPROVED' && unit.submissionRevision > 0 && !post && <Button disabled={loading}
          onClick={() => startAction({ kind: 'publish', unit })}>
          Báo bài đã đăng sớm
        </Button>}
        {canPost && (!brand || canRecord) && unit.status === 'APPROVED' && post && <Button type="primary" disabled={loading || busy}
          onClick={() => startAction({ kind: 'outcome', unit, editing: !!measurement })}>
          {measurement ? 'Chỉnh sửa kết quả' : 'Nhập kết quả'}
        </Button>}
        {canPost && unit.status === 'APPROVED' && !post && <Button type="primary" disabled={loading || busy}
          onClick={() => startAction({ kind: 'publish', unit })}>Ghi nhận bài đăng</Button>}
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
        {splitView && buttons}
      </div>

      {unit.acceptanceChecklist.length > 0 && (
        <div className="ux-criteria-strip" aria-label="Tiêu chí duyệt nội dung">
          <span className="ux-criteria-label">Tiêu chí duyệt:</span>
          {unit.acceptanceChecklist.map(item => (
            <span key={item} className="ux-criteria-chip">
              <CheckCircle2 size={13} aria-hidden="true" />
              <span>{item}</span>
            </span>
          ))}
        </div>
      )}

      <DeliverableHistory
        collaborationId={id}
        unit={unit}
        canComment={!!canPost}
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
            <h1 className="collab-main-title">Chi tiết hợp tác</h1>
            <StatusTag status={snapshot.status} />
            <span className="collab-mode-pill">
              {snapshot.managementMode === 'BRAND_MANAGED'
                ? 'Brand quản lý bên ngoài' : 'Cùng Creator thực hiện'}
            </span>
          </div>
          <Space wrap className="collab-heading-actions">
            <Button size="small" icon={<DownloadOutlined />} disabled={loading} onClick={handleExportXlsx}>Xuất Excel (.xlsx)</Button>
            <Button size="small" icon={<ReloadOutlined />} aria-label="Tải lại" loading={loading} disabled={busy} onClick={() => void read()}>Tải lại</Button>
            {canCancel && <Button size="small" danger disabled={loading || busy} onClick={() => startAction({ kind: 'cancel' })}>
              Hủy hợp tác
            </Button>}
            {canLegacyReview && <Button size="small" type="primary" disabled={loading || busy}
              onClick={() => startAction({ kind: 'legacyReview' })}>
              Đánh giá hợp tác cũ
            </Button>}
          </Space>
        </div>

        {!['CANCELLED', 'TERMINATED'].includes(snapshot.status) && (() => {
          const stepIndex = snapshot.status === 'PLANNED' ? 0
            : snapshot.status === 'IN_PROGRESS' ? 1
            : snapshot.status === 'AWAITING_REVIEW' ? 2 : 3;
          const steps = ['Lên kế hoạch', 'Đang thực hiện', 'Chờ hoàn tất', 'Hoàn tất'];
          return (
            <div className="collab-stepper" aria-label="Tiến trình hợp tác">
              {steps.map((stepLabel, idx) => {
                const state = idx < stepIndex ? 'done' : idx === stepIndex ? (stepIndex === 3 ? 'done' : 'active') : 'todo';
                return (
                  <div key={stepLabel} className={`collab-step collab-step-${state}`}>
                    <span className="collab-step-dot">{idx < stepIndex || (idx === 3 && stepIndex === 3) ? '✓' : idx + 1}</span>
                    <span className="collab-step-label">{stepLabel}</span>
                    {idx < steps.length - 1 && <span className="collab-step-line" />}
                  </div>
                );
              })}
            </div>
          );
        })()}

        <div className="collab-meta-grid">
          <div className="collab-meta-tile">
            <span className="collab-meta-label">Chiến dịch</span>
            <strong className="collab-meta-val">{summary.campaignName || '—'}</strong>
          </div>
          <div className="collab-meta-tile">
            <span className="collab-meta-label">{brand ? 'Creator đối tác' : 'Nhãn hàng'}</span>
            <strong className="collab-meta-val">{(brand ? summary.creatorName : summary.brandName) || '—'}</strong>
          </div>
          <div className="collab-meta-tile">
            <span className="collab-meta-label">Kênh thực hiện</span>
            <strong className="collab-meta-val">{channels.map(channelLabel).join(', ') || summary.platform || '—'}</strong>
          </div>
          <div className="collab-meta-tile">
            <span className="collab-meta-label">Phí đã chốt</span>
            <strong className="collab-meta-val collab-meta-fee">{formatMoney(snapshot.agreedFee, snapshot.currency)}</strong>
          </div>
        </div>
      </header>
      <FlexibleLifecycleControls key={id} snapshot={snapshot} brand={brand} permissions={permissions}
        reviewAction={canSendReview && <Button type="primary" disabled={busy || loading}
          onClick={() => startAction({ kind: 'review', outcomeRevision: acceptedOutcome!.revision })}>Đánh giá & hoàn tất (Khuyến nghị)</Button>}
        onChanged={next => { setSnapshot(next); emitRealtimeSync(); }} />
      {renderNextAction()}
      {['LEGACY', 'BRAND_LEGACY_PLAN'].includes(snapshot.executionSource) && <Alert showIcon type="info"
        title="Hợp tác lịch sử" description={snapshot.executionSource === 'BRAND_LEGACY_PLAN'
          ? 'Kế hoạch do Brand ghi lại từ điều khoản cũ.'
          : 'Các lần nộp, duyệt và nghiệm thu chỉ hiển thị khi có dữ liệu đã lưu.'} />}
      {<div className="collab-tabs-card">
        <nav className="collab-tabs-bar" aria-label="Mục chi tiết hợp tác">
          {tabs.map(item => <button key={item.value} type="button" aria-pressed={tab === item.value}
            aria-label={item.label} className={'collab-tab-btn' + (tab === item.value ? ' active' : '')} onClick={() => setTab(item.value)}>
            {item.icon}
            <span>{item.label}</span>
            {item.value === 'progress' && ordered.length > 0 && (
              <span className="collab-tab-count">
                {ordered.filter(unit => unit.status === 'APPROVED').length}/{ordered.length}
              </span>
            )}
          </button>)}
        </nav>
        <div className="collab-tab-content-wrap">
      {tab === 'progress' && (() => {
        const approvedCount = ordered.filter(unit => unit.status === 'APPROVED').length;
        const approvedPct = ordered.length ? Math.round((approvedCount / ordered.length) * 100) : 0;
        const publishedPct = ordered.length ? Math.round((publishedUnits.length / ordered.length) * 100) : 0;
        return (
          <>
            <section className="ux-ops-strip" aria-label="Tiến độ thực hiện">
              <div className="ux-ops-cell">
                <div className="ux-ops-cell-main">
                  <span className="ux-ops-label">Ấn phẩm đã duyệt</span>
                  <strong className="ux-ops-val">{ordered.length ? `${approvedCount}/${ordered.length}` : '—'}</strong>
                </div>
                {ordered.length > 0 && (
                  <div className="ux-ops-meter" aria-hidden="true">
                    <div
                      className={'ux-ops-meter-fill' + (approvedPct === 100 ? ' is-complete' : '')}
                      style={{ width: `${approvedPct}%` }}
                    />
                  </div>
                )}
              </div>
              <div className="ux-ops-cell">
                <div className="ux-ops-cell-main">
                  <span className="ux-ops-label">Ấn phẩm đã có bài đăng</span>
                  <strong className="ux-ops-val">{ordered.length ? `${publishedUnits.length}/${ordered.length}` : '—'}</strong>
                </div>
                {ordered.length > 0 && (
                  <div className="ux-ops-meter" aria-hidden="true">
                    <div
                      className={'ux-ops-meter-fill' + (publishedPct === 100 ? ' is-complete' : '')}
                      style={{ width: `${publishedPct}%` }}
                    />
                  </div>
                )}
              </div>
              <div className="ux-ops-cell">
                <div className="ux-ops-cell-main">
                  <span className="ux-ops-label">Hạn nộp sớm nhất</span>
                  <strong className="ux-ops-val">{formatDate(ordered[0]?.dueAt)}</strong>
                </div>
              </div>
            </section>

            {planned && canReadDeal && !loading && (
              <>
                {!snapshot.dealId && <Alert type="info" showIcon title="Chưa có Deal liên kết để bắt đầu hợp tác." />}
                {!brandManaged && snapshot.assignmentStatus === 'WAITING_FOR_VERIFICATION' && <Alert type="info" showIcon title="Chờ Creator xác minh kênh." />}
                {!brandManaged && snapshot.assignmentStatus === 'WAITING_FOR_ACCEPTANCE' && <Alert type="info" showIcon title="Chờ Creator xác nhận điều khoản." />}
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
              { key: 'link', label: 'Bài đăng', children: legacyOutcome.publishedContentUrl
                ? <HttpsLink url={legacyOutcome.publishedContentUrl}>Mở bài đăng</HttpsLink> : '—' },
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
                <Space size={10} wrap>
                  <span>{brand ? 'Tài chính & nghiệm thu' : 'Trạng thái nghiệm thu'}</span>
                  <Tag color={accepted?.outcomeRevision === latest.revision ? 'success' : 'default'} style={{ margin: 0 }}>
                    {accepted?.outcomeRevision === latest.revision ? 'Đã nghiệm thu' : 'Chưa nghiệm thu'}
                  </Tag>
                </Space>
              }
              extra={
                <Space wrap size={8}>
                  <Button size="small" icon={<DownloadOutlined />} disabled={loading} onClick={handleExportXlsx}>
                    Xuất Excel (.xlsx)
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
                          disabled={loading || busy}
                          onClick={() => startAction({ kind: 'accept', outcomeRevision: latest.revision })}
                        >
                          Nghiệm thu
                        </Button>
                      )}
                    </>
                  )}
                </Space>
              }
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {brand && (
                  latest.calculation.actualCost != null ? (
                    <>
                      <OutcomeFinance outcome={latest} />
                      {latest.payload.gmv == null && latest.payload.revenue == null && (
                        <Alert
                          type="info"
                          showIcon
                          title="Chưa có dữ liệu doanh thu / GMV"
                          description="Nếu đây là chiến dịch bán hàng, bạn có thể bổ sung GMV/Doanh thu (chỉ Brand xem được) để tự động tính ROAS, ROI và xuất báo cáo Excel."
                          action={inProgress && canRecord && canSaveFinance ? (
                            <Button size="small" onClick={openFinance}>Bổ sung ngay</Button>
                          ) : undefined}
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
                  if (issue.unit) { setSelectedUnitId(issue.unit.id); setTab('progress'); }
                  else if (issue.target === 'finance' && canRecord && canSaveFinance) openFinance();
                  else setTab(issue.target === 'plan' ? 'progress' : 'kpi');
                }}>{issue.unit ? 'Xem ấn phẩm' : issue.target === 'finance' ? canRecord && canSaveFinance ? 'Ghi / xác nhận chi phí' : canRecord ? 'Chờ kết quả bài đăng' : 'Cần quyền ghi chi phí' : 'Xem kế hoạch'}</Button>
              </li>)}
            </ul>} />}
          {tab === 'history' && <OutcomeHistory snapshot={snapshot} brand={brand} label={label} />}
        </>}
      </>}
      {tab === 'progress' && <EvidenceImages key={id} id={id} canUpload={!!canPost} />}
      {brand && snapshot.review && tab === 'history' && <Card title="Đánh giá cuối">
        <Descriptions size="small" column={{ xs: 1, sm: 2 }} items={[
          { key: 'overall', label: 'Điểm tổng thể', children: `${snapshot.review.overallRating}/5` },
          { key: 'fit', label: 'Độ phù hợp', children: `${snapshot.review.brandFitRating}/5` },
          { key: 'again', label: 'Hợp tác lại', children: snapshot.review.wouldCollaborateAgain ? 'Có' : 'Không' },
          { key: 'date', label: 'Ngày đánh giá', children: formatDate(snapshot.review.reviewedAt) },
          { key: 'source', label: 'Nguồn', children: snapshot.review.acceptedOutcomeRevision
            ? `Kết quả đã nghiệm thu · Phiên bản ${snapshot.review.acceptedOutcomeRevision}` : 'Dữ liệu lịch sử' },
          { key: 'note', label: 'Ghi chú', children: snapshot.review.note || '—' },
          { key: 'tags', label: 'Nhãn', children: snapshot.review.reviewTags?.map(tag => <Tag key={tag}>{tag}</Tag>) },
        ]} />
      </Card>}
        </div>
      </div>}
    </>}
    {action && <Modal open title={action.kind === 'submit' && brand ? 'Ghi nhận nội dung nhận bên ngoài'
      : action.kind === 'publish' && action.unit?.status === 'APPROVED' ? 'Ghi nhận bài đăng'
      : action.kind === 'finance' ? 'Ghi nhận chi phí thực tế'
      : action.kind === 'outcome' ? (action.editing ? 'Chỉnh sửa kết quả bài đăng' : 'Nhập kết quả bài đăng') : actionLabels[action.kind]}
      okText={action.kind === 'submit' && brand ? 'Lưu nội dung' : action.kind === 'publish' && action.unit?.status === 'APPROVED' ? 'Lưu bài đăng' : actionLabels[action.kind]} cancelText="Đóng"
      onCancel={closeAction} confirmLoading={busy}
      okButtonProps={{ htmlType: 'submit', form: 'collaboration-execution-form',
        disabled: !allowed || conflict || loading || (videoSubmission && !videoFile) }} cancelButtonProps={{ disabled: busy }}
      closable={!busy} mask={{ closable: !busy }} keyboard={!busy}
      centered
      className="collab-execution-modal"
      styles={{ body: { maxHeight: 'calc(100dvh - 150px)', overflowY: 'auto', paddingRight: 4 } }}
      width={['outcome', 'finance', 'setup', 'review', 'legacyReview'].includes(action.kind) ? 840 : 540}>
      <Form<ActionValues> id="collaboration-execution-form" layout="vertical" onFinish={submit} disabled={busy}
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
              videoUpload.current = null;
            }
          }}>Tải bản mới</Button> : undefined} />}
        {refreshed && <Alert showIcon type={allowed ? 'info' : 'warning'} title={allowed
          ? `Đã tải phiên bản thực thi ${snapshot?.executionRevision}. Kiểm tra nội dung trước khi gửi lại.`
          : 'Bản nộp hoặc trạng thái đã thay đổi. Hãy đối chiếu chi tiết trước khi mở lại thao tác.'} />}
        {action.kind === 'start' && <p>Chuyển hợp tác sang đang thực hiện để bắt đầu nhận bản nháp.</p>}
        {action.kind === 'setup' && <LegacyPlanFields channels={channels} />}
        {['cancel', 'changes', 'exception', 'reopen'].includes(action.kind) && (
          <>
            {action.kind === 'changes' && <InsertTimestampFeedbackHelper comments={latestReviewComments} />}
            <Form.Item name="reason" label="Lý do" rules={[requiredText]}><Input.TextArea maxLength={action.kind === 'cancel' ? 1000 : 2000} /></Form.Item>
          </>
        )}
        {videoSubmission && <DraftVideoField file={videoFile} disabled={busy} percent={uploadPercent}
          onChange={file => { setVideoFile(file); setFailure(''); videoUpload.current = null; }} />}
        {(action.kind === 'publish' || (action.kind === 'submit' && !videoSubmission)) && (
          <>
            {action.kind === 'submit' && !brand && (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 14, borderRadius: 10 }}
                title="Hướng dẫn gửi bản nháp cho Thương hiệu xem trước"
                description="Dán link Google Drive (bật quyền Ai có đường dẫn đều xem được), YouTube Không công khai (Unlisted) hoặc link video xem trước để Thương hiệu kiểm tra và duyệt."
              />
            )}
            <Form.Item
              name="url"
              label={action.kind === 'submit' ? brand ? 'Link nội dung nhận được' : 'Link bản nháp' : 'Link bài đăng'}
              rules={[requiredText, httpsRule]}
            >
              <Input
                prefix={<LinkOutlined style={{ color: '#64748B' }} />}
                maxLength={2000}
                placeholder={action.kind === 'submit' && !brand
                  ? 'https://drive.google.com/... hoặc https://youtu.be/...'
                  : 'https://…'}
              />
            </Form.Item>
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
  </div>;
}
