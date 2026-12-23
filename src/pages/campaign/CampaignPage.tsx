import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Alert,
  Button,
  Drawer,
  Dropdown,
  Input,
  InputNumber,
  Modal,
  Pagination,
  Select,
  Skeleton,
  Tooltip,
  message,
} from 'antd';
import type { MenuProps } from 'antd';
import {
  Activity,
  Archive,
  ArrowRight,
  ChevronLeft,
  ChevronUp,
  Compass,
  Edit3,
  ExternalLink,
  Layers,
  LayoutGrid,
  List,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { LayoutGroup, motion, MotionConfig } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import CampaignImage from '../../components/common/CampaignImage';
import { campaignService } from '../../services/api/campaignService';
import { useRealtimePageSync } from '../../hooks/useRealtimePageSync';
import { peekBrandCache } from '../../services/brandCache';
import { brandRequestCache } from '../../services/requestCache';
import { getErrorMessage } from '../../services/apiClient';
import { getStoredUser } from '../../services/authSession';
import { activeCampaignId, forgetCampaign } from '../../services/campaignContext';
import type {
  CampaignObjective,
  CampaignPlatform,
  CampaignResponse,
  CampaignStatus,
} from '../../types/api/campaign.types';
import './CampaignPage.css';
import { campaignEditPayload, campaignStatusOptions, hasCampaignContentChanges } from './campaignEdit';
import type { CampaignEditForm } from './campaignEdit';

export interface CampaignItemUI {
  id: string;
  name: string;
  subtitle: string;
  dateRange: string;
  startIso?: string;
  endIso?: string;
  durationDays: number | null;
  niches: string[];
  objective: CampaignObjective;
  status: CampaignStatus;
  statusText: string;
  statusType: 'running' | 'draft' | 'ready' | 'pending' | 'completed';
  platforms: CampaignPlatform[];
  budgetFormatted: string;
  budgetRaw: number;
  progressPercent: number | null;
  updatedAt?: string;
  createdAt?: string;
  thumbnail: string;
}

export const DEFAULT_CAMPAIGNS: CampaignItemUI[] = [];

const OBJECTIVE_LABELS: Record<string, { vi: string; en: string }> = {
  AWARENESS: { vi: 'Nhận diện thương hiệu', en: 'Brand Awareness' },
  CONVERSION: { vi: 'Chuyển đổi đơn hàng', en: 'Sales Conversion' },
  ENGAGEMENT: { vi: 'Tăng tương tác', en: 'Engagement' },
  TRAFFIC: { vi: 'Tăng lượt truy cập', en: 'Traffic' },
};

const parseTimestampMs = (value?: string): number => {
  if (!value) return 0;
  const normalized = value.trim().replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1');
  const d = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized) ? normalized : `${normalized}Z`);
  return Number.isFinite(d.getTime()) ? d.getTime() : 0;
};

const formatDateShort = (value: string | undefined, isEn: boolean): string => {
  if (!value) return '';
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return value;
  return new Intl.DateTimeFormat(isEn ? 'en-GB' : 'vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
};

const parseDateDayMs = (value?: string): number | null => {
  if (!value) return null;
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (isoMatch) {
    return Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  }
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
};

const calcDurationDays = (start?: string, end?: string): number | null => {
  const s = parseDateDayMs(start);
  const e = parseDateDayMs(end);
  if (s === null || e === null || e < s) return null;
  return Math.max(1, Math.round((e - s) / 86_400_000) + 1);
};

const calcScheduleProgress = (
  statusType: CampaignItemUI['statusType'],
  start?: string,
  end?: string,
): number | null => {
  if (statusType === 'completed') return 100;
  if (statusType === 'draft') return 0;
  if (statusType === 'pending') return 20;
  if (statusType === 'ready') return 30;
  // statusType === 'running'
  const s = parseDateDayMs(start);
  const e = parseDateDayMs(end);
  if (s !== null && e !== null && e > s) {
    const nowDate = new Date();
    const todayMs = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate());
    if (todayMs >= e) return 95;
    if (todayMs > s) {
      return Math.min(95, Math.max(50, Math.round(50 + ((todayMs - s) / (e - s)) * 45)));
    }
  }
  return 50;
};

const isEditableCampaign = (item: CampaignItemUI): boolean =>
  item.status === 'DRAFT';

const getPlatformBadgeClass = (p: string): string => {
  const u = p.toUpperCase();
  if (u === 'TIKTOK') return 'is-tiktok';
  if (u === 'INSTAGRAM') return 'is-instagram';
  if (u === 'FACEBOOK') return 'is-facebook';
  return '';
};

const renderPlatformIcon = (p: string, size = 12): React.ReactNode => {
  const u = p.toUpperCase();
  if (u === 'TIKTOK') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z" />
      </svg>
    );
  }
  if (u === 'INSTAGRAM') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
      </svg>
    );
  }
  if (u === 'FACEBOOK') {
    return (
      <span style={{ fontWeight: 800, fontSize: size, lineHeight: 1 }} aria-hidden="true">
        f
      </span>
    );
  }
  return u.slice(0, 2);
};

