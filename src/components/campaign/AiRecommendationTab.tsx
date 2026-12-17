import ShortlistQuickPicker from './ShortlistQuickPicker';
import BudgetOptimizerPanel from './BudgetOptimizerPanel';
import RecommendationCompareModal from './RecommendationCompareModal';
import RecommendationVisualHub from './RecommendationVisualHub';
import CampaignImage from '../common/CampaignImage';
import { recommendationHelp } from './recommendationHelp';
import { getErrorMessage } from '../../services/apiClient';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, App, Button, Checkbox, Drawer, Dropdown, Empty, Form, Input, Modal, Segmented, Select, Skeleton, Space, Tabs, Tag, Tooltip } from 'antd';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
} from 'recharts';
import CreatorAvatar from '../../pages/creator/components/discovery/CreatorAvatar';
import { formatCreatorNicheLabel } from '../../pages/creator/components/discovery/discoveryUtils';
import {
  MoreOutlined,
  EyeOutlined,
  LikeOutlined,
  DislikeOutlined,
  SaveOutlined,
  DownOutlined,
  UpOutlined,
  InfoCircleOutlined,
  SwapOutlined,
  PlayCircleOutlined,
  MessageOutlined,
  CheckCircleOutlined,
  CloseOutlined,
  PlusOutlined,
  StarFilled,
  UserOutlined,
  RiseOutlined,
  HeartOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { aiRecommendationService } from '../../services/api/aiRecommendationService';
import { campaignService } from '../../services/api/campaignService';
import { creatorService } from '../../services/api/creatorService';
import { getStoredUser, getAuthSessionId, subscribeAuthSession } from '../../services/authSession';
import { useAsyncResource } from '../../hooks/useAsyncResource';
import type { CampaignResponse } from '../../types/api/campaign.types';
import type { CandidateSource, CreatorRecommendationItemDto, DisplayMode, ExcludedCandidate, PriceStatus, RecommendationResponseDto, RecommendationRun } from '../../types/api/aiRecommendation.types';
import { campaignPath, campaignEditor } from '../../services/campaignContext';
import { assessmentItems, contactContext } from '../../services/contactContext';
import { completedRuns, orderedRuns, clearIneligibleCreators, getIneligibleCreatorIds, rememberIneligibleCreators } from '../../services/recommendationHistory';
import { subscriptionService } from '../../services/api/subscriptionService';
import { shortlistService } from '../../services/api/shortlistService';
import { useNavigate, useLocation } from 'react-router-dom';
import '../../pages/creator/CreatorDiscoveryPage.css';
import '../../pages/creator/CreatorShortlistPage.css';
import '../layout/CampaignWorkflow.css';

const EvidenceInfo = ({ label, lines }: { label: string; lines: string[] }) => (
  <Tooltip trigger={['hover', 'focus', 'click']} placement="top" color="#ffffff" classNames={{ root: 'rec-evidence-tooltip' }} title={
    <div className="rec-evidence-help"><strong>{label}</strong>{lines.map(line => <p key={line}>{line}</p>)}</div>
  }>
    <button type="button" className="rec-evidence-info" aria-label={`Giải thích ${label}`} onClick={event => event.stopPropagation()}>
      <InfoCircleOutlined aria-hidden="true" />
    </button>
  </Tooltip>
);

const formatNumber = (value?: number | null) => typeof value === 'number' && Number.isFinite(value)
  ? value.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) : 'Chưa có dữ liệu';
const formatInteger = (value?: number | null) => typeof value === 'number' && Number.isFinite(value)
  ? Math.round(value).toLocaleString('vi-VN') : 'Chưa có dữ liệu';
const formatRecommendationDate = (value?: string | null) => {
  if (!value) return 'Chưa có dữ liệu';
  // Legacy LocalDateTime responses omit the offset; the backend is configured for UTC.
  // Preserve explicit offsets instead of adding seven hours twice.
  const normalized = value.trim().replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1');
  const zoned = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized) ? normalized : normalized + 'Z';
  const date = new Date(zoned);
  if (Number.isNaN(date.getTime())) return 'Thời gian không hợp lệ';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).format(date) + ' (UTC+7)';
};
const formatScore = (value?: number | null) => typeof value === 'number' && Number.isFinite(value)
  ? value.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' / 100' : 'Chưa có điểm';
const formatEngagement = (value?: number | null) => typeof value === 'number' && Number.isFinite(value)
  ? (value * 100).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%' : 'Chưa có dữ liệu';
const displayModes: Record<DisplayMode, { label: string; description: string }> = {
  BEST_MATCH: { label: 'Phù hợp nhất', description: 'Điểm TOPSIS giảm dần. Khi bằng điểm, ưu tiên M3, rồi M2; cuối cùng dùng mã kênh để giữ thứ tự ổn định.' },
  BUDGET_READY_FIRST: { label: 'Ưu tiên thông tin chi phí', description: 'Ưu tiên giá đã xác nhận trong ngân sách → phí ước tính → chưa có giá → ước tính vượt ngân sách → giá xác nhận vượt ngân sách. Trong từng nhóm, sắp theo điểm phù hợp giảm dần.' },
  DIVERSIFIED_MATCH: { label: 'Đa dạng kênh', description: 'Nhóm đề xuất chính dùng MMR để cân bằng độ phù hợp và đa dạng, nên điểm không nhất thiết giảm dần. Nhóm tham khảo giữ thứ tự theo điểm nội bộ, không dùng MMR.' },
};

const formatPrice = (status?: PriceStatus | null) => {
  if (!status) return 'Chưa có dữ liệu';
  switch (status) {
    case 'CONFIRMED_WITHIN_BUDGET': return 'Trong ngân sách';
    case 'DECLARED_ESTIMATE': return 'Ước tính';
    case 'ESTIMATED_OVER_BUDGET': return 'Vượt dự toán';
    case 'CONFIRMED_OVER_BUDGET': return 'Vượt ngân sách';
    case 'PRICE_UNKNOWN': return 'Chưa có báo giá';
    default: return 'Chưa có dữ liệu';
  }
};

