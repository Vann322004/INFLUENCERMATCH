import type { CollaborationStatus, PaymentStatus } from '../../types/api/collaboration.types';

export interface OperationalCollaborationItem {
  id: string;
  campaignId: string;
  campaignName?: string | null;
  creatorName: string;
  platform?: string | null;
  status: CollaborationStatus;
  paymentStatus?: PaymentStatus | null;
  managementMode?: 'COLLABORATIVE' | 'BRAND_MANAGED' | null;
  contractStatus?: 'WAITING_BRAND' | 'WAITING_CREATOR' | 'SIGNED' | 'DECLINED' | null;
  hasFinalContract: boolean;
  agreedFee?: number | null;
  currency?: string | null;
  totalDeliverables: number;
  approvedDeliverables: number;
  submittedDeliverables: number;
  changesRequestedDeliverables: number;
  exhaustedRevisionDeliverables: number;
  overdueDeliverables: number;
  dueSoonDeliverables: number;
  earlyUnacknowledgedPublications: number;
  pendingExitRequests: number;
  hasOutcome: boolean;
  hasAcceptance: boolean;
  earliestDueAt?: string | null;
  updatedAt?: string | null;
}

export type HealthCategory = 'OVERDUE' | 'AT_RISK' | 'ON_TRACK' | 'UNKNOWN';
export type BottleneckActor = 'BRAND' | 'CREATOR' | 'MUTUAL' | 'NONE';

export interface OperationalTask {
  id: string;
  collaborationId: string;
  campaignId: string;
  creatorName: string;
  campaignName?: string | null;
  actor: 'BRAND' | 'CREATOR';
  urgency: 'HIGH' | 'MEDIUM' | 'LOW';
  kind:
    | 'PENDING_TERMINATION'
    | 'OVERDUE_DELIVERABLE'
    | 'CONTENT_APPROVAL'
    | 'EARLY_PUBLICATION_EXCEPTION'
    | 'ACCEPTANCE_READINESS'
    | 'CONTRACT_READINESS'
    | 'REVISION_REQUESTED'
    | 'UPCOMING_DEADLINE'
    | 'PAYMENT_CONFIRMATION'
    | 'PAYMENT_DISPUTED'
    | 'FINAL_REVIEW';
  title: string;
  reason: string;
  deadline?: string | null;
  targetTab: 'progress' | 'kpi' | 'finance' | 'history';
  actionLabel: string;
}

export interface CampaignHealthSummary {
  overall: HealthCategory;
  totalEvaluated: number;
  overdueCount: number;
  atRiskCount: number;
  onTrackCount: number;
  unknownCount: number;
  brandBottleneckCount: number;
  creatorBottleneckCount: number;
  dueSoonThresholdHours: number;
  reasons: string[];
}

export const DUE_SOON_THRESHOLD_HOURS = 48;

