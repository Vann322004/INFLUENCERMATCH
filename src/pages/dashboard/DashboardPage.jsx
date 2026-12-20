import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Alert, Button, Skeleton, Tooltip } from 'antd';
import {
  ArrowRight,
  BarChart2,
  Bookmark,
  Calendar,
  CheckCircle2,
  Clock,
  FileEdit,
  FileSignature,
  Info,
  Plus,
  Rocket,
  Search,
  Sparkles,
  Star,
  Target,
} from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  BarChart,
  Bar,
  CartesianGrid,
  LabelList,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { authService } from '../../services/api/authService';
import { campaignService } from '../../services/api/campaignService';
import { creatorService } from '../../services/api/creatorService';
import { shortlistService } from '../../services/api/shortlistService';
import { dealService } from '../../services/api/dealService';
import { peekBrandCache, runBrandCached } from '../../services/brandCache';
import { brandRequestCache } from '../../services/requestCache';
import CreatorAvatar from '../creator/components/discovery/CreatorAvatar';
import './Dashboard.css';

const CAMPAIGN_FALLBACK_THUMBS = [
  'https://images.unsplash.com/photo-1556228720-195a672e8a03?w=160&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=160&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=160&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?w=160&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?w=160&auto=format&fit=crop&q=80',
];

const fmtNum = (n) => {
  if (!n || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
};

function formatRelativeTime(dateStr, isEn) {
  if (!dateStr) return isEn ? 'Recently' : 'Gần đây';
  const raw = String(dateStr).trim();
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(raw) ? `${raw}Z` : raw;
  const diff = Date.now() - new Date(normalized).getTime();
  if (Number.isNaN(diff) || diff < 0) return isEn ? 'Recently' : 'Gần đây';
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return isEn ? 'Just now' : 'Vừa xong';
  if (mins < 60) return isEn ? `${mins}m ago` : `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return isEn ? `${hours}h ago` : `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 30) return isEn ? `${days}d ago` : `${days} ngày trước`;
  return isEn ? `${Math.floor(days / 30)}mo ago` : `${Math.floor(days / 30)} tháng trước`;
}

async function runBatched(items, batchSize, worker, signal) {
  const results = [];
  for (let i = 0; i < items.length; i += batchSize) {
    if (signal?.aborted) break;
    const batch = items.slice(i, i + batchSize);
    const settled = await Promise.allSettled(batch.map((item) => worker(item)));
    results.push(...settled);
  }
  return results;
}

const DASHBOARD_SNAPSHOT_KEY = 'dashboard:snapshot';
const DASHBOARD_CACHE_TTL_MS = 60_000;
const DASHBOARD_SESSION_TTL_MS = 10 * 60_000;

function getSessionSnapshotKey(user) {
  const id = user?.id ?? user?.userId ?? user?.email;
  return id ? `im_brand_dash_snap:${id}` : null;
}

function readSessionSnapshot(user) {
  try {
    const key = getSessionSnapshotKey(user);
    if (!key) return null;
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || Date.now() - parsed.ts > DASHBOARD_SESSION_TTL_MS) {
      sessionStorage.removeItem(key);
      return null;
    }
    return parsed.data || null;
  } catch {
    return null;
  }
}