const RecommendationFee = ({ item }: { item: CreatorRecommendationItemDto }) => {
  const fee = item.feeEstimate;
  const hasAmount = fee?.source !== 'QUOTE_REQUIRED'
    && typeof fee?.estimatedFeeVnd === 'number'
    && Number.isFinite(fee.estimatedFeeVnd) && fee.estimatedFeeVnd > 0;
  const listed = hasAmount && fee?.source === 'RATE_CARD';
  const source = !hasAmount ? 'Liên hệ nhà sáng tạo để nhận báo giá.'
    : listed ? 'Theo bảng giá của nhà sáng tạo.'
    : fee?.source === 'HISTORICAL_MEDIAN' ? 'Tham khảo từ các hợp tác trước.'
    : fee?.source === 'MARKET_BENCHMARK' ? 'Tham khảo giá trên thị trường.'
    : 'Giá tham khảo, cần xác nhận lại.';
  const confidence = fee?.pricingConfidence === 'HIGH' ? 'Cao'
    : fee?.pricingConfidence === 'MEDIUM' ? 'Trung bình'
    : fee?.pricingConfidence === 'LOW' ? 'Thấp' : null;
  return (
    <div className="rec-price rec-fee-summary">
      <span className="rec-fee-label">{listed ? 'Giá niêm yết' : 'Chi phí dự kiến'}</span>
      <strong className="rec-fee-amount">{hasAmount
        ? `${Math.round(fee!.estimatedFeeVnd!).toLocaleString('vi-VN')} ₫`
        : 'Chưa có báo giá'}</strong>
      <span className="rec-fee-source">{source}</span>
      {hasAmount && <span className="rec-fee-note">{listed ? 'Xác nhận giá theo nội dung cần hợp tác.'
        : confidence ? `Độ tin cậy ước tính: ${confidence}. Cần xác nhận giá.`
        : 'Giá có thể thay đổi theo nội dung hợp tác.'}</span>}
    </div>
  );
};
const confidenceLabel = (value?: string | null) => ({ HIGH: 'Cao', MEDIUM: 'Trung bình', LOW: 'Thấp' }[value ?? ''] ?? 'Chưa có dữ liệu');
const safePostLink = (value: unknown) => {
  try {
    const url = new URL(String(value));
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
};
const formatCompactCount = (value?: number | null) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}M`;
  if (value >= 1_000) return `${(value / 1_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}K`;
  return Math.round(value).toLocaleString('vi-VN');
};
function ModalPostThumb({ src, views, platform }: { src?: string | null; views?: number | null; platform?: string | null }) {
  const validUrl = safePostLink(src);
  const [broken, setBroken] = useState(false);
  return (
    <div className="rec-modal-post-media">
      {validUrl && !broken ? (
        <img src={validUrl} alt="Ảnh bài đăng gần đây" loading="lazy" onError={() => setBroken(true)} />
      ) : (
        <div className="rec-modal-post-fallback">
          <PlayCircleOutlined />
          <span>{platform || 'VIDEO'}</span>
        </div>
      )}
      {typeof views === 'number' && Number.isFinite(views) && (
        <span className="rec-modal-post-views">
          <EyeOutlined /> {formatCompactCount(views)}
        </span>
      )}
    </div>
  );
}
const tierLabel = (item: CreatorRecommendationItemDto) => {
  switch (item.recommendationTier) {
    case 'HISTORY_SUPPORTED': return 'Có bằng chứng lịch sử hỗ trợ';
    case 'LIMITED_HISTORY': return 'Chưa đủ bằng chứng lịch sử';
    case 'LIMITED_STABILITY': return 'Dữ liệu ổn định còn hạn chế';
    default: return item.isProvisional === true ? 'Kết quả tham khảo' : 'Chưa có phân loại bằng chứng';
  }
};

function formatExcludedReason(reason: string): string {
  const upper = reason.toUpperCase();
  if (
    upper.includes('UNSUPPORTED_OR_MISSING_ER') ||
    upper.includes('ENGAGEMENT RATE CANNOT BE CALCULATED') ||
    upper.includes('LACKS FOLLOWERS OR INTERACTIONS')
  ) {
    return 'Chưa đủ dữ liệu lượt theo dõi hoặc tương tác để tính tỷ lệ tương tác.';
  }
  if (upper.includes('EXTREME_OUTLIER_ER') || upper.includes('ENGAGEMENTRATE EXCEEDS')) {
    return 'Tỷ lệ tương tác vượt ngưỡng bất thường, hệ thống tạm loại để tránh sai lệch xếp hạng.';
  }
  if (upper.includes('EXTREME_OUTLIER_VR') || upper.includes('VIEW')) {
    return 'Lượt xem trung bình có dấu hiệu bất thường so với ngưỡng chuẩn.';
  }
  if (upper.includes('STALE') || upper.includes('FRESHNESS') || upper.includes('OUTDATED')) {
    return 'Dữ liệu kênh đã cũ, cần làm mới trước khi AI đánh giá.';
  }
  if (upper.includes('EMBEDDING')) {
    return 'Hồ sơ kênh chưa có dữ liệu phân tích ngữ nghĩa nội dung.';
  }
  if (upper.includes('POST') && (upper.includes('INSUFFICIENT') || upper.includes('MIN') || upper.includes('NO_POST'))) {
    return 'Số lượng bài đăng gần đây chưa đủ để AI đánh giá độ ổn định.';
  }
  if (upper.includes('PLATFORM')) {
    return 'Nền tảng hoạt động của kênh chưa khớp với chiến dịch.';
  }
  if (upper.includes('NICHE') || upper.includes('CATEGORY')) {
    return 'Lĩnh vực nội dung chưa khớp với ngành hàng của chiến dịch.';
  }
  if (upper.includes('FOLLOWER')) {
    return 'Lượng người theo dõi nằm ngoài phạm vi mục tiêu chiến dịch hoặc chưa có dữ liệu.';
  }
  if (upper.includes('EXCLUDED_BY_BRAND') || upper.includes('REJECTED')) {
    return 'Bạn đã đánh dấu bỏ qua kênh này ở các lượt trước.';
  }
  if (upper.includes('DATA_QUALITY_ERROR')) {
    return 'Chỉ số dữ liệu của kênh chưa đạt chuẩn kiểm định chất lượng.';
  }
  return reason;
}

function renderExcludedReasons(reasons: string[]) {
  const formatted = [...new Set(reasons.map(formatExcludedReason))];
  return <ul>{formatted.map((reason, index) => <li key={index}>{reason}</li>)}</ul>;
}
function buildTailoredBrandReasons(
  item: CreatorRecommendationItemDto,
  pool: CreatorRecommendationItemDto[],
  position?: number
): string[] {
  const b = item.scoreBreakdown;
  const m1 = b?.m1Availability === 'AVAILABLE' ? b.m1Score ?? null : null;
  const m2 = b?.m2Score ?? null;
  const m3 = b?.m3Score ?? null;
  const m4 = b?.m4EffectiveScore ?? b?.m4Score ?? null;
  const followers = item.followers ?? 0;
  const er = item.engagementRate ?? 0;

  const maxM3 = Math.max(0, ...pool.map(c => c.scoreBreakdown?.m3Score ?? 0));
  const maxM2 = Math.max(0, ...pool.map(c => c.scoreBreakdown?.m2Score ?? 0));
  const maxEr = Math.max(0, ...pool.map(c => c.engagementRate ?? 0));
  const maxFollowers = Math.max(0, ...pool.map(c => c.followers ?? 0));

  const lines: string[] = [];

  // Line 1: Điểm mạnh nổi bật riêng của kênh trong tập ứng viên
  if (m3 != null && maxM3 > 0 && Math.abs(m3 - maxM3) < 0.05 && position === 1) {
    lines.push(`Khớp nội dung cao nhất nhóm (${m3.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100) — chủ đề rất sát mô tả chiến dịch.`);
  } else if (er > 0 && maxEr > 0 && Math.abs(er - maxEr) < 1e-6) {
    lines.push(`Tỷ lệ tương tác dẫn đầu (${(er * 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%) — người xem phản hồi tích cực.`);
  } else if (followers > 0 && maxFollowers > 0 && followers === maxFollowers && pool.length > 1) {
    lines.push(`Độ phủ lớn nhất nhóm (${Math.round(followers).toLocaleString('vi-VN')} người theo dõi) — kéo nhận diện rộng.`);
  } else if (m1 != null && m1 >= 85 && position === 3 && followers >= 150_000) {
    lines.push(`Kênh quy mô lớn (${Math.round(followers).toLocaleString('vi-VN')} theo dõi) đi kèm lịch sử hợp tác cao (${m1.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100).`);
  } else if (m1 != null && m1 >= 85 && position !== 1) {
    lines.push(`Lịch sử hợp tác nổi bật (${m1.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100) — độ ổn định bàn giao cao.`);
  } else if (m2 != null && maxM2 > 0 && Math.abs(m2 - maxM2) < 0.05) {
    lines.push(`Hiệu suất kênh cao nhất nhóm (${m2.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100) — lượt xem và tương tác tốt.`);
  } else if (m4 != null && m4 >= 85) {
    lines.push(`Rất hợp gu thương hiệu (${m4.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100) — sát phong cách Brand ưu tiên.`);
  } else if (item.reasoning?.reasons?.[0]) {
    lines.push(item.reasoning.reasons[0]);
  }

  // Line 2: Tại sao Brand nên chọn / Vai trò phù hợp trong chiến dịch
  if (m1 == null) {
    lines.push('Nên chọn khi muốn thử nghiệm tệp KOC mới có chỉ số công khai và nội dung phù hợp.');
  } else if (followers > 0 && followers < 100_000 && er >= 0.02) {
    lines.push('Nên chọn làm KOC chủ lực tối ưu chi phí và tỷ lệ tương tác thực tế.');
  } else if (followers >= 150_000) {
    lines.push('Nên chọn để mở rộng độ phủ thương hiệu nhờ quy mô kênh lớn và uy tín hợp tác tốt.');
  } else if (m1 >= 88 && m3 != null && m3 >= 60) {
    lines.push('Nên chọn làm phương án cân bằng giữa độ an toàn hợp tác và mức độ khớp nội dung.');
  } else if (m4 != null && m4 >= 90) {
    lines.push('Nên chọn nếu ưu tiên giữ đúng tông giọng và phong cách thương hiệu đã quen thuộc.');
  } else if (item.reasoning?.reasons?.[1]) {
    lines.push(item.reasoning.reasons[1]);
  }

  return [...new Set(lines)].slice(0, 2);
}

const m4SourceLabel = (value?: string | null) => ({
  DIRECT_BRAND_CREATOR: 'Lịch sử hợp tác trực tiếp của bạn với nhà sáng tạo',
  COHORT_PLATFORM_NICHE: 'Lịch sử hợp tác của bạn cùng nền tảng và ngành hàng',
  COHORT_PLATFORM_ONLY: 'Lịch sử hợp tác của bạn trên cùng nền tảng',
  EXPLICIT_FALLBACK: 'Tiêu chí hiện tại; chưa đủ bằng chứng lịch sử phù hợp',
}[value ?? ''] ?? 'Chưa có nguồn đánh giá');
const isReferenceRecommendation = (item: CreatorRecommendationItemDto) =>
  item.isProvisional === true || ['LIMITED_HISTORY', 'LIMITED_STABILITY'].includes(item.recommendationTier ?? '');
function initialRunTab(run: RecommendationRun, requestedIds: string[] = []) {
  const scored = run.scoringSnapshot ?? [];
  const availableIds = new Set([
    ...scored.map(item => item.creatorId),
    ...(run.excludedCandidates ?? []).map(item => item.creatorId),
  ]);
  if (run.candidatesCount > availableIds.size || requestedIds.some(id => !availableIds.has(id))) return 'excluded';
  if (scored.some(item => !isReferenceRecommendation(item))) return 'main';
  if ((run.excludedCandidates?.length ?? 0) > 0
    || (run.runMetadata?.excludedCount ?? 0) > 0
  ) return 'excluded';
  return scored.length > 0 ? 'reference' : 'main';
}

export default function AiRecommendationTab({
  campaign: providedCampaign,
  initialSelectedCreatorIds = [],
  invalidSelection = false,
  autoRunToken = null,
  autoRunSkipConfirm = false,
  onAutoRunConsumed,
  onAddedToShortlist,
  onCampaignUpdated,
}: {
  campaign: CampaignResponse | null;
  initialCandidateSource?: CandidateSource;
  initialSelectedCreatorIds?: string[];
  invalidSelection?: boolean;
  autoRunToken?: string | null;
  autoRunSkipConfirm?: boolean;
  onAutoRunConsumed?: () => void;
  availableCampaigns?: CampaignResponse[];
  onSelectCampaign?: (id: string) => void;
  onAddedToShortlist?: (id: string) => void;
  onCampaignUpdated?: (campaign: CampaignResponse) => void;
}) {
  const { message, modal } = App.useApp();
  const sessionId = useSyncExternalStore(subscribeAuthSession, getAuthSessionId);
  const [serverCampaign, setServerCampaign] = useState<CampaignResponse | null>(null);
  const campaign = serverCampaign?.id === providedCampaign?.id ? serverCampaign : providedCampaign;
  const navigate = useNavigate();
  const location = useLocation();
  const [quickOpen, setQuickOpen] = useState(false);
  const permissions = getStoredUser()?.permissions ?? [];
  const canView = permissions.includes('VIEW_OWN_RECOMMENDATION');
  const canRun = permissions.includes('RUN_RECOMMENDATION') && !!campaign && !['ARCHIVED', 'COMPLETED', 'CLOSED'].includes(campaign.status);
  const canSave = permissions.includes('MANAGE_OWN_SHORTLIST');
  const [selectedCreatorIds, setSelectedCreatorIds] = useState<string[]>(initialSelectedCreatorIds);
  const [mode, setMode] = useState<DisplayMode>('BEST_MATCH');
  const [tab, setTab] = useState('main');
  const [archOpen, setArchOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [resultScope, setResultScope] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const runningLock = useRef(false);
  const [retryingEmbedding, setRetryingEmbedding] = useState(false);
  const retryEmbeddingLock = useRef(false);
  const consumedAutoRun = useRef<string | null>(null);
  const activeRun = useRef<AbortController | null>(null);
  const savedRequest = useRef<{ fingerprint: string; key: string } | null>(null);
  const [phase, setPhase] = useState<'idle' | 'preparing' | 'running'>('idle');
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const [statusWarning, setStatusWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecommendationResponseDto | null>(null);
  const [resultMode, setResultMode] = useState<DisplayMode | null>(null);
  const [resultCreatorIds, setResultCreatorIds] = useState<string[]>([]);
  const [viewedRun, setViewedRun] = useState<RecommendationRun | null>(null);
  const [contactSelection, setContactSelection] = useState<string[]>([]);
  useEffect(() => { setContactSelection([]); }, [result, viewedRun, sessionId, providedCampaign?.id]);
  const [busy, setBusy] = useState<string | null>(null);
  const [detail, setDetail] = useState<CreatorRecommendationItemDto | null>(null);
  const [detailBottomTab, setDetailBottomTab] = useState<'overview' | 'evidence' | 'run'>('overview');
  const [detailPosts, setDetailPosts] = useState<any[]>([]);
  const [loadingDetailPosts, setLoadingDetailPosts] = useState(false);
  const detailPostsCacheRef = useRef<Record<string, any[]>>({});
  const [reject, setReject] = useState<CreatorRecommendationItemDto | null>(null);
  const [feedbackMarks, setFeedbackMarks] = useState<Record<string, 'ACCEPT' | 'REJECT'>>({});

  useEffect(() => {
    setDetailBottomTab('overview');
    if (!detail?.creatorId) {
      setDetailPosts([]);
      setLoadingDetailPosts(false);
      return;
    }
    const creatorId = detail.creatorId;
    if (detailPostsCacheRef.current[creatorId]) {
      setDetailPosts(detailPostsCacheRef.current[creatorId]);
      setLoadingDetailPosts(false);
      return;
    }
    let cancelled = false;
    setLoadingDetailPosts(true);
    setDetailPosts([]);
    void creatorService
      .getCreatorById(creatorId)
      .then(profile => {
        if (cancelled) return;
        const posts = Array.isArray(profile?.recentPosts) ? profile.recentPosts.slice(0, 4) : [];
        detailPostsCacheRef.current[creatorId] = posts;
        setDetailPosts(posts);
      })
      .catch(() => {
        if (!cancelled) setDetailPosts([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetailPosts(false);
      });
    return () => {
      cancelled = true;
    };
  }, [detail?.creatorId]);

  const initialSelectionKey = JSON.stringify(initialSelectedCreatorIds);
  useEffect(() => { setSelectedCreatorIds(JSON.parse(initialSelectionKey)); }, [initialSelectionKey]);

  const campaignId = providedCampaign?.id ?? '';
  useEffect(() => {
    setRunning(false); setDetail(null); setPhase('idle'); setResult(null); setResultMode(null); setResultCreatorIds([]); setViewedRun(null); setError(null); setMissingFields([]); setServerCampaign(null); setStatusWarning(null); setResultScope(null); setHistoryOpen(false); setCompareOpen(false); setTab('main'); setFeedbackMarks({});
    return () => { activeRun.current?.abort(); activeRun.current = null; runningLock.current = false; savedRequest.current = null; };
  }, [campaignId, sessionId]);
  const historyQuery = useCallback(() => aiRecommendationService.getRecommendationRuns(campaignId), [campaignId]);
  const history = useAsyncResource(historyQuery, canView && !!campaign);
  const membershipQuery = useCallback(() => shortlistService.all(campaignId), [campaignId]);
  const membership = useAsyncResource(membershipQuery, canSave && !!campaignId);
  const activeCreatorIds = membership.data?.filter(item => item.status !== 'REMOVED').map(item => item.creatorId) ?? [];
  const quotaQuery = useCallback(() => subscriptionService.getBrandSubscriptions(providedCampaign?.brandId ?? '', true), [providedCampaign?.brandId]);
  const quota = useAsyncResource(quotaQuery, !!providedCampaign?.brandId && permissions.includes('MANAGE_OWN_SUBSCRIPTION'));
  const reloadQuota = quota.reload;
  const currentSubscription = quota.data?.find(item => item.status === 'ACTIVE');
  const quotaDescription = currentSubscription ? `Còn ${Math.max(0, currentSubscription.plan.recommendationQuota - currentSubscription.usedRecommendationQuota)} lượt đến ${new Date(currentSubscription.expirationDate).toLocaleDateString('vi-VN')}.` : '';
  const openedSavedRun = useRef<string | null>(null);
  const requestedSavedRunId = location.state?.recommendationContext?.sessionId === sessionId
    && location.state?.recommendationContext?.campaignId === campaignId
    ? location.state?.recommendationViewRunId : null;
  useEffect(() => {
    if (!history.data || running || result || autoRunToken) return;
    const saved = typeof requestedSavedRunId === 'string' ? history.data.find(run => run.id === requestedSavedRunId && run.status === 'COMPLETED') : completedRuns(history.data, campaignId)[0];
    if (!saved) return;
    const key = sessionId + ':' + campaignId + ':' + saved.id;
    if (openedSavedRun.current === key) return;
    openedSavedRun.current = key;
    setViewedRun(saved);
    setTab(initialRunTab(saved, saved.id === requestedSavedRunId ? initialSelectedCreatorIds : []));
  }, [requestedSavedRunId, history.data, running, result, sessionId, campaignId, autoRunToken, initialSelectedCreatorIds]);
  const reloadHistory = history.reload;

  const canRetryEmbedding = permissions.includes('UPDATE_CAMPAIGN');
  const handleRetryEmbedding = useCallback(async () => {
    if (!campaign || !canRetryEmbedding || running || retryingEmbedding || retryEmbeddingLock.current) return;
    retryEmbeddingLock.current = true;
    setRetryingEmbedding(true);
    try {
      const updated = await campaignService.retryEmbedding(campaign.id);
      setServerCampaign(updated);
      onCampaignUpdated?.(updated);
      setError(null);
      message.success('Đã gửi yêu cầu chuẩn bị lại dữ liệu ngữ nghĩa (M3). Bạn có thể chạy đánh giá.');
    } catch (cause) {
      message.error(getErrorMessage(cause, 'Không thể thử lại chuẩn bị dữ liệu. Vui lòng thử lại.'));
    } finally {
      retryEmbeddingLock.current = false;
      setRetryingEmbedding(false);
    }
  }, [campaign, canRetryEmbedding, running, retryingEmbedding, onCampaignUpdated, message]);

  const run = useCallback(async (skipConfirm = false) => {
    if (!campaign || !canRun || invalidSelection || runningLock.current) return;
    runningLock.current = true;
    const controller = new AbortController(); activeRun.current = controller;
    const fingerprint = JSON.stringify([sessionId, campaign.id, mode, selectedCreatorIds]);
    if (savedRequest.current?.fingerprint !== fingerprint) savedRequest.current = { fingerprint, key: crypto.randomUUID() };
    const request = { limit: 50, displayMode: mode, creatorIds: [...selectedCreatorIds], idempotencyKey: savedRequest.current.key };
    setRunning(true); setDetail(null); setPhase('preparing'); setError(null); setMissingFields([]); setStatusWarning(null);
    try {
      if (!skipConfirm) {
        const confirmed = await modal.confirm({
          title: 'Chạy một lượt đánh giá mới?',
          content: <><p>{selectedCreatorIds.length ? `${selectedCreatorIds.length} kênh đã chọn` : 'Toàn bộ kênh đang lưu trong Shortlist'}. Lượt mới sử dụng 1 lượt đánh giá trong hạn mức gói. {quotaDescription}</p><p>Điểm và thứ hạng thuộc riêng tập kênh của lượt này.</p>{campaign.status === 'DRAFT' && <p>Yêu cầu chiến dịch sẽ được chốt và không thể chỉnh sửa sau bước chuẩn bị, kể cả khi lượt đánh giá chưa hoàn tất.</p>}</>,
          okText: 'Chạy đánh giá', cancelText: 'Để sau',
        });
        if (!confirmed || controller.signal.aborted) return;
      }
      const data = await aiRecommendationService.runWhenReady(campaign.id, request, controller.signal, (next, snapshot, warning) => {
        if (controller.signal.aborted) return;
        setPhase(next); if (snapshot) { setServerCampaign(snapshot); onCampaignUpdated?.(snapshot); } if (warning) setStatusWarning(warning);
      });
      if (controller.signal.aborted) return;
      savedRequest.current = null; setResult(data); setResultMode(request.displayMode); setResultCreatorIds(request.creatorIds); setViewedRun(null);
      setResultScope(request.creatorIds.length ? `${request.creatorIds.length} kênh đã chọn trong yêu cầu` : 'Toàn bộ danh sách đã lưu tại lúc gửi yêu cầu');
      const scoredIds = new Set([...data.recommendations, ...(data.provisionalRecommendations ?? [])].map(item => item.creatorId));
      const excludedIds = new Set((data.excludedCandidates ?? []).map(item => item.creatorId));
      const missingSelected = request.creatorIds.some(id => !scoredIds.has(id) && !excludedIds.has(id));
      setTab(missingSelected
        ? 'excluded'
        : data.recommendations.length
          ? 'main'
          : data.excludedCandidates?.length || (data.runMetadata?.excludedCount ?? 0) > 0
            ? 'excluded'
            : data.provisionalRecommendations?.length
              ? 'reference'
              : 'main');
      clearIneligibleCreators(campaign.id, [
        ...data.recommendations.map(item => item.creatorId),
        ...(data.provisionalRecommendations ?? []).map(item => item.creatorId),
      ]);
      if (data.excludedCandidates?.length) {
        rememberIneligibleCreators(campaign.id, data.excludedCandidates.map(item => item.creatorId));
      }
      await reloadHistory();
      void reloadQuota();
    } catch (cause: any) {
      if (controller.signal.aborted) return;
      const rawMsg = String(cause?.response?.data?.detail || cause?.response?.data?.title || cause?.message || '');
      const isIneligibleSelection = selectedCreatorIds.length > 0 && /no eligible candidates/i.test(rawMsg);
      if (isIneligibleSelection) {
        rememberIneligibleCreators(campaign.id, selectedCreatorIds);
        setTab('excluded');
      }
      const fields = cause?.response?.data?.fieldErrors;
      const labels: Record<string, string> = { name: 'Tên chiến dịch', productService: 'Sản phẩm/dịch vụ', brief: 'Yêu cầu sáng tạo', objective: 'Mục tiêu', platforms: 'Nền tảng', startDate: 'Ngày bắt đầu', endDate: 'Ngày kết thúc', totalBudget: 'Ngân sách', creatorMode: 'Hình thức tuyển nhà sáng tạo', targetCreatorCount: 'Số nhà sáng tạo', deliverables: 'Ấn phẩm yêu cầu' };
      const missing = fields && typeof fields === 'object' ? Object.keys(fields).map(field => field === 'niches' ? 'Ngành hàng' : labels[field] || field) : [];
      setMissingFields(missing);
      setError(
        missing.length
          ? 'Chiến dịch chưa đủ thông tin. Bổ sung các trường bên dưới rồi thử lại.'
          : isIneligibleSelection
            ? 'Kênh đã chọn không đủ điều kiện chấm điểm (thiếu dữ liệu chỉ số hoặc chưa đạt tiêu chí chiến dịch) và đã được chuyển sang nhóm Chưa phù hợp.'
            : getErrorMessage(cause, 'Chưa chạy được gợi ý. Vui lòng thử lại.')
      );
    } finally {
      if (activeRun.current === controller) { activeRun.current = null; runningLock.current = false; setRunning(false); setPhase('idle'); }
    }
  }, [campaign, canRun, invalidSelection, sessionId, mode, selectedCreatorIds, onCampaignUpdated, reloadHistory, modal, quotaDescription, reloadQuota]);

  useEffect(() => {
    if (!autoRunToken || !campaign || !canRun || invalidSelection || consumedAutoRun.current === autoRunToken) return;
    // Deferring lets StrictMode finish its setup/cleanup cycle before starting a request.
    const timer = window.setTimeout(() => {
      if (consumedAutoRun.current === autoRunToken || runningLock.current) return;
      consumedAutoRun.current = autoRunToken;
      void run(autoRunSkipConfirm);
      onAutoRunConsumed?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [autoRunToken, autoRunSkipConfirm, campaign, canRun, invalidSelection, run, onAutoRunConsumed]);

  const save = async (item: CreatorRecommendationItemDto) => {
    if (!campaign || !canSave) return;
    setBusy(item.creatorId);
    try {
      const saved = await creatorService.addToShortlist(campaign.id, { creatorId: item.creatorId, priority: 'MEDIUM' });
      message.info(saved.action === 'ALREADY_EXISTS' ? 'Kênh đã có trong danh sách.' : saved.action === 'RESTORED' ? 'Đã khôi phục kênh.' : 'Đã lưu kênh.');
      onAddedToShortlist?.(item.creatorId);
      void membership.reload();
    } catch {
      message.error('Chưa lưu được kênh. Vui lòng thử lại.');
    } finally {
      setBusy(null);
    }
  };

  const rejectCandidate = async (values: { reasonCode: string; reasonNote?: string }) => {
    if (!campaign || !reject) return;
    setBusy(reject.creatorId);
    try {
      await aiRecommendationService.submitFeedback(campaign.id, { creatorId: reject.creatorId, action: 'REJECT', ...values });
      setFeedbackMarks(prev => ({ ...prev, [reject.creatorId]: 'REJECT' }));
      setReject(null);
      message.success('Đã ghi nhận phản hồi. Kết quả đã lưu không bị viết lại.');
    } catch {
      message.error('Chưa ghi nhận được phản hồi.');
    } finally {
      setBusy(null);
    }
  };

  const accept = async (item: CreatorRecommendationItemDto) => {
    if (!campaign || busy || !permissions.includes('RUN_RECOMMENDATION')) return;
    setBusy(item.creatorId);
    try {
      await aiRecommendationService.submitFeedback(campaign.id, { creatorId: item.creatorId, action: 'ACCEPT' });
      setFeedbackMarks(prev => ({ ...prev, [item.creatorId]: 'ACCEPT' }));
      message.success('Đã ghi nhận đánh giá phù hợp.');
    } catch {
      message.error('Chưa ghi nhận được đánh giá. Vui lòng thử lại.');
    } finally {
      setBusy(null);
    }
  };

  const candidates = viewedRun ? viewedRun.scoringSnapshot ?? [] : result ? [...result.recommendations, ...(result.provisionalRecommendations ?? [])] : null;
  const reference = viewedRun ? (candidates ?? []).filter(isReferenceRecommendation) : result?.provisionalRecommendations ?? [];
  const main = viewedRun ? (candidates ?? []).filter(item => !reference.includes(item)) : result?.recommendations ?? [];
  const rawExcluded = viewedRun ? viewedRun.excludedCandidates : result?.excludedCandidates;
  const requestedIds = viewedRun
    ? [...new Set([
      ...(viewedRun.runMetadata?.evaluatedCreatorIds ?? []),
      ...(viewedRun.id === requestedSavedRunId ? initialSelectedCreatorIds : []),
    ])]
    : resultCreatorIds;
  const expectedRunCount = viewedRun?.candidatesCount ?? result?.totalCandidates ?? 0;
  const inferredRequestedIds = requestedIds.length > 0
    ? requestedIds
    : expectedRunCount > 0 && activeCreatorIds.length === expectedRunCount
      ? activeCreatorIds
      : [];
  const returnedIds = new Set([
    ...(candidates ?? []).map(item => item.creatorId),
    ...(rawExcluded ?? []).map(item => item.creatorId),
  ]);
  const missingFromRun = inferredRequestedIds
    .filter(id => !returnedIds.has(id))
    .map(id => {
      const record = membership.data?.find(item => item.creatorId === id);
      return {
        creatorId: id,
        displayName: record?.creatorName ?? undefined,
        userName: record?.userName ?? undefined,
        avatarUrl: record?.avatarUrl ?? undefined,
        platform: record?.platform ?? undefined,
        reasons: [] as string[],
        message: 'Kênh đã chọn nhưng lượt này không trả về kết quả đề xuất. Vui lòng kiểm tra dữ liệu kênh.',
      };
    });
  const rememberedIneligible = getIneligibleCreatorIds(campaignId)
    .filter(id => !(rawExcluded ?? []).some(item => item.creatorId === id))
    .map(id => {
      const record = membership.data?.find(r => r.creatorId === id);
      return {
        creatorId: id,
        displayName: record?.creatorName ?? undefined,
        userName: record?.userName ?? undefined,
        avatarUrl: record?.avatarUrl ?? undefined,
        platform: record?.platform ?? undefined,
        reasons: [] as string[],
        message: 'Kênh không đủ điều kiện chấm điểm (thiếu dữ liệu chỉ số hoặc chưa đạt tiêu chí chiến dịch).',
      };
    });
  const excludedById = new Map<string, ExcludedCandidate>();
  for (const item of rawExcluded ?? []) excludedById.set(item.creatorId, item);
  for (const item of rememberedIneligible) if (!excludedById.has(item.creatorId)) excludedById.set(item.creatorId, item);
  for (const item of missingFromRun) if (!excludedById.has(item.creatorId)) excludedById.set(item.creatorId, item);
  const excluded = excludedById.size ? [...excludedById.values()] : undefined;
  const metadata = viewedRun ? viewedRun.runMetadata : result?.runMetadata;
  const missingCandidateCount = Math.max(0, expectedRunCount - returnedIds.size);
  const excludedCount = Math.max(excluded?.length ?? 0, metadata?.excludedCount ?? 0, missingCandidateCount);
  const orderedHistory = orderedRuns(history.data ?? [], campaignId);
  const latestAttempt = orderedHistory[0];
  const newerIncompleteAttempt = viewedRun && latestAttempt && latestAttempt.status !== 'COMPLETED' && orderedHistory.findIndex(run => run.id === viewedRun.id) > 0;
  const displayedMode = metadata?.rankingMode ?? (viewedRun ? null : resultMode);
  const displayedOrder = displayedMode && Object.prototype.hasOwnProperty.call(displayModes, displayedMode) ? displayModes[displayedMode as DisplayMode] : null;
  if (!campaign) return <div className="workflow-page recommendation-page"><header className="rec-page-heading"><h1>Gợi ý nhà sáng tạo</h1></header>
    <div className="rec-empty-results"><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chọn chiến dịch để xem gợi ý" /><Button onClick={() => navigate('/campaigns')}>Về danh sách chiến dịch</Button></div>
  </div>;
  const updateSelection = (creatorIds: string[]) => {
    setSelectedCreatorIds(creatorIds);
    const next = new URLSearchParams(location.search); next.delete('campaignId'); next.delete('creatorIds'); next.delete('candidateSource');
    navigate({ pathname: location.pathname, search: next.toString() }, {
      replace: true, state: {
        ...location.state, recommendationRunIntent: undefined, recommendationContext: { sessionId, campaignId: campaign.id, creatorIds },
      }
    });
  };
  const openShortlist = () => navigate('/creators/shortlist', { state: { shortlistContext: { sessionId, campaignId: campaign.id } } });
  const renderRunMetadataContent = () => {
    const weights = metadata?.effectiveWeights?.length === 4 && metadata.effectiveWeights.every(Number.isFinite)
      ? metadata.effectiveWeights
      : [0.25, 0.25, 0.25, 0.25];
    const memoryMeta = [
      { code: 'M1', name: 'M1 · Hợp tác', color: '#CBD5E1', pct: Math.round(weights[0] * 100) },
      { code: 'M2', name: 'M2 · Hiệu suất', color: '#059669', pct: Math.round(weights[1] * 100) },
      { code: 'M3', name: 'M3 · Nội dung', color: '#6D28D9', pct: Math.round(weights[2] * 100) },
      { code: 'M4', name: 'M4 · Gu thương hiệu', color: '#78350F', pct: Math.round(weights[3] * 100) },
    ];
    const sortedWeights = [...memoryMeta].sort((a, b) => b.pct - a.pct);
    const topCode = sortedWeights[0]?.code;
    const totalPct = memoryMeta.reduce((s, m) => s + m.pct, 0) || 100;
    const r = 34;
    const circ = 2 * Math.PI * r;
    let accumOffset = 0;

    const m4StatusText = metadata?.m4HistoryReadStatus === 'AVAILABLE'
      ? 'Có lịch sử đánh giá M4'
      : metadata?.m4HistoryReadStatus === 'EMPTY'
        ? 'Chưa có đánh giá M4'
        : metadata?.m4HistoryReadStatus === 'READ_FAILED'
          ? 'Lỗi đọc M4 · Fallback'
          : 'Chưa lưu trạng thái M4';

    return (
      <div className="rec-run-v2">
        <section className="rec-modal-card rec-run-left-card">
          <div className="rec-run-card-head">
            <span className="rec-run-title">TỶ TRỌNG CHẤM ĐIỂM ({totalPct}%)</span>
            <span className="rec-run-lambda-pill">Độ đa dạng (λ) = {formatNumber(metadata?.lambdaUsed ?? 0)}</span>
          </div>
          <div className="rec-run-topsis-body">
            <div className="rec-run-donut-wrap">
              <svg width="92" height="92" viewBox="0 0 92 92" role="img" aria-label="Biểu đồ tỷ trọng TOPSIS M1-M4">
                <circle cx="46" cy="46" r={r} fill="none" stroke="#F1F5F9" strokeWidth="11" />
                {sortedWeights.map(seg => {
                  const len = (seg.pct / totalPct) * circ;
                  const dashOffset = -accumOffset;
                  accumOffset += len;
                  return (
                    <circle
                      key={seg.code}
                      cx="46"
                      cy="46"
                      r={r}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="11"
                      strokeDasharray={`${len} ${circ - len}`}
                      strokeDashoffset={dashOffset}
                      transform="rotate(-90 46 46)"
                    />
                  );
                })}
              </svg>
              <div className="rec-run-donut-center">
                <strong>{totalPct}%</strong>
                <span>{metadata?.weightingMode === 'DYNAMIC_BLENDED' ? 'Hỗn hợp' : 'Mục tiêu'}</span>
              </div>
            </div>
            <div className="rec-run-weight-list">
              {sortedWeights.map(row => {
                const isTop = row.code === topCode;
                return (
                  <div key={row.code} className={`rec-run-weight-row${isTop ? ' is-top' : ''}`}>
                    <span className="rec-run-weight-label">
                      <i style={{ background: row.color }} />
                      {row.name}{isTop ? ' (#1)' : ''}
                    </span>
                    <strong>{row.pct}%</strong>
                  </div>
                );
              })}
            </div>
          </div>
          <p className="rec-modal-card-note" style={{ marginTop: 8, paddingTop: 6 }}>
            {displayedOrder?.description ?? 'Điểm TOPSIS giảm dần. Khi bằng điểm, ưu tiên M3, rồi M2; cuối cùng dùng mã kênh để giữ thứ tự ổn định.'}
          </p>
        </section>

        <section className="rec-run-right-col">
          <div className="rec-run-audit-card">
            <div className="rec-run-audit-head">
              <div className="rec-run-audit-title">
                <span>Thông tin phiên đánh giá AI</span>
              </div>
              <span className={`rec-ev-pill${metadata?.m4HistoryReadStatus === 'AVAILABLE' ? ' is-ok' : ''}`}>
                {m4StatusText}
              </span>
            </div>
            <div className="rec-run-timeline">
              <div>
                <span>Mốc bắt đầu tính lịch sử</span>
                <strong>{metadata?.historyCutoff ? formatRecommendationDate(metadata.historyCutoff) : 'Chưa lưu'}</strong>
              </div>
              <div className="rec-run-timeline-mid">
                <i />
                <span>{metadata?.m4HistoryWindowMonths != null ? `${metadata.m4HistoryWindowMonths} tháng` : 'Cửa sổ lịch sử'}</span>
                <i className="is-violet" />
              </div>
              <div className="is-right">
                <span className="is-violet">Thời điểm đánh giá</span>
                <strong className="is-violet">{metadata?.scoringAsOf ? formatRecommendationDate(metadata.scoringAsOf) : 'Chưa lưu'}</strong>
              </div>
            </div>
          </div>

          <div className="rec-run-policy-grid">
            <div className="rec-run-policy-box">
              <span>Tiêu chuẩn lịch sử hợp tác (M1)</span>
              <strong>
                {metadata?.m1PolicyVersion ? 'Chuẩn đủ dữ liệu' : 'Chưa áp dụng'}
                {metadata?.m1Weights?.length === 3 ? ` · Tỷ lệ ${metadata.m1Weights.map(w => Math.round(w * 100)).join('/')}` : ''}
              </strong>
            </div>
            <div className="rec-run-policy-box">
              <span>Cách ghi nhận bằng chứng</span>
              <strong>{metadata?.evidencePolicyVersion ? 'Dữ liệu hợp tác hoàn tất' : 'Chưa lưu'}</strong>
            </div>
            <div className="rec-run-policy-box">
              <span>Phạm vi chọn lịch sử</span>
              <strong>{metadata?.historySelectionPolicyVersion ? 'Lịch sử trước thời điểm đánh giá' : 'Chưa lưu'}</strong>
            </div>
            <div className="rec-run-policy-box is-violet">
              <span>Tiêu chuẩn gu thương hiệu (M4)</span>
              <strong>{metadata?.m4PolicyVersion ? 'Học từ lịch sử đánh giá của bạn' : 'Chưa lưu'}</strong>
            </div>
          </div>
          {metadata?.m4HistoryReadStatus === 'READ_FAILED' && (
            <Alert type="warning" title="Không đọc được lịch sử đánh giá M4. Lượt này tạm dùng mức khớp theo tiêu chí chiến dịch hiện tại." />
          )}
        </section>
      </div>
    );
  };
  const renderRunMetadata = () => (
    <details className="rec-details rec-run-metadata">
      <summary>Thông tin lượt đánh giá</summary>
      {renderRunMetadataContent()}
    </details>
  );
  const renderDetailActions = (item: CreatorRecommendationItemDto) => {
    const isSaved = membership.status === 'success' ? activeCreatorIds.includes(item.creatorId) : item.inShortlist === true || ['SAVED', 'READY_TO_CONTACT', 'CONTACTED'].includes(item.shortlistStatus ?? '');
    const feedback = feedbackMarks[item.creatorId];
    const canInviteDirect = membership.status === 'success'
      && activeCreatorIds.includes(item.creatorId)
      && permissions.includes('MANAGE_OWN_RELATIONSHIP')
      && permissions.includes('MANAGE_OWN_SHORTLIST');
    return <footer className="rec-card-footer">
      <div className="rec-card-actions">
        <Button onClick={() => navigate(campaignPath('/creators/' + item.creatorId, campaign.id))}>Xem hồ sơ</Button>
        <Button disabled={isSaved || !canSave || !!busy} loading={busy === item.creatorId} onClick={() => void save(item)}>
          {isSaved ? 'Đã trong danh sách chọn' : 'Lưu vào danh sách'}
        </Button>
      </div>
      <div className="rec-feedback">
        <span>Đánh giá kết quả</span>
        <Space size={6}>
          <Button size="small" type={feedback === 'ACCEPT' ? 'default' : 'text'} icon={<LikeOutlined />}
            style={feedback === 'ACCEPT' ? { color: '#059669', borderColor: '#A7F3D0', background: '#ECFDF5', fontWeight: 600 } : undefined}
            disabled={!permissions.includes('RUN_RECOMMENDATION') || !!busy || feedback === 'ACCEPT'}
            onClick={() => void accept(item)}>{feedback === 'ACCEPT' ? 'Đã chọn Phù hợp' : 'Phù hợp'}</Button>
          <Button size="small" type={feedback === 'REJECT' ? 'default' : 'text'} icon={<DislikeOutlined />}
            style={feedback === 'REJECT' ? { color: '#DC2626', borderColor: '#FECACA', background: '#FEF2F2', fontWeight: 600 } : undefined}
            disabled={!permissions.includes('RUN_RECOMMENDATION') || !!busy || feedback === 'REJECT'}
            onClick={() => setReject(item)}>{feedback === 'REJECT' ? 'Đã chọn Không phù hợp' : 'Không phù hợp'}</Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            disabled={!canInviteDirect}
            onClick={() => {
              setDetail(null);
              navigate('/outreach', {
                state: contactContext(campaign.id, [item.creatorId], {
                  runId: viewedRun?.id ?? result?.recommendationRunId,
                  items: assessmentItems(main, reference),
                }),
              });
            }}
          >
            Mời hợp tác ngay
          </Button>
        </Space>
      </div>
    </footer>;
  };
  const renderCandidate = (item: CreatorRecommendationItemDto, detailed = false, position?: number) => {
    const categories = [...new Set([item.niche, item.category].flatMap(value => value?.split(/[,;]/).map(text => {
      const cleaned = text.trim();
      if (!cleaned || cleaned.toUpperCase() === 'UNKNOWN') return '';
      return formatCreatorNicheLabel(cleaned, false);
    }).filter(Boolean) ?? []))];
    const isSaved = membership.status === 'success' ? activeCreatorIds.includes(item.creatorId) : item.inShortlist === true || ['SAVED', 'READY_TO_CONTACT', 'CONTACTED'].includes(item.shortlistStatus ?? '');
    const provisional = item.isProvisional === true || reference.some(candidate => candidate.creatorId === item.creatorId);
    const scoreReady = item.isScoreReady === true || (item.isScoreReady == null && !provisional);
    const breakdown = item.scoreBreakdown;
    const m1StatusLabel = breakdown?.m1Availability === 'AVAILABLE' ? 'Đủ điều kiện M1'
      : breakdown?.m1Availability == null ? 'Chưa có kết quả M1'
      : (breakdown.eligibleEvaluatedCollaborations ?? 0) < 3 || (breakdown.distinctBrandCount ?? 0) < 2
        ? 'Chưa đủ lịch sử' : 'Thiếu bằng chứng đánh giá';
    const memoryHelp = recommendationHelp(item, metadata);
    const warnings = [...new Set(item.reasoning?.evidenceWarnings?.filter(Boolean) ?? [])];
    const scoreRows = [
      ['M1 · Lịch sử hợp tác', breakdown?.m1Availability === 'AVAILABLE' ? formatScore(breakdown.m1Score) : breakdown?.m1Availability === 'UNAVAILABLE' ? 'Chưa đủ bằng chứng lịch sử' : 'Chưa có trạng thái bằng chứng'],
      ['M2 · Hiệu quả công khai', formatScore(breakdown?.m2Score)],
      ['M3 · Phù hợp nội dung', formatScore(breakdown?.m3Score)],
      ['M4 · Phù hợp với thương hiệu', formatScore(breakdown?.m4EffectiveScore ?? breakdown?.m4Score)],
    ];
    if (detailed) {
      const hasFinalScore = scoreReady && typeof item.finalScore === 'number' && Number.isFinite(item.finalScore);
      const memoryRows = [
        {
          code: 'M1',
          label: 'M1 · Lịch sử hợp tác',
          desc: 'Đánh giá hoàn tất, đúng hạn & đạt KPI từ các chiến dịch trước.',
          score: breakdown?.m1Availability === 'AVAILABLE' ? breakdown.m1Score : null,
          fallback: m1StatusLabel,
        },
        {
          code: 'M2',
          label: 'M2 · Hiệu quả công khai',
          desc: 'Tỷ lệ tương tác, lượt xem & độ ổn định bài đăng gần đây.',
          score: breakdown?.m2Score ?? null,
          fallback: 'Chưa có điểm',
        },
        {
          code: 'M3',
          label: 'M3 · Phù hợp nội dung',
          desc: 'Mức độ tương đồng ngữ nghĩa giữa nội dung kênh và mô tả chiến dịch.',
          score: breakdown?.m3Score ?? null,
          fallback: 'Chưa có điểm',
        },
        {
          code: 'M4',
          label: 'M4 · Phù hợp với thương hiệu',
          desc: 'Độ khớp ngành hàng mục tiêu & lịch sử gu chọn của Brand.',
          score: breakdown?.m4EffectiveScore ?? breakdown?.m4Score ?? null,
          fallback: 'Chưa có điểm',
        },
      ];
      const recentThreePosts = [...detailPosts].slice(0, 3);
      const maxPostViews = Math.max(1, ...recentThreePosts.map(p => Number(p.views) || 0));
      const firstPostViews = Number(recentThreePosts[0]?.views) || 0;
      const lastPostViews = Number(recentThreePosts[recentThreePosts.length - 1]?.views) || 0;
      const growthPct = recentThreePosts.length >= 2 && firstPostViews > 0
        ? ((lastPostViews - firstPostViews) / firstPostViews) * 100
        : null;
      const avgRecentViews = recentThreePosts.length > 0
        ? recentThreePosts.reduce((s, p) => s + (Number(p.views) || 0), 0) / recentThreePosts.length
        : 0;
      const avgRecentLikes = recentThreePosts.length > 0
        ? recentThreePosts.reduce((s, p) => s + (Number(p.likes) || 0), 0) / recentThreePosts.length
        : 0;
      const viewToFollowerPct = typeof item.avgViews === 'number' && typeof item.followers === 'number' && item.followers > 0
        ? `${((item.avgViews / item.followers) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`
        : '—';
      const nicheTag = [categories[0]?.toUpperCase(), item.creatorType].filter(Boolean).join(' · ');

      return (
        <article className="rec-creator-card rec-card-detail rec-modal-shell rec-modal-b-shell" key={item.creatorId}>
          <header className="rec-modal-purple-banner">
            <div className="rec-modal-banner-top">
              <div className="rec-modal-banner-title">
                <span className="rec-modal-banner-icon" aria-hidden="true"><StarFilled /></span>
                <strong>Chi tiết kết quả gợi ý</strong>
                <span className="rec-modal-banner-tag">AI 4 chiều</span>
              </div>
              <div className="rec-modal-banner-actions">
                <Dropdown trigger={['click']} menu={{
                  items: [
                    { key: 'view', label: 'Xem hồ sơ', icon: <EyeOutlined /> },
                    { key: 'save', label: isSaved ? 'Đã trong danh sách chọn' : 'Lưu vào danh sách', icon: <SaveOutlined />, disabled: isSaved || !canSave || !!busy },
                    { key: 'accept', label: 'Đánh giá phù hợp', icon: <LikeOutlined />, disabled: !permissions.includes('RUN_RECOMMENDATION') || !!busy },
                    { key: 'reject', label: 'Đánh giá không phù hợp', icon: <DislikeOutlined />, disabled: !permissions.includes('RUN_RECOMMENDATION') || !!busy },
                  ],
                  onClick: ({ key }) => {
                    if (key === 'view') navigate(campaignPath('/creators/' + item.creatorId, campaign.id));
                    else if (key === 'save') void save(item);
                    else if (key === 'accept') void accept(item);
                    else if (key === 'reject') setReject(item);
                  },
                }}><Button className="rec-modal-banner-more" icon={<MoreOutlined />} aria-label={'Thao tác với ' + item.displayName} /></Dropdown>
                <button
                  type="button"
                  className="rec-modal-banner-close"
                  aria-label="Đóng chi tiết kết quả gợi ý"
                  onClick={() => setDetail(null)}
                >
                  <CloseOutlined />
                </button>
              </div>
            </div>
            <div className="rec-modal-banner-hero">
              <div className="rec-modal-hero-left">
                <div className="rec-modal-avatar-ring">
                  <CreatorAvatar size={46} src={item.avatarUrl || undefined} name={item.displayName || item.userName} />
                </div>
                <div className="rec-modal-hero-meta">
                  <div className="rec-modal-hero-title-row">
                    <h3><button type="button" onClick={() => navigate(campaignPath('/creators/' + item.creatorId, campaign.id))}>{item.displayName || 'Kênh chưa có tên'}</button></h3>
                    {item.platform && <span className="rec-banner-pill is-platform">{item.platform}</span>}
                    {typeof item.claimed === 'boolean' && (
                      <span className={`rec-banner-pill${item.claimed ? ' is-verified' : ''}`}>
                        {item.claimed ? 'Đã xác minh' : 'Công khai'}
                      </span>
                    )}
                  </div>
                  <div className="rec-modal-hero-sub">
                    <span>{item.userName ? '@' + item.userName.replace(/^@+/, '') : 'Chưa có tên tài khoản'}</span>
                    {item.creatorType && <span className="rec-banner-dot">·</span>}
                    {item.creatorType && <span className="rec-banner-meta">{item.creatorType}</span>}
                    {categories.length > 0 && <span className="rec-banner-dot">·</span>}
                    {categories.length > 0 && (
                      <span className="rec-banner-meta">{categories.slice(0, 2).join(', ')}</span>
                    )}
                  </div>
                </div>
              </div>
              <div className="rec-modal-hero-right">
                <div className={`rec-modal-score-card${!hasFinalScore ? ' is-unavailable' : ''}`}>
                  <span className="rec-modal-score-caption">{provisional ? 'ĐIỂM THAM KHẢO' : 'ĐIỂM PHÙ HỢP'}</span>
                  <div className="rec-modal-score-value-row">
                    <strong>{hasFinalScore ? formatScore(item.finalScore) : 'Chưa công bố'}</strong>
                    <span className="rec-modal-score-sub">· Độ tin cậy: {confidenceLabel(breakdown?.confidenceTier ?? item.reasoning?.confidenceTier)}</span>
                  </div>
                </div>
              </div>
            </div>
          </header>

          <div className="rec-modal-b-body">
            <div className="rec-modal-two-col">
              <section className="rec-modal-card">
                <div className="rec-modal-card-header-inline">
                  <h4 className="rec-modal-card-title">{provisional ? 'Vì sao được gợi ý' : 'Vì sao kênh này được gợi ý?'}</h4>
                  {nicheTag && <span className="rec-modal-niche-pill">{nicheTag}</span>}
                </div>
                <p className="rec-modal-summary-pill">{item.reasoning?.summary || 'Chưa có phần giải thích cho kết quả này.'}</p>
                {(() => {
                  const filteredReasons = (item.reasoning?.reasons ?? []).filter(reason => {
                    const lower = reason.toLowerCase();
                    return !lower.startsWith('lưu ý:') && !lower.includes('cold-start') && !lower.includes('chưa có kết quả chiến dịch quá khứ');
                  });
                  return filteredReasons.length > 0 ? (
                    <ul className="rec-modal-reason-pills">
                      {filteredReasons.slice(0, 4).map((reason, index) => (
                        <li key={index}>
                          <CheckCircleOutlined className={index === 0 ? 'is-emerald' : 'is-violet'} />
                          <span>{reason}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null;
                })()}
                {(() => {
                  const considerations = [...warnings];
                  if (item.priceStatus === 'ESTIMATED_OVER_BUDGET' || item.priceStatus === 'CONFIRMED_OVER_BUDGET') {
                    considerations.push('Chi phí dự kiến cao hơn mức trần ngân sách chiến dịch.');
                  } else if (item.priceStatus === 'PRICE_UNKNOWN') {
                    considerations.push('Chưa có bảng giá công bố; cần trao đổi chi phí trước khi chốt.');
                  }
                  const alreadyMentionsColdStart = considerations.some(w =>
                    w.toLowerCase().includes('cold-start') || w.toLowerCase().includes('chưa có kết quả chiến dịch quá khứ')
                  );
                  if (breakdown?.m1Availability === 'UNAVAILABLE' && !alreadyMentionsColdStart) {
                    considerations.push('Nhà sáng tạo mới, chưa có lịch sử hợp tác trước đó trên hệ thống.');
                  }
                  const uniqueConsiderations = [...new Set(considerations)];
                  if (uniqueConsiderations.length === 0) return null;
                  return (
                    <div className="rec-modal-warning-box">
                      <strong>Điểm cần cân nhắc</strong>
                      <ul>{uniqueConsiderations.map(warning => <li key={warning}>{warning}</li>)}</ul>
                    </div>
                  );
                })()}
              </section>

              <section className="rec-modal-card">
                <div className="rec-modal-card-header-inline">
                  <h4 className="rec-modal-card-title">Biểu đồ năng lực 4 chiều (M1–M4)</h4>
                  <span className="rec-modal-tier-tag">{tierLabel(item)}</span>
                </div>
                {(() => {
                  const shortAxisLabel: Record<string, string> = {
                    M1: 'M1 · Hợp tác',
                    M2: 'M2 · Hiệu suất',
                    M3: 'M3 · Nội dung',
                    M4: 'M4 · Gu thương hiệu',
                  };
                  const radarData = memoryRows.map(row => ({
                    axis: shortAxisLabel[row.code] ?? row.code,
                    score: typeof row.score === 'number' && Number.isFinite(row.score)
                      ? Number(row.score.toFixed(2))
                      : 0,
                    available: typeof row.score === 'number' && Number.isFinite(row.score),
                  }));
                  return (
                    <div className="rec-modal-radar-wrap">
                      <div className="rec-modal-radar-chart">
                        <ResponsiveContainer width="100%" height="100%">
                          <RadarChart data={radarData} outerRadius="76%">
                            <PolarGrid stroke="#E2E8F0" />
                            <PolarAngleAxis dataKey="axis" tick={{ fill: '#334155', fontSize: 11.5, fontWeight: 600 }} />
                            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                            <ChartTooltip
                              formatter={(val) => [`${Number(val).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} / 100`, 'Điểm']}
                              contentStyle={{
                                padding: '5px 8px',
                                borderRadius: 8,
                                border: '1px solid #E2E8F0',
                                background: 'rgba(255, 255, 255, 0.96)',
                                fontSize: 11.5,
                              }}
                            />
                            <Radar
                              name={item.displayName || 'Creator'}
                              dataKey="score"
                              stroke="#6D28D9"
                              fill="#6D28D9"
                              fillOpacity={0.18}
                              strokeWidth={2.2}
                              isAnimationActive={false}
                              dot={{ r: 3.5, fill: '#6D28D9', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                            />
                          </RadarChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="rec-modal-m-grid">
                        {memoryRows.map(row => {
                          const hasScore = typeof row.score === 'number' && Number.isFinite(row.score);
                          const barPct = hasScore ? Math.max(4, Math.min(100, row.score!)) : 0;
                          return (
                            <div key={row.code} className="rec-modal-m-pill">
                              <div className="rec-modal-m-pill-top">
                                <span className="rec-label-with-info">{shortAxisLabel[row.code] ?? row.label}<EvidenceInfo label={row.label} lines={memoryHelp[row.code]} /></span>
                                <strong className={hasScore ? 'is-scored' : ''}>
                                  {hasScore ? `${row.score!.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/100` : row.fallback === 'Chưa đủ lịch sử' ? 'Chưa đủ' : row.fallback}
                                </strong>
                              </div>
                              <div className="rec-modal-m-bar" aria-hidden="true">
                                <span style={{ width: `${barPct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </section>
            </div>

            <div className="rec-modal-pill-bar">
              <div className="rec-modal-pill-tabs" role="tablist" aria-label="Thông tin bổ sung kênh">
                <button
                  type="button"
                  role="tab"
                  aria-selected={detailBottomTab === 'overview'}
                  className={detailBottomTab === 'overview' ? 'is-active' : ''}
                  onClick={() => setDetailBottomTab('overview')}
                >
                  Chỉ số & Bài nổi bật
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={detailBottomTab === 'evidence'}
                  className={detailBottomTab === 'evidence' ? 'is-active' : ''}
                  onClick={() => setDetailBottomTab('evidence')}
                >
                  Bằng chứng M1 & M4
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={detailBottomTab === 'run'}
                  className={detailBottomTab === 'run' ? 'is-active' : ''}
                  onClick={() => setDetailBottomTab('run')}
                >
                  Thông tin lượt đánh giá
                </button>
              </div>
              <span className="rec-modal-price-inline">
                Báo giá: <strong>{formatPrice(item.priceStatus)}</strong>
              </span>
            </div>

            {detailBottomTab === 'overview' && (
              <div className="rec-modal-overview-v2">
                <div className="rec-modal-kpi-5row">
                  <div className="rec-kpi-pill">
                    <span className="rec-kpi-pill-label"><UserOutlined /> Theo dõi</span>
                    <strong>{formatInteger(item.followers)}</strong>
                  </div>
                  <div className="rec-kpi-pill is-emerald">
                    <span className="rec-kpi-pill-label"><RiseOutlined /> Tỷ lệ TT</span>
                    <strong>{formatEngagement(item.engagementRate)}</strong>
                  </div>
                  <div className="rec-kpi-pill">
                    <span className="rec-kpi-pill-label"><EyeOutlined /> Xem TB</span>
                    <strong>{formatInteger(item.avgViews)}</strong>
                  </div>
                  <div className="rec-kpi-pill">
                    <span className="rec-kpi-pill-label"><HeartOutlined /> Thích TB</span>
                    <strong>{formatInteger(item.avgLikes)}</strong>
                  </div>
                  <div className="rec-kpi-pill is-violet">
                    <span className="rec-kpi-pill-label"><ThunderboltOutlined /> Xem / TD</span>
                    <strong>{viewToFollowerPct}</strong>
                  </div>
                </div>

                {loadingDetailPosts ? (
                  <div className="rec-modal-card" style={{ padding: 12 }}>
                    <Skeleton active paragraph={{ rows: 2 }} title={false} />
                  </div>
                ) : recentThreePosts.length > 0 ? (
                  <div className="rec-modal-trend-split">
                    <section className="rec-modal-trend-card" aria-label="Đà tăng trưởng bài đăng">
                      <div className="rec-modal-trend-head">
                        <span>ĐÀ TĂNG TRƯỞNG</span>
                        {growthPct != null && (
                          <span className={`rec-modal-growth-pill${growthPct < 0 ? ' is-down' : ''}`}>
                            {growthPct >= 0 ? '+' : ''}{growthPct.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%
                          </span>
                        )}
                      </div>
                      {(() => {
                        const bars = recentThreePosts.map((p, idx) => {
                          const v = Number(p.views) || 0;
                          const h = Math.max(18, Math.round((v / maxPostViews) * 44));
                          const x = 22 + idx * 54;
                          const y = 52 - h;
                          return { x, y, h, v, idx };
                        });
                        const linePoints = bars.map(b => `${b.x + 14},${b.y - 4}`).join(' ');
                        const barColors = ['#DDD6FE', '#A78BFA', '#6D28D9'];
                        return (
                          <svg className="rec-modal-trend-svg" viewBox="0 0 180 72" role="img" aria-label="Biểu đồ lượt xem các bài gần đây">
                            {bars.map(b => (
                              <g key={b.idx}>
                                <rect x={b.x} y={b.y} width="28" height={b.h} rx="5" fill={barColors[b.idx % barColors.length]} />
                                <text x={b.x + 14} y="67" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#334155">
                                  {formatCompactCount(b.v)}
                                </text>
                              </g>
                            ))}
                            {bars.length >= 2 && (
                              <polyline
                                fill="none"
                                stroke="#059669"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                points={linePoints}
                              />
                            )}
                            {bars.map(b => (
                              <circle key={`dot-${b.idx}`} cx={b.x + 14} cy={b.y - 4} r="2.6" fill="#059669" stroke="#FFFFFF" strokeWidth="1" />
                            ))}
                          </svg>
                        );
                      })()}
                      <p className="rec-modal-trend-foot">
                        TB {formatCompactCount(avgRecentViews)} xem · {formatCompactCount(avgRecentLikes)} thích
                      </p>
                    </section>

                    <section className="rec-modal-posts-ordered" aria-label="Danh sách bài đăng gần đây">
                      {recentThreePosts.map((post, idx) => {
                        const v = Number(post.views) || 0;
                        const isBest = v > 0 && v === maxPostViews;
                        const postUrl = safePostLink(post.postUrl);
                        return (
                          <article key={`${post.platformPostId ?? post.id ?? 'post'}-${idx}`} className={`rec-modal-ordered-row${isBest ? ' is-best' : ''}`}>
                            <span className={`rec-ordered-idx${isBest ? ' is-best' : ''}`}>{String(idx + 1).padStart(2, '0')}</span>
                            <p title={post.caption || undefined}>{post.caption?.trim() || 'Video / bài đăng gần đây trên kênh'}</p>
                            {isBest && <span className="rec-ordered-best-tag">Cao nhất</span>}
                            <span className={`rec-ordered-views${isBest ? ' is-best' : ''}`}>
                              {typeof post.views === 'number' ? `${formatCompactCount(post.views)} xem` : 'Chưa có lượt xem'}
                            </span>
                            <span className="rec-ordered-meta">{formatCompactCount(post.likes)} thích · {formatCompactCount(post.comments)} bình luận</span>
                            {postUrl && (
                              <a className="rec-ordered-link" href={postUrl} target="_blank" rel="noopener noreferrer">
                                Xem bài ↗
                              </a>
                            )}
                          </article>
                        );
                      })}
                    </section>
                  </div>
                ) : (
                  <div className="rec-modal-card">
                    <p className="rec-modal-card-note" style={{ marginTop: 0, paddingTop: 0, borderTop: 0 }}>
                      Kênh này chưa có bài đăng công khai được đồng bộ. Bấm <b>Xem hồ sơ</b> bên dưới để kiểm tra thêm.
                    </p>
                  </div>
                )}
              </div>
            )}

            {detailBottomTab === 'evidence' && (
              <div className="rec-modal-evidence-v2">
                <section className="rec-modal-card rec-ev-card">
                  <div className="rec-ev-head">
                    <span className="rec-ev-title rec-label-with-info">LỊCH SỬ HỢP TÁC (M1)<EvidenceInfo label="M1 · Lịch sử hợp tác" lines={memoryHelp.M1} /></span>
                    <span className="rec-modal-tier-tag">
                      {m1StatusLabel}
                    </span>
                  </div>
                  <div className="rec-ev-m1-kpis">
                    <div>
                      <strong>{formatInteger(breakdown?.eligibleEvaluatedCollaborations)}</strong>
                      <span>Đủ điều kiện</span>
                    </div>
                    <div>
                      <strong>{formatInteger(breakdown?.distinctBrandCount)}</strong>
                      <span>Thương hiệu</span>
                    </div>
                    <div className="is-warm">
                      <strong>{breakdown?.maxBrandShare != null ? `${formatNumber(breakdown.maxBrandShare)}%` : '—'}</strong>
                      <span>Tối đa 1 thương hiệu</span>
                    </div>
                  </div>
                  <div className="rec-ev-rtk-list">
                    <div>
                      <span>Điểm đánh giá hợp tác</span>
                      <span className={`rec-ev-pill${breakdown?.rAvailability === 'AVAILABLE' ? ' is-ok' : ''}`}>
                        {breakdown?.rAvailability === 'AVAILABLE' ? formatScore(breakdown.rScore) : 'Chưa có đánh giá'}
                      </span>
                    </div>
                    <div>
                      <span>Điểm đúng hạn</span>
                      <span className={`rec-ev-pill${breakdown?.tAvailability === 'AVAILABLE' ? ' is-ok' : ''}`}>
                        {breakdown?.tAvailability === 'AVAILABLE' ? formatScore(breakdown.tScore) : 'Chưa có dữ liệu'}
                      </span>
                    </div>
                    <div>
                      <span>Điểm thực hiện KPI</span>
                      <span className={`rec-ev-pill${breakdown?.kAvailability === 'AVAILABLE' ? ' is-ok' : ''}`}>
                        {breakdown?.kAvailability === 'AVAILABLE' ? formatScore(breakdown.kScore) : breakdown?.kAvailability === 'NOT_APPLICABLE' ? 'Không áp dụng' : 'Chưa có dữ liệu'}
                      </span>
                    </div>
                  </div>
                </section>

                <section className="rec-modal-card rec-ev-card is-m4">
                  <div className="rec-ev-head">
                    <div>
                      <span className="rec-ev-title is-violet rec-label-with-info">NGUỒN ĐÁNH GIÁ THƯƠNG HIỆU (M4)<EvidenceInfo label="M4 · Phù hợp thương hiệu" lines={memoryHelp.M4} /></span>
                    </div>
                    <span className="rec-ev-m4-score-pill">
                      {formatScore(breakdown?.m4EffectiveScore ?? breakdown?.m4Score)}
                    </span>
                  </div>
                  <div className="rec-ev-bars">
                    {[
                      { label: 'Điểm học từ lịch sử', val: breakdown?.m4LearnedScore, tone: 'violet' },
                      { label: 'Điểm khớp tiêu chí hiện tại', val: breakdown?.m4ExplicitScore, tone: 'emerald' },
                      { label: 'Điểm M4 sử dụng', val: breakdown?.m4EffectiveScore ?? breakdown?.m4Score, tone: 'violet-bold' },
                    ].map(row => {
                      const pct = typeof row.val === 'number' && Number.isFinite(row.val)
                        ? Math.max(0, Math.min(100, row.val))
                        : 0;
                      return (
                        <div key={row.label} className="rec-ev-bar-row">
                          <div className="rec-ev-bar-top">
                            <span className={row.tone === 'violet-bold' ? 'is-bold' : ''}>{row.label}</span>
                            <strong className={row.tone === 'emerald' ? 'is-emerald' : 'is-violet'}>
                              {formatScore(row.val)}
                            </strong>
                          </div>
                          <div className="rec-ev-bar-track" aria-hidden="true">
                            <span className={`is-${row.tone}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="rec-ev-m4-foot">
                    {metadata?.m4HistoryWindowMonths != null && (
                      <div>
                        <span>Cửa sổ lịch sử</span>
                        <strong>{metadata.m4HistoryWindowMonths} tháng</strong>
                      </div>
                    )}
                    {metadata?.m4ReviewEvidenceCount != null && (
                      <div>
                        <span>Số đánh giá</span>
                        <strong className="is-violet">{formatInteger(metadata.m4ReviewEvidenceCount)} lượt</strong>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}

            {detailBottomTab === 'run' && renderRunMetadataContent()}
          </div>
        </article>
      );
    }
    const isTopRank = !detailed && !provisional && position != null && position >= 1 && position <= 3;
    const rankClass = isTopRank ? ` is-top-${position}` : '';
    const scorePct = scoreReady && typeof item.finalScore === 'number' && Number.isFinite(item.finalScore)
      ? Math.max(4, Math.min(100, item.finalScore))
      : 0;
    const currentPool = [...(viewedRun ? (candidates ?? []) : [...(result?.recommendations ?? []), ...(result?.provisionalRecommendations ?? [])])];
    const tailoredReasons = !detailed ? buildTailoredBrandReasons(item, currentPool, position) : [];
    const topReasons = tailoredReasons.length > 0
      ? tailoredReasons.slice(0, 1)
      : (item.reasoning?.reasons ?? []).filter(Boolean).slice(0, 1);

    return (
      <article className={`${detailed ? 'rec-creator-card rec-card-detail' : 'rec-creator-card rec-card-compact'}${rankClass}`} key={item.creatorId}>
        {!detailed && (
          <div className="rec-compact-topline">
            <div className="rec-compact-topline-left">
              <Checkbox aria-label={'Chọn liên hệ ' + (item.displayName || item.userName || 'kênh')} checked={contactSelection.includes(item.creatorId)}
                disabled={running || !canSave || (!contactSelection.includes(item.creatorId) && (contactSelection.length >= 100 || membership.status !== 'success' || !activeCreatorIds.includes(item.creatorId)))}
                onChange={event => setContactSelection(previous => event.target.checked ? [...new Set([...previous, item.creatorId])] : previous.filter(id => id !== item.creatorId))} />
              {position != null && (
                <span
                  className={`rec-card-position${isTopRank ? ` is-rank-${position}` : ''}`}
                  aria-label={`Vị trí ${position} trong nhóm`}
                >
                  {isTopRank ? `Hạng #${position}` : `#${String(position).padStart(2, '0')}`}
                </span>
              )}
              {item.platform && <span className="rec-compact-platform">{item.platform}</span>}
              <span className="rec-compact-confidence" title={`Độ tin cậy: ${confidenceLabel(breakdown?.confidenceTier ?? item.reasoning?.confidenceTier)}`}>
                Tin cậy: {confidenceLabel(breakdown?.confidenceTier ?? item.reasoning?.confidenceTier)}
              </span>
            </div>
            {breakdown?.m4LearnedScore != null && <span className="rec-compact-learned" title="Đã học gu thương hiệu (M4)">Hợp gu</span>}
          </div>
        )}
        <header className="rec-identity">
          <CreatorAvatar size={detailed ? 44 : 38} src={item.avatarUrl || undefined} name={item.displayName || item.userName} />
          <div className="rec-author">
            <h3><button type="button" title={item.displayName || undefined} onClick={() => detailed ? navigate(campaignPath('/creators/' + item.creatorId, campaign.id)) : setDetail(item)}>{item.displayName || 'Kênh chưa có tên'}</button></h3>
            <p>
              {item.userName ? '@' + item.userName.replace(/^@+/, '') : 'Chưa có tên tài khoản'}
              {!detailed && categories.length > 0 ? ` · ${categories[0]}` : ''}
            </p>
          </div>
          {detailed && <Dropdown trigger={['click']} menu={{
            items: [
              { key: 'view', label: 'Xem hồ sơ', icon: <EyeOutlined /> },
              { key: 'save', label: isSaved ? 'Đã trong danh sách chọn' : 'Lưu vào danh sách', icon: <SaveOutlined />, disabled: isSaved || !canSave || !!busy },
              { key: 'accept', label: 'Đánh giá phù hợp', icon: <LikeOutlined />, disabled: !permissions.includes('RUN_RECOMMENDATION') || !!busy },
              { key: 'reject', label: 'Đánh giá không phù hợp', icon: <DislikeOutlined />, disabled: !permissions.includes('RUN_RECOMMENDATION') || !!busy },
            ],
            onClick: ({ key }) => {
              if (key === 'view') navigate(campaignPath('/creators/' + item.creatorId, campaign.id));
              else if (key === 'save') void save(item);
              else if (key === 'accept') void accept(item);
              else if (key === 'reject') setReject(item);
            },
          }}><Button type="text" icon={<MoreOutlined />} aria-label={'Thao tác với ' + item.displayName} /></Dropdown>}
        </header>
        {detailed && (
          <div className="rec-statuses">
            {item.platform && <Tag>{item.platform}</Tag>}
            {item.creatorType && <Tag>{item.creatorType}</Tag>}
          </div>
        )}
        {detailed ? (
          <>
            <section className="rec-conclusion">
              <div className={`rec-score${!scoreReady || typeof item.finalScore !== 'number' || !Number.isFinite(item.finalScore) ? ' rec-score-unavailable' : ''}`}>
                <span>{provisional ? 'Điểm tham khảo' : 'Điểm phù hợp'}</span>
                <strong>{scoreReady ? formatScore(item.finalScore) : 'Chưa công bố điểm chính thức'}</strong>
              </div>
              <div className="rec-price"><span>Độ tin cậy dữ liệu</span><strong>{confidenceLabel(breakdown?.confidenceTier ?? item.reasoning?.confidenceTier)}</strong></div>
              <p className="rec-conclusion-tier">{tierLabel(item)}</p>
            </section>
            <div className="rec-reason-summary"><h4>{provisional ? 'Nhận xét về kênh' : 'Vì sao được gợi ý?'}</h4><p>{item.reasoning?.summary || 'Chưa có phần giải thích cho kết quả này.'}</p>
              {!!item.reasoning?.reasons?.length && <details className="rec-details"><summary>Các lý do đã ghi nhận</summary><ul>{item.reasoning.reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul></details>}
            </div>
            {warnings.length > 0 && <aside className="rec-evidence"><h4>Giới hạn dữ liệu</h4><ul>{warnings.map(warning => <li key={warning}>{warning}</li>)}</ul></aside>}
            <dl className="rec-metrics">
              <div><dt>Người theo dõi</dt><dd>{formatNumber(item.followers)}</dd></div>
              <div><dt>Tỷ lệ tương tác</dt><dd>{formatEngagement(item.engagementRate)}</dd></div>
              <div><dt>Lượt xem trung bình</dt><dd>{formatNumber(item.avgViews)}</dd></div>
              <div><dt>Lượt thích trung bình</dt><dd>{formatNumber(item.avgLikes)}</dd></div>
            </dl>
            <RecommendationFee item={item} />
          </>
        ) : (
          <>
            <div className="rec-compact-stats-box">
              <div className={`rec-compact-score-row${!scoreReady || typeof item.finalScore !== 'number' || !Number.isFinite(item.finalScore) ? ' is-unavailable' : ''}`}>
                <span>{provisional ? 'Điểm tham khảo' : 'Điểm phù hợp'}</span>
                <strong>{scoreReady && typeof item.finalScore === 'number' && Number.isFinite(item.finalScore) ? formatScore(item.finalScore) : 'Chưa công bố'}</strong>
              </div>
              {scorePct > 0 && (
                <div className="rec-score-progress-track" aria-hidden="true">
                  <div
                    className={`rec-score-progress-fill${isTopRank ? ' is-emerald' : ''}`}
                    style={{ width: `${scorePct}%` }}
                  />
                </div>
              )}
              {breakdown && (
                <div className="rec-card-memories" aria-label="Điểm 4 chiều M1 đến M4">
                  {[
                    { code: 'M1', short: 'Hợp tác', title: 'Lịch sử hợp tác', val: breakdown.m1Availability === 'AVAILABLE' ? breakdown.m1Score : null },
                    { code: 'M2', short: 'Hiệu suất', title: 'Hiệu suất công khai', val: breakdown.m2Score ?? null },
                    { code: 'M3', short: 'Nội dung', title: 'Phù hợp nội dung', val: breakdown.m3Score ?? null },
                    { code: 'M4', short: 'Hợp gu', title: 'Gu thương hiệu', val: breakdown.m4EffectiveScore ?? breakdown.m4Score ?? null },
                  ].map(mem => {
                    const hasVal = typeof mem.val === 'number' && Number.isFinite(mem.val);
                    const pct = hasVal ? Math.max(0, Math.min(100, mem.val!)) : 0;
                    return (
                      <div key={mem.code} className="rec-mini-mem" title={`${mem.code} · ${mem.title}`}>
                        <div className="rec-mini-mem-head" style={{ flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                          <span>{mem.short}</span>
                          <strong>{hasVal ? mem.val!.toLocaleString('vi-VN', { maximumFractionDigits: 1 }) : '—'}</strong>
                        </div>
                        <div className="rec-mini-mem-track" aria-hidden="true">
                          <div className="rec-mini-mem-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <dl className="rec-metrics">
                <div><dt>Người theo dõi</dt><dd>{formatNumber(item.followers)}</dd></div>
                <div className="is-emerald"><dt>Tương tác</dt><dd>{formatEngagement(item.engagementRate)}</dd></div>
              </dl>
              <RecommendationFee item={item} />
            </div>
            {topReasons.length > 0 ? (
              <ul className="rec-compact-reasons-list">
                {topReasons.map((reason, idx) => (
                  <li key={idx} title={reason}>{reason}</li>
                ))}
              </ul>
            ) : item.reasoning?.summary ? (
              <p className="rec-compact-summary-text" title={item.reasoning.summary}>{item.reasoning.summary}</p>
            ) : null}
          </>
        )}
        {detailed && <details className="rec-details rec-memory-details">
          <summary>Điểm thành phần M1–M4</summary>
          <dl className="rec-breakdown">{scoreRows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <p>{tierLabel(item)}. Điểm phù hợp và mức hỗ trợ dữ liệu không phải xác suất thành công của chiến dịch.</p>
          <h4>Bằng chứng lịch sử M1</h4>
          <dl className="rec-breakdown">
            <div><dt>Hợp tác đủ điều kiện</dt><dd>{formatNumber(breakdown?.eligibleEvaluatedCollaborations)}</dd></div>
            <div><dt>Thương hiệu đóng góp</dt><dd>{formatNumber(breakdown?.distinctBrandCount)}</dd></div>
            {breakdown?.maxBrandShare != null && <div><dt>Tỷ trọng lớn nhất từ một thương hiệu</dt><dd>{formatNumber(breakdown.maxBrandShare)}%</dd></div>}
            <div><dt>Điểm đánh giá hợp tác</dt><dd>{breakdown?.rAvailability === 'AVAILABLE' ? formatScore(breakdown.rScore) : 'Chưa có Final Review'}</dd></div>
            <div><dt>Điểm đúng hạn</dt><dd>{breakdown?.tAvailability === 'AVAILABLE' ? formatScore(breakdown.tScore) : 'Unavailable · cần timestamp Portal và deadline'}</dd></div>
            <div><dt>Điểm thực hiện KPI</dt><dd>{breakdown?.kAvailability === 'AVAILABLE' ? formatScore(breakdown.kScore) : breakdown?.kAvailability === 'NOT_APPLICABLE' ? 'Không áp dụng · không tự phân bổ lại trọng số' : 'Unavailable · thiếu KPI actual hợp lệ'}</dd></div>
            {breakdown?.m1Availability === 'UNAVAILABLE' && <div><dt>Cách dùng M1 trong lượt này</dt><dd>Composite M1 unavailable; TOPSIS dùng prior trung tính 0.50, không phải điểm đã học.</dd></div>}
          </dl>
          <h4>Nguồn đánh giá M4</h4><p>{metadata?.m4HistoryReadStatus === 'READ_FAILED' ? 'Lịch sử đọc lỗi; điểm này dùng fallback theo tiêu chí hiện tại.' : m4SourceLabel(breakdown?.m4Source)}</p>
          <p>Số lượng hợp tác giúp đáp ứng điều kiện bằng chứng, không bảo đảm điểm phù hợp tăng.</p>
          <dl className="rec-breakdown">
            {metadata?.m4HistoryWindowMonths != null && <div><dt>Phạm vi lịch sử M4</dt><dd>{metadata.m4HistoryWindowMonths} tháng trước thời điểm đánh giá; không gồm chiến dịch này.</dd></div>}
            {metadata?.m4ReviewEvidenceCount != null && <div><dt>Đánh giá trong phạm vi lịch sử</dt><dd>{formatNumber(metadata.m4ReviewEvidenceCount)}</dd></div>}
            <div><dt>Điểm từ lịch sử</dt><dd>{formatScore(breakdown?.m4LearnedScore)}</dd></div>
            <div><dt>Điểm từ tiêu chí hiện tại</dt><dd>{formatScore(breakdown?.m4ExplicitScore)}</dd></div>
            <div><dt>Điểm được sử dụng</dt><dd>{formatScore(breakdown?.m4EffectiveScore ?? breakdown?.m4Score)}</dd></div>
            <div><dt>Mức hỗ trợ dữ liệu</dt><dd>{confidenceLabel(breakdown?.confidenceTier ?? item.reasoning?.confidenceTier)}</dd></div>
            <div><dt>Điểm hỗ trợ dữ liệu</dt><dd>{formatScore(breakdown?.confidenceScore ?? item.reasoning?.confidenceScore)}</dd></div>
          </dl>
          {item.reasoning?.explanationAvailable === false && <p>Phần giải thích đầy đủ chưa có sẵn.</p>}
        </details>}
        {detailed && <details className="rec-details rec-extra-info"><summary>Thông tin kênh bổ sung</summary>
          {typeof item.claimed === 'boolean' && <p>{item.claimed ? 'Đã liên kết hồ sơ nhà sáng tạo.' : 'Chưa liên kết hồ sơ nhà sáng tạo.'}</p>}
          {categories.length > 0 && <div className="rec-niches">{categories.map(category => <span key={category}>{category}</span>)}</div>}
        </details>}
        {detailed && renderRunMetadata()}
        {detailed ? null : <footer className="rec-compact-footer">
          <Button
            size="small"
            type="default"
            onClick={() => setDetail(item)}
          >
            Xem lý do
          </Button>
          <Button
            size="small"
            type="primary"
            className="rec-btn-invite-crm"
            onClick={() => navigate(campaignPath('/crm', campaign.id))}
          >
            Mời hợp tác
          </Button>
        </footer>}
      </article>
    );

  };


  return (
    <div className="workflow-page recommendation-page">
      <div className="rec-command-deck">
        <section className="rec-hero-unified" aria-label="Chiến dịch và thiết lập gợi ý">
          <div className="rec-hero-unified-top">
            <div className="rec-campaign-context-main">
              <CampaignImage src={campaign.imageUrl} className="rec-campaign-thumb" />
              <div>
                <span className="rec-hero-eyebrow">CHIẾN DỊCH HIỆN TẠI</span>
                <h2>{campaign.name}</h2>
              </div>
            </div>
            <Button disabled={running} onClick={openShortlist}>Danh sách đã chọn</Button>
          </div>
          <div className="rec-hero-unified-bar">
            <div className="rec-run-toolbar">
              <div className="rec-run-scope" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>
                  Phạm vi:
                </span>
                <Button disabled={running} aria-expanded={quickOpen} onClick={() => setQuickOpen(value => !value)}>
                  {selectedCreatorIds.length ? `${selectedCreatorIds.length} kênh đã chọn` : 'Toàn bộ danh sách'} <DownOutlined />
                </Button>
                {selectedCreatorIds.length > 0 && <Button type="text" disabled={running} onClick={() => {
                  updateSelection([]);
                }}>Dùng tất cả</Button>}
              </div>
              <div className="rec-run-actions" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>
                    Ưu tiên:
                  </span>
                  <Segmented
                    disabled={running}
                    aria-label="Ưu tiên lượt mới"
                    value={mode}
                    onChange={val => setMode(val as DisplayMode)}
                    options={[
                      { label: 'Phù hợp nhất', value: 'BEST_MATCH' },
                      { label: 'Rõ chi phí', value: 'BUDGET_READY_FIRST' },
                      { label: 'Đa dạng kênh', value: 'DIVERSIFIED_MATCH' },
                    ]}
                  />
                </div>
                <Button className="rec-run-button" type="primary" disabled={!canRun || invalidSelection || running} loading={running} onClick={() => void run()}>
                  {running ? phase === 'preparing' ? 'Đang chuẩn bị dữ liệu' : 'Đang chạy đánh giá' : error ? 'Thử lại yêu cầu' : result || viewedRun ? 'Chạy lượt mới' : 'Chạy đánh giá'}
                </Button>
              </div>
            </div>
            {quickOpen && (
              <ShortlistQuickPicker
                inline
                open={quickOpen}
                campaignId={campaign.id}
                selectedIds={selectedCreatorIds}
                onClose={() => setQuickOpen(false)}
                onApply={ids => {
                  setQuickOpen(false);
                  updateSelection(ids);
                }}
              />
            )}

            {invalidSelection && <Alert type="error" title="Danh sách kênh trên liên kết không hợp lệ. Vui lòng chọn lại." />}
            {running && <Alert type="info" showIcon title={phase === 'preparing' ? 'Đang chuẩn bị dữ liệu' : 'Đang chạy gợi ý'} description="Giữ nguyên chiến dịch và các kênh đã chọn. Hệ thống sẽ tự tiếp tục một lần khi dữ liệu sẵn sàng." />}
            {campaign.status === 'DRAFT' && !running && !result && <Alert type="info" title="Bạn có thể chỉnh sửa yêu cầu trước khi chạy đánh giá" description="Sau khi chốt, yêu cầu sẽ được khóa; bạn vẫn có thể thay đổi danh sách kênh." action={<Button onClick={() => { const target = campaignEditor(campaign.id); navigate(target.path, { state: target.state }); }}>Kiểm tra yêu cầu</Button>} />}
            {!canRun && <p className="ad-note">{['COMPLETED', 'ARCHIVED', 'CLOSED'].includes(campaign.status) ? 'Chiến dịch đã kết thúc. Bạn có thể xem lại các lượt đánh giá trong lịch sử.' : 'Bạn chưa có quyền chạy đánh giá.'}</p>}
          </div>
        </section>

        {statusWarning && <Alert type="warning" title={statusWarning} />}
        {campaign.embeddingStatus === 'FAILED' && !running && (
          <Alert
            type="error"
            showIcon
            title="Chuẩn bị dữ liệu ngữ nghĩa (M3) thất bại"
            description={canRetryEmbedding
              ? 'Cần thử lại chuẩn bị dữ liệu trước khi chạy gợi ý.'
              : 'Bạn chưa có quyền cập nhật chiến dịch để thử lại chuẩn bị dữ liệu.'}
            action={canRetryEmbedding ? (
              <Button
                type="primary"
                loading={retryingEmbedding}
                disabled={retryingEmbedding || running}
                onClick={() => void handleRetryEmbedding()}
              >
                Thử lại chuẩn bị dữ liệu
              </Button>
            ) : undefined}
          />
        )}
        {error && <Alert type="error" title={error} description={missingFields.length ? <><ul>{missingFields.map(field => <li key={field}>{field}</li>)}</ul>{campaign.status === 'DRAFT' ? <Button onClick={() => { const target = campaignEditor(campaign.id); navigate(target.path, { state: target.state }); }}>Bổ sung thông tin</Button> : <Button onClick={() => navigate('/campaigns/create')}>Tạo chiến dịch mới</Button>}</> : undefined} />}

        {!running && candidates != null && (
          <RecommendationVisualHub
            main={main}
            reference={reference}
            excludedCount={excludedCount}
            activeCreatorIds={activeCreatorIds}
            canSelectTop={!running && canSave && membership.status === 'success'}
            onInspectCandidate={item => setDetail(item)}
            onQuickSelectTop={ids => {
              setContactSelection(ids);
              message.success(`Đã chọn nhanh ${ids.length} kênh dẫn đầu để mời hợp tác.`);
            }}
          />
        )}

        {!running && candidates != null && (main.length > 0 || reference.length > 0) && (
          <BudgetOptimizerPanel
            campaign={campaign}
            candidates={[...main, ...reference]}
            activeCreatorIds={activeCreatorIds}
            contactSelection={contactSelection}
            disabled={running || !canSave || membership.status !== 'success'}
            onApplySelection={ids => {
              setContactSelection(ids);
              message.success(`Đã chọn ${ids.length} kênh theo tổ hợp tối ưu ngân sách.`);
            }}
          />
        )}
      </div>

      <section className="rec-results rec-workspace-card" aria-label="Kết quả đánh giá">
        {newerIncompleteAttempt && <Alert type="warning" showIcon title="Lần đánh giá mới nhất chưa hoàn tất. Bạn đang xem kết quả đã lưu trước đó." />}
        {membership.status === 'error' && <Alert type="warning" title="Chưa kiểm tra được các kênh đang lưu. Tải lại trước khi chọn liên hệ." action={<Button onClick={() => void membership.reload()}>Thử lại</Button>} />}
        <header className="rec-results-heading">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2>{viewedRun ? 'Kết quả đã lưu' : 'Kết quả đánh giá'}</h2>
              {candidates != null && (
                <Tooltip title={displayedOrder?.description || 'Máy chủ chưa lưu chế độ của lượt này.'}>
                  <Tag style={{ margin: 0, color: '#6D28D9', background: '#F5F3FF', borderColor: '#DDD6FE', fontWeight: 600, borderRadius: 999, padding: '1px 10px' }}>
                    Thứ tự: {displayedOrder?.label ?? 'Chưa có thông tin'}
                  </Tag>
                </Tooltip>
              )}
            </div>
            <p>{viewedRun ? `Lưu lúc ${formatRecommendationDate(viewedRun.createdAt).replace(' (UTC+7)', '')}` : resultScope ?? 'Chọn một lượt trong lịch sử hoặc chủ động chạy mới.'}</p>
          </div>
          <div className="rec-result-tools">
            <Button
              icon={<InfoCircleOutlined />}
              onClick={() => setArchOpen(prev => !prev)}
            >
              {archOpen ? 'Ẩn cách chấm điểm' : 'Cách chấm điểm'}
            </Button>
            <Button disabled={running} onClick={() => setHistoryOpen(true)}>Lịch sử đánh giá</Button>
            {canView && (history.data?.some(r => r.status === 'COMPLETED' && (r.scoringSnapshot?.length ?? 0) > 0) ?? false) && (
              <Button disabled={running} icon={<SwapOutlined />} onClick={() => setCompareOpen(true)}>
                Đối chiếu các lượt chạy
              </Button>
            )}
          </div>
        </header>
        <div className="rec-workspace-body">
          {archOpen && (
            <div className="rec-architecture-explainer">
              <div className="rec-arch-grid">
                <div className="rec-arch-item">
                  <div className="rec-arch-item-head"><span className="rec-arch-code">M1</span><strong>Lịch sử hợp tác</strong></div>
                  <p>Tổng hợp từ kết quả nghiệm thu, mức độ đúng hạn và tỷ lệ đạt KPI của các chiến dịch trước.</p>
                </div>
                <div className="rec-arch-item">
                  <div className="rec-arch-item-head"><span className="rec-arch-code">M2</span><strong>Hiệu suất công khai</strong></div>
                  <p>Đo tỷ lệ tương tác, lượt xem theo đường cong bão hòa từng nền tảng và độ ổn định bài đăng.</p>
                </div>
                <div className="rec-arch-item">
                  <div className="rec-arch-item-head"><span className="rec-arch-code">M3</span><strong>Phù hợp nội dung</strong></div>
                  <p>Đối chiếu mức độ tương đồng ngữ nghĩa giữa mô tả chiến dịch và nội dung của Nhà sáng tạo.</p>
                </div>
                <div className="rec-arch-item">
                  <div className="rec-arch-item-head"><span className="rec-arch-code">M4</span><strong>Gu thương hiệu</strong></div>
                  <p>Kết hợp ngành hàng mục tiêu và lịch sử đánh giá riêng của Thương hiệu để ưu tiên đúng phong cách.</p>
                </div>
              </div>
            </div>
          )}
          {running ? <Skeleton active /> : candidates == null ? <div className="rec-empty-results"><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có kết quả đánh giá" /><Button onClick={() => setHistoryOpen(true)}>Xem lịch sử đã lưu</Button></div> : <Tabs
            activeKey={tab}
            onChange={setTab}
            tabBarExtraContent={(() => {
              if (tab !== 'main' && tab !== 'reference') return null;
              const pool = tab === 'main' ? main : reference;
              const selectableIds = pool.map(item => item.creatorId).filter(id => activeCreatorIds.includes(id));
              if (selectableIds.length === 0) return null;
              const allSelected = selectableIds.every(id => contactSelection.includes(id));
              return (
                <Checkbox
                  checked={allSelected}
                  disabled={running || !canSave || membership.status !== 'success'}
                  style={{ fontWeight: 600, fontSize: 12.5, color: '#334155' }}
                  onChange={event => setContactSelection(prev => event.target.checked
                    ? [...new Set([...prev, ...selectableIds])].slice(0, 100)
                    : prev.filter(id => !selectableIds.includes(id)))}
                >
                  {allSelected ? 'Bỏ chọn nhóm này' : `Chọn tất cả (${selectableIds.length} kênh)`}
                </Checkbox>
              );
            })()}
            items={[
              {
                key: 'main', label: `Đề xuất chính · ${main.length}`, children: <>
                  {main.length ? (
                    <div className="rec-results-list">
                      <div className="rec-cards-grid">{main.map((item, index) => renderCandidate(item, false, index + 1))}</div>
                    </div>
                  ) : <Empty description={candidates == null ? 'Chưa có kết quả. Mở lịch sử hoặc chủ động chạy mới.' : 'Lượt này không có đề xuất chính'} />}
                </>
              },
              {
                key: 'reference', label: `Tham khảo · ${reference.length}`, children: <>
                  {reference.length ? (
                    <div className="rec-results-list">
                      <div className="rec-cards-grid">{reference.map((item, index) => renderCandidate(item, false, index + 1))}</div>
                    </div>
                  ) : <Empty description="Không có kênh tham khảo trong dữ liệu lượt này" />}
                </>
              },
              {
                key: 'excluded', label: `Chưa phù hợp · ${excludedCount}`, children: <>
                  <p className="rec-pool-note">Các kênh dưới đây chưa nằm trong bảng xếp hạng chính của lượt đánh giá. Mở từng kênh để xem lý do.</p>
                  {excluded ? excluded.length ? <div className="rec-cards-grid">{excluded.map(item => <article className="rec-creator-card rec-card-compact" key={item.creatorId}>
                    <header className="rec-identity"><CreatorAvatar size={44} src={item.avatarUrl} name={item.displayName || item.userName} /><div className="rec-author"><h3>{item.displayName || item.userName || 'Kênh chưa có tên'}</h3><p>{item.userName ? '@' + item.userName.replace(/^@+/, '') : 'Chưa có tên tài khoản'}</p></div></header>
                    {item.platform && <div className="rec-statuses"><Tag>{item.platform}</Tag></div>}
                    <div className="rec-reason-summary">
                      <h4>Lý do chưa đề xuất</h4>
                      <p>{item.message ? formatExcludedReason(item.message) : 'Dữ liệu kênh chưa đáp ứng tiêu chí đánh giá của lượt này.'}</p>
                    </div>
                    {!!item.reasons?.some(r => formatExcludedReason(r) !== (item.message ? formatExcludedReason(item.message) : '')) && (
                      <details className="rec-details"><summary>Xem chi tiết lý do</summary>{renderExcludedReasons(item.reasons!)}</details>
                    )}
                  </article>)}</div> : <Empty description="Không có kênh nào bị loại trong lượt này" /> : <Empty description={excludedCount > 0 ? `Không thể xác định ${excludedCount} kênh từ dữ liệu lịch sử của lượt này.` : viewedRun ? 'Lịch sử không cung cấp danh sách và lý do chi tiết.' : 'Chưa có dữ liệu từ lượt đánh giá'} />}
                </>
              },
            ]} />}
        </div>
      </section>

      <Drawer title="Lịch sử đánh giá" open={historyOpen} onClose={() => setHistoryOpen(false)} size="min(720px, 100vw)" rootClassName="rec-detail-drawer">
        {!canView ? <Alert title="Bạn chưa có quyền xem lịch sử gợi ý." /> : history.status === 'loading' ? <Skeleton active /> : history.status === 'error' ? <Alert type="error" title="Không thể tải lịch sử" action={<Button onClick={() => void history.reload()}>Thử lại</Button>} /> : !history.data?.length ? <Empty description="Chưa có lượt đánh giá đã lưu" /> : <div className="workflow-table rec-history-table"><table>
          <thead><tr><th>Thời gian</th><th>Kết quả đã lưu</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>{history.data.map(run => <tr key={run.id}>
            <td>{formatRecommendationDate(run.createdAt)}</td><td>{formatNumber(run.candidatesCount)}</td>
            <td>{run.status === 'COMPLETED' ? 'Đã hoàn tất' : run.status === 'FAILED' ? 'Chưa hoàn tất' : 'Đang xử lý'}</td>
            <td><Button onClick={() => {
              setDetail(null); setViewedRun(run); setResult(null); setResultCreatorIds([]); setHistoryOpen(false);
              setTab(initialRunTab(run, run.runMetadata?.evaluatedCreatorIds ?? []));
            }}>Xem kết quả</Button></td>
          </tr>)}</tbody>
        </table></div>}
      </Drawer>

      <RecommendationCompareModal
        open={compareOpen}
        campaignName={campaign.name}
        runs={completedRuns(history.data ?? [], campaign.id)}
        formatDate={formatRecommendationDate}
        onSelectRun={run => {
          setDetail(null);
          setViewedRun(run);
          setResult(null);
          setResultCreatorIds([]);
          setTab(initialRunTab(run, run.runMetadata?.evaluatedCreatorIds ?? []));
        }}
        onClose={() => setCompareOpen(false)}
      />
      {!running && !invalidSelection && (
        <section className={contactSelection.length > 0 ? 'rec-next-action is-floating' : 'rec-next-action'} aria-label="Tiếp tục sau khi xem kết quả">
          <div>
            <h2>{candidates == null ? 'Chưa có kết quả đánh giá' : contactSelection.length ? `Đã chọn ${contactSelection.length} kênh để liên hệ` : 'Chọn kênh để tiếp tục liên hệ'}</h2>
          </div>
          <div className="rec-next-buttons">
            {contactSelection.length > 0 && (
              <Button onClick={() => setContactSelection([])}>Bỏ chọn</Button>
            )}
            <Button onClick={() => navigate('/campaigns/detail', { state: { campaignId: campaign.id } })}>Về chiến dịch</Button>
            {candidates?.length ? <Button type="primary" disabled={!contactSelection.length || membership.status !== 'success' || contactSelection.some(id => !activeCreatorIds.includes(id)) || !permissions.includes('MANAGE_OWN_RELATIONSHIP') || !permissions.includes('MANAGE_OWN_SHORTLIST')}
              onClick={() => navigate('/outreach', { state: contactContext(campaign.id, contactSelection, { runId: viewedRun?.id ?? result?.recommendationRunId, items: assessmentItems(main, reference) }) })}>
              Mời hợp tác{contactSelection.length ? ` · ${contactSelection.length} kênh` : ''}
            </Button> : <Button onClick={openShortlist}>Danh sách đã chọn</Button>}
          </div>
        </section>
      )}

      <Modal
        title={null}
        closable={false}
        rootClassName="rec-analysis-modal"
        centered
        width={1060}
        styles={{
          wrapper: { overflow: 'hidden' },
          body: { padding: 0, overflow: 'hidden' },
        }}
        open={!!detail}
        onCancel={() => setDetail(null)}
        destroyOnHidden
        footer={detail ? renderDetailActions(detail) : null}
      >
        {detail && renderCandidate(detail, true)}
      </Modal>


      <Modal
        title="Phản hồi ứng viên"
        open={!!reject}
        onCancel={() => {
          if (!busy) setReject(null);
        }}
        footer={null}
        destroyOnHidden
      >
        <Form layout="vertical" onFinish={rejectCandidate}>
          <Form.Item name="reasonCode" label="Lý do" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'PRICE_TOO_HIGH', label: 'Chi phí quá cao' },
                { value: 'NOT_TARGET_NICHE', label: 'Không phù hợp ngành hàng' },
                { value: 'POOR_ENGAGEMENT', label: 'Tương tác chưa phù hợp' },
                { value: 'BRAND_CONFLICT', label: 'Xung đột thương hiệu' },
                { value: 'OTHER', label: 'Lý do khác' },
              ]}
            />
          </Form.Item>
          <Form.Item name="reasonNote" label="Ghi chú">
            <Input.TextArea maxLength={2000} />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={!!busy}>
            Gửi phản hồi
          </Button>
        </Form>
      </Modal>
    </div>
  );
}