export function classifyCollaborationHealth(item: OperationalCollaborationItem): {
  health: HealthCategory;
  bottleneck: BottleneckActor;
  reasons: string[];
} {
  if (item.status === 'CANCELLED' || item.status === 'TERMINATED') {
    return { health: 'ON_TRACK', bottleneck: 'NONE', reasons: [] };
  }

  const reasons: string[] = [];
  let hasBrandDelay = false;
  let hasCreatorDelay = false;

  if (item.status === 'IN_PROGRESS' && item.overdueDeliverables > 0) {
    reasons.push(`${item.overdueDeliverables} ấn phẩm quá hạn bàn giao`);
    if (item.submittedDeliverables > 0) {
      hasBrandDelay = true;
    } else {
      hasCreatorDelay = true;
    }
    return {
      health: 'OVERDUE',
      bottleneck: hasBrandDelay && hasCreatorDelay ? 'MUTUAL' : hasBrandDelay ? 'BRAND' : 'CREATOR',
      reasons,
    };
  }

  if (item.pendingExitRequests > 0) {
    reasons.push('Có yêu cầu dừng hợp tác đang chờ xử lý');
  }
  if (item.exhaustedRevisionDeliverables > 0) {
    reasons.push(`${item.exhaustedRevisionDeliverables} ấn phẩm đã hết lượt chỉnh sửa`);
    hasCreatorDelay = true;
  }
  if (item.earlyUnacknowledgedPublications > 0) {
    reasons.push('Bài đăng sớm chưa được Brand xác nhận ngoại lệ');
    hasBrandDelay = true;
  }
  if (item.dueSoonDeliverables > 0 && item.status === 'IN_PROGRESS') {
    reasons.push(`${item.dueSoonDeliverables} ấn phẩm đến hạn trong ${DUE_SOON_THRESHOLD_HOURS}h tới`);
    if (item.submittedDeliverables > 0) hasBrandDelay = true;
    else hasCreatorDelay = true;
  }
  if (item.submittedDeliverables > 0) {
    hasBrandDelay = true;
  }
  if (item.status === 'PLANNED' && !item.hasFinalContract) {
    if (item.contractStatus === 'WAITING_CREATOR') hasCreatorDelay = true;
    else hasBrandDelay = true;
  }
  if (item.status === 'AWAITING_REVIEW') {
    hasBrandDelay = true;
  }

  if (reasons.length > 0) {
    return {
      health: 'AT_RISK',
      bottleneck: hasBrandDelay && hasCreatorDelay ? 'MUTUAL' : hasBrandDelay ? 'BRAND' : hasCreatorDelay ? 'CREATOR' : 'NONE',
      reasons,
    };
  }

  if (item.status !== 'COMPLETED' && item.totalDeliverables === 0) {
    return {
      health: 'UNKNOWN',
      bottleneck: hasBrandDelay ? 'BRAND' : hasCreatorDelay ? 'CREATOR' : 'NONE',
      reasons: ['Chưa có kế hoạch ấn phẩm bàn giao'],
    };
  }

  return {
    health: 'ON_TRACK',
    bottleneck: hasBrandDelay ? 'BRAND' : hasCreatorDelay ? 'CREATOR' : 'NONE',
    reasons: [],
  };
}

export function deriveCampaignHealthSummary(items: OperationalCollaborationItem[]): CampaignHealthSummary {
  const activeItems = items.filter(i => i.status !== 'CANCELLED' && i.status !== 'TERMINATED');
  let overdueCount = 0;
  let atRiskCount = 0;
  let onTrackCount = 0;
  let unknownCount = 0;
  let brandBottleneckCount = 0;
  let creatorBottleneckCount = 0;
  const reasonSet = new Set<string>();

  for (const item of activeItems) {
    const res = classifyCollaborationHealth(item);
    if (res.health === 'OVERDUE') overdueCount += 1;
    else if (res.health === 'AT_RISK') atRiskCount += 1;
    else if (res.health === 'UNKNOWN') unknownCount += 1;
    else onTrackCount += 1;

    if (res.bottleneck === 'BRAND' || res.bottleneck === 'MUTUAL') brandBottleneckCount += 1;
    if (res.bottleneck === 'CREATOR' || res.bottleneck === 'MUTUAL') creatorBottleneckCount += 1;
    for (const r of res.reasons) reasonSet.add(r);
  }

  const overall: HealthCategory = activeItems.length === 0
    ? 'UNKNOWN'
    : overdueCount > 0
      ? 'OVERDUE'
      : atRiskCount > 0
        ? 'AT_RISK'
        : unknownCount === activeItems.length
          ? 'UNKNOWN'
          : 'ON_TRACK';

  return {
    overall,
    totalEvaluated: activeItems.length,
    overdueCount,
    atRiskCount,
    onTrackCount,
    unknownCount,
    brandBottleneckCount,
    creatorBottleneckCount,
    dueSoonThresholdHours: DUE_SOON_THRESHOLD_HOURS,
    reasons: [...reasonSet],
  };
}

/**
 * Derives deduplicated operational tasks from campaign-wide OperationalCollaborationItem records.
 * Never infers payment overdue without explicit due date; payment tasks are distinct from acceptance.
 */