export default function CampaignPage() {
  const { t, i18n } = useTranslation(['brand', 'common']);
  const isEn = i18n.language === 'en';
  const navigate = useNavigate();
  const canArchiveCampaign = (getStoredUser()?.permissions ?? []).includes('CHANGE_CAMPAIGN_STATUS');

  const [rawCampaigns, setRawCampaigns] = useState<CampaignResponse[]>(() => {
    const cached = peekBrandCache<CampaignResponse[]>('campaigns:all')?.value;
    return Array.isArray(cached) ? cached : [];
  });
  const [loading, setLoading] = useState(() => !peekBrandCache<CampaignResponse[]>('campaigns:all')?.value);
  const [loadError, setLoadError] = useState(false);

  const [activeTab, setActiveTab] = useState<'all' | 'running' | 'pending' | 'completed'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'gallery'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'latest' | 'budgetDesc' | 'budgetAsc'>('latest');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 5;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusCollapsed, setFocusCollapsed] = useState(false);
  const [inspectorWidth, setInspectorWidth] = useState(332);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 1360 : false
  );

  // Edit Modal State
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<CampaignResponse | null>(null);
  const [editEtag, setEditEtag] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState<CampaignEditForm | null>(null);

  useEffect(() => {
    const onResize = () => setIsCompactViewport(window.innerWidth <= 1360);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleResizeStart = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = inspectorWidth;
      const onMove = (ev: PointerEvent) => {
        const next = Math.min(440, Math.max(288, startWidth - (ev.clientX - startX)));
        setInspectorWidth(next);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [inspectorWidth],
  );

  const fetchCampaigns = useCallback(async (force = false, silent = false) => {
    if (force) {
      brandRequestCache.invalidateTags(['brand-campaigns', 'brand-dashboard']);
    }
    try {
      if (!silent && !peekBrandCache<CampaignResponse[]>('campaigns:all')?.value) {
        setLoading(true);
      }
      setLoadError(false);
      const apiData = await campaignService.getAllCampaigns();
      setRawCampaigns(Array.isArray(apiData) ? apiData : []);
    } catch (err) {
      console.warn('Lỗi khi tải danh sách chiến dịch:', err);
      if (!silent) setLoadError(true);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCampaigns(false, false);
  }, [fetchCampaigns]);

  useRealtimePageSync(() => { void fetchCampaigns(true, true); }, true, { syncOnFocus: true, pollIntervalMs: 30_000 });

  const campaigns = useMemo<CampaignItemUI[]>(() => {
    let deletedIds: string[] = [];
    try {
      deletedIds = JSON.parse(localStorage.getItem('IM_DELETED_CAMPAIGN_IDS') || '[]');
    } catch {
      deletedIds = [];
    }

    return rawCampaigns
      .filter((c) => c.status !== 'ARCHIVED' && !deletedIds.includes(c.id))
      .map((c, idx) => {
        const budgetNum = c.totalBudget ?? c.budgetMax ?? c.budgetMin ?? 0;
        const budgetFormatted =
          budgetNum > 0
            ? `${budgetNum.toLocaleString('vi-VN')} ₫`
            : t('brand:campaignsPage.negotiableBudget');

        const statusUpper = String(c.status || 'PENDING').toUpperCase();
        let statusType: CampaignItemUI['statusType'] = 'pending';
        let statusText = t('brand:campaignsPage.statusPending');

        if (statusUpper === 'ACTIVE' || statusUpper === 'RUNNING') {
          statusType = 'running';
          statusText = t('brand:campaignsPage.statusRunning');
        } else if (statusUpper === 'COMPLETED') {
          statusType = 'completed';
          statusText = t('brand:campaignsPage.statusCompleted');
        } else if (statusUpper === 'CLOSED') {
          statusType = 'completed';
          statusText = t('brand:campaignsPage.statusClosed');
        } else if (statusUpper === 'DRAFT') {
          statusType = 'draft';
          statusText = t('brand:campaignsPage.statusDraft');
        } else if (statusUpper === 'READY_FOR_DISCOVERY') {
          statusType = 'ready';
          statusText = t('brand:campaignsPage.statusReady');
        }

        const startStr = formatDateShort(c.startDate, isEn);
        const endStr = formatDateShort(c.endDate, isEn);
        const dateRange =
          startStr && endStr
            ? `${startStr} – ${endStr}`
            : startStr || t('brand:campaignsPage.flexibleDate');

        const platforms = Array.isArray(c.platforms)
          ? c.platforms.filter((p) => ['TIKTOK', 'INSTAGRAM', 'FACEBOOK'].includes(String(p).toUpperCase()))
          : [];

        return {
          id: c.id,
          name: c.name || `#${idx + 1}`,
          subtitle: c.productService || c.description || (c.niches?.join(', ') ?? ''),
          dateRange,
          startIso: c.startDate,
          endIso: c.endDate,
          durationDays: calcDurationDays(c.startDate, c.endDate),
          niches: Array.isArray(c.niches) ? c.niches : [],
          objective: (c.objective || 'AWARENESS') as CampaignObjective,
          status: (c.status || 'PENDING') as CampaignStatus,
          statusText,
          statusType,
          platforms,
          budgetFormatted,
          budgetRaw: budgetNum,
          progressPercent: calcScheduleProgress(statusType, c.startDate, c.endDate),
          updatedAt: c.updatedAt,
          createdAt: c.createdAt,
          thumbnail: c.imageUrl || '',
        };
      });
  }, [rawCampaigns, isEn, t]);

  // Exact counts aligned 1:1 with Brand Dashboard
  const countAll = campaigns.length;
  const countRunning = campaigns.filter((c) => c.statusType === 'running').length;
  const countPending = campaigns.filter((c) =>
    ['pending', 'draft', 'ready'].includes(c.statusType)
  ).length;
  const countCompleted = campaigns.filter((c) => c.statusType === 'completed').length;

  const distPct = useMemo(() => {
    if (countAll === 0) return { run: 0, pend: 0, done: 0 };
    const run = Math.round((countRunning / countAll) * 100);
    const pend = Math.round((countPending / countAll) * 100);
    const done = Math.max(0, 100 - run - pend);
    return { run, pend, done };
  }, [countAll, countRunning, countPending, countCompleted]);

  const platformStats = useMemo(() => {
    const defs = [
      { key: 'TIKTOK', label: 'TikTok', short: 'TT', tone: 'tiktok' },
      { key: 'INSTAGRAM', label: 'Instagram', short: 'IG', tone: 'instagram' },
      { key: 'FACEBOOK', label: 'Facebook', short: 'FB', tone: 'facebook' },
    ] as const;
    return defs.map((d) => {
      const count = campaigns.filter((c) =>
        c.platforms.some((p) => String(p).toUpperCase() === d.key)
      ).length;
      const pct = countAll > 0 ? Math.round((count / countAll) * 100) : 0;
      return { ...d, count, pct };
    });
  }, [campaigns, countAll]);

  const monthlyWave = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number; budget: number }>();
    let maxDateMs = 0;
    campaigns.forEach((c) => {
      const raw = c.startIso || c.createdAt;
      if (!raw) return;
      const d = new Date(raw);
      if (!Number.isFinite(d.getTime())) return;
      if (d.getTime() > maxDateMs) maxDateMs = d.getTime();
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const key = `${y}-${String(m).padStart(2, '0')}`;
      const label = isEn
        ? new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(d)
        : `Th${m}`;
      const prev = map.get(key) || { key, label, count: 0, budget: 0 };
      prev.count += 1;
      prev.budget += c.budgetRaw || 0;
      map.set(key, prev);
    });
    if (map.size === 0) return null;

    // Build a continuous 5-month window ending at the latest campaign month
    const anchor = new Date(maxDateMs);
    const anchorY = anchor.getUTCFullYear();
    const anchorM = anchor.getUTCMonth();
    const series: { key: string; label: string; count: number; budget: number }[] = [];
    for (let offset = -4; offset <= 0; offset++) {
      const dt = new Date(Date.UTC(anchorY, anchorM + offset, 1));
      const y = dt.getUTCFullYear();
      const m = dt.getUTCMonth() + 1;
      const key = `${y}-${String(m).padStart(2, '0')}`;
      const label = isEn
        ? new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(dt)
        : `Th${m}`;
      series.push(map.get(key) || { key, label, count: 0, budget: 0 });
    }

    const W = 380;
    const H = 92;
    const padX = 28;
    const padTop = 24;
    const padBottom = 10;
    const maxCount = Math.max(1, ...series.map((p) => p.count));
    const usableW = W - padX * 2;
    const usableH = H - padTop - padBottom;

    let peakIdx = 0;
    const pts = series.map((p, idx) => {
      if (p.count >= series[peakIdx].count) peakIdx = idx;
      const x = padX + (idx / (series.length - 1)) * usableW;
      const y = padTop + usableH - (p.count / maxCount) * usableH;
      return { ...p, x, y };
    });

    let linePath = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = (p0.x + p1.x) / 2;
      linePath += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    const areaPath = `${linePath} L ${pts[pts.length - 1].x} ${H} L ${pts[0].x} ${H} Z`;
    const gridYs = [padTop, padTop + usableH * 0.5, padTop + usableH];
    return { W, H, pts, peakIdx, gridYs, linePath, areaPath };
  }, [campaigns, isEn]);

  const filteredCampaigns = useMemo(() => {
    return campaigns
      .filter((item) => {
        if (activeTab === 'running' && item.statusType !== 'running') return false;
        if (
          activeTab === 'pending' &&
          !['pending', 'draft', 'ready'].includes(item.statusType)
        ) {
          return false;
        }
        if (activeTab === 'completed' && item.statusType !== 'completed') return false;

        if (platformFilter !== 'all') {
          const hasPlat = item.platforms.some(
            (p) => String(p).toUpperCase() === platformFilter.toUpperCase()
          );
          if (!hasPlat) return false;
        }

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchName = item.name.toLowerCase().includes(q);
          const matchSub = item.subtitle.toLowerCase().includes(q);
          const matchNiche = item.niches.some((n) => n.toLowerCase().includes(q));
          if (!matchName && !matchSub && !matchNiche) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'budgetDesc' && a.budgetRaw !== b.budgetRaw) {
          return b.budgetRaw - a.budgetRaw;
        }
        if (sortBy === 'budgetAsc' && a.budgetRaw !== b.budgetRaw) {
          return a.budgetRaw - b.budgetRaw;
        }
        const createdDiff = parseTimestampMs(b.createdAt) - parseTimestampMs(a.createdAt);
        if (createdDiff !== 0) return createdDiff;
        const updatedDiff = parseTimestampMs(b.updatedAt) - parseTimestampMs(a.updatedAt);
        if (updatedDiff !== 0) return updatedDiff;
        return a.id.localeCompare(b.id);
      });
  }, [campaigns, activeTab, platformFilter, searchQuery, sortBy]);

  // Synchronize Focus selection with filtered results so Focus Panel is never stale
  const activeFocusItem = useMemo(() => {
    if (filteredCampaigns.length === 0) return null;
    return filteredCampaigns.find((c) => c.id === selectedId) || filteredCampaigns[0];
  }, [filteredCampaigns, selectedId]);

  const paginatedList = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredCampaigns.slice(start, start + pageSize);
  }, [filteredCampaigns, currentPage]);

  const handleOpenDetail = (item: CampaignItemUI) => {
    sessionStorage.setItem('current_campaign_id', item.id);
    try {
      sessionStorage.setItem('current_campaign_data', JSON.stringify(item));
    } catch {
      /* optional */
    }
    navigate('/campaigns/detail', { state: { id: item.id, item } });
  };

  const handleOpenDiscovery = (item: CampaignItemUI) => {
    sessionStorage.setItem('current_campaign_id', item.id);
    navigate('/discovery');
  };

  const handleOpenEdit = async (item: CampaignItemUI) => {
    message.loading({ content: isEn ? 'Loading campaign...' : 'Đang tải chiến dịch...', key: 'camp_edit' });
    try {
      const { data, etag } = await campaignService.getCampaignWithETag(item.id);
      setEditingItem(data);
      setEditEtag(etag);
      setEditForm({
        name: data.name,
        budget: data.totalBudget ?? data.budgetMax ?? data.budgetMin ?? 0,
        status: data.status,
        objective: data.objective,
        platforms: data.platforms ?? [],
      });
      setEditModalVisible(true);
      message.destroy('camp_edit');
    } catch (err) {
      message.error({ content: getErrorMessage(err), key: 'camp_edit' });
    }
  };

  const handleSaveEdit = async () => {
    if (!editingItem || !editForm || !editEtag || savingEdit) return;
    if (!editForm.name.trim()) {
      message.warning(isEn ? 'Please enter a campaign name.' : 'Vui lòng nhập tên chiến dịch.');
      return;
    }

    try {
      setSavingEdit(true);
      message.loading({
        content: isEn ? 'Saving changes...' : 'Đang lưu cập nhật...',
        key: 'camp_save',
      });

      let current = editingItem;
      let etag = editEtag;
      if (hasCampaignContentChanges(current, editForm)) {
        if (current.status !== 'DRAFT') {
          throw new Error(isEn ? 'Campaign content can only be edited in Draft status.' : 'Chỉ có thể sửa nội dung chiến dịch ở trạng thái Bản nháp.');
        }
        current = await campaignService.updateCampaign(current.id, campaignEditPayload(current, editForm), etag);
        // Keep the successful write if a subsequent status change fails.
        setEditingItem(current);
        etag = current.campaignRevision != null
          ? campaignService.formatCampaignRevisionTag(current.id, current.campaignRevision)
          : (await campaignService.getCampaignWithETag(current.id)).etag;
        setEditEtag(etag);
      }

      if (editForm.status !== current.status) {
        if (!campaignStatusOptions(current.status).includes(editForm.status)) {
          throw new Error(isEn ? 'This status transition is unavailable.' : 'Không thể chuyển sang trạng thái này.');
        }
        await campaignService.updateStatus(current.id, editForm.status, etag);
      }

      message.success({
        content: isEn ? 'Campaign updated.' : 'Đã cập nhật chiến dịch thành công!',
        key: 'camp_save',
      });
      setEditModalVisible(false);
      setEditingItem(null);
      setEditForm(null);
      await fetchCampaigns(true);
    } catch (err) {
      message.error({
        content: getErrorMessage(
          err,
          isEn ? 'Unable to update campaign.' : 'Không thể cập nhật chiến dịch.'
        ),
        key: 'camp_save',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleArchiveCampaign = (item: CampaignItemUI) => {
    if (!canArchiveCampaign || ['COMPLETED', 'ARCHIVED', 'CLOSED'].includes(item.status)) return;
    Modal.confirm({
      title: isEn ? 'Archive campaign?' : 'Lưu trữ chiến dịch?',
      content: isEn
        ? `Archive "${item.name}"? It will be hidden from the active list while preserving its history.`
        : `Chuyển "${item.name}" sang trạng thái Lưu trữ? Chiến dịch sẽ được ẩn khỏi danh sách hiện hành nhưng vẫn giữ nguyên dữ liệu lịch sử.`,
      okText: isEn ? 'Archive' : 'Lưu trữ',
      cancelText: isEn ? 'Cancel' : 'Hủy',
      async onOk() {
        try {
          message.loading({ content: isEn ? 'Archiving...' : 'Đang lưu trữ chiến dịch...', key: 'arch_camp' });
          await campaignService.archiveCampaign(item.id);
          if (activeCampaignId() === item.id) forgetCampaign();
          message.success({ content: isEn ? 'Campaign archived.' : 'Đã lưu trữ chiến dịch.', key: 'arch_camp' });
          await fetchCampaigns(true);
        } catch (error) {
          message.error({ content: getErrorMessage(error, isEn ? 'Unable to archive campaign.' : 'Không thể lưu trữ chiến dịch.'), key: 'arch_camp' });
          throw error;
        }
      },
    });
  };

  const handleDeleteCampaign = (item: CampaignItemUI) => {
    if (item.status !== 'DRAFT' || !canArchiveCampaign) return;
    Modal.confirm({
      title: isEn ? 'Delete draft campaign?' : 'Xóa chiến dịch nháp?',
      content: isEn
        ? `Permanently delete draft "${item.name}"? This cannot be undone.`
        : `Xóa vĩnh viễn bản nháp "${item.name}" và danh sách kênh đã lưu của bản nháp này. Không thể khôi phục.`,
      okText: isEn ? 'Delete' : 'Xóa vĩnh viễn',
      okType: 'danger',
      cancelText: isEn ? 'Cancel' : 'Hủy',
      async onOk() {
        try {
          message.loading({
            content: isEn ? 'Deleting...' : 'Đang xóa chiến dịch...',
            key: 'del_camp',
          });
          await campaignService.deleteCampaign(item.id);
          if (activeCampaignId() === item.id) forgetCampaign();
          message.success({
            content: isEn ? 'Draft deleted.' : 'Đã xóa vĩnh viễn bản nháp.',
            key: 'del_camp',
          });
          await fetchCampaigns(true);
        } catch (error: any) {
          if (error?.response?.data?.code === 'CAMPAIGN_DELETE_BLOCKED') {
            message.destroy('del_camp');
            Modal.confirm({
              title: isEn ? 'Cannot permanently delete draft' : 'Không thể xóa vĩnh viễn bản nháp',
              content: isEn
                ? `"${item.name}" already has linked data (e.g. duplicated history or AI context). Archive it instead to hide it from your list?`
                : `Bản nháp "${item.name}" đã phát sinh dữ liệu liên kết (nhân bản hoặc bối cảnh AI) nên không thể xóa vĩnh viễn. Bạn có muốn chuyển sang Lưu trữ để ẩn khỏi danh sách không?`,
              okText: isEn ? 'Archive instead' : 'Lưu trữ ngay',
              cancelText: isEn ? 'Close' : 'Đóng',
              async onOk() {
                await campaignService.archiveCampaign(item.id);
                if (activeCampaignId() === item.id) forgetCampaign();
                message.success(isEn ? 'Campaign archived.' : 'Đã lưu trữ chiến dịch.');
                await fetchCampaigns(true);
              },
            });
            return;
          }
          message.error({
            content: getErrorMessage(
              error,
              isEn ? 'Unable to delete campaign.' : 'Không thể xóa chiến dịch.'
            ),
            key: 'del_camp',
          });
          throw error;
        }
      },
    });
  };

  const getRowMenu = (item: CampaignItemUI): MenuProps['items'] => {
    const editable = isEditableCampaign(item);
    const menu: MenuProps['items'] = [
      {
        key: 'detail',
        icon: <ExternalLink size={14} />,
        label: t('brand:campaignsPage.ctaOpenDetail'),
        onClick: () => handleOpenDetail(item),
      },
      ...(editable ? [{
        key: 'edit',
        icon: <Edit3 size={14} />,
        label: t('brand:campaignsPage.ctaEdit'),

        onClick: () => {
          if (editable) handleOpenEdit(item);
        },
      }] : []),
    ];
    if (['DRAFT', 'READY_FOR_DISCOVERY'].includes(item.status) && canArchiveCampaign) {
      menu.push({
        key: 'archive',
        icon: <Archive size={14} />,
        label: isEn ? 'Archive' : 'Lưu trữ',
        onClick: () => handleArchiveCampaign(item),
      });
    }
    if (item.status === 'DRAFT' && canArchiveCampaign) {
      menu.push({
        key: 'delete',
        danger: true,
        icon: <Trash2 size={14} />,
        label: t('brand:campaignsPage.ctaDeleteDraft'),
        onClick: () => handleDeleteCampaign(item),
      });
    }
    return menu;
  };

  const renderFocusContent = (item: CampaignItemUI | null) => {
    if (!item) {
      return <div className="im-cs-empty">{t('brand:campaignsPage.focusEmpty')}</div>;
    }

    const todayIso = new Date().toISOString().slice(0, 10);

    const objectiveLabel =
      OBJECTIVE_LABELS[item.objective]?.[isEn ? 'en' : 'vi'] || item.objective;

    const primaryCtaLabel =
      item.statusType === 'running' || item.statusType === 'ready'
        ? t('brand:campaignsPage.ctaDiscovery')
        : item.statusType === 'completed'
          ? t('brand:campaignsPage.ctaOpenDetail')
          : t('brand:campaignsPage.ctaActivate');

    const onPrimaryCta = () => {
      if (item.statusType === 'running' || item.statusType === 'ready') {
        handleOpenDiscovery(item);
      } else {
        handleOpenDetail(item);
      }
    };

    const todayDayMs = parseDateDayMs(todayIso) ?? Date.now();
    const startDayMs = parseDateDayMs(item.startIso);
    const milestones = [
      {
        key: 'created',
        label: t('brand:campaignsPage.milestoneCreated'),
        date: item.createdAt ? formatDateShort(item.createdAt, isEn) : t('brand:campaignsPage.flexibleDate'),
        done: true,
      },
      {
        key: 'start',
        label: t('brand:campaignsPage.milestoneStart'),
        date: item.startIso ? formatDateShort(item.startIso, isEn) : t('brand:campaignsPage.focusTimelineUnset'),
        done:
          item.statusType === 'running' ||
          item.statusType === 'completed' ||
          (startDayMs !== null && todayDayMs >= startDayMs && item.statusType !== 'draft'),
      },
      {
        key: 'end',
        label: t('brand:campaignsPage.milestoneEnd'),
        date: item.endIso ? formatDateShort(item.endIso, isEn) : t('brand:campaignsPage.focusTimelineUnset'),
        done: item.statusType === 'completed',
      },
    ];

    return (
      <motion.div
        key={item.id}
        initial={{ opacity: 0.72, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        style={{ display: 'flex', flexDirection: 'column', flex: 1 }}
      >
        <div className="im-cs-focus-body">
          <div className="im-cs-focus-hero">
            <div className="im-cs-focus-cover-frame">
              <CampaignImage src={item.thumbnail} alt={item.name} className="im-cs-focus-cover" />
            </div>
            <div className="im-cs-focus-head-info">
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, lineHeight: 1.3 }}>
                {item.name}
              </h3>
              {item.subtitle && (
                <p
                  style={{
                    margin: '4px 0 0',
                    fontSize: 12,
                    color: 'var(--im-text-2)',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {item.subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="im-cs-focus-pills">
            <span className={`im-cs-status-pill is-${item.statusType}`} style={{ width: 'auto', minWidth: 0 }}>
              {item.statusText}
            </span>
            <span className="im-cs-obj-pill">{objectiveLabel}</span>
            {item.platforms.map((p) => (
              <Tooltip key={p} title={p}>
                <span className={`im-cs-plat-chip ${getPlatformBadgeClass(p)}`}>{renderPlatformIcon(p, 12)}</span>
              </Tooltip>
            ))}
          </div>

          <div className="im-cs-focus-meta-split">
            <div className="im-cs-meta-col">
              <div className="im-cs-meta-k">{t('brand:campaignsPage.colBudget')}</div>
              <div className="im-cs-meta-v im-tabular">{item.budgetFormatted}</div>
            </div>
            <div className="im-cs-meta-col is-right">
              <div className="im-cs-meta-k">{t('brand:campaignsPage.colDates')}</div>
              <div className="im-cs-meta-v im-tabular">{item.dateRange}</div>
            </div>
          </div>

          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 11.5,
                fontWeight: 600,
                marginBottom: 6,
              }}
            >
              <span>{t('brand:campaignsPage.focusLifecycle')}</span>
              <span className="im-tabular" style={{ color: 'var(--im-accent-text)' }}>
                {item.progressPercent !== null
                  ? `${item.progressPercent}%`
                  : t('brand:campaignsPage.focusTimelineUnset')}
              </span>
            </div>
            <div className="im-cs-prog-track">
              <div
                className="im-cs-prog-fill"
                style={{ width: `${item.progressPercent ?? 0}%` }}
              />
            </div>
          </div>

          <div className="im-cs-milestones">
            <div className="im-cs-milestones-title">{t('brand:campaignsPage.focusMilestones')}</div>
            <div className="im-cs-milestone-list">
              {milestones.map((m) => (
                <div key={m.key} className={`im-cs-milestone-item ${m.done ? 'is-done' : ''}`}>
                  <span className="im-cs-milestone-dot" aria-hidden="true">
                    {m.done ? '✓' : ''}
                  </span>
                  <div className="im-cs-milestone-text">
                    <span className="im-cs-milestone-name">{m.label}</span>
                    <span className="im-cs-milestone-date im-tabular">{m.date}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 'auto' }}>
            <button
              type="button"
              className="im-cs-btn-primary"
              style={{ width: '100%' }}
              onClick={onPrimaryCta}
            >
              {item.statusType === 'running' || item.statusType === 'ready' ? (
                <Compass size={15} />
              ) : null}
              <span>{primaryCtaLabel}</span>
              <ArrowRight size={14} />
            </button>
            {(item.statusType !== 'completed' || isEditableCampaign(item)) && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns:
                    item.statusType !== 'completed' && isEditableCampaign(item) ? '1fr 1fr' : '1fr',
                  gap: 8,
                }}
              >
                {item.statusType !== 'completed' && (
                  <button
                    type="button"
                    className="im-cs-btn-secondary"
                    style={{ width: '100%' }}
                    onClick={() => handleOpenDetail(item)}
                  >
                    <ExternalLink size={13} />
                    <span>{t('brand:campaignsPage.ctaOpenDetail')}</span>
                  </button>
                )}
                {isEditableCampaign(item) && (
                  <button
                    type="button"
                    className="im-cs-btn-secondary"
                    style={{ width: '100%' }}
                    onClick={() => handleOpenEdit(item)}
                  >
                    <Edit3 size={13} />
                    <span>{t('brand:campaignsPage.ctaEdit')}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </motion.div>
    );
  };

  const pageFrom = filteredCampaigns.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const pageTo = Math.min(currentPage * pageSize, filteredCampaigns.length);

  return (
    <MotionConfig reducedMotion="user">
      <div className="im-cs-page">
        {/* 1. Editorial Header */}
        <header className="im-cs-header">
          <div>
            <h1 className="im-cs-title">{t('brand:campaignsPage.title')}</h1>
            <p className="im-cs-subtitle">{t('brand:campaignsPage.subtitle')}</p>
          </div>
          <button
            type="button"
            className="im-cs-btn-primary"
            onClick={() => navigate('/campaigns/create')}
          >
            <Plus size={15} />
            <span>{t('brand:campaignsPage.createBtn')}</span>
          </button>
        </header>

        {/* 2. 2-Card Editorial Overview (100% real data: Portfolio Status + Active Channels) */}
        <section className="im-cs-overview-grid" aria-label={t('brand:campaignsPage.portfolioTitle')}>
          {/* Card A: Portfolio Status Overview */}
          <div className="im-cs-overview-card">
            <div className="im-cs-ov-head">
              <div className="im-cs-ov-title-wrap">
                <span className="im-cs-ov-icon" aria-hidden="true">
                  <Layers size={15} />
                </span>
                <span className="im-cs-ov-title">{t('brand:campaignsPage.portfolioTitle')}</span>
              </div>
              {(searchQuery.trim() || platformFilter !== 'all' || activeTab !== 'all') && (
                <span className="im-cs-filtered-chip im-tabular">
                  {t('brand:campaignsPage.filteredSummary', {
                    filtered: filteredCampaigns.length,
                    total: countAll,
                  })}
                </span>
              )}
            </div>

            <div className="im-cs-donut-layout">
              {(() => {
                const R = 37;
                const C = 2 * Math.PI * R;
                const safeTotal = countAll > 0 ? countAll : 1;
                const runLen = (countRunning / safeTotal) * C;
                const pendLen = (countPending / safeTotal) * C;
                const doneLen = (countCompleted / safeTotal) * C;
                const fmtPct = (n: number) =>
                  countAll === 0
                    ? '0%'
                    : `${((n / countAll) * 100).toFixed(1).replace(/\.0$/, '')}%`;
                return (
                  <>
                    <button
                      type="button"
                      className={`im-cs-donut-btn ${activeTab === 'all' ? 'is-selected' : ''}`}
                      onClick={() => {
                        setActiveTab('all');
                        setCurrentPage(1);
                      }}
                      aria-label={t('brand:campaignsPage.kpiTotal')}
                    >
                      <svg className="im-cs-donut-svg" viewBox="0 0 100 100" aria-hidden="true">
                        <circle
                          cx="50"
                          cy="50"
                          r={R}
                          fill="none"
                          stroke="var(--im-surface-2)"
                          strokeWidth="12"
                        />
                        {countAll > 0 && (
                          <g transform="rotate(-90 50 50)">
                            {countRunning > 0 && (
                              <circle
                                cx="50"
                                cy="50"
                                r={R}
                                fill="none"
                                stroke="var(--im-chart-running)"
                                strokeWidth="12"
                                strokeDasharray={`${Math.max(0, runLen - 2)} ${C - Math.max(0, runLen - 2)}`}
                                strokeDashoffset={0}
                              />
                            )}
                            {countPending > 0 && (
                              <circle
                                cx="50"
                                cy="50"
                                r={R}
                                fill="none"
                                stroke="var(--im-chart-pending)"
                                strokeWidth="12"
                                strokeDasharray={`${Math.max(0, pendLen - 2)} ${C - Math.max(0, pendLen - 2)}`}
                                strokeDashoffset={-runLen}
                              />
                            )}
                            {countCompleted > 0 && (
                              <circle
                                cx="50"
                                cy="50"
                                r={R}
                                fill="none"
                                stroke="var(--im-chart-completed)"
                                strokeWidth="12"
                                strokeDasharray={`${Math.max(0, doneLen - 2)} ${C - Math.max(0, doneLen - 2)}`}
                                strokeDashoffset={-(runLen + pendLen)}
                              />
                            )}
                          </g>
                        )}
                      </svg>
                      <span className="im-cs-donut-center">
                        <strong className="im-cs-donut-num im-tabular">
                          {loading ? '—' : countAll < 10 ? `0${countAll}` : countAll}
                        </strong>
                        <span className="im-cs-donut-sub">{t('brand:campaignsPage.colCampaign')}</span>
                      </span>
                    </button>

                    <div className="im-cs-donut-legend">
                      <button
                        type="button"
                        className={`im-cs-legend-row ${activeTab === 'running' ? 'is-selected' : ''}`}
                        onClick={() => {
                          setActiveTab((prev) => (prev === 'running' ? 'all' : 'running'));
                          setCurrentPage(1);
                        }}
                      >
                        <span className="im-cs-legend-left">
                          <span className="im-cs-dot is-running" />
                          <span>{t('brand:campaignsPage.kpiRunning')}</span>
                        </span>
                        <span className="im-cs-legend-right im-tabular">
                          <strong>{loading ? '—' : countRunning}</strong>
                          <span>{fmtPct(countRunning)}</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        className={`im-cs-legend-row ${activeTab === 'pending' ? 'is-selected' : ''}`}
                        onClick={() => {
                          setActiveTab((prev) => (prev === 'pending' ? 'all' : 'pending'));
                          setCurrentPage(1);
                        }}
                      >
                        <span className="im-cs-legend-left">
                          <span className="im-cs-dot is-pending" />
                          <span>{t('brand:campaignsPage.kpiPending')}</span>
                        </span>
                        <span className="im-cs-legend-right im-tabular">
                          <strong>{loading ? '—' : countPending}</strong>
                          <span>{fmtPct(countPending)}</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        className={`im-cs-legend-row ${activeTab === 'completed' ? 'is-selected' : ''}`}
                        onClick={() => {
                          setActiveTab((prev) => (prev === 'completed' ? 'all' : 'completed'));
                          setCurrentPage(1);
                        }}
                      >
                        <span className="im-cs-legend-left">
                          <span className="im-cs-dot is-completed" />
                          <span>{t('brand:campaignsPage.kpiCompleted')}</span>
                        </span>
                        <span className="im-cs-legend-right im-tabular">
                          <strong>{loading ? '—' : countCompleted}</strong>
                          <span>{fmtPct(countCompleted)}</span>
                        </span>
                      </button>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>

          {/* Card B: Monthly Campaign Wave + Active Channels (100% real data) */}
          <div className="im-cs-overview-card im-cs-wave-card">
            <div className="im-cs-ov-head">
              <div className="im-cs-ov-title-wrap">
                <span className="im-cs-ov-icon" aria-hidden="true">
                  <Activity size={15} />
                </span>
                <span className="im-cs-ov-title">{t('brand:campaignsPage.waveTitle')}</span>
              </div>
              <div className="im-cs-wave-chan-pills">
                {platformStats.map((plat) => (
                  <button
                    key={plat.key}
                    type="button"
                    className={`im-cs-mini-chan ${platformFilter === plat.key ? 'is-selected' : ''}`}
                    onClick={() => {
                      setPlatformFilter((prev) => (prev === plat.key ? 'all' : plat.key));
                      setCurrentPage(1);
                    }}
                  >
                    <span className={`im-cs-plat-chip is-sm ${getPlatformBadgeClass(plat.key)}`} aria-hidden="true">
                      {renderPlatformIcon(plat.key, 10)}
                    </span>
                    <span className="im-tabular">{plat.count}</span>
                  </button>
                ))}
              </div>
            </div>

            {!monthlyWave ? (
              <div className="im-cs-channels-empty">{t('brand:campaignsPage.waveEmpty')}</div>
            ) : (
              <div className="im-cs-wave-wrap">
                <svg
                  className="im-cs-wave-svg"
                  viewBox={`0 0 ${monthlyWave.W} ${monthlyWave.H}`}
                  role="img"
                  aria-label={t('brand:campaignsPage.waveTitle')}
                >
                  <defs>
                    <linearGradient id="imCsWaveFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.34" />
                      <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.02" />
                    </linearGradient>
                    <linearGradient id="imCsWaveStroke" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#8B5CF6" />
                      <stop offset="100%" stopColor="#6D28D9" />
                    </linearGradient>
                  </defs>
                  {monthlyWave.gridYs.map((gy) => (
                    <line
                      key={gy}
                      x1="12"
                      x2={monthlyWave.W - 12}
                      y1={gy}
                      y2={gy}
                      stroke="var(--im-border)"
                      strokeDasharray="3 4"
                      strokeWidth="1"
                    />
                  ))}
                  <line
                    x1={monthlyWave.pts[monthlyWave.peakIdx].x}
                    x2={monthlyWave.pts[monthlyWave.peakIdx].x}
                    y1={monthlyWave.pts[monthlyWave.peakIdx].y}
                    y2={monthlyWave.H}
                    stroke="#7C3AED"
                    strokeOpacity="0.32"
                    strokeDasharray="3 3"
                    strokeWidth="1.2"
                  />
                  <path d={monthlyWave.areaPath} fill="url(#imCsWaveFill)" />
                  <motion.path
                    d={monthlyWave.linePath}
                    fill="none"
                    stroke="url(#imCsWaveStroke)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    initial={{ pathLength: 0.2, opacity: 0.5 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.55 }}
                  />
                  {monthlyWave.pts.map((pt, idx) => {
                    const isPeak = idx === monthlyWave.peakIdx && pt.count > 0;
                    return (
                      <Tooltip
                        key={pt.key}
                        title={`${pt.label}: ${t('brand:campaignsPage.waveCampaigns', { count: pt.count })}${
                          pt.budget > 0 ? ` · ${Math.round(pt.budget / 1_000_000)}M ₫` : ''
                        }`}
                      >
                        <g className="im-cs-wave-node">
                          {isPeak && (
                            <g transform={`translate(${Math.min(monthlyWave.W - 32, Math.max(32, pt.x))}, ${Math.max(10, pt.y - 14)})`}>
                              <rect x="-20" y="-9" width="40" height="16" rx="8" fill="#6D28D9" />
                              <text
                                x="0"
                                y="2.5"
                                textAnchor="middle"
                                fill="#FFFFFF"
                                fontSize="9.5"
                                fontWeight="700"
                              >
                                {pt.count} {isEn ? 'camp' : 'CD'}
                              </text>
                            </g>
                          )}
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isPeak ? 8 : 6}
                            fill={isPeak ? 'rgba(124, 58, 237, 0.24)' : 'rgba(124, 58, 237, 0.14)'}
                          />
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isPeak ? 4.2 : 3.3}
                            fill="#FFFFFF"
                            stroke="#6D28D9"
                            strokeWidth="2.1"
                          />
                        </g>
                      </Tooltip>
                    );
                  })}
                </svg>
                <div className="im-cs-wave-labels">
                  {monthlyWave.pts.map((pt) => (
                    <span key={pt.key} className="im-tabular">
                      {pt.label} ({pt.count})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {loadError && (
          <Alert
            type="error"
            showIcon
            title={t('brand:campaignsPage.errorLoad')}
            action={
              <Button size="small" onClick={() => void fetchCampaigns(true)}>
                {t('brand:campaignsPage.retry')}
              </Button>
            }
          />
        )}

        {/* 3. Main 2-Column Workspace */}
        <section
          className={`im-cs-workspace ${focusCollapsed ? 'is-focus-collapsed' : ''}`}
          style={
            !focusCollapsed && !isCompactViewport
              ? { gridTemplateColumns: `minmax(0, 1fr) 10px ${inspectorWidth}px` }
              : undefined
          }
        >
          <div className="im-cs-ledger-panel">
            <div className="im-cs-tabs-bar">
              <div className="im-cs-tabs" role="tablist">
                {(
                  [
                    { key: 'all', label: t('brand:campaignsPage.tabAll', { count: countAll }) },
                    { key: 'running', label: t('brand:campaignsPage.tabRunning', { count: countRunning }) },
                    { key: 'pending', label: t('brand:campaignsPage.tabPending', { count: countPending }) },
                    { key: 'completed', label: t('brand:campaignsPage.tabCompleted', { count: countCompleted }) },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.key}
                    className={`im-cs-tab ${activeTab === tab.key ? 'is-active' : ''}`}
                    onClick={() => {
                      setActiveTab(tab.key);
                      setCurrentPage(1);
                    }}
                  >
                    <span>{tab.label}</span>
                    {activeTab === tab.key && (
                      <motion.span
                        layoutId="im-cs-tab-underline"
                        className="im-cs-tab-indicator"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      />
                    )}
                  </button>
                ))}
              </div>

              <div className="im-cs-view-toggle" role="group" aria-label="View Mode">
                {(
                  [
                    { key: 'list', icon: <List size={13} />, label: t('brand:campaignsPage.viewList') },
                    { key: 'gallery', icon: <LayoutGrid size={13} />, label: t('brand:campaignsPage.viewGallery') },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.key}
                    type="button"
                    className={`im-cs-view-btn ${viewMode === mode.key ? 'is-active' : ''}`}
                    onClick={() => setViewMode(mode.key)}
                  >
                    {viewMode === mode.key && (
                      <motion.span
                        layoutId="im-cs-view-pill"
                        className="im-cs-view-pill"
                        transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                      />
                    )}
                    <span className="im-cs-view-btn-inner">
                      {mode.icon}
                      <span>{mode.label}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="im-cs-toolbar">
              <Input
                className="im-cs-search"
                allowClear
                prefix={<Search size={14} style={{ color: 'var(--im-text-muted)' }} />}
                placeholder={t('brand:campaignsPage.searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
              />
              <Select
                value={platformFilter}
                onChange={(v) => {
                  setPlatformFilter(v);
                  setCurrentPage(1);
                }}
                style={{ minWidth: 145 }}
                options={[
                  { value: 'all', label: t('brand:campaignsPage.allPlatforms') },
                  { value: 'TIKTOK', label: 'TikTok' },
                  { value: 'INSTAGRAM', label: 'Instagram' },
                  { value: 'FACEBOOK', label: 'Facebook' },
                ]}
              />
              <Select
                value={sortBy}
                onChange={(v) => setSortBy(v)}
                style={{ minWidth: 155 }}
                options={[
                  { value: 'latest', label: t('brand:campaignsPage.sortLatest') },
                  { value: 'budgetDesc', label: t('brand:campaignsPage.sortBudgetDesc') },
                  { value: 'budgetAsc', label: t('brand:campaignsPage.sortBudgetAsc') },
                ]}
              />
            </div>

            {viewMode === 'list' && paginatedList.length > 0 && (
              <div className="im-cs-head">
                <div>{t('brand:campaignsPage.colCampaign')}</div>
                <div>{t('brand:campaignsPage.colPlatform')}</div>
                <div>{t('brand:campaignsPage.colDates')}</div>
                <div style={{ textAlign: 'right' }}>{t('brand:campaignsPage.colBudget')}</div>
                <div>{t('brand:campaignsPage.colProgress')}</div>
                <div>{t('brand:campaignsPage.colStatus')}</div>
                <div />
              </div>
            )}

            {loading ? (
              <div style={{ padding: 18 }}>
                <Skeleton active paragraph={{ rows: 5 }} />
              </div>
            ) : paginatedList.length === 0 ? (
              <div className="im-cs-empty">
                <p style={{ margin: '0 0 12px' }}>
                  {countAll === 0
                    ? t('brand:campaignsPage.emptyAll')
                    : t('brand:campaignsPage.emptyFiltered')}
                </p>
                {countAll === 0 && (
                  <button
                    type="button"
                    className="im-cs-btn-primary"
                    onClick={() => navigate('/campaigns/create')}
                  >
                    <Plus size={14} />
                    <span>{t('brand:campaignsPage.createBtn')}</span>
                  </button>
                )}
              </div>
            ) : (
              <LayoutGroup id="campaign-studio-views">
                {viewMode === 'list' ? (
                  <div>
                    {paginatedList.map((item) => {
                      const selected = activeFocusItem?.id === item.id;
                      return (
                        <motion.div
                          key={item.id}
                          layoutId={`camp-card-${item.id}`}
                          layout="position"
                          transition={{ duration: 0.22 }}
                          role="button"
                          tabIndex={0}
                          className={`im-cs-row ${selected ? 'is-selected' : ''}`}
                          onMouseEnter={() => setSelectedId(item.id)}
                          onFocus={() => setSelectedId(item.id)}
                          onClick={() => handleOpenDetail(item)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleOpenDetail(item);
                            }
                          }}
                        >
                          <div className="im-cs-camp-cell">
                            <motion.div layoutId={`camp-thumb-${item.id}`} className="im-cs-thumb-wrap">
                              <CampaignImage src={item.thumbnail} alt={item.name} className="im-cs-thumb" />
                            </motion.div>
                            <div style={{ minWidth: 0 }}>
                              <div className="im-cs-camp-name">{item.name}</div>
                              <div className="im-cs-camp-sub">{item.subtitle || item.dateRange}</div>
                            </div>
                          </div>

                          <div className="im-cs-col-platforms im-cs-plat-row">
                            {item.platforms.length > 0 ? (
                              item.platforms.map((p) => (
                                <Tooltip key={p} title={p}>
                                  <span className={`im-cs-plat-chip ${getPlatformBadgeClass(p)}`}>{renderPlatformIcon(p, 12)}</span>
                                </Tooltip>
                              ))
                            ) : (
                              <span style={{ fontSize: 11, color: 'var(--im-text-muted)' }}>—</span>
                            )}
                          </div>

                          <div className="im-cs-col-dates im-cs-date-stack im-tabular">
                            <div>{item.dateRange}</div>
                            {item.durationDays && (
                              <div className="im-cs-date-days">
                                {t('brand:campaignsPage.daysCount', { count: item.durationDays })}
                              </div>
                            )}
                          </div>

                          <div className="im-cs-col-budget im-cs-budget im-tabular">
                            {item.budgetFormatted}
                          </div>

                          <div className="im-cs-col-prog">
                            {item.progressPercent !== null ? (
                              <>
                                <span className="im-cs-row-prog-val im-tabular">
                                  {item.progressPercent}%
                                </span>
                                <div className="im-cs-row-prog-track">
                                  <div
                                    className="im-cs-row-prog-fill"
                                    style={{ width: `${item.progressPercent}%` }}
                                  />
                                </div>
                              </>
                            ) : (
                              <span style={{ fontSize: 11, color: 'var(--im-text-muted)' }}>—</span>
                            )}
                          </div>

                          <div>
                            <span className={`im-cs-status-pill is-${item.statusType}`}>
                              {item.statusText}
                            </span>
                          </div>

                          <div
                            className="im-cs-col-more"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Dropdown menu={{ items: getRowMenu(item) }} trigger={['click']} placement="bottomRight">
                              <Button
                                type="text"
                                size="small"
                                aria-label="Campaign actions"
                                icon={<MoreHorizontal size={15} />}
                              />
                            </Dropdown>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="im-cs-gallery">
                    {paginatedList.map((item) => {
                      const selected = activeFocusItem?.id === item.id;
                      return (
                        <motion.button
                          key={item.id}
                          layoutId={`camp-card-${item.id}`}
                          layout="position"
                          transition={{ duration: 0.22 }}
                          type="button"
                          className={`im-cs-gallery-card ${selected ? 'is-selected' : ''}`}
                          onMouseEnter={() => setSelectedId(item.id)}
                          onFocus={() => setSelectedId(item.id)}
                          onClick={() => handleOpenDetail(item)}
                        >
                          <motion.div layoutId={`camp-thumb-${item.id}`}>
                            <CampaignImage
                              src={item.thumbnail}
                              alt={item.name}
                              className="im-cs-gallery-cover"
                            />
                          </motion.div>
                          <div className="im-cs-gallery-body">
                            <div className="im-cs-gallery-top">
                              <span className={`im-cs-status-pill is-${item.statusType}`} style={{ width: 'auto' }}>
                                {item.statusText}
                              </span>
                              <span className="im-tabular" style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>
                                {item.budgetFormatted}
                              </span>
                            </div>
                            <div className="im-cs-camp-name">{item.name}</div>
                            <div className="im-cs-camp-sub im-tabular">{item.dateRange}</div>
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                )}
              </LayoutGroup>
            )}

            {filteredCampaigns.length > 0 && (
              <div className="im-cs-pagination">
                <span className="im-tabular">
                  {t('brand:campaignsPage.paginationSummary', {
                    from: pageFrom,
                    to: pageTo,
                    total: filteredCampaigns.length,
                  })}
                </span>
                <Pagination
                  size="small"
                  current={currentPage}
                  pageSize={pageSize}
                  total={filteredCampaigns.length}
                  showSizeChanger={false}
                  onChange={(p) => setCurrentPage(p)}
                />
              </div>
            )}
          </div>

          {/* Desktop Resizer Separator */}
          {!focusCollapsed && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label={t('brand:campaignsPage.resizeInspector')}
              aria-valuemin={288}
              aria-valuemax={440}
              aria-valuenow={inspectorWidth}
              tabIndex={0}
              className="im-cs-resizer"
              onPointerDown={handleResizeStart}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  setInspectorWidth((w) => Math.min(440, w + 16));
                } else if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  setInspectorWidth((w) => Math.max(288, w - 16));
                }
              }}
            />
          )}

          {/* Desktop Collapsible Campaign Focus Panel */}
          <aside
            className="im-cs-focus-panel"
            aria-label={t('brand:campaignsPage.focusTitle')}
          >
            <div className="im-cs-focus-head">
              <span className="im-cs-focus-title" style={{ fontSize: 15, fontWeight: 700 }}>
                {t('brand:campaignsPage.focusTitle')}
              </span>
              <button
                type="button"
                className="im-cs-collapse-btn"
                aria-label={
                  focusCollapsed
                    ? isEn ? 'Expand Campaign Focus' : 'Mở rộng khung chiến dịch đang chọn'
                    : isEn ? 'Collapse Campaign Focus' : 'Thu gọn khung chiến dịch đang chọn'
                }
                onClick={() => setFocusCollapsed((prev) => !prev)}
              >
                {focusCollapsed ? <ChevronLeft size={15} /> : <ChevronUp size={15} />}
              </button>
            </div>
            <div className="im-cs-focus-body-wrap">{renderFocusContent(activeFocusItem)}</div>
          </aside>
        </section>

        {/* Mobile / Tablet Contextual Drawer */}
        <Drawer
          open={isCompactViewport && mobileDrawerOpen && Boolean(activeFocusItem)}
          onClose={() => setMobileDrawerOpen(false)}
          placement="bottom"
          size="default"
          title={t('brand:campaignsPage.focusTitle')}
          styles={{ body: { padding: 0 }, wrapper: { maxHeight: '84vh' } }}
        >
          {renderFocusContent(activeFocusItem)}
        </Drawer>

        {/* Preserved Edit Modal */}
        <Modal
          open={editModalVisible && editForm !== null}
          title={isEn ? 'Edit Campaign' : 'Chỉnh sửa chiến dịch'}
          onCancel={() => {
            if (!savingEdit) {
              setEditModalVisible(false);
              setEditForm(null);
            }
          }}
          onOk={() => void handleSaveEdit()}
          confirmLoading={savingEdit}
          okButtonProps={{ disabled: !editingItem || !editForm || (
            !hasCampaignContentChanges(editingItem, editForm) && editForm.status === editingItem.status
          ) }}
          okText={isEn ? 'Save changes' : 'Lưu thay đổi'}
          cancelText={isEn ? 'Cancel' : 'Hủy'}
        >
          {editForm && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 12 }}>
              {editingItem?.status !== 'DRAFT' && (
                <Alert type="info" showIcon title={isEn
                  ? 'Campaign content can only be edited in Draft status. You can change the status below.'
                  : 'Chỉ có thể sửa nội dung khi chiến dịch còn là Bản nháp. Bạn có thể cập nhật trạng thái bên dưới.'} />
              )}
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  {isEn ? 'Campaign name' : 'Tên chiến dịch'}
                </div>
                <Input
                  disabled={savingEdit || editingItem?.status !== 'DRAFT'}
                  value={editForm.name}
                  maxLength={200}
                  onChange={(e) => setEditForm((prev) => (prev ? { ...prev, name: e.target.value } : prev))}
                />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  {t('brand:campaignsPage.colStatus')}
                </div>
                <Select
                  style={{ width: '100%' }}
                  value={editForm.status}
                  disabled={savingEdit || !canArchiveCampaign}
                  onChange={(val) => setEditForm((prev) => (prev ? { ...prev, status: val } : prev))}
                  options={campaignStatusOptions(editingItem?.status ?? editForm.status).map(value => ({
                    value,
                    label: t(`brand:campaignsPage.${{
                      DRAFT: 'statusDraft', READY_FOR_DISCOVERY: 'statusReady', ACTIVE: 'statusRunning',
                      COMPLETED: 'statusCompleted', ARCHIVED: 'statusArchived', CLOSED: 'statusCompleted',
                    }[value]}`),
                  }))}
                />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  {t('brand:campaignsPage.focusObjective')}
                </div>
                <Select
                  style={{ width: '100%' }}
                  value={editForm.objective}
                  disabled={savingEdit || editingItem?.status !== 'DRAFT'}
                  onChange={(val) => setEditForm((prev) => (prev ? { ...prev, objective: val } : prev))}
                  options={[
                    { value: 'AWARENESS', label: OBJECTIVE_LABELS.AWARENESS[isEn ? 'en' : 'vi'] },
                    { value: 'CONVERSION', label: OBJECTIVE_LABELS.CONVERSION[isEn ? 'en' : 'vi'] },
                    { value: 'ENGAGEMENT', label: OBJECTIVE_LABELS.ENGAGEMENT[isEn ? 'en' : 'vi'] },
                    { value: 'TRAFFIC', label: OBJECTIVE_LABELS.TRAFFIC[isEn ? 'en' : 'vi'] },
                  ]}
                />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  {t('brand:campaignsPage.colBudget')} (VND)
                </div>
                <InputNumber
                  style={{ width: '100%' }}
                  value={editForm.budget}
                  disabled={savingEdit || editingItem?.status !== 'DRAFT'}
                  min={1_000_000}
                  step={5_000_000}
                  formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                  onChange={(v) => setEditForm((prev) => (prev ? { ...prev, budget: Number(v || 0) } : prev))}
                />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  {t('brand:campaignsPage.colPlatform')}
                </div>
                <Select
                  mode="multiple"
                  style={{ width: '100%' }}
                  value={editForm.platforms}
                  disabled={savingEdit || editingItem?.status !== 'DRAFT'}
                  onChange={(val) => setEditForm((prev) => (prev ? { ...prev, platforms: val } : prev))}
                  options={[
                    { value: 'TIKTOK', label: 'TikTok' },
                    { value: 'INSTAGRAM', label: 'Instagram' },
                    { value: 'FACEBOOK', label: 'Facebook' },
                  ]}
                />
              </div>
            </div>
          )}
        </Modal>
      </div>
    </MotionConfig>
  );
}
