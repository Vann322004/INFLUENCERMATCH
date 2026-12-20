import { wf, workflowLocale } from '../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import { useBookingFilters } from './BookingFilters';
import { Alert, Avatar, Button, Card, Empty, Input, Modal, Pagination, Progress, Select, Skeleton, Space, Spin, Table, Tag } from 'antd';
import type { TableColumnsType } from 'antd';
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { authService } from '../../services/api/authService';
import { collaborationService } from '../../services/api/collaborationService';
import { dealService, type CooperationBudget } from '../../services/api/dealService';
import { campaignHistoryService } from '../../services/api/campaignHistoryService';
import CollaborationCommandCenter from './CollaborationCommandCenter';
import type { OperationalCollaborationItem } from './commandCenter';
import { getErrorMessage } from '../../i18n/workflowErrors';
import type { CampaignResponse } from '../../types/api/campaign.types';
import type { CollaborationStatus, CollaborationSummary, ExecutionSnapshot, PendingAssignment } from '../../types/api/collaboration.types';
import { RetryAlert, StatusTag, statusOptions } from './CollaborationExecutionPanel';
import { emitRealtimeSync, useRealtimePageSync } from '../../hooks/useRealtimePageSync';
import { invalidateBrandKey, peekBrandCache, runBrandCached } from '../../services/brandCache';
import { invalidateCreatorKey, peekCreatorCache, runCreatorCached } from '../../services/creatorCache';
import { useCollaborationPermissions } from './useCollaborationPermissions';
import { channelLabel, formatDate, formatMoney, formatNumber } from './ExecutionForms';
import { OperationsTable } from './OperationsTables';
import { rememberCampaign } from '../../services/campaignContext';
import { buildCampaignSelectOptions, filterCampaignOption } from '../../utils/campaignSelect';
import { useRegisterCopilotContext } from '../../features/copilot';
import './CollaborationPage.css';

const pageSize = 10;

const sortOptions = [
  { value: 'priority', get label() { return wf('priority'); } },
  { value: 'newest', get label() { return wf('latestUpdates'); } },
  { value: 'oldest', get label() { return wf('oldestUpdates'); } },
  { value: 'name-asc', get label() { return wf('campaignAZ'); } },
  { value: 'name-desc', get label() { return wf('campaignZA'); } },
  { value: 'status', get label() { return wf('collaborationStatus'); } },
] as const;
type SortOrder = typeof sortOptions[number]['value'];
type BrandCollaborationRow = CollaborationSummary & { campaignName: string };

type FilterTabKey = 'ALL' | 'REVIEW' | 'PRODUCTION' | 'COMPLETED' | 'CANCELLED';

const statusOrder: Record<CollaborationStatus, number> = {
  AWAITING_REVIEW: 0, IN_PROGRESS: 1, PLANNED: 2, COMPLETED: 3, CANCELLED: 4, TERMINATED: 5,
};
const nameOrder = new Intl.Collator('vi', { sensitivity: 'base', numeric: true });

function searchableName(value: string) {
  return value.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim();
}

function isAwaitingReviewRow(row: BrandCollaborationRow, snapshot?: ExecutionSnapshot) {
  if (row.status === 'AWAITING_REVIEW') return true;
  if (row.status === 'IN_PROGRESS' && snapshot?.deliverables?.some(unit => unit.status === 'SUBMITTED')) return true;
  return false;
}

function rowCategory(row: BrandCollaborationRow, snapshot?: ExecutionSnapshot): Exclude<FilterTabKey, 'ALL'> {
  if (row.status === 'COMPLETED') return 'COMPLETED';
  if (row.status === 'CANCELLED' || row.status === 'TERMINATED') return 'CANCELLED';
  if (isAwaitingReviewRow(row, snapshot)) return 'REVIEW';
  return 'PRODUCTION';
}

function compareRows(
  left: BrandCollaborationRow,
  right: BrandCollaborationRow,
  sort: SortOrder,
  snapshots: Record<string, ExecutionSnapshot>,
) {
  if (sort === 'priority') {
    const rankMap: Record<Exclude<FilterTabKey, 'ALL'>, number> = {
      REVIEW: 0,
      PRODUCTION: 1,
      COMPLETED: 2,
      CANCELLED: 3,
    };
    const rank = rankMap[rowCategory(left, snapshots[left.id])] - rankMap[rowCategory(right, snapshots[right.id])];
    if (rank) return rank;
  } else if (sort === 'status') {
    const rank = statusOrder[left.status] - statusOrder[right.status];
    if (rank) return rank;
  }
  const name = nameOrder.compare(left.campaignName, right.campaignName);
  if (sort === 'name-asc' || sort === 'name-desc') {
    return (sort === 'name-desc' ? -name : name) || left.id.localeCompare(right.id);
  }
  const leftDate = Date.parse(left.updatedAt ?? '');
  const rightDate = Date.parse(right.updatedAt ?? '');
  if (Number.isFinite(leftDate) !== Number.isFinite(rightDate)) return Number.isFinite(leftDate) ? -1 : 1;
  const dateOrder = leftDate - rightDate;
  return (sort === 'oldest' ? dateOrder : -dateOrder) || name || left.id.localeCompare(right.id);
}