export function deriveOperationalTasks(items: OperationalCollaborationItem[]): OperationalTask[] {
  const tasks: OperationalTask[] = [];
  const seen = new Set<string>();

  const pushTask = (task: OperationalTask) => {
    const dedupeKey = `${task.collaborationId}:${task.kind}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    tasks.push(task);
  };

  for (const item of items) {
    if (item.status === 'CANCELLED' || item.status === 'TERMINATED') continue;

    if (item.pendingExitRequests > 0) {
      pushTask({
        id: `${item.id}:exit`,
        collaborationId: item.id,
        campaignId: item.campaignId,
        creatorName: item.creatorName,
        campaignName: item.campaignName,
        actor: 'BRAND',
        urgency: 'HIGH',
        kind: 'PENDING_TERMINATION',
        title: 'Xử lý đề nghị dừng hợp tác',
        reason: `${item.creatorName} có ${item.pendingExitRequests} đề nghị dừng đang chờ xử lý.`,
        deadline: item.earliestDueAt,
        targetTab: 'progress',
        actionLabel: 'Xem đề nghị',
      });
    }

    if (item.status === 'PLANNED' && !item.hasFinalContract) {
      const waitingCreator = item.contractStatus === 'WAITING_CREATOR';
      pushTask({
        id: `${item.id}:contract`,
        collaborationId: item.id,
        campaignId: item.campaignId,
        creatorName: item.creatorName,
        campaignName: item.campaignName,
        actor: waitingCreator ? 'CREATOR' : 'BRAND',
        urgency: 'MEDIUM',
        kind: 'CONTRACT_READINESS',
        title: waitingCreator ? 'Chờ Nhà sáng tạo ký hợp đồng' : 'Hoàn thiện & ký hợp đồng',
        reason: waitingCreator
          ? 'Thương hiệu đã ký hợp đồng, đang chờ Nhà sáng tạo hoàn tất chữ ký.'
          : 'Cần tạo và ký hợp đồng điện tử trước khi bắt đầu hợp tác.',
        deadline: item.earliestDueAt,
        targetTab: 'progress',
        actionLabel: 'Xem hợp đồng',
      });
    }

    if (item.status === 'IN_PROGRESS') {
      if (item.submittedDeliverables > 0) {
        pushTask({
          id: `${item.id}:approval`,
          collaborationId: item.id,
          campaignId: item.campaignId,
          creatorName: item.creatorName,
          campaignName: item.campaignName,
          actor: 'BRAND',
          urgency: item.overdueDeliverables > 0 || item.dueSoonDeliverables > 0 ? 'HIGH' : 'MEDIUM',
          kind: 'CONTENT_APPROVAL',
          title: `Duyệt ${item.submittedDeliverables} bản nháp đã nộp`,
          reason: `${item.creatorName} đang chờ Thương hiệu duyệt hoặc phản hồi bản nháp.`,
          deadline: item.earliestDueAt,
          targetTab: 'progress',
          actionLabel: 'Duyệt bản nháp',
        });
      }

      if (item.earlyUnacknowledgedPublications > 0) {
        pushTask({
          id: `${item.id}:exception`,
          collaborationId: item.id,
          campaignId: item.campaignId,
          creatorName: item.creatorName,
          campaignName: item.campaignName,
          actor: 'BRAND',
          urgency: 'HIGH',
          kind: 'EARLY_PUBLICATION_EXCEPTION',
          title: 'Xác nhận ngoại lệ bài đăng sớm',
          reason: 'Có bài đăng được đăng trước khi duyệt bản nháp, cần Brand xác nhận để mở khóa nghiệm thu.',
          deadline: item.earliestDueAt,
          targetTab: 'progress',
          actionLabel: 'Xử lý ngoại lệ',
        });
      }

      if (item.overdueDeliverables > 0 && item.submittedDeliverables === 0) {
        pushTask({
          id: `${item.id}:overdue`,
          collaborationId: item.id,
          campaignId: item.campaignId,
          creatorName: item.creatorName,
          campaignName: item.campaignName,
          actor: 'CREATOR',
          urgency: 'HIGH',
          kind: 'OVERDUE_DELIVERABLE',
          title: `${item.overdueDeliverables} ấn phẩm quá hạn bàn giao`,
          reason: 'Chưa nhận được bản nháp hoặc ấn phẩm đã quá hạn nộp theo hợp đồng.',
          deadline: item.earliestDueAt,
          targetTab: 'progress',
          actionLabel: 'Kiểm tra tiến độ',
        });
      } else if (item.changesRequestedDeliverables > 0) {
        pushTask({
          id: `${item.id}:revision`,
          collaborationId: item.id,
          campaignId: item.campaignId,
          creatorName: item.creatorName,
          campaignName: item.campaignName,
          actor: 'CREATOR',
          urgency: item.exhaustedRevisionDeliverables > 0 ? 'HIGH' : 'MEDIUM',
          kind: 'REVISION_REQUESTED',
          title: 'Chờ Nhà sáng tạo nộp lại bản chỉnh sửa',
          reason: item.exhaustedRevisionDeliverables > 0
            ? 'Đã chạm giới hạn số vòng chỉnh sửa theo hợp đồng.'
            : `${item.changesRequestedDeliverables} ấn phẩm đang chờ bản chỉnh sửa mới.`,
          deadline: item.earliestDueAt,
          targetTab: 'progress',
          actionLabel: 'Xem ấn phẩm',
        });
      } else if (item.dueSoonDeliverables > 0 && item.submittedDeliverables === 0) {
        pushTask({
          id: `${item.id}:duesoon`,
          collaborationId: item.id,
          campaignId: item.campaignId,
          creatorName: item.creatorName,
          campaignName: item.campaignName,
          actor: 'CREATOR',
          urgency: 'MEDIUM',
          kind: 'UPCOMING_DEADLINE',
          title: `${item.dueSoonDeliverables} ấn phẩm sắp đến hạn (${DUE_SOON_THRESHOLD_HOURS}h)`,
          reason: 'Hạn bàn giao trong 48 giờ tới.',
          deadline: item.earliestDueAt,
          targetTab: 'progress',
          actionLabel: 'Theo dõi',
        });
      }

      if (
        item.totalDeliverables > 0
        && item.approvedDeliverables === item.totalDeliverables
        && item.hasOutcome
        && !item.hasAcceptance
      ) {
        pushTask({
          id: `${item.id}:accept`,
          collaborationId: item.id,
          campaignId: item.campaignId,
          creatorName: item.creatorName,
          campaignName: item.campaignName,
          actor: 'BRAND',
          urgency: 'MEDIUM',
          kind: 'ACCEPTANCE_READINESS',
          title: 'Kiểm tra điều kiện & nghiệm thu kết quả',
          reason: 'Tất cả ấn phẩm đã duyệt và có bản ghi kết quả.',
          deadline: item.earliestDueAt,
          targetTab: 'finance',
          actionLabel: 'Nghiệm thu',
        });
      }
    }

    if (item.status === 'AWAITING_REVIEW') {
      pushTask({
        id: `${item.id}:review`,
        collaborationId: item.id,
        campaignId: item.campaignId,
        creatorName: item.creatorName,
        campaignName: item.campaignName,
        actor: 'BRAND',
        urgency: 'MEDIUM',
        kind: 'FINAL_REVIEW',
        title: 'Đánh giá cuối & hoàn tất hợp tác',
        reason: 'Kết quả đã được nghiệm thu, chờ Brand đánh giá để hoàn tất.',
        deadline: null,
        targetTab: 'progress',
        actionLabel: 'Đánh giá ngay',
      });
    }

    if ((item.status === 'AWAITING_REVIEW' || item.status === 'COMPLETED')) {
      if (item.paymentStatus === 'DISPUTED') {
        pushTask({
          id: `${item.id}:disputed`,
          collaborationId: item.id,
          campaignId: item.campaignId,
          creatorName: item.creatorName,
          campaignName: item.campaignName,
          actor: 'BRAND',
          urgency: 'HIGH',
          kind: 'PAYMENT_DISPUTED',
          title: 'Đối soát lại thanh toán bị báo chưa nhận',
          reason: `${item.creatorName} phản hồi chưa nhận được khoản chuyển khoản ngoài hệ thống.`,
          deadline: null,
          targetTab: 'finance',
          actionLabel: 'Báo lại thanh toán',
        });
      } else if (item.paymentStatus === 'BRAND_REPORTED') {
        pushTask({
          id: `${item.id}:payment-confirm`,
          collaborationId: item.id,
          campaignId: item.campaignId,
          creatorName: item.creatorName,
          campaignName: item.campaignName,
          actor: 'CREATOR',
          urgency: 'LOW',
          kind: 'PAYMENT_CONFIRMATION',
          title: 'Chờ Nhà sáng tạo xác nhận đã nhận tiền',
          reason: 'Thương hiệu đã báo chuyển khoản ngoài nền tảng.',
          deadline: null,
          targetTab: 'finance',
          actionLabel: 'Xem thanh toán',
        });
      }
    }
  }

  const urgencyWeight = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  return tasks.sort((a, b) => {
    const u = urgencyWeight[a.urgency] - urgencyWeight[b.urgency];
    if (u !== 0) return u;
    if (a.actor !== b.actor) return a.actor === 'BRAND' ? -1 : 1;
    return a.creatorName.localeCompare(b.creatorName, 'vi');
  });
}