function writeSessionSnapshot(user, data) {
  try {
    const key = getSessionSnapshotKey(user);
    if (!key) return;
    sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch { /* sessionStorage optional */ }
}

function clearSessionSnapshot(user) {
  try {
    const key = getSessionSnapshotKey(user);
    if (key) sessionStorage.removeItem(key);
  } catch { /* ignore */ }
}

export default function DashboardPage() {
  const { t, i18n } = useTranslation(['brand', 'common']);
  const isEn = i18n.language === 'en';
  const navigate = useNavigate();

  const initialUser = authService.getCurrentUser();
  const initialRamCache = peekBrandCache(DASHBOARD_SNAPSHOT_KEY)?.value;
  const initialCache = initialRamCache || readSessionSnapshot(initialUser);

  const [userProfile, setUserProfile] = useState(() => initialCache?.userProfile || initialUser);
  const [campaigns, setCampaigns] = useState(() => initialCache?.campaigns ?? []);
  const [campaignsLoading, setCampaignsLoading] = useState(() => !initialCache);
  const [campaignsError, setCampaignsError] = useState(false);

  const [shortlistItems, setShortlistItems] = useState(() => initialCache?.shortlistItems ?? []);
  const [shortlistLoading, setShortlistLoading] = useState(() => !initialCache);
  const [shortlistError, setShortlistError] = useState(false);

  const [waitingContractDeals, setWaitingContractDeals] = useState(() => initialCache?.waitingContractDeals ?? []);
  const [dealsError, setDealsError] = useState(false);

  const [creators, setCreators] = useState(() => initialCache?.creators ?? []);
  const [creatorsLoading, setCreatorsLoading] = useState(() => !initialCache);
  const [creatorsError, setCreatorsError] = useState(false);

  const [campaignTab, setCampaignTab] = useState('all');
  const loadGenRef = useRef(0);

  const permissions = useMemo(() => userProfile?.permissions ?? [], [userProfile]);
  const canViewCollab = permissions.some((p) =>
    ['VIEW_COLLABORATION', 'MANAGE_OWN_COLLABORATION'].includes(p)
  );

  const userName =
    userProfile?.fullName?.trim() ||
    userProfile?.name?.trim() ||
    userProfile?.displayName?.trim() ||
    (userProfile?.email ? userProfile.email.split('@')[0] : '');

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return t('brand:dashboard.greetingMorning');
    if (hour < 18) return t('brand:dashboard.greetingAfternoon');
    return t('brand:dashboard.greetingEvening');
  };

  const loadDashboardData = useCallback(async (signal, { force = false, background = false } = {}) => {
    const currentUser = authService.getCurrentUser();
    if (force) {
      clearSessionSnapshot(currentUser);
      brandRequestCache.invalidateTags([
        'brand-dashboard',
        'brand-campaigns',
        'brand-shortlist',
        'brand-deals',
        'brand-creators',
      ]);
    } else if (peekBrandCache(DASHBOARD_SNAPSHOT_KEY)) {
      return;
    }

    const gen = ++loadGenRef.current;
    if (!background) {
      setCampaignsLoading(true);
      setShortlistLoading(true);
      setCreatorsLoading(true);
    }
    setCampaignsError(false);
    setShortlistError(false);
    setDealsError(false);
    setCreatorsError(false);

    let nextProfile = authService.getCurrentUser();
    let nextCampaigns = [];
    let nextShortlist = [];
    let nextDeals = [];
    let nextCreators = [];
    let hasCriticalError = false;

    const mePromise = authService
      .getMe?.()
      .then((profile) => {
        if (!signal?.aborted && gen === loadGenRef.current && profile) {
          nextProfile = profile;
          setUserProfile(profile);
        }
      })
      .catch(() => {});

    const creatorsPromise = creatorService
      .getCreators()
      .then((list) => {
        if (signal?.aborted || gen !== loadGenRef.current) return;
        nextCreators = Array.isArray(list) ? list : [];
        setCreators(nextCreators);
      })
      .catch(() => {
        hasCriticalError = true;
        if (!signal?.aborted && gen === loadGenRef.current) setCreatorsError(true);
      })
      .finally(() => {
        if (!signal?.aborted && gen === loadGenRef.current) setCreatorsLoading(false);
      });

    let nonArchived = [];
    try {
      const all = await campaignService.getAllCampaigns();
      if (signal?.aborted || gen !== loadGenRef.current) return;
      nonArchived = (Array.isArray(all) ? all : []).filter((c) => c.status !== 'ARCHIVED');
      nextCampaigns = nonArchived;
      setCampaigns(nonArchived);
    } catch {
      hasCriticalError = true;
      if (!signal?.aborted && gen === loadGenRef.current) {
        setCampaignsError(true);
        setShortlistError(true);
        setDealsError(true);
        setCampaignsLoading(false);
        setShortlistLoading(false);
      }
      await creatorsPromise;
      return;
    } finally {
      if (!signal?.aborted && gen === loadGenRef.current) {
        setCampaignsLoading(false);
      }
    }

    const campaignIds = nonArchived.map((c) => c.id).filter(Boolean);
    if (campaignIds.length === 0) {
      if (!signal?.aborted && gen === loadGenRef.current) {
        nextShortlist = [];
        nextDeals = [];
        setShortlistItems([]);
        setShortlistLoading(false);
        setWaitingContractDeals([]);
      }
      await Promise.all([creatorsPromise, mePromise]);
      if (!signal?.aborted && gen === loadGenRef.current && !hasCriticalError) {
        const snap = {
          userProfile: nextProfile,
          campaigns: nextCampaigns,
          shortlistItems: nextShortlist,
          waitingContractDeals: nextDeals,
          creators: nextCreators,
        };
        writeSessionSnapshot(currentUser, snap);
        void runBrandCached(
          DASHBOARD_SNAPSHOT_KEY,
          async () => snap,
          { ttl: DASHBOARD_CACHE_TTL_MS, tags: ['brand-dashboard'] }
        ).catch(() => {});
      }
      return;
    }

    const shortlistTask = (async () => {
      try {
        const settled = await runBatched(
          campaignIds,
          12,
          async (cid) => {
            const items = await shortlistService.all(cid);
            const camp = nonArchived.find((c) => c.id === cid);
            return items
              .filter((item) => item.status !== 'REMOVED')
              .map((item) => ({ ...item, campaignName: camp?.name || '' }));
          },
          signal
        );
        if (signal?.aborted || gen !== loadGenRef.current) return;
        const anyFailed = settled.some((r) => r.status === 'rejected');
        if (anyFailed && settled.every((r) => r.status === 'rejected')) {
          hasCriticalError = true;
          setShortlistError(true);
          return;
        }
        const uniqueMap = new Map();
        settled.forEach((r) => {
          if (r.status === 'fulfilled') {
            r.value.forEach((item) => {
              const key = item.creatorId || item.id;
              if (key && !uniqueMap.has(key)) uniqueMap.set(key, item);
            });
          }
        });
        nextShortlist = Array.from(uniqueMap.values());
        setShortlistItems(nextShortlist);
        if (anyFailed) {
          hasCriticalError = true;
          setShortlistError(true);
        }
      } catch {
        hasCriticalError = true;
        if (!signal?.aborted && gen === loadGenRef.current) setShortlistError(true);
      } finally {
        if (!signal?.aborted && gen === loadGenRef.current) setShortlistLoading(false);
      }
    })();

    const activeIds = nonArchived
      .filter((c) => c.status === 'ACTIVE' || c.status === 'RUNNING')
      .map((c) => c.id);

    const dealsTask = canViewCollab && activeIds.length > 0
      ? (async () => {
          try {
            const settled = await runBatched(
              activeIds,
              6,
              async (cid) => dealService.list(cid),
              signal
            );
            if (signal?.aborted || gen !== loadGenRef.current) return;
            const anyFailed = settled.some((r) => r.status === 'rejected');
            const waiting = [];
            settled.forEach((r) => {
              if (r.status === 'fulfilled') {
                r.value.forEach((d) => {
                  if (d.contractStatus === 'WAITING_BRAND') {
                    waiting.push(d);
                  }
                });
              }
            });
            nextDeals = waiting;
            setWaitingContractDeals(waiting);
            if (anyFailed && waiting.length === 0) setDealsError(true);
          } catch {
            if (!signal?.aborted && gen === loadGenRef.current) setDealsError(true);
          }
        })()
      : Promise.resolve();

    await Promise.all([creatorsPromise, shortlistTask, dealsTask, mePromise]);
    if (!signal?.aborted && gen === loadGenRef.current && !hasCriticalError) {
      const snap = {
        userProfile: nextProfile,
        campaigns: nextCampaigns,
        shortlistItems: nextShortlist,
        waitingContractDeals: nextDeals,
        creators: nextCreators,
      };
      writeSessionSnapshot(currentUser, snap);
      void runBrandCached(
        DASHBOARD_SNAPSHOT_KEY,
        async () => snap,
        { ttl: DASHBOARD_CACHE_TTL_MS, tags: ['brand-dashboard'] }
      ).catch(() => {});
    }
  }, [canViewCollab]);

  useEffect(() => {
    const controller = new AbortController();
    const hasSessionSnap = !peekBrandCache(DASHBOARD_SNAPSHOT_KEY) && Boolean(readSessionSnapshot(authService.getCurrentUser()));
    void loadDashboardData(controller.signal, { background: hasSessionSnap });
    return () => controller.abort();
  }, [loadDashboardData]);

  const activeCampaigns = useMemo(
    () => campaigns.filter((c) => c.status === 'ACTIVE' || c.status === 'RUNNING'),
    [campaigns]
  );

  const totalFollowerTarget = useMemo(() => {
    if (!campaigns.length) return 0;
    return campaigns.reduce((sum, c) => {
      const target = c.followerMax || (c.followerMin ? c.followerMin * 2 : 0);
      return sum + target;
    }, 0);
  }, [campaigns]);

  const campaignCounts = useMemo(() => {
    const total = campaigns.length;
    const running = campaigns.filter((c) => c.status === 'ACTIVE' || c.status === 'RUNNING').length;
    const pending = campaigns.filter(
      (c) => c.status !== 'ACTIVE' && c.status !== 'RUNNING' && c.status !== 'COMPLETED'
    ).length;
    const completed = campaigns.filter((c) => c.status === 'COMPLETED').length;
    return { total, running, pending, completed };
  }, [campaigns]);

  const sortedCampaigns = useMemo(() => {
    const parseMs = (raw) => {
      const ms = raw ? new Date(raw).getTime() : 0;
      return Number.isFinite(ms) ? ms : 0;
    };
    return [...campaigns].sort((a, b) => {
      const createdDiff = parseMs(b?.createdAt) - parseMs(a?.createdAt);
      if (createdDiff !== 0) return createdDiff;
      const updatedDiff = parseMs(b?.updatedAt) - parseMs(a?.updatedAt);
      if (updatedDiff !== 0) return updatedDiff;
      return parseMs(b?.startDate) - parseMs(a?.startDate);
    });
  }, [campaigns]);

  const mappedCampaigns = useMemo(() => {
    const now = Date.now();
    const list = sortedCampaigns.map((c, idx) => {
      const statusUpper = String(c.status || '').toUpperCase();
      const isRunning = ['ACTIVE', 'RUNNING', 'IN_PROGRESS', 'OPEN'].includes(statusUpper);
      const isCompleted = statusUpper === 'COMPLETED' || statusUpper === 'CLOSED';
      const isDraft = statusUpper === 'DRAFT';
      const isReady = statusUpper === 'READY_FOR_DISCOVERY';
      const status = isRunning ? 'running' : isCompleted ? 'completed' : isDraft ? 'draft' : 'pending';
      const statusText = isRunning
        ? t('brand:dashboard.campaigns.statusRunning')
        : isCompleted
          ? t('brand:dashboard.campaigns.statusCompleted')
          : isDraft
            ? t('brand:dashboard.campaigns.statusDraft')
            : isReady
              ? t('brand:campaignsPage.statusReady')
              : t('brand:dashboard.campaigns.statusPending');

      let progress = 20;
      let progressLabel = t('brand:dashboard.campaigns.progressTime');
      if (isCompleted) {
        progress = 100;
        progressLabel = t('brand:dashboard.campaigns.progressCompleted');
      } else if (isDraft) {
        progress = 0;
        progressLabel = t('brand:dashboard.campaigns.progressPending');
      } else if (isReady) {
        progress = 30;
      } else if (isRunning && c.startDate && c.endDate) {
        const start = new Date(c.startDate).getTime();
        const end = new Date(c.endDate).getTime();
        if (end > start) {
          if (now >= end) progress = 95;
          else if (now > start) progress = Math.min(95, Math.max(50, Math.round(50 + ((now - start) / (end - start)) * 45)));
          else progress = 50;
        } else {
          progress = 50;
        }
      } else if (isRunning) {
        progress = 50;
      }

      return {
        id: c.id,
        title: c.name || `#${idx + 1}`,
        subtitle: c.productService || c.description || '',
        date:
          c.startDate && c.endDate
            ? `${c.startDate} – ${c.endDate}`
            : t('brand:dashboard.campaigns.flexibleDate'),
        status,
        statusText,
        progress,
        progressLabel,
        image: c.imageUrl || CAMPAIGN_FALLBACK_THUMBS[idx % CAMPAIGN_FALLBACK_THUMBS.length],
      };
    });

    if (campaignTab === 'running') return list.filter((c) => c.status === 'running');
    if (campaignTab === 'pending') return list.filter((c) => c.status === 'pending' || c.status === 'draft');
    if (campaignTab === 'completed') return list.filter((c) => c.status === 'completed');
    return list;
  }, [sortedCampaigns, campaignTab, t]);

  const requiredActions = useMemo(() => {
    const items = [];
    const latestCampaign =
      sortedCampaigns.find((c) => c.status !== 'COMPLETED') || sortedCampaigns[0] || null;

    if (userProfile?.onboardingStatus === 'PENDING') {
      items.push({
        id: 'act-onboarding',
        icon: <Star size={16} />,
        title: t('brand:dashboard.actions.onboardingTitle'),
        desc: t('brand:dashboard.actions.onboardingDesc'),
        count: 1,
        onClick: () => navigate('/brand-profile'),
      });
    }
    if (waitingContractDeals.length > 0) {
      const latestContractDeal =
        (latestCampaign &&
          waitingContractDeals.find((d) => d.campaignId === latestCampaign.id)) ||
        waitingContractDeals[0];
      const campName =
        latestContractDeal.campaignName ||
        sortedCampaigns.find((c) => c.id === latestContractDeal.campaignId)?.name ||
        '';
      items.push({
        id: 'act-contract',
        icon: <FileSignature size={16} />,
        title: t('brand:dashboard.actions.contractTitle', { count: waitingContractDeals.length }),
        desc: t('brand:dashboard.actions.contractDesc', { campaign: campName }),
        count: waitingContractDeals.length,
        onClick: () =>
          navigate(
            latestContractDeal.collaborationId
              ? `/collaboration/${latestContractDeal.collaborationId}`
              : `/campaigns/${latestContractDeal.campaignId}`
          ),
      });
    }
    const latestRunning = sortedCampaigns.find(
      (c) => c.status === 'ACTIVE' || c.status === 'RUNNING'
    );

    if (latestCampaign && latestCampaign.status !== 'COMPLETED') {
      const statusUpper = String(latestCampaign.status || '').toUpperCase();
      const isRunning = ['ACTIVE', 'RUNNING', 'IN_PROGRESS', 'OPEN', 'READY_FOR_DISCOVERY'].includes(statusUpper);
      if (isRunning) {
        items.push({
          id: 'act-latest-ai',
          icon: <Sparkles size={16} />,
          title: t('brand:dashboard.actions.aiTitle', { campaign: latestCampaign.name || '' }),
          desc: t('brand:dashboard.actions.aiDesc'),
          count: 1,
          onClick: () => navigate(`/campaigns/${latestCampaign.id}`),
        });
      } else {
        const isDraft = statusUpper === 'DRAFT';
        items.push({
          id: 'act-latest-pending',
          icon: isDraft ? <FileEdit size={16} /> : <Rocket size={16} />,
          title: t('brand:dashboard.actions.pendingTitle', { campaign: latestCampaign.name || '' }),
          desc: t('brand:dashboard.actions.pendingDesc'),
          count: 1,
          onClick: () => navigate(`/campaigns/${latestCampaign.id}`),
        });
        if (latestRunning) {
          items.push({
            id: 'act-running-ai',
            icon: <Sparkles size={16} />,
            title: t('brand:dashboard.actions.aiTitle', { campaign: latestRunning.name || '' }),
            desc: t('brand:dashboard.actions.aiDesc'),
            count: sortedCampaigns.filter((c) => c.status === 'ACTIVE' || c.status === 'RUNNING').length,
            onClick: () => navigate(`/campaigns/${latestRunning.id}`),
          });
        }
      }
    }
    return items;
  }, [userProfile, waitingContractDeals, sortedCampaigns, navigate, t]);

  const recentActivities = useMemo(() => {
    const acts = [];
    const sortedShortlist = [...shortlistItems].sort((a, b) => {
      const ta = a?.addedAt ? new Date(a.addedAt).getTime() : 0;
      const tb = b?.addedAt ? new Date(b.addedAt).getTime() : 0;
      return tb - ta;
    });
    sortedShortlist.slice(0, 4).forEach((item, idx) => {
      acts.push({
        id: `sl_${item.id || item.creatorId || idx}`,
        title: t('brand:dashboard.actions.activitySaved', { name: item.creatorName || (isEn ? 'Creator' : 'Nhà sáng tạo') }),
        time: formatRelativeTime(item.addedAt, isEn),
        ts: item.addedAt ? new Date(item.addedAt).getTime() : 0,
      });
    });
    sortedCampaigns.slice(0, 4).forEach((camp, idx) => {
      const isRunning = camp.status === 'ACTIVE' || camp.status === 'RUNNING';
      acts.push({
        id: `cp_${camp.id || idx}`,
        title: isRunning
          ? t('brand:dashboard.actions.activityCampaignRunning', { name: camp.name })
          : t('brand:dashboard.actions.activityCampaignCreated', { name: camp.name }),
        time: formatRelativeTime(camp.createdAt, isEn),
        ts: camp.createdAt ? new Date(camp.createdAt).getTime() : 0,
      });
    });
    acts.sort((a, b) => b.ts - a.ts);
    return acts;
  }, [shortlistItems, sortedCampaigns, isEn, t]);

  const platformAnalytics = useMemo(() => {
    const counts = { TIKTOK: 0, INSTAGRAM: 0, FACEBOOK: 0 };
    let totalSelections = 0;
    campaigns.forEach((c) => {
      if (Array.isArray(c.platforms)) {
        c.platforms.forEach((p) => {
          const key = String(p).toUpperCase();
          if (counts[key] !== undefined) {
            counts[key] += 1;
            totalSelections += 1;
          }
        });
      }
    });
    const rows = [
      { label: 'TikTok', count: counts.TIKTOK, percent: totalSelections ? Math.round((counts.TIKTOK / totalSelections) * 100) : 0, color: '#7C3AED' },
      { label: 'Instagram', count: counts.INSTAGRAM, percent: totalSelections ? Math.round((counts.INSTAGRAM / totalSelections) * 100) : 0, color: '#06B6D4' },
      { label: 'Facebook', count: counts.FACEBOOK, percent: totalSelections ? Math.round((counts.FACEBOOK / totalSelections) * 100) : 0, color: '#216B50' },
    ];
    return { rows, totalSelections };
  }, [campaigns]);

  const featuredCreators = useMemo(() => {
    if (!creators.length) return [];
    const getErPct = (cr) => {
      const raw = Number(cr.engagementRate || 0);
      return raw > 0 && raw < 1 ? raw * 100 : raw;
    };
    const getCrawledTs = (cr) => {
      const raw = cr.collectedAt || cr.observedAt || cr.authorizedAt || '';
      const ts = raw ? Date.parse(raw) : NaN;
      return Number.isFinite(ts) ? ts : 0;
    };
    const isPlatformBrandAccount = (cr) => {
      const name = String(cr.displayName || '').trim().toLowerCase();
      const handle = String(cr.userName || '').trim().toLowerCase();
      return /^(tiktok|youtube|instagram|facebook)$/.test(name) || /^(tiktok|youtube|instagram|facebook)$/.test(handle);
    };

    const qualityPool = creators.filter(
      (cr) => !isPlatformBrandAccount(cr) && (cr.followers || 0) >= 1000 && getErPct(cr) > 0,
    );
    const basePool = qualityPool.length >= 3 ? qualityPool : creators.filter((cr) => !isPlatformBrandAccount(cr));
    const pool = basePool.length > 0 ? basePool : creators;

    const recentPool = [...pool]
      .sort((a, b) => getCrawledTs(b) - getCrawledTs(a))
      .slice(0, 20);

    const sorted = recentPool.sort((a, b) => {
      const erDiff = getErPct(b) - getErPct(a);
      if (Math.abs(erDiff) > 0.05) return erDiff;
      const tsDiff = getCrawledTs(b) - getCrawledTs(a);
      if (tsDiff !== 0) return tsDiff;
      return (b.followers || 0) - (a.followers || 0);
    });

    return sorted.slice(0, 3).map((cr, idx) => {
      const erPct = getErPct(cr);
      const er = erPct > 0
        ? `ER ${erPct.toFixed(1)}%`
        : t('brand:dashboard.creators.erUnknown');
      return {
        id: cr.id || cr.creatorId || `cr-${idx}`,
        rank: idx + 1,
        name: cr.displayName || cr.userName || (isEn ? `Creator #${idx + 1}` : `Nhà sáng tạo #${idx + 1}`),
        category: cr.niche || cr.category || cr.platform || '',
        followers: fmtNum(cr.followers || 0),
        er,
        avatar: cr.avatarUrl || '',
      };
    });
  }, [creators, isEn, t]);

  const kpiCards = [
    {
      id: 'shortlist',
      title: t('brand:dashboard.kpi.shortlistTitle'),
      value: shortlistError ? '—' : String(shortlistItems.length),
      sub: shortlistError
        ? t('brand:dashboard.errors.shortlistFailed')
        : shortlistItems.length > 0
          ? t('brand:dashboard.kpi.shortlistSub', { count: shortlistItems.length })
          : t('brand:dashboard.kpi.shortlistEmpty'),
      loading: shortlistLoading,
      icon: <Bookmark size={20} />,
    },
    {
      id: 'campaigns',
      title: t('brand:dashboard.kpi.campaignsTitle'),
      value: campaignsError ? '—' : String(activeCampaigns.length),
      sub: campaignsError
        ? t('brand:dashboard.errors.campaignsFailed')
        : activeCampaigns.length > 0
          ? t('brand:dashboard.kpi.campaignsSub', { total: campaigns.length })
          : t('brand:dashboard.kpi.campaignsEmpty'),
      loading: campaignsLoading,
      icon: <Rocket size={20} />,
    },
    {
      id: 'target',
      title: t('brand:dashboard.kpi.targetTitle'),
      tooltip: t('brand:dashboard.kpi.targetTooltip'),
      value: campaignsError ? '—' : fmtNum(totalFollowerTarget),
      sub: campaignsError
        ? t('brand:dashboard.errors.campaignsFailed')
        : totalFollowerTarget > 0
          ? t('brand:dashboard.kpi.targetSub')
          : t('brand:dashboard.kpi.targetEmpty'),
      loading: campaignsLoading,
      icon: <Target size={20} />,
    },
  ];

  const shownCampaigns = mappedCampaigns.slice(0, 4);

  return (
    <MotionConfig reducedMotion="user">
      <div className="im-cc-page">
        {/* 1. Editorial Welcome Header */}
        <section className="im-cc-welcome" aria-label={t('brand:dashboard.eyebrow')}>
          <div className="im-cc-welcome-copy">
            <div className="im-cc-eyebrow">{t('brand:dashboard.eyebrow')}</div>
            <h1 className="im-cc-title">
              {getGreeting()}
              {userName ? (
                <>
                  , <span className="im-cc-title-accent">{userName}.</span>
                </>
              ) : (
                '.'
              )}
            </h1>
            <p className="im-cc-subtitle">{t('brand:dashboard.welcomeDesc')}</p>
          </div>

          <div className="im-cc-welcome-actions">
            <button type="button" className="im-cc-btn-primary" onClick={() => navigate('/campaigns/create')}>
              <Plus size={16} />
              <span>{t('brand:dashboard.createCampaign')}</span>
            </button>
            <button type="button" className="im-cc-btn-secondary" onClick={() => navigate('/creators')}>
              <Search size={15} />
              <span>{t('brand:dashboard.discoverCreators')}</span>
            </button>
          </div>
        </section>

        {/* 2. KPI Ledger */}
        <section className="im-cc-kpi-grid" aria-label="KPI Ledger">
          {kpiCards.map((kpi) => (
            <div className="im-cc-kpi-card" key={kpi.id}>
              <span className="im-cc-kpi-icon" aria-hidden="true">{kpi.icon}</span>
              <div className="im-cc-kpi-body">
                <div className="im-cc-kpi-label">
                  <span>{kpi.title}</span>
                  {kpi.tooltip && (
                    <Tooltip title={kpi.tooltip}>
                      <Info size={13} style={{ color: 'var(--im-text-muted)', cursor: 'help', flexShrink: 0 }} />
                    </Tooltip>
                  )}
                </div>
                {kpi.loading ? (
                  <Skeleton active title={{ width: '48%' }} paragraph={{ rows: 1, width: '80%' }} />
                ) : (
                  <>
                    <motion.div
                      key={kpi.value}
                      initial={{ opacity: 0.4, y: 3 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                      className="im-cc-kpi-value"
                    >
                      {kpi.value}
                    </motion.div>
                    <div className="im-cc-kpi-sub">{kpi.sub}</div>
                  </>
                )}
              </div>
            </div>
          ))}
        </section>

        {/* 3. Main 62% Campaign Workspace & 38% Action Center */}
        <section className="im-cc-op-grid">
          <div className="im-cc-panel">
            <div className="im-cc-panel-head">
              <div className="im-cc-panel-title-wrap">
                <span className="im-cc-panel-icon" aria-hidden="true"><Rocket size={15} /></span>
                <h2 className="im-cc-panel-title">{t('brand:dashboard.campaigns.title')}</h2>
              </div>
              <button type="button" className="im-cc-link-btn" onClick={() => navigate('/campaigns')}>
                <span>{t('brand:dashboard.campaigns.viewAll')}</span>
                <ArrowRight size={13} />
              </button>
            </div>

            <div className="im-cc-tabs" role="tablist" aria-label={t('brand:dashboard.campaigns.title')}>
              {[
                { key: 'all', label: t('brand:dashboard.campaigns.tabAll', { count: campaignCounts.total }) },
                { key: 'running', label: t('brand:dashboard.campaigns.tabRunning', { count: campaignCounts.running }) },
                { key: 'pending', label: t('brand:dashboard.campaigns.tabPending', { count: campaignCounts.pending }) },
                { key: 'completed', label: t('brand:dashboard.campaigns.tabCompleted', { count: campaignCounts.completed }) },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={campaignTab === tab.key}
                  onClick={() => setCampaignTab(tab.key)}
                  className={`im-cc-tab${campaignTab === tab.key ? ' is-active' : ''}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {campaignsLoading ? (
              <Skeleton active paragraph={{ rows: 4 }} />
            ) : campaignsError ? (
              <Alert
                type="error"
                showIcon
                title={t('brand:dashboard.errors.campaignsFailed')}
                action={
                  <Button size="small" onClick={() => void loadDashboardData(undefined, { force: true })}>
                    {t('common:actions.retry')}
                  </Button>
                }
              />
            ) : shownCampaigns.length > 0 ? (
              <div className="im-cc-ledger">
                {shownCampaigns.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="im-cc-camp-row"
                    onClick={() => navigate(`/campaigns/${c.id}`)}
                  >
                    <img src={c.image} alt="" className="im-cc-camp-thumb" />
                    <div style={{ minWidth: 0 }}>
                      <div className="im-cc-camp-name">{c.title}</div>
                      <div className="im-cc-camp-meta">{c.subtitle || c.date}</div>
                    </div>
                    <span className="im-cc-camp-date">
                      <Calendar size={12} />
                      <span>{c.date}</span>
                    </span>
                    <span className={`im-cc-status-pill is-${c.status}`}>● {c.statusText}</span>
                    <div className="im-cc-camp-progress-col">
                      <div className="im-cc-prog-head">
                        <span>{c.progressLabel}</span>
                        {c.progress != null && <span>{c.progress}%</span>}
                      </div>
                      {c.progress != null && (
                        <div className="im-cc-prog-track">
                          <div
                            className="im-cc-prog-fill"
                            style={{
                              width: `${c.progress}%`,
                              background:
                                c.status === 'pending'
                                  ? 'var(--im-warning)'
                                  : c.status === 'completed'
                                    ? 'var(--im-success)'
                                    : 'var(--im-accent-action)',
                            }}
                          />
                        </div>
                      )}
                    </div>
                    <ArrowRight size={14} className="im-cc-camp-chevron" style={{ color: 'var(--im-text-muted)' }} />
                  </button>
                ))}
              </div>
            ) : (
              <div className="im-cc-empty">
                <Rocket size={24} />
                <span>
                  {campaigns.length === 0
                    ? t('brand:dashboard.campaigns.emptyAll')
                    : t('brand:dashboard.campaigns.emptyFiltered')}
                </span>
                {campaigns.length === 0 && (
                  <Button type="primary" size="small" onClick={() => navigate('/campaigns/create')}>
                    {t('brand:dashboard.campaigns.createFirst')}
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Right 38%: Action Center + Compact Recent Activity */}
          <div className="im-cc-panel">
            <div className="im-cc-panel-head">
              <div className="im-cc-panel-title-wrap">
                <span className="im-cc-panel-icon" aria-hidden="true"><CheckCircle2 size={15} /></span>
                <h2 className="im-cc-panel-title">{t('brand:dashboard.actions.title')}</h2>
              </div>
              {requiredActions.length > 0 && (
                <span className="im-cc-count-pill im-tabular">
                  {requiredActions.reduce((s, item) => s + item.count, 0)} {isEn ? 'tasks' : 'công việc'}
                </span>
              )}
            </div>

            {dealsError && (
              <Alert type="warning" showIcon title={t('brand:dashboard.errors.dealsFailed')} />
            )}

            {requiredActions.length > 0 ? (
              <div className="im-cc-action-list">
                {requiredActions.map((item) => (
                  <button key={item.id} type="button" className="im-cc-action-item" onClick={item.onClick}>
                    <div className="im-cc-action-left">
                      <span className="im-cc-action-badge" aria-hidden="true">{item.icon}</span>
                      <div style={{ minWidth: 0 }}>
                        <strong>{item.title}</strong>
                        <span className="im-cc-action-desc">{item.desc}</span>
                      </div>
                    </div>
                    <div className="im-cc-action-right">
                      <span className="im-cc-action-num">{item.count}</span>
                      <ArrowRight size={13} />
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="im-cc-action-clear">
                <CheckCircle2 size={16} style={{ color: 'var(--im-success)', flexShrink: 0 }} aria-hidden="true" />
                <span>{t('brand:dashboard.actions.noRequired')}</span>
              </div>
            )}

            <div className="im-cc-activity-box">
              <div className="im-cc-panel-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: 'var(--im-text)' }}>
                  <Clock size={13} style={{ color: 'var(--im-accent-text)' }} />
                  <span>{t('brand:dashboard.actions.activityHeading')}</span>
                </span>
                <button type="button" className="im-cc-link-btn" onClick={() => navigate('/crm')}>
                  <span>{t('brand:dashboard.campaigns.viewAll')}</span>
                  <ArrowRight size={12} />
                </button>
              </div>

              {recentActivities.length > 0 ? (
                recentActivities.slice(0, requiredActions.length <= 1 ? 4 : 3).map((act) => (
                  <div key={act.id} className="im-cc-activity-row">
                    <span className="im-cc-activity-title">
                      <span className="im-cc-activity-dot" aria-hidden="true" />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{act.title}</span>
                    </span>
                    <span className="im-cc-activity-time">{act.time}</span>
                  </div>
                ))
              ) : (
                <div style={{ fontSize: 12, color: 'var(--im-text-muted)' }}>
                  {t('brand:dashboard.actions.activityEmpty')}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 4. Bottom 3-Column Bento Row: Platform Chart | Featured Creators | AI Discovery Card */}
        <section className="im-cc-bot-grid-3">
          {/* Card 1: Platform Distribution Bar Chart */}
          <div className="im-cc-panel">
            <div className="im-cc-panel-head">
              <div className="im-cc-panel-title-wrap">
                <span className="im-cc-panel-icon" aria-hidden="true"><BarChart2 size={15} /></span>
                <h2 className="im-cc-panel-title">{t('brand:dashboard.analytics.title')}</h2>
              </div>
            </div>

            {campaignsLoading ? (
              <Skeleton active paragraph={{ rows: 4 }} />
            ) : campaignsError ? (
              <Alert
                type="error"
                showIcon
                title={t('brand:dashboard.errors.campaignsFailed')}
                action={
                  <Button size="small" onClick={() => void loadDashboardData(undefined, { force: true })}>
                    {t('common:actions.retry')}
                  </Button>
                }
              />
            ) : campaigns.length === 0 ? (
              <div className="im-cc-empty">{t('brand:dashboard.analytics.empty')}</div>
            ) : platformAnalytics.totalSelections === 0 ? (
              <div className="im-cc-empty">{t('brand:dashboard.analytics.noPlatforms')}</div>
            ) : (
              <div className="im-cc-analytics-grid">
                <div className="im-cc-chart-wrap">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={platformAnalytics.rows}
                      margin={{ top: 18, right: 6, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--im-border)" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11.5, fill: 'var(--im-text-muted)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        unit="%"
                        domain={[0, 100]}
                        tick={{ fontSize: 11, fill: 'var(--im-text-muted)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <RechartsTooltip
                        contentStyle={{
                          background: 'var(--im-surface)',
                          border: '1px solid var(--im-border)',
                          borderRadius: 10,
                          color: 'var(--im-text)',
                          fontSize: 12.5,
                        }}
                        formatter={(value) => [`${value}%`, t('brand:dashboard.analytics.shareLabel')]}
                      />
                      <Bar dataKey="percent" radius={[6, 6, 0, 0]} maxBarSize={36}>
                        <LabelList
                          dataKey="percent"
                          position="top"
                          formatter={(v) => `${v}%`}
                          style={{ fill: 'var(--im-text)', fontSize: 11, fontWeight: 700 }}
                        />
                        {platformAnalytics.rows.map((entry) => (
                          <Cell key={entry.label} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="im-cc-platform-legend">
                  <div style={{ fontSize: 11.5, color: 'var(--im-text-muted)', lineHeight: 1.45 }}>
                    {t('brand:dashboard.analytics.subtitle', {
                      selections: platformAnalytics.totalSelections,
                      campaigns: campaigns.length,
                    })}
                  </div>
                  {platformAnalytics.rows.map((item) => (
                    <div key={item.label} className="im-cc-platform-row">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            background: item.color,
                            display: 'inline-block',
                          }}
                        />
                        <span>{item.label}</span>
                      </span>
                      <strong className="im-tabular" style={{ color: 'var(--im-text)' }}>
                        {item.percent}% ({item.count})
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Card 2: Featured Creators */}
          <div className="im-cc-panel">
            <div className="im-cc-panel-head">
              <div className="im-cc-panel-title-wrap">
                <span className="im-cc-panel-icon" aria-hidden="true"><Star size={15} /></span>
                <h2 className="im-cc-panel-title">{t('brand:dashboard.creators.title')}</h2>
                <Tooltip title={t('brand:dashboard.creators.sortNote')}>
                  <Info size={13} style={{ color: 'var(--im-text-muted)', cursor: 'help', flexShrink: 0 }} />
                </Tooltip>
              </div>
              <button type="button" className="im-cc-link-btn" onClick={() => navigate('/creators')}>
                <span>{t('brand:dashboard.creators.viewCatalog')}</span>
                <ArrowRight size={13} />
              </button>
            </div>

            {creatorsLoading ? (
              <Skeleton active paragraph={{ rows: 3 }} />
            ) : creatorsError ? (
              <Alert
                type="error"
                showIcon
                title={t('brand:dashboard.errors.creatorsFailed')}
                action={
                  <Button size="small" onClick={() => void loadDashboardData(undefined, { force: true })}>
                    {t('common:actions.retry')}
                  </Button>
                }
              />
            ) : featuredCreators.length > 0 ? (
              <div className="im-cc-creator-list">
                {featuredCreators.map((cr) => (
                  <button
                    key={cr.id}
                    type="button"
                    className="im-cc-creator-row"
                    onClick={() => navigate(`/creators/${cr.id}`)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <span
                        className="im-tabular"
                        style={{ width: 16, fontSize: 12, fontWeight: 700, color: 'var(--im-text-muted)' }}
                      >
                        {cr.rank}
                      </span>
                      <CreatorAvatar src={cr.avatar} name={cr.name} size={34} />
                      <div style={{ minWidth: 0 }}>
                        <div className="im-cc-camp-name">{cr.name}</div>
                        <div className="im-cc-camp-meta">{cr.category}</div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }} className="im-tabular">
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--im-text)' }}>
                        {cr.followers}
                      </div>
                      <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--im-success)' }}>
                        {cr.er}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="im-cc-empty">{t('brand:dashboard.creators.empty')}</div>
            )}
          </div>

          {/* Card 3: Contextual AI Matching Entry Card */}
          <div className="im-cc-ai-panel">
            <div className="im-cc-ai-top">
              <div className="im-cc-ai-badge">
                <Sparkles size={13} aria-hidden="true" />
                <span>AI Matching</span>
              </div>
              <h2>{t('brand:dashboard.creators.aiBannerTitle')}</h2>
              <p>{t('brand:dashboard.creators.aiBannerDesc')}</p>
            </div>
            <button
              type="button"
              className="im-cc-btn-primary im-cc-ai-cta-btn"
              onClick={() => {
                const targetCamp =
                  activeCampaigns[0] ||
                  sortedCampaigns.find((c) => c.status !== 'COMPLETED');
                navigate(targetCamp ? `/campaigns/${targetCamp.id}` : '/creators');
              }}
            >
              <span>{t('brand:dashboard.creators.aiBannerCta')}</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </section>
      </div>
    </MotionConfig>
  );
}