function formatShortDeadline(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month} ${hours}:${minutes}`;
}

function formatCreatorHandle(row: CollaborationSummary) {
  const username = row.channels?.[0]?.username?.trim();
  if (username) return username.startsWith('@') ? username : `@${username}`;
  if (row.channelName?.trim()) return row.channelName.trim();
  return row.channels?.map(channelLabel).join(', ') || row.platform || '—';
}

function formatVnd(amount?: number | null, currency?: string | null) {
  if (amount == null) return '—';
  if (!currency || currency.toUpperCase() === 'VND') {
    return wf('timesLabel1031', { v0: new Intl.NumberFormat(workflowLocale()).format(Math.round(amount)) });
  }
  return formatMoney(amount, currency);
}

function formatPlatformVi(platform?: string | null) {
  if (!platform) return '';
  const key = platform.trim().toUpperCase();
  if (key === 'TIKTOK') return 'TikTok';
  if (key === 'INSTAGRAM') return 'Instagram';
  if (key === 'FACEBOOK') return 'Facebook';
  return ['TIKTOK', 'INSTAGRAM', 'FACEBOOK'].includes(key) ? platform : 'Khác';
}

function CreatorName({ row }: { row: CollaborationSummary }) {
  useTranslation('outreach');
  const name = row.creatorName ?? row.channelName ?? wf('creatorLabel504');
  const handle = formatCreatorHandle(row);
  return <div className="collab-creator-cell">
    <Avatar size={36} src={row.avatarUrl} className="collab-creator-avatar">{name.slice(0, 1)}</Avatar>
    <div className="collab-creator-meta">
      <strong className="collab-creator-name">{name}</strong>
      <span className="collab-creator-handle">{handle}</span>
    </div>
  </div>;
}

function rowStatusMeta(row: BrandCollaborationRow, snapshot?: ExecutionSnapshot): {
  label: string;
  tone: 'review' | 'production' | 'planned' | 'completed' | 'cancelled';
  dot?: boolean;
} {
  if (row.contractStatus === 'DECLINED') return { label: wf('declineContract'), tone: 'cancelled' };
  if (row.status === 'CANCELLED') return { label: wf('cancelled'), tone: 'cancelled' };
  if (row.status === 'TERMINATED') return { label: wf('terminated'), tone: 'cancelled' };
  if (row.status === 'COMPLETED') return { label: wf('completedLabel1034'), tone: 'completed' };
  if (isAwaitingReviewRow(row, snapshot)) return { label: wf('draftPendingReview'), tone: 'review', dot: true };
  if (row.status === 'PLANNED') {
    if (row.contractStatus === 'WAITING_BRAND') return { label: wf('noContract'), tone: 'planned' };
    if (row.contractStatus === 'WAITING_CREATOR') return { label: wf('awaitingCreatorSignature'), tone: 'planned' };
    return { label: wf('planned'), tone: 'planned' };
  }
  return { label: wf('inProduction'), tone: 'production' };
}

function BrandContractStatus({ row, snapshot }: { row: BrandCollaborationRow; snapshot?: ExecutionSnapshot }) {
  const meta = rowStatusMeta(row, snapshot);
  return <span className={`collab-status-pill is-${meta.tone}`}>
    {meta.dot && <span className="collab-status-dot" aria-hidden />}
    {meta.label}
  </span>;
}

function progressMeta(row: BrandCollaborationRow, snapshot?: ExecutionSnapshot) {
  const units = snapshot?.deliverables ?? [];
  const total = units.length;
  const approved = units.filter(unit => unit.status === 'APPROVED').length;
  const submitted = units.filter(unit => unit.status === 'SUBMITTED').length;
  const deadline = units.map(unit => unit.dueAt).filter(Boolean).sort()[0];
  const awaitingReview = isAwaitingReviewRow(row, snapshot);

  if (row.status === 'COMPLETED') {
    return {
      text: total ? wf('deliverablesLabel1039', { v0: approved, v1: total }) : wf('acceptedLabel1040'),
      deadline: formatShortDeadline(deadline || row.updatedAt),
      percent: 100,
      tone: 'green' as const,
    };
  }
  if (row.status === 'CANCELLED' || row.status === 'TERMINATED') {
    return {
      text: total ? wf('deliverablesLabel1039', { v0: approved, v1: total }) : wf('stopped'),
      deadline: formatShortDeadline(deadline || row.updatedAt),
      percent: total ? Math.round((approved / total) * 100) : 0,
      tone: 'muted' as const,
    };
  }
  if (awaitingReview) {
    const ratio = total ? Math.max(60, Math.round(((approved + submitted * 0.65) / total) * 100)) : 65;
    return {
      text: wf('draftSubmitted'),
      deadline: formatShortDeadline(deadline),
      percent: Math.min(95, ratio),
      tone: 'purple' as const,
    };
  }
  if (row.status === 'PLANNED') {
    return {
      text: row.contractStatus === 'WAITING_CREATOR' ? wf('awaitingPartnerSignature') : wf('awaitingStart'),
      deadline: formatShortDeadline(deadline),
      percent: 15,
      tone: 'muted' as const,
    };
  }
  const prodPercent = total ? Math.max(25, Math.round((approved / total) * 100)) : 35;
  return {
    text: total && approved > 0 ? wf('deliverablesLabel1039', { v0: approved, v1: total }) : wf('filming'),
    deadline: formatShortDeadline(deadline),
    percent: prodPercent,
    tone: 'green' as const,
  };
}

function deliverableSubtitle(row: BrandCollaborationRow, snapshot?: ExecutionSnapshot) {
  const units = snapshot?.deliverables ?? [];
  const rawPlatform = row.channels?.[0]?.platform || row.platform;
  const platformLabel = formatPlatformVi(rawPlatform);
  if (units.length) {
    const types = [...new Set(units.map(unit => unit.contentType).filter(Boolean))].join(', ');
    const base = `${units.length} ${types || wf('deliverables')}`;
    return platformLabel ? `${base} · ${platformLabel}` : base;
  }
  return platformLabel ? wf('contractDeliverables', { v0: platformLabel }) : wf('noDeliverables');
}

function actionMeta(row: BrandCollaborationRow, snapshot?: ExecutionSnapshot): { label: string; primary?: boolean } {
  if (isAwaitingReviewRow(row, snapshot)) return { label: wf('reviewDraft'), primary: true };
  if (row.status === 'COMPLETED') return { label: wf('viewAcceptance') };
  if (row.status === 'CANCELLED' || row.status === 'TERMINATED') return { label: wf('viewDetails') };
  return { label: wf('viewProgress') };
}

function ProgressTable({ rows, snapshots, returnTo, returnToState, emptyLabel }: {
  rows: BrandCollaborationRow[];
  snapshots: Record<string, ExecutionSnapshot>;
  returnTo: string;
  returnToState: { campaignId?: string };
  emptyLabel: string;
}) {
  useTranslation('outreach');
  if (!rows.length) return <div className="collab-empty-wrap"><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyLabel} /></div>;
  return <>
    <div className="collab-desktop-table">
      <OperationsTable label={wf('progressBoard')}
        headers={[wf('campaignDELIVERABLES'), wf('creatorLabel1053'), wf('statusLabel1054'), wf('progressDEADLINE'), wf('agreedFEE'), wf('actionsLabel1057')]}>
        {rows.map(row => {
          const snapshot = snapshots[row.id];
          const progress = progressMeta(row, snapshot);
          const action = actionMeta(row, snapshot);
          return <tr key={row.id}>
            <td>
              <div className="collab-campaign-cell">
                <strong className="collab-campaign-title">{row.campaignName}</strong>
                <span className="collab-campaign-sub">{deliverableSubtitle(row, snapshot)}</span>
              </div>
            </td>
            <td><CreatorName row={row} /></td>
            <td><BrandContractStatus row={row} snapshot={snapshot} /></td>
            <td>
              <div className="collab-progress-cell">
                <div className="collab-progress-meta">
                  <span className="collab-progress-text">{progress.text}</span>
                  <span className={`collab-progress-deadline ${progress.tone === 'purple' ? 'is-highlight' : ''}`}>{progress.deadline}</span>
                </div>
                <div className="collab-progress-track" aria-hidden>
                  <div className={`collab-progress-fill is-${progress.tone}`} style={{ width: `${progress.percent}%` }} />
                </div>
              </div>
            </td>
            <td><strong className="collab-fee-value">{formatVnd(row.agreedFee, row.currency)}</strong></td>
            <td className="collab-action-cell">
              <Link className={`collab-action-btn ${action.primary ? 'is-primary' : 'is-secondary'}`} to="/collaboration/detail"
                state={{ collaborationId: row.id, returnTo, returnToState }}>{action.label}</Link>
            </td>
          </tr>;
        })}
      </OperationsTable>
    </div>

    <div className="collab-mobile-cards" aria-label={wf('progressList')}>
      {rows.map(row => {
        const snapshot = snapshots[row.id];
        const progress = progressMeta(row, snapshot);
        const action = actionMeta(row, snapshot);
        return (
          <article key={row.id} className="collab-mobile-card">
            <div className="collab-mobile-card-head">
              <CreatorName row={row} />
              <BrandContractStatus row={row} snapshot={snapshot} />
            </div>
            <div className="collab-mobile-card-campaign">
              <span className="collab-mobile-label">{wf('campaignDeliverables')}</span>
              <strong>{row.campaignName}</strong>
              <span className="collab-campaign-sub">{deliverableSubtitle(row, snapshot)}</span>
            </div>
            <div className="collab-mobile-card-grid">
              <div className="collab-mobile-stat">
                <span className="collab-mobile-label">{wf('agreedFee')}</span>
                <strong style={{ color: '#6D28D9' }}>{formatVnd(row.agreedFee, row.currency)}</strong>
              </div>
              <div className="collab-mobile-stat">
                <span className="collab-mobile-label">{wf('dueLabel1061')}</span>
                <span>{progress.deadline}</span>
              </div>
              <div className="collab-mobile-stat" style={{ gridColumn: '1 / -1' }}>
                <div className="collab-progress-meta">
                  <span className="collab-mobile-label">{wf('progress')}</span>
                  <span className="collab-progress-text">{progress.text}</span>
                </div>
                <div className="collab-progress-track" aria-hidden>
                  <div className={`collab-progress-fill is-${progress.tone}`} style={{ width: `${progress.percent}%` }} />
                </div>
              </div>
            </div>
            <div className="collab-mobile-card-foot">
              <Link className={`collab-action-btn collab-mobile-link ${action.primary ? 'is-primary' : 'is-secondary'}`} to="/collaboration/detail"
                state={{ collaborationId: row.id, returnTo, returnToState }}>{action.label}</Link>
            </div>
          </article>
        );
      })}
    </div>
  </>;
}

function BrandCollaborations({ campaigns }: { campaigns: CampaignResponse[] }) {
  useTranslation('outreach');
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const locationState = useMemo(() => location.state && typeof location.state === 'object'
    ? location.state as Record<string, unknown> : {}, [location.state]);
  const stateCampaign = typeof locationState.campaignId === 'string' ? locationState.campaignId : undefined;
  const selectedCampaign = params.get('campaign') || params.get('campaignId') || stateCampaign;
  const campaignId = campaigns.find(campaign => campaign.id === selectedCampaign)?.id;
  const status = statusOptions.find(option => option.value === params.get('status'))?.value;
  const query = params.get('q') ?? params.get('campaignSearch') ?? '';
  const sort = sortOptions.find(option => option.value === params.get('campaignSort'))?.value ?? 'priority';
  const requestedPage = Number(params.get('page'));
  const listCacheKey = `collab:list:${selectedCampaign || 'all'}`;
  const [tab, setTab] = useState<FilterTabKey>('ALL');
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<{ rows: BrandCollaborationRow[]; failed: number } | undefined>(
    () => peekBrandCache<{ rows: BrandCollaborationRow[]; failed: number }>(listCacheKey)?.value,
  );
  const [snapshots, setSnapshots] = useState<Record<string, ExecutionSnapshot>>(
    () => peekBrandCache<Record<string, ExecutionSnapshot>>('collab:snapshots')?.value ?? {},
  );
  const [summaryFailures, setSummaryFailures] = useState(false);
  const [loading, setLoading] = useState(() => !peekBrandCache(listCacheKey));
  const [opItems, setOpItems] = useState<OperationalCollaborationItem[]>([]);
  const [opLoading, setOpLoading] = useState(false);
  const [opError, setOpError] = useState('');
  const [campaignBudget, setCampaignBudget] = useState<CooperationBudget | null>(null);
  const [campaignActualCost, setCampaignActualCost] = useState<number | null>(null);
  const retry = () => setRefresh(value => value + 1);

  function updateParams(changes: Record<string, string | undefined>) {
    const nextCampaign = 'campaign' in changes ? changes.campaign : selectedCampaign;
    setParams(previous => {
      const next = new URLSearchParams(previous);
      next.delete('campaign');
      next.delete('campaignId');
      if ('q' in changes) next.delete('campaignSearch');
      for (const [key, value] of Object.entries(changes)) {
        if (key === 'campaign') continue;
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    }, { replace: true, state: { ...locationState, campaignId: nextCampaign } });
  }

  const hasLoadedOnce = useRef(Boolean(peekBrandCache(listCacheKey)));
  useRealtimePageSync(retry, true, { pollIntervalMs: 6000, syncOnFocus: true });

  useEffect(() => {
    const cached = peekBrandCache<{ rows: BrandCollaborationRow[]; failed: number }>(listCacheKey)?.value;
    hasLoadedOnce.current = Boolean(cached);
    if (cached) {
      setData(cached);
      setLoading(false);
    }
  }, [listCacheKey]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const scope = selectedCampaign ? campaigns.filter(campaign => campaign.id === selectedCampaign) : campaigns;
    if (!hasLoadedOnce.current) {
      setData(undefined);
      setLoading(true);
    }
    async function load() {
      if (refresh > 0) invalidateBrandKey(listCacheKey);
      const resultData = await runBrandCached(listCacheKey, async () => {
        const rows: BrandCollaborationRow[] = [];
        let failed = 0;
        // Do not bind AbortSignal inside shared cache loader (StrictMode remounts).
        for (let index = 0; index < scope.length; index += 10) {
          const results = await Promise.allSettled(scope.slice(index, index + 10).map(async campaign =>
            (await collaborationService.listBrand(campaign.id)).map(row => ({ ...row, campaignName: campaign.name })),
          ));
          for (const result of results) {
            if (result.status === 'fulfilled') rows.push(...result.value);
            else failed++;
          }
        }
        return { rows, failed };
      }, { ttl: 60_000, tags: ['collaborations'] });
      if (!signal.aborted) {
        hasLoadedOnce.current = true;
        setData(resultData);
        setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [campaigns, selectedCampaign, listCacheKey, refresh]);

  const allRows = useMemo(() => data?.rows ?? [], [data]);

  const stats = useMemo(() => {
    let review = 0;
    let production = 0;
    let completed = 0;
    let cancelled = 0;
    let activeBudget = 0;
    for (const row of allRows) {
      const cat = rowCategory(row, snapshots[row.id]);
      if (cat === 'REVIEW') {
        review++;
        activeBudget += row.agreedFee ?? 0;
      } else if (cat === 'PRODUCTION') {
        production++;
        activeBudget += row.agreedFee ?? 0;
      } else if (cat === 'COMPLETED') {
        completed++;
      } else {
        cancelled++;
      }
    }
    return { total: allRows.length, review, production, completed, cancelled, activeBudget };
  }, [allRows, snapshots]);

  const activeTab: FilterTabKey = useMemo(() => {
    if (status === 'AWAITING_REVIEW') return 'REVIEW';
    if (status === 'IN_PROGRESS' || status === 'PLANNED') return 'PRODUCTION';
    if (status === 'COMPLETED') return 'COMPLETED';
    if (status === 'CANCELLED' || status === 'TERMINATED') return 'CANCELLED';
    return tab;
  }, [status, tab]);

  const rows = useMemo(() => {
    const filter = searchableName(query);
    return allRows.filter(row => {
      if (status && row.status !== status) return false;
      if (!status && activeTab !== 'ALL' && rowCategory(row, snapshots[row.id]) !== activeTab) return false;
      if (filter && ![row.campaignName, row.creatorName, row.channelName, ...(row.channels?.map(channelLabel) ?? [])]
        .some(value => value && searchableName(value).includes(filter))) return false;
      return true;
    }).sort((left, right) => compareRows(left, right, sort, snapshots));
  }, [allRows, snapshots, query, status, activeTab, sort]);

  const page = Math.min(Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1,
    Math.max(1, Math.ceil(rows.length / pageSize)));
  const visible = useMemo(() => rows.slice((page - 1) * pageSize, page * pageSize), [rows, page]);
  const returnParams = new URLSearchParams(params);
  returnParams.delete('campaign');
  returnParams.delete('campaignId');
  if (page > 1) returnParams.set('page', String(page));
  else returnParams.delete('page');
  const returnTo = '/collaboration' + (returnParams.size ? '?' + returnParams : '');
  const returnToState = { campaignId: campaignId || undefined };
  const primaryBrandCollab = visible[0] ?? rows[0];
  const primaryBrandCampaignId = campaignId || primaryBrandCollab?.campaignId || campaigns[0]?.id;

  useRegisterCopilotContext({
    domain: 'COLLABORATION_PERFORMANCE',
    workflow: 'WF-03',
    pageKey: '/collaboration',
    campaignId: primaryBrandCampaignId,
    entityType: primaryBrandCollab ? 'COLLABORATION' : (primaryBrandCampaignId ? 'CAMPAIGN_REPORT' : undefined),
    entityId: primaryBrandCollab?.id ?? primaryBrandCampaignId,
    label: 'Quản lý Hợp tác & Nghiệm thu (WF-03)',
  });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setSummaryFailures(false);
    async function loadProgress() {
      for (let index = 0; index < visible.length && !signal.aborted; index += 5) {
        const results = await Promise.allSettled(visible.slice(index, index + 5)
          .map(row => collaborationService.execution(row.id, signal)));
        if (signal.aborted) return;
        const available: Record<string, ExecutionSnapshot> = {};
        for (const result of results) {
          if (result.status === 'fulfilled') available[result.value.id] = result.value;
          else setSummaryFailures(true);
        }
        setSnapshots(previous => {
          const next = { ...previous, ...available };
          invalidateBrandKey('collab:snapshots');
          void runBrandCached('collab:snapshots', () => Promise.resolve(next), { ttl: 60_000, tags: ['collaborations'] });
          return next;
        });
      }
    }
    void loadProgress();
    return () => controller.abort();
  }, [visible]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const scope = selectedCampaign ? campaigns.filter(campaign => campaign.id === selectedCampaign) : campaigns;
    if (!scope.length) {
      setOpItems([]);
      setCampaignBudget(null);
      setCampaignActualCost(null);
      return;
    }
    const opCacheKey = `collab:op-summary:${selectedCampaign || 'all'}`;
    const cachedOp = peekBrandCache<OperationalCollaborationItem[]>(opCacheKey)?.value;
    if (cachedOp) setOpItems(cachedOp);
    setOpLoading(!cachedOp);
    setOpError('');

    async function loadCommandCenter() {
      try {
        if (refresh > 0) invalidateBrandKey(opCacheKey);
        const allOp = await runBrandCached(opCacheKey, async () => {
          const collected: OperationalCollaborationItem[] = [];
          for (let i = 0; i < scope.length; i += 10) {
            const settled = await Promise.allSettled(
              scope.slice(i, i + 10).map(c => collaborationService.operationalSummary(c.id)),
            );
            for (const r of settled) {
              if (r.status === 'fulfilled') collected.push(...r.value);
            }
          }
          return collected;
        }, { ttl: 60_000, tags: ['collaborations', 'campaigns'] });
        if (!signal.aborted) {
          setOpItems(allOp);
          setOpLoading(false);
        }
      } catch (err) {
        if (!signal.aborted) {
          setOpError(getErrorMessage(err, wf('cannotLoadSummary')));
          setOpLoading(false);
        }
      }

      if (selectedCampaign) {
        try {
          const [b, hist] = await Promise.all([
            runBrandCached(`collab:budget:${selectedCampaign}`, () => dealService.budget(selectedCampaign), { ttl: 60_000, tags: ['brand-deals', 'campaigns'] }),
            runBrandCached(`collab:hist:${selectedCampaign}`, () => campaignHistoryService.detail(selectedCampaign, signal), { ttl: 60_000, tags: ['performance', 'campaigns'] }).catch(() => null),
          ]);
          if (!signal.aborted) {
            setCampaignBudget(b);
            const costMetric = hist?.report?.metrics?.actualCost;
            setCampaignActualCost(costMetric?.availability === 'AVAILABLE' ? costMetric.value : null);
          }
        } catch {
          if (!signal.aborted) {
            setCampaignBudget(null);
            setCampaignActualCost(null);
          }
        }
      } else if (!signal.aborted) {
        setCampaignBudget(null);
        setCampaignActualCost(null);
      }
    }

    void loadCommandCenter();
    return () => controller.abort();
  }, [campaigns, selectedCampaign, refresh]);

  const filterTabs: { key: FilterTabKey; label: string; count: number }[] = [
    { key: 'ALL', label: wf('all'), count: stats.total },
    { key: 'REVIEW', label: wf('draftPendingReview'), count: stats.review },
    { key: 'PRODUCTION', label: wf('inProduction'), count: stats.production },
    { key: 'COMPLETED', label: wf('completedLabel1034'), count: stats.completed },
    { key: 'CANCELLED', label: wf('cancelled'), count: stats.cancelled },
  ];

  return <div className="collab-page-stack">
    <header className="collab-hero-card">
      <div className="collab-hero-copy">
        <h1 className="collab-main-title">{wf('creatorOperationsCollaborations')}</h1>
        <p className="collab-description">{wf('trackProgressReviewDraftsAndAcceptResults')}</p>
      </div>
      <div className="collab-hero-kpis" aria-label={wf('operationsOverview')}>
        <div className="collab-hero-kpi">
          <span className="collab-hero-kpi-label">{wf('draftPendingReview')}</span>
          <strong className="collab-hero-kpi-value is-purple">{stats.review} {wf('collaborations')}</strong>
        </div>
        <div className="collab-hero-kpi">
          <span className="collab-hero-kpi-label">{wf('inProduction')}</span>
          <strong className="collab-hero-kpi-value is-green">{stats.production} {wf('collaborations')}</strong>
        </div>
        <div className="collab-hero-kpi">
          <span className="collab-hero-kpi-label">{wf('completedLabel1034')}</span>
          <strong className="collab-hero-kpi-value">{stats.completed} {wf('collaborations')}</strong>
        </div>
        <div className="collab-hero-kpi">
          <span className="collab-hero-kpi-label">{wf('activeBudget')}</span>
          <strong className="collab-hero-kpi-value">{formatVnd(stats.activeBudget, 'VND')}</strong>
        </div>
      </div>
    </header>

    <section className="collab-list-section" aria-label={wf('progressList')}>
      {selectedCampaign && !campaignId &&
        <Alert showIcon type="warning" title={wf('campaignMissingOrInaccessible')} />}
      <div className="collab-workspace-card">
        <div className="collab-toolbar-row">
          <div className="collab-pill-tabs" role="tablist" aria-label={wf('quickStatusFilter')}>
            {filterTabs.map(item => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={activeTab === item.key}
                className={`collab-pill-tab ${activeTab === item.key ? 'is-active' : ''}`}
                onClick={() => {
                  setTab(item.key);
                  if (status) updateParams({ status: undefined, page: undefined });
                  else if (page > 1) updateParams({ page: undefined });
                }}
              >
                {item.label} ({item.count})
              </button>
            ))}
          </div>
          <div className="collab-list-controls">
            <Input allowClear prefix={<SearchOutlined />} className="collab-list-search"
              aria-label={wf('searchCampaignsAndCreators')} placeholder={wf('searchCampaignsAndCreatorsLabel1072')} value={query}
              onChange={event => updateParams({ q: event.target.value, page: undefined })} />
            <Select allowClear showSearch optionFilterProp="label" filterOption={filterCampaignOption} value={campaignId} placeholder={wf('allCampaigns')}
              aria-label={wf('filterCampaign')} className="collab-campaign-filter"
              options={buildCampaignSelectOptions(campaigns)}
              onChange={value => {
                if (value) rememberCampaign(value);
                updateParams({ campaign: value, page: undefined });
              }} />
            <Select aria-label={wf('sortCollaborations')} value={sort} options={[...sortOptions]} className="collab-sort-filter"
              onChange={value => updateParams({ campaignSort: value === 'priority' ? undefined : value, page: undefined })} />
          </div>
        </div>
        <CollaborationCommandCenter
          items={opItems}
          loading={opLoading}
          error={opError}
          onRetry={retry}
          selectedCampaignId={selectedCampaign}
          budget={campaignBudget}
          actualCost={campaignActualCost}
          returnTo={returnTo}
          returnToState={returnToState}
        />
        {loading ? <div className="collab-loading-box"><Spin /></div> : <>
          {!!data?.failed && <div className="collab-alert-wrap"><RetryAlert
            error={data.rows.length ? wf('someCampaignCollaborationsUnavailable') : wf('unableToLoadCollaborations')}
            retry={retry} /></div>}
          {summaryFailures && <div className="collab-alert-wrap"><Alert type="warning" showIcon title={wf('someProgressUnavailable')}
            action={<Button size="small" onClick={retry}>{wf('retry')}</Button>} /></div>}
          {(!data?.failed || rows.length > 0) && <ProgressTable rows={visible} snapshots={snapshots} returnTo={returnTo}
            returnToState={returnToState}
            emptyLabel={query.trim() || status || activeTab !== 'ALL' ? wf('noMatchingCollaborations') : wf('noCollaborations')} />}
          {rows.length > pageSize && <div className="collab-pagination-bar">
            <span className="collab-muted">{wf('showing')} {visible.length}/{rows.length} {wf('collaborations')}</span>
            <Pagination size="small" current={page} pageSize={pageSize}
              total={rows.length} showSizeChanger={false}
              onChange={next => updateParams({ page: next > 1 ? String(next) : undefined })} />
          </div>}
        </>}
      </div>
    </section>
  </div>;
}

export default function CollaborationPage() {
  useTranslation('outreach');
  const permissions = useCollaborationPermissions();
  const [campaigns, setCampaigns] = useState<CampaignResponse[] | undefined>(
    () => peekBrandCache<CampaignResponse[]>('collab:campaigns')?.value,
  );
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const brand = authService.getCurrentUser()?.role === 'BRAND';
  const canView = brand && permissions.has('VIEW_OWN_CAMPAIGN');
  const canManage = brand && permissions.has('MANAGE_OWN_COLLABORATION');

  useEffect(() => {
    if (!canView || !canManage) return;
    let active = true;
    setError('');
    if (refresh > 0) invalidateBrandKey('collab:campaigns');
    if (!peekBrandCache('collab:campaigns')) setCampaigns(undefined);
    runBrandCached('collab:campaigns', () => collaborationService.listCampaigns(), { ttl: 60_000, tags: ['campaigns', 'collaborations'] })
      .then(list => { if (active) setCampaigns(list); })
      .catch(error => { if (active && !peekBrandCache('collab:campaigns')) setError(getErrorMessage(error, wf('cannotLoadCampaigns'))); });
    return () => { active = false; };
  }, [canView, canManage, refresh]);

  return <div className="collaboration-page-container">
    {!canView ? <Alert type="warning" showIcon title={wf('campaignAccessDenied')} />
      : !canManage ? <Alert type="warning" showIcon title={wf('collaborationManagementDenied')} />
        : error ? <RetryAlert error={error} retry={() => setRefresh(value => value + 1)} />
          : campaigns ? <BrandCollaborations campaigns={campaigns} /> : <div className="collab-loading-box"><Spin /></div>}
  </div>;
}

type CreatorWorkBundle = { rows: CollaborationSummary[]; assignments: PendingAssignment[] };
const CREATOR_WORK_CACHE_KEY = 'creator-work-bundle';

export function CreatorCollaborations() {
  useTranslation('outreach');
  const permissions = useCollaborationPermissions();
  const canView = authService.getCurrentUser()?.role === 'CREATOR' && permissions.has('RESPOND_OWN_COOPERATION');
  const navigate = useNavigate();
  const initialBundle = peekCreatorCache<CreatorWorkBundle>(CREATOR_WORK_CACHE_KEY)?.value;
  const [rows, setRows] = useState<CollaborationSummary[] | undefined>(initialBundle?.rows);
  const running = (row: CollaborationSummary) => (!row.contractStatus || row.contractStatus === 'SIGNED') &&
    ['PLANNED', 'IN_PROGRESS', 'ACTIVE'].includes(row.status);
  const list = useBookingFilters('work', rows ?? [], row => ({
    text: [row.brandName, row.campaignName, row.channelName, ...(row.channels ?? []).map(channelLabel)].join(' '),
    platforms: [row.platform, ...(row.channels ?? []).map(c => c.platform)],
    status: row.status, quick: running(row) ? 'active' : undefined, date: row.updatedAt, fee: row.agreedFee,
  }));
  const [assignments, setAssignments] = useState<PendingAssignment[]>(initialBundle?.assignments ?? []);
  const [selected, setSelected] = useState<PendingAssignment>();
  const [assignmentError, setAssignmentError] = useState('');
  const [mustReload, setMustReload] = useState(false);
  const [saving, setSaving] = useState(false);
  const attempt = useRef<string | undefined>(undefined);
  const pending = useRef(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(!initialBundle);
  const retry = () => {
    invalidateCreatorKey(CREATOR_WORK_CACHE_KEY);
    setRefresh(value => value + 1);
  };

  const creatorLoadedOnce = useRef(Boolean(initialBundle));
  useRealtimePageSync(retry, canView && !saving, { pollIntervalMs: 30000, syncOnFocus: true });

  useEffect(() => {
    if (!canView) {
      setLoading(false);
      return;
    }
    let active = true;
    if (!creatorLoadedOnce.current) setLoading(true);
    setError('');
    const timeoutId = window.setTimeout(() => {
      if (active && !creatorLoadedOnce.current) {
        setLoading(false);
        setError(wf('loadingTimedOutRetry'));
      }
    }, 15_000);

    runCreatorCached<CreatorWorkBundle>(
      CREATOR_WORK_CACHE_KEY,
      async () => {
        const [collabRes, assignRes] = await Promise.allSettled([
          collaborationService.listCreator(),
          collaborationService.pendingAssignments(),
        ]);
        if (collabRes.status === 'rejected') throw collabRes.reason;
        return {
          rows: collabRes.value,
          assignments: assignRes.status === 'fulfilled' ? assignRes.value : [],
        };
      },
      { ttl: 120_000, tags: ['creator-collaborations', 'collaboration'] },
    )
      .then(({ rows: result, assignments: waiting }) => {
        if (active) {
          creatorLoadedOnce.current = true;
          setRows(result);
          setAssignments(waiting);
        }
      })
      .catch(error => { if (active && !creatorLoadedOnce.current) setError(getErrorMessage(error, wf('unableToLoadCollaborations'))); })
      .finally(() => {
        window.clearTimeout(timeoutId);
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [canView, refresh]);

  async function accept() {
    if (!selected || mustReload || pending.current || !canView) return;
    pending.current = true;
    setSaving(true);
    setAssignmentError('');
    attempt.current ??= crypto.randomUUID();
    try {
      const result = await collaborationService.acceptAssignment(selected.collaborationId, {
        expectedRevision: selected.dealRevision,
        proposalRevision: selected.proposalRevision,
      }, attempt.current);
      emitRealtimeSync();
      navigate('/creator/bookings/' + result.collaborationId);
    } catch (cause) {
      setAssignmentError(getErrorMessage(cause, wf('unableToConfirmTerms')));
      setMustReload(axios.isAxiosError(cause) && [403, 404, 409].includes(cause.response?.status ?? 0));
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  const columns: TableColumnsType<CollaborationSummary> = [
    {
      title: wf('campaign'),
      key: 'campaign',
      render: (_, row) => (
        <div style={{ minWidth: 0 }}>
          <strong style={{ color: '#0F172A', fontSize: 13.5, display: 'block', lineHeight: 1.4 }}>
            {row.campaignName || wf('campaign')}
          </strong>
          <div style={{ color: '#64748B', fontSize: 12, marginTop: 2 }}>{row.brandName}</div>
        </div>
      ),
    },
    {
      title: wf('channel'),
      key: 'channels',
      width: 175,
      render: (_, row) => {
        const list = row.channels?.length ? row.channels.map(channelLabel) : [row.platform || '—'];
        return (
          <Space size={4} wrap>
            {list.map((label) => (
              <Tag key={label} color="geekblue" style={{ margin: 0 }}>{label}</Tag>
            ))}
          </Space>
        );
      },
    },
    {
      title: wf('agreedFee'),
      key: 'fee',
      width: 135,
      render: (_, row) => (
        <strong style={{ color: '#7C3AED', whiteSpace: 'nowrap' }}>{formatMoney(row.agreedFee, row.currency)}</strong>
      ),
    },
    {
      title: wf('status'), key: 'status', width: 150, render: (_, row) => {
        if (row.contractStatus === 'WAITING_BRAND' && row.status !== 'CANCELLED') return <Tag>{wf('noContract')}</Tag>;
        if (row.contractStatus === 'WAITING_CREATOR') return <Tag color="gold">{wf('unsigned')}</Tag>;
        if (row.contractStatus === 'DECLINED') return <Tag color="red">{wf('contractDeclined')}</Tag>;
        return <StatusTag status={row.status} />;
      }
    },
    {
      title: wf('actions'),
      key: 'actions',
      width: 125,
      align: 'right',
      render: (_, row) => (!row.contractStatus || row.contractStatus === 'SIGNED') && (
        <Button
          type="primary"
          size="small"
          onClick={() => list.open(row.id)}
        >
          {wf('viewCollaboration')}
        </Button>
      ),
    },
  ];

  const primaryCreatorCollab = list.rows[0] ?? rows?.[0];

  useRegisterCopilotContext({
    domain: 'COLLABORATION_PERFORMANCE',
    workflow: 'WF-03',
    pageKey: '/creator/bookings',
    campaignId: primaryCreatorCollab?.campaignId,
    entityType: primaryCreatorCollab ? 'COLLABORATION' : undefined,
    entityId: primaryCreatorCollab?.id,
    label: 'Hợp tác của Creator (WF-03)',
  });

  if (!canView) return <Alert type="warning" showIcon title={wf('collaborationAccessDenied')} />;

  const activeCount = (rows ?? []).filter(running).length;
  const completedCount = (rows ?? []).filter(r => String(r.status).toUpperCase() === 'COMPLETED').length;

  return <div className="creator-studio-stack">
    <div className="creator-admin-rate-stats" style={{ marginBottom: 0 }}>
      <section {...list.quick('')}>
        <span>{wf('totalCollaborations')}</span>
        <strong>{rows?.length ?? 0} {wf('campaigns')}</strong>
        <small>{wf('confirmedDealsWithBrands')}</small>
      </section>
      <section {...list.quick('active')}>
        <span>{wf('inProgressLabel1091')}</span>
        <strong>{activeCount} {wf('collaborations')}</strong>
        <small>{assignments.length > 0 ? wf('termsAwaitingConfirmation', { v0: assignments.length }) : wf('readyOrDelivering')}</small>
      </section>
      <section {...list.quick('COMPLETED')}>
        <span>{wf('completedLabel1034')}</span>
        <strong>{completedCount} {wf('collaborations')}</strong>
        <small>{wf('acceptedAndKPIsCompleted')}</small>
      </section>
    </div>

    {!error && assignments.length > 0 && <Card
      className="creator-admin-rate-table"
      styles={{ header: { background: '#FAF5FF', borderBottom: '1px solid #E9D5FF' } }}
      title={wf('awaitingYourConfirmation')}
    >
      <div className="execution-stack">
        {assignments.map(assignment => <div className="collab-assignment-row" key={assignment.collaborationId}>
          <div><strong style={{ color: '#0F172A' }}>{assignment.campaignName}</strong><div style={{ color: '#64748B', fontSize: 13 }}>{assignment.brandName}</div></div>
          <Button type="primary" onClick={() => {
            attempt.current = undefined;
            setAssignmentError('');
            setMustReload(false);
            setSelected(assignment);
          }}>{wf('viewTerms')}</Button>
        </div>)}
      </div>
    </Card>}
    <Card
      className="creator-admin-rate-table"
      styles={{ header: { background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' } }}
      title={wf('brandCollaborations')}
      extra={
        <Button size="small" icon={<ReloadOutlined />} onClick={retry}>
          {wf('refreshLabel754')}
        </Button>
      }
    >
      {error ? (
        <RetryAlert error={error} retry={retry} />
      ) : loading && !rows ? (
        <div style={{ padding: '16px 0' }}>
          <Skeleton active paragraph={{ rows: 4 }} />
        </div>
      ) : (
        <Spin spinning={loading}>
          {list.toolbar}
          {rows && <Table<CollaborationSummary> rowKey="id" columns={columns} dataSource={list.rows} tableLayout="fixed" pagination={false}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={rows.length ? wf('noMatchingCollaborationsLabel1098') : wf('noCollaborations')} /> }} />}
          {list.pagination}
        </Spin>
      )}
    </Card>
    {selected && <Modal open title={wf('confirmCollaborationTerms')} okText={wf('confirmTerms')} cancelText={wf('close')}
      confirmLoading={saving} onOk={() => void accept()} okButtonProps={{ disabled: mustReload }}
      onCancel={() => { if (!pending.current) setSelected(undefined); }}>
      <div className="execution-stack">
        {assignmentError && <Alert type="error" showIcon title={assignmentError} action={mustReload
          ? <Button onClick={() => { setSelected(undefined); retry(); }}>{wf('reloadLatest')}</Button> : undefined} />}
        <div><strong>{selected.campaignName}</strong><div>{selected.brandName}</div></div>
        <div>{selected.channels.map(channelLabel).join(', ')}</div>
        <div>{wf('agreedFeeLabel1102')} {formatMoney(selected.fee, selected.currency)}</div>
        <div>{wf('committedKPI')} {selected.kpiType && selected.kpiTarget != null
          ? `${selected.kpiType} ≥ ${formatNumber(selected.kpiTarget)}`
          : wf('noKPICommitmentKNotApplicable')}</div>
        <p className="collab-agreement-terms">{selected.terms}</p>
        <ul>{selected.deliverables.map((unit, index) => {
          const channel = selected.channels.find(item => item.creatorId === unit.creatorId);
          return <li key={index}><strong>{unit.quantity} {wf('times')} {unit.contentType}</strong>
            {channel && <> · {channelLabel(channel)}</>} {wf('dueLabel1105')} {formatDate(unit.dueAt)} · {unit.maxRevisionRounds} {wf('revisionRoundsLabel601')}
            <ul>{unit.acceptanceChecklist.map(check => <li key={check}>{check}</li>)}</ul>
          </li>;
        })}</ul>
      </div>
    </Modal>}
  </div>;
}
