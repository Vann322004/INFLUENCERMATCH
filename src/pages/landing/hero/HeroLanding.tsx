import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { useTranslation } from 'react-i18next';
import './HeroLanding.css';
import LandingPlans from './LandingPlans';
import BrandLogo from '../../../components/layout/BrandLogo';
import { PreferenceControls } from '../../../components/common/PreferenceControls';

const POND_VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261104_160514_d8369d6e-d8ba-4532-9751-b32e0c8aaf75.mp4';
const KOI_GLB_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261104_151843_47d87652-1c40-465c-b0d6-cd94c22a9d3e.glb';

type ObjectiveKey = 'conversion' | 'awareness' | 'launch';

interface SampleFixture {
  id: string;
  nameVi: string;
  nameEn: string;
  platform: string;
  followers: string;
  rateVi: string;
  rateEn: string;
  score: number;
  strong: boolean;
  confVi: string;
  confEn: string;
  reasonVi: string;
  reasonEn: string;
  fitVi: string;
  fitEn: string;
  sourceVi: string;
  sourceEn: string;
  signals: { m1: number; m2: number; m3: number; m4: number };
}

const SAMPLE_FIXTURES: Record<ObjectiveKey, SampleFixture[]> = {
  conversion: [
    {
      id: 'f1',
      nameVi: 'Kênh mẫu A · Chăm sóc da',
      nameEn: 'Sample Channel A · Skincare',
      platform: 'TikTok',
      followers: '285K',
      rateVi: '12.000.000 ₫',
      rateEn: '₫12,000,000',
      score: 91,
      strong: true,
      confVi: 'Bằng chứng tốt',
      confEn: 'Strong Evidence',
      reasonVi: 'Nội dung đánh giá sản phẩm ổn định trong 90 ngày gần đây, phù hợp mục tiêu chuyển đổi.',
      reasonEn: 'Consistent 90-day product review cadence suited for conversion goals.',
      fitVi: 'Khớp định dạng review',
      fitEn: 'Review format alignment',
      sourceVi: 'Dữ liệu đồng bộ mẫu',
      sourceEn: 'Sample synced fixture',
      signals: { m1: 88, m2: 86, m3: 93, m4: 92 },
    },
    {
      id: 'f2',
      nameVi: 'Kênh mẫu B · Công nghệ & Gia dụng',
      nameEn: 'Sample Channel B · Tech & Home',
      platform: 'Facebook',
      followers: '140K',
      rateVi: '15.000.000 ₫',
      rateEn: '₫15,000,000',
      score: 84,
      strong: false,
      confVi: 'Bằng chứng vừa',
      confEn: 'Moderate Evidence',
      reasonVi: 'Video so sánh trước/sau chi tiết, bổ sung kênh Facebook ngoài TikTok.',
      reasonEn: 'Detailed before/after comparisons adding Facebook channel reach.',
      fitVi: 'Đa dạng nền tảng',
      fitEn: 'Cross-platform reach',
      sourceVi: 'Dữ liệu công khai mẫu',
      sourceEn: 'Sample public fixture',
      signals: { m1: 78, m2: 82, m3: 85, m4: 80 },
    },
  ],
  awareness: [
    {
      id: 'f3',
      nameVi: 'Kênh mẫu C · Phong cách sống',
      nameEn: 'Sample Channel C · Lifestyle',
      platform: 'Instagram',
      followers: '192K',
      rateVi: '10.500.000 ₫',
      rateEn: '₫10,500,000',
      score: 94,
      strong: true,
      confVi: 'Bằng chứng tốt',
      confEn: 'Strong Evidence',
      reasonVi: 'Tần suất Reels đồng đều và tệp chủ đề phù hợp chiến dịch nhận diện.',
      reasonEn: 'Steady Reels cadence aligned with brand awareness campaigns.',
      fitVi: 'Tần suất phủ sóng',
      fitEn: 'Consistent reach cadence',
      sourceVi: 'Dữ liệu đồng bộ mẫu',
      sourceEn: 'Sample synced fixture',
      signals: { m1: 90, m2: 91, m3: 95, m4: 93 },
    },
    {
      id: 'f1',
      nameVi: 'Kênh mẫu A · Chăm sóc da',
      nameEn: 'Sample Channel A · Skincare',
      platform: 'TikTok',
      followers: '285K',
      rateVi: '12.000.000 ₫',
      rateEn: '₫12,000,000',
      score: 87,
      strong: true,
      confVi: 'Bằng chứng tốt',
      confEn: 'Strong Evidence',
      reasonVi: 'Tăng độ phủ đa nền tảng khi kết hợp cùng Instagram.',
      reasonEn: 'Extends campaign visibility across TikTok alongside Instagram.',
      fitVi: 'Phối hợp đa kênh',
      fitEn: 'Multi-platform mix',
      sourceVi: 'Dữ liệu đồng bộ mẫu',
      sourceEn: 'Sample synced fixture',
      signals: { m1: 88, m2: 86, m3: 85, m4: 87 },
    },
  ],
  launch: [
    {
      id: 'f2',
      nameVi: 'Kênh mẫu B · Công nghệ & Gia dụng',
      nameEn: 'Sample Channel B · Tech & Home',
      platform: 'Facebook',
      followers: '140K',
      rateVi: '15.000.000 ₫',
      rateEn: '₫15,000,000',
      score: 89,
      strong: false,
      confVi: 'Bằng chứng vừa',
      confEn: 'Moderate Evidence',
      reasonVi: 'Phù hợp nội dung mở hộp và hướng dẫn sử dụng tuần đầu ra mắt.',
      reasonEn: 'Suited for launch-week unboxing and hands-on product demos.',
      fitVi: 'Nội dung mở hộp',
      fitEn: 'Launch unboxing fit',
      sourceVi: 'Dữ liệu công khai mẫu',
      sourceEn: 'Sample public fixture',
      signals: { m1: 80, m2: 87, m3: 92, m4: 85 },
    },
    {
      id: 'f3',
      nameVi: 'Kênh mẫu C · Phong cách sống',
      nameEn: 'Sample Channel C · Lifestyle',
      platform: 'Instagram',
      followers: '192K',
      rateVi: '10.500.000 ₫',
      rateEn: '₫10,500,000',
      score: 83,
      strong: true,
      confVi: 'Bằng chứng tốt',
      confEn: 'Strong Evidence',
      reasonVi: 'Hỗ trợ tạo nhận diện hình ảnh trong giai đoạn đầu giới thiệu.',
      reasonEn: 'Supports early visual awareness during product introduction.',
      fitVi: 'Hình ảnh thương hiệu',
      fitEn: 'Visual storytelling fit',
      sourceVi: 'Dữ liệu đồng bộ mẫu',
      sourceEn: 'Sample synced fixture',
      signals: { m1: 85, m2: 82, m3: 81, m4: 84 },
    },
  ],
};

type MemoryCode = 'm1' | 'm2' | 'm3' | 'm4';
type DiscoveryPlatform = 'ALL' | 'TikTok' | 'Facebook' | 'Instagram';
type DiscoverySource = 'ALL' | 'oauth' | 'public';

interface DiscoverySample {
  id: string;
  nameVi: string;
  nameEn: string;
  platform: 'TikTok' | 'Facebook' | 'Instagram';
  followers: string;
  sourceType: 'oauth' | 'public';
  rateM: number;
  confVi: string;
  confEn: string;
  strong: boolean;
}

const DISCOVERY_SAMPLES: DiscoverySample[] = [
  {
    id: 'f1',
    nameVi: 'Kênh mẫu A · Chăm sóc da',
    nameEn: 'Sample Channel A · Skincare',
    platform: 'TikTok',
    followers: '285K',
    sourceType: 'oauth',
    rateM: 12,
    confVi: 'Bằng chứng tốt',
    confEn: 'Strong Evidence',
    strong: true,
  },
  {
    id: 'f2',
    nameVi: 'Kênh mẫu B · Công nghệ & Gia dụng',
    nameEn: 'Sample Channel B · Tech & Home',
    platform: 'Facebook',
    followers: '140K',
    sourceType: 'public',
    rateM: 15,
    confVi: 'Bằng chứng vừa',
    confEn: 'Moderate Evidence',
    strong: false,
  },
  {
    id: 'f3',
    nameVi: 'Kênh mẫu C · Phong cách sống',
    nameEn: 'Sample Channel C · Lifestyle',
    platform: 'Instagram',
    followers: '192K',
    sourceType: 'oauth',
    rateM: 10.5,
    confVi: 'Bằng chứng tốt',
    confEn: 'Strong Evidence',
    strong: true,
  },
];

const LIFECYCLE_STAGES = [
  {
    id: 'brief',
    vi: 'Lập Brief',
    en: 'Brief',
    brandVi: 'Xác định mục tiêu, ngân sách trần và tiêu chí chọn kênh.',
    brandEn: 'Define campaign objective, budget cap, and channel criteria.',
    creatorVi: 'Xem trước yêu cầu chiến dịch công khai và phạm vi nội dung.',
    creatorEn: 'Review published campaign brief and content scope.',
  },
  {
    id: 'discovery',
    vi: 'Khám phá',
    en: 'Discovery',
    brandVi: 'Tìm kiếm theo nền tảng, tách bạch hồ sơ đồng bộ OAuth và thu thập công khai.',
    brandEn: 'Filter by platform while separating OAuth-synced vs public profiles.',
    creatorVi: 'Cập nhật hồ sơ kênh, chủ đề và Rate Card minh bạch.',
    creatorEn: 'Maintain verified channel profile, niche tags, and Rate Card.',
  },
  {
    id: 'recommendation',
    vi: 'Gợi ý AI',
    en: 'Recommendation',
    brandVi: 'Chấm điểm TOPSIS từ M1–M4, tái xếp hạng đa dạng MMR và xem bằng chứng.',
    brandEn: 'Inspect TOPSIS Match Score from M1–M4, MMR diversity, and Evidence Confidence.',
    creatorVi: 'Được đề xuất đúng ngữ cảnh chiến dịch thay vì xếp hạng cảm tính.',
    creatorEn: 'Surfaced for relevant briefs based on structured campaign fit.',
  },
  {
    id: 'negotiation',
    vi: 'Thương lượng',
    en: 'Negotiation',
    brandVi: 'Đối chiếu đề xuất giá với Rate Card và kiểm tra dư ngân sách tức thì.',
    brandEn: 'Benchmark counteroffers against Rate Card and remaining budget cap.',
    creatorVi: 'Gửi báo giá hoặc phản hồi điều kiện hợp tác rõ ràng.',
    creatorEn: 'Submit counteroffers and deliverables within structured terms.',
  },
  {
    id: 'contract',
    vi: 'Hợp đồng',
    en: 'Contract',
    brandVi: 'Thống nhất điều khoản, mốc bàn giao và nghĩa vụ hai bên.',
    brandEn: 'Lock deliverables, timeline milestones, and mutual terms.',
    creatorVi: 'Xác nhận phạm vi sản phẩm và lịch đăng tải đã ký kết.',
    creatorEn: 'Confirm deliverable scope and publication schedule.',
  },
  {
    id: 'execution',
    vi: 'Triển khai',
    en: 'Execution',
    brandVi: 'Theo dõi bản nháp video, phản hồi theo mốc thời gian cụ thể.',
    brandEn: 'Review draft submissions with timestamped feedback.',
    creatorVi: 'Nộp bản nháp, chỉnh sửa theo ghi chú và đăng bài đúng hạn.',
    creatorEn: 'Upload drafts, address timestamped notes, and publish on schedule.',
  },
  {
    id: 'acceptance',
    vi: 'Nghiệm thu',
    en: 'Acceptance',
    brandVi: 'Nghiệm thu sản phẩm hoàn tất và xác nhận chi phí quyết toán VND.',
    brandEn: 'Approve completed deliverables and confirm VND settlement.',
    creatorVi: 'Hoàn tất nghiệm thu minh bạch theo từng hạng mục.',
    creatorEn: 'Receive clear deliverable sign-off per milestone.',
  },
  {
    id: 'reporting',
    vi: 'Báo cáo',
    en: 'Reporting',
    brandVi: 'Tổng hợp kết quả chiến dịch, cập nhật dữ liệu cho vòng M1 tiếp theo.',
    brandEn: 'Review campaign outcomes and feed historical evidence into M1.',
    creatorVi: 'Lưu lịch sử hợp tác hoàn thành giúp tăng độ tin cậy hồ sơ.',
    creatorEn: 'Build verified collaboration history on creator profile.',
  },
] as const;

const COUNTEROFFER_OPTIONS = [12, 13.2, 14.5, 16] as const;

function formatVnd(amountM: number, isEn: boolean): string {
  const full = Math.round(amountM * 1_000_000);
  if (isEn) return `₫${full.toLocaleString('en-US')}`;
  return `${full.toLocaleString('vi-VN')} ₫`;
}

function ArrowRightSvg() {
  return (
    <svg className="nl-btn-arrow" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2.5 8h11M9.5 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function HeroLanding() {
  const { t, i18n } = useTranslation('landing');
  const isEn = i18n.language === 'en';
  const [objective, setObjective] = useState<ObjectiveKey>('conversion');
  const [selectedCreatorId, setSelectedCreatorId] = useState<string>('f1');
  const [activeMemory, setActiveMemory] = useState<MemoryCode>('m1');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showTech, setShowTech] = useState(false);

  // Interactive Discovery states (#features)
  const [discPlatform, setDiscPlatform] = useState<DiscoveryPlatform>('ALL');
  const [discSource, setDiscSource] = useState<DiscoverySource>('ALL');
  const [discView, setDiscView] = useState<'grid' | 'list'>('grid');

  // Interactive Commercial Intelligence states (#features)
  const [budgetCapM, setBudgetCapM] = useState<number>(35);
  const [selectedMix, setSelectedMix] = useState<string[]>(['f1', 'f3']);
  const [counterOfferM, setCounterOfferM] = useState<number>(14.5);

  // Connected Campaign Lifecycle state (#workflow)
  const [activeStageIdx, setActiveStageIdx] = useState<number>(2);
  const [activeNav, setActiveNav] = useState<string>('');

  const pageRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDetailsElement>(null);
  const progScrollTimerRef = useRef<number>(0);
  const dayLayerRef = useRef<HTMLDivElement>(null);
  const violetLayerRef = useRef<HTMLDivElement>(null);
  const nightLayerRef = useRef<HTMLDivElement>(null);
  const pondVideoRef = useRef<HTMLVideoElement>(null);
  const pondCanvasRef = useRef<HTMLCanvasElement>(null);
  const koiCanvasRef = useRef<HTMLCanvasElement>(null);
  const studioRef = useRef<HTMLElement>(null);
  const dashRef = useRef<HTMLDivElement>(null);
  const packsRef = useRef<HTMLElement>(null);
  const endRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (window.location.hash === '#top') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    document.title = isEn
      ? 'InfluencerMatch — AI Creator & Brand Matching Platform'
      : 'InfluencerMatch — Nền tảng Kết nối Nhà sáng tạo & Thương hiệu bằng AI';
    // Re-sync layout-driven Koi safe zones and crossfade thresholds after language text reflow
    const id = requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    return () => cancelAnimationFrame(id);
  }, [isEn]);

  const scrollToSection = useCallback((e: React.MouseEvent | null, targetId: string) => {
    if (e) e.preventDefault();
    if (mobileMenuRef.current) mobileMenuRef.current.open = false;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const pageEl = pageRef.current;

    if (progScrollTimerRef.current) window.clearTimeout(progScrollTimerRef.current);
    if (pageEl && !reduced) {
      pageEl.classList.add('nl-programmatic-scroll');
      progScrollTimerRef.current = window.setTimeout(() => {
        pageEl.classList.remove('nl-programmatic-scroll');
        progScrollTimerRef.current = 0;
      }, 900);
    }

    if (targetId === 'top' || targetId === 'hero') {
      setActiveNav('');
      if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
      return;
    }

    const target = document.getElementById(targetId);
    if (!target) return;

    // Ensure skipped sections/targets are revealed immediately on direct navigation
    if (target.classList.contains('nl-reveal')) target.classList.add('in');
    target.querySelectorAll<HTMLElement>('.nl-reveal').forEach((el) => el.classList.add('in'));
    if (['preview', 'features', 'workflow', 'plans'].includes(targetId)) {
      setActiveNav(targetId);
    }

    const sy = window.scrollY || document.documentElement.scrollTop || 0;
    const top = Math.max(0, Math.round(target.getBoundingClientRect().top + sy));
    window.scrollTo({ top, behavior: reduced ? 'instant' : 'smooth' });
  }, []);

  const scrollToStudio = useCallback(() => {
    scrollToSection(null, 'studio');
  }, [scrollToSection]);

  // Original 171ac46 Atmospheric Crossfade, WebGL Ripple Lens & 3D Crystal-Glass Koi
  // Modernized lifecycle: native scrolling (no wheel hijack), offscreen/tab pause, mobile fallback & clean disposal
  useEffect(() => {
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const isDesktop = window.innerWidth >= 768;
    const getScrollY = () => window.scrollY || document.documentElement.scrollTop || 0;
    const layoutTop = (el: HTMLElement | null) => (el ? el.getBoundingClientRect().top + getScrollY() : 0);
    const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
    const smoothstep = (a: number, b: number, v: number) => {
      const u = clamp((v - a) / (b - a || 1), 0, 1);
      return u * u * (3 - 2 * u);
    };

    // Reveal data-in and .nl-reveal elements immediately via IntersectionObserver
    const inEls = Array.from(pageRef.current?.querySelectorAll<HTMLElement>('[data-in]') ?? []);
    inEls.forEach((el) => el.classList.add('in'));

    const revealEls = Array.from(pageRef.current?.querySelectorAll<HTMLElement>('.nl-reveal') ?? []);
    let revealObserver: IntersectionObserver | null = null;
    let revealFallbackTimer = 0;
    if (reducedMotion || !('IntersectionObserver' in window)) {
      revealEls.forEach((el) => el.classList.add('in'));
    } else {
      revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            if (e.isIntersecting) {
              e.target.classList.add('in');
              revealObserver?.unobserve(e.target);
            }
          });
        },
        { threshold: 0.02, rootMargin: '80px 0px' }
      );
      revealEls.forEach((el) => revealObserver?.observe(el));
      revealFallbackTimer = window.setTimeout(() => {
        revealEls.forEach((el) => el.classList.add('in'));
      }, 900);
    }

    const pointer = { inside: false, u: 0.5, v: 0.5, tx: 0, ty: 0 };
    const onPointerMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      pointer.inside = true;
      pointer.u = e.clientX / w;
      pointer.v = 1 - e.clientY / h;
      pointer.tx = (e.clientX / w - 0.5) * 2;
      pointer.ty = (e.clientY / h - 0.5) * 2;
    };
    const onPointerLeave = () => {
      pointer.inside = false;
    };
    if (isDesktop && !reducedMotion) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerleave', onPointerLeave);
    }

    const videoEl = pondVideoRef.current;
    let toNightGlobal = 0;
    const nightBackdropTimer = window.setTimeout(() => {
      pageRef.current?.classList.add('nl-night-ready');
    }, 2500);

    const updateCrossfade = () => {
      const h = window.innerHeight || 1;
      const y = getScrollY();
      const toViolet = smoothstep(0.15 * h, 1.05 * h, y);
      const endTop = endRef.current ? layoutTop(endRef.current) : document.documentElement.scrollHeight - h;
      const toNight = smoothstep(endTop - 1.1 * h, endTop - 0.1 * h, y);
      toNightGlobal = toNight;
      const studioTop = studioRef.current ? layoutTop(studioRef.current) : h;
      const studioFocus = 1 - smoothstep(0.15 * h, 0.85 * h, Math.abs(y - studioTop));

      if (dayLayerRef.current) {
        dayLayerRef.current.style.opacity = String(1 - toNight);
        dayLayerRef.current.style.transform = `scale(${1 + 0.08 * toViolet}) translateY(${-0.02 * Math.min(y, h)}px)`;
      }
      if (violetLayerRef.current) {
        violetLayerRef.current.style.opacity = String((0.68 - 0.32 * studioFocus) * toViolet * (1 - toNight));
      }
      if (nightLayerRef.current) {
        nightLayerRef.current.style.opacity = String(toNight);
      }

      if (videoEl && isDesktop && !reducedMotion) {
        if (!document.hidden && toNight < 0.999) {
          if (videoEl.paused) videoEl.play().catch(() => { });
        } else if (!videoEl.paused) {
          videoEl.pause();
        }
      }
    };

    window.addEventListener('scroll', updateCrossfade, { passive: true });
    document.addEventListener('visibilitychange', updateCrossfade);
    updateCrossfade();

    // Desktop-only WebGL 1 Pond Hover Ripple Lens (#pondfx)
    let disposed = false;
    let pondRaf = 0;
    let gl: WebGLRenderingContext | null = null;
    let pondBuf: WebGLBuffer | null = null;
    let pondTex: WebGLTexture | null = null;
    let pondProg: WebGLProgram | null = null;
    let resizePondListener: (() => void) | null = null;

    const pondCanvas = pondCanvasRef.current;
    if (videoEl && pondCanvas && isDesktop && !reducedMotion) {
      gl = (pondCanvas.getContext('webgl') ||
        pondCanvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;

      if (gl) {
        const vs = gl.createShader(gl.VERTEX_SHADER);
        const fs = gl.createShader(gl.FRAGMENT_SHADER);
        const vsSrc = `attribute vec2 position; varying vec2 vUv; void main(){ vUv = position * 0.5 + 0.5; gl_Position = vec4(position, 0.0, 1.0); }`;
        const fsSrc = `
          precision highp float; varying vec2 vUv; uniform sampler2D tex;
          uniform vec2 scale; uniform vec2 tilt; uniform vec2 mouse; uniform float time; uniform float presence;
          void main(){
            vec2 uv = (vUv - 0.5) * scale + 0.5 + tilt;
            float dist = distance(vUv, mouse);
            float ripple = sin(dist * 20.0 - time * 5.0) * 0.006;
            float strength = smoothstep(0.2, 0.0, dist) * presence;
            vec2 offset = normalize(vUv - mouse + 1e-5) * ripple * strength;
            float r = texture2D(tex, uv + offset + vec2(0.005, 0.0) * strength).r;
            float g = texture2D(tex, uv + offset).g;
            float b = texture2D(tex, uv + offset - vec2(0.005, 0.0) * strength).b;
            gl_FragColor = vec4(r, g, b, 1.0);
          }`;
        if (vs && fs) {
          gl.shaderSource(vs, vsSrc);
          gl.compileShader(vs);
          gl.shaderSource(fs, fsSrc);
          gl.compileShader(fs);
          if (gl.getShaderParameter(vs, gl.COMPILE_STATUS) && gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
            pondProg = gl.createProgram();
            if (pondProg) {
              gl.attachShader(pondProg, vs);
              gl.attachShader(pondProg, fs);
              gl.linkProgram(pondProg);
              if (!gl.getProgramParameter(pondProg, gl.LINK_STATUS)) {
                gl.deleteProgram(pondProg);
                pondProg = null;
              }
            }
          }
          gl.deleteShader(vs);
          gl.deleteShader(fs);
        }

        if (!pondProg) {
          videoEl.classList.add('fallback-visible');
          videoEl.play().catch(() => { });
        } else {
          const ctx = gl;
          ctx.useProgram(pondProg);
          pondBuf = ctx.createBuffer();
          ctx.bindBuffer(ctx.ARRAY_BUFFER, pondBuf);
          ctx.bufferData(ctx.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), ctx.STATIC_DRAW);
          const posLoc = ctx.getAttribLocation(pondProg, 'position');
          ctx.enableVertexAttribArray(posLoc);
          ctx.vertexAttribPointer(posLoc, 2, ctx.FLOAT, false, 0, 0);

          pondTex = ctx.createTexture();
          ctx.bindTexture(ctx.TEXTURE_2D, pondTex);
          ctx.pixelStorei(ctx.UNPACK_FLIP_Y_WEBGL, 1);
          ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
          ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
          ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
          ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);

          const uScale = ctx.getUniformLocation(pondProg, 'scale');
          const uTilt = ctx.getUniformLocation(pondProg, 'tilt');
          const uMouse = ctx.getUniformLocation(pondProg, 'mouse');
          const uTime = ctx.getUniformLocation(pondProg, 'time');
          const uPresence = ctx.getUniformLocation(pondProg, 'presence');

          let scaleX = 1;
          let scaleY = 1;
          const resizePond = () => {
            const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            const w = Math.max(1, Math.floor(window.innerWidth * dpr));
            const h = Math.max(1, Math.floor(window.innerHeight * dpr));
            pondCanvas.width = w;
            pondCanvas.height = h;
            ctx.viewport(0, 0, w, h);
            const A = w / h;
            const V = 1276 / 720;
            const z = 0.975;
            if (A > V) { scaleX = 1 * z; scaleY = (V / A) * z; }
            else { scaleX = (A / V) * z; scaleY = 1 * z; }
          };
          resizePondListener = resizePond;
          resizePond();
          window.addEventListener('resize', resizePond);

          let videoReady = false;
          const onPlaying = () => { videoReady = true; pondCanvas.classList.add('ready'); };
          videoEl.addEventListener('playing', onPlaying, { once: true });
          videoEl.play().catch(() => { });

          let lastT = performance.now();
          let elapsed = 0;
          let presence = 0;
          let curTx = 0;
          let curTy = 0;
          let mouseU = 0.5;
          let mouseV = 0.5;

          const renderPond = (now: number) => {
            pondRaf = 0;
            if (disposed) return;
            if (!document.hidden && toNightGlobal < 0.995) {
              const dt = Math.min((now - lastT) / 1000, 0.05);
              lastT = now;
              elapsed += dt;
              const kPres = 1 - Math.exp(-6 * dt);
              presence += ((pointer.inside ? 1 : 0) - presence) * kPres;
              if (pointer.inside) { mouseU = pointer.u; mouseV = pointer.v; }
              const kTilt = 1 - Math.exp(-dt / 0.1);
              curTx += (pointer.tx - curTx) * kTilt;
              curTy += (pointer.ty - curTy) * kTilt;

              if (videoReady && !videoEl.paused && videoEl.readyState >= 2 && pondTex) {
                ctx.bindTexture(ctx.TEXTURE_2D, pondTex);
                try { ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGB, ctx.RGB, ctx.UNSIGNED_BYTE, videoEl); } catch { }
                ctx.uniform2f(uScale, scaleX, scaleY);
                ctx.uniform2f(uTilt, curTx * 0.009 * scaleX, curTy * 0.009 * scaleY);
                ctx.uniform2f(uMouse, mouseU, mouseV);
                ctx.uniform1f(uTime, elapsed);
                ctx.uniform1f(uPresence, presence);
                ctx.drawArrays(ctx.TRIANGLES, 0, 6);
              }
            } else {
              lastT = now;
            }
            pondRaf = requestAnimationFrame(renderPond);
          };
          pondRaf = requestAnimationFrame(renderPond);
        }
      }
    }

    // Desktop-only Three.js 3D Crystal-Glass Koi (#koifx), deferred until idle
    let koiRaf = 0;
    let koiRenderer: any = null;
    const blobUrls: string[] = [];
    let koiCleanup: (() => void) | null = null;

    const initKoi = async () => {
      const canvas = koiCanvasRef.current;
      if (!canvas || !isDesktop || reducedMotion || disposed) return;
      try {
        const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
        const importEsm = (url: string): Promise<any> => import(/* @vite-ignore */ url);
        const loadAddonWithThree = async (url: string, replacements: Record<string, string> = {}) => {
          const res = await fetch(url);
          let code = (await res.text()).replace(/from\s+['"]three['"]/g, `from '${THREE_URL}'`);
          Object.entries(replacements).forEach(([k, v]) => { code = code.split(k).join(v); });
          const blobUrl = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
          blobUrls.push(blobUrl);
          return importEsm(blobUrl);
        };

        const THREE: any = await importEsm(THREE_URL);
        if (disposed) return;

        const bufGeomRes = await fetch('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/BufferGeometryUtils.js');
        const bufGeomCode = (await bufGeomRes.text()).replace(/from\s+['"]three['"]/g, `from '${THREE_URL}'`);
        const bufGeomBlobUrl = URL.createObjectURL(new Blob([bufGeomCode], { type: 'text/javascript' }));
        blobUrls.push(bufGeomBlobUrl);

        const [{ GLTFLoader }, { RoomEnvironment }] = await Promise.all([
          loadAddonWithThree('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js', { '../utils/BufferGeometryUtils.js': bufGeomBlobUrl }),
          loadAddonWithThree('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js'),
        ]);
        if (disposed) return;

        koiRenderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
        koiRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        koiRenderer.setSize(window.innerWidth, window.innerHeight);
        koiRenderer.outputColorSpace = THREE.SRGBColorSpace;
        koiRenderer.toneMapping = THREE.ACESFilmicToneMapping;
        koiRenderer.toneMappingExposure = 0.95;

        const scene = new THREE.Scene();
        const pmrem = new THREE.PMREMGenerator(koiRenderer);
        scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.add(new THREE.HemisphereLight(0xc6b2ff, 0x2a1c80, 0.7));
        const keyLight = new THREE.DirectionalLight(0xffc8f0, 1.6);
        keyLight.position.set(3, 5, 6);
        scene.add(keyLight);
        const rimLight = new THREE.DirectionalLight(0x8c7bff, 2.8);
        rimLight.position.set(-5, -1, -4);
        scene.add(rimLight);

        const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 100);
        camera.position.set(0, 0, 10);

        const rig = new THREE.Group();
        const body = new THREE.Group();
        rig.add(body);
        scene.add(rig);

        const swimUniforms = { uTime: { value: 0 }, uFreq: { value: 5.2 }, uSpeed: { value: 6.5 }, uAmp: { value: 0.075 } };
        let koiMat: any = null;
        let koiGeom: any = null;
        let koiTex: any = null;
        const envTex = scene.environment;
        const loader = new GLTFLoader();
        loader.load(KOI_GLB_URL, (gltf: any) => {
          if (disposed) return;
          const root = gltf.scene;
          root.updateMatrixWorld(true);
          const meshes: any[] = [];
          let baseTex: any = null;
          root.traverse((node: any) => {
            if (node.isMesh && node.geometry) {
              const geom = node.geometry.clone();
              geom.applyMatrix4(node.matrixWorld);
              if (!baseTex && node.material?.map) baseTex = node.material.map;
              meshes.push(geom);
            }
          });
          if (!meshes.length) return;
          const geom = meshes[0];
          geom.computeBoundingBox();
          const size = new THREE.Vector3();
          geom.boundingBox.getSize(size);
          if (size.z >= size.x && size.z >= size.y) geom.rotateY(Math.PI / 2);
          else if (size.y >= size.x && size.y >= size.z) geom.rotateZ(-Math.PI / 2);
          geom.rotateY(Math.PI);
          geom.computeBoundingBox();
          const center = new THREE.Vector3();
          geom.boundingBox.getCenter(center);
          geom.translate(-center.x, -center.y, -center.z);
          const finalSize = new THREE.Vector3();
          geom.boundingBox.getSize(finalSize);
          const len = Math.max(finalSize.x, 0.0001);
          geom.scale(1 / len, 1 / len, 1 / len);
          geom.computeVertexNormals();

          const mat = new THREE.MeshPhysicalMaterial({
            color: baseTex ? 0xc9b4ff : 0xb8a4ff,
            map: baseTex || null,
            emissiveMap: baseTex || null,
            roughness: 0.18,
            metalness: 0.15,
            clearcoat: 1,
            clearcoatRoughness: 0.1,
            iridescence: 0.85,
            iridescenceIOR: 1.4,
            iridescenceThicknessRange: [260, 700],
            emissive: new THREE.Color(0x7a46ff),
            emissiveIntensity: 0.55,
            sheen: 0.25,
            sheenColor: new THREE.Color(0xff9ce6),
            transparent: true,
            opacity: 0.95,
            envMapIntensity: 0.75,
            side: THREE.DoubleSide,
          });
          mat.onBeforeCompile = (shader: any) => {
            shader.uniforms.uTime = swimUniforms.uTime;
            shader.uniforms.uFreq = swimUniforms.uFreq;
            shader.uniforms.uSpeed = swimUniforms.uSpeed;
            shader.uniforms.uAmp = swimUniforms.uAmp;
            shader.vertexShader = `uniform float uTime;\nuniform float uFreq;\nuniform float uSpeed;\nuniform float uAmp;\n` + shader.vertexShader;
            shader.vertexShader = shader.vertexShader.replace(
              '#include <begin_vertex>',
              `vec3 transformed = vec3( position );
               float tail = clamp((0.32 - transformed.x) / 0.82, 0.0, 1.0);
               transformed.z += sin(transformed.x * uFreq - uTime * uSpeed) * uAmp * (0.15 + 1.6 * tail * tail);
               transformed.y += cos(transformed.x * uFreq * 0.5 - uTime * uSpeed * 0.5) * uAmp * 0.12 * tail;`
            );
          };
          body.add(new THREE.Mesh(geom, mat));
          koiMat = mat;
          koiGeom = geom;
          koiTex = baseTex;
        });

        const easeInOutCubic = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
        const getPoses = () => {
          const h = window.innerHeight || 1;
          const studioTop = layoutTop(studioRef.current);

          return [
            { scrollY: 0, x: 0.02, y: 0.16, s: 0.72, yaw: 0.18, pitch: -0.92, roll: 0.05, opacity: 0.96 },
            { scrollY: Math.max(h * 0.85, studioTop - 24), x: -0.35, y: 0.22, s: 0.54, yaw: 0.4, pitch: -0.25, roll: -0.06, opacity: 0 },
          ].sort((a, b) => a.scrollY - b.scrollY);
        };
        let cachedPoses = getPoses();

        const getTargetPose = (y: number) => {
          if (y <= cachedPoses[0].scrollY) return cachedPoses[0];
          const last = cachedPoses[cachedPoses.length - 1];
          if (y >= last.scrollY) return last;
          for (let i = 0; i < cachedPoses.length - 1; i++) {
            const a = cachedPoses[i], b = cachedPoses[i + 1];
            if (y >= a.scrollY && y <= b.scrollY) {
              const span = Math.max(1, b.scrollY - a.scrollY);
              const u = easeInOutCubic(clamp((y - a.scrollY) / span, 0, 1));
              return {
                x: a.x + (b.x - a.x) * u,
                y: a.y + (b.y - a.y) * u,
                s: a.s + (b.s - a.s) * u,
                yaw: a.yaw + (b.yaw - a.yaw) * u,
                pitch: a.pitch + (b.pitch - a.pitch) * u,
                roll: a.roll + (b.roll - a.roll) * u,
                opacity: a.opacity + (b.opacity - a.opacity) * u,
              };
            }
          }
          return last;
        };

        const cur = { ...getTargetPose(getScrollY()) };
        let lastTime = performance.now();
        let elapsed = 0;
        let lastScrollY = getScrollY();
        let scrollVel = 0;
        let turnYaw = 0;
        let turnPitch = 0;
        let turnRoll = 0;
        const fh = 2 * Math.tan((15 * Math.PI) / 180) * 10;

        const syncKoiCanvasFade = (sy: number) => {
          const h = window.innerHeight || 900;
          const fadeStart = h * 0.35;
          const fadeRange = Math.max(1, h * 0.52);
          const fade = clamp(1 - Math.max(0, sy - fadeStart) / fadeRange, 0, 1);
          canvas.style.opacity = String(fade);
          canvas.style.visibility = fade <= 0.01 ? 'hidden' : 'visible';
          return fade;
        };
        syncKoiCanvasFade(getScrollY());

        const tickKoi = (now: number) => {
          koiRaf = 0;
          if (disposed) return;
          const sy = getScrollY();
          const heroFade = syncKoiCanvasFade(sy);
          if (!document.hidden && heroFade > 0.01) {
            const dt = Math.min((now - lastTime) / 1000, 0.05);
            lastTime = now;
            elapsed += dt;
            // Gentle velocity clamping so rapid scrolling glides calmly without erratic tail/turn bursts
            const instantVel = clamp(dt > 0.0005 ? (sy - lastScrollY) / dt : 0, -1400, 1400);
            lastScrollY = sy;
            scrollVel += (instantVel - scrollVel) * Math.min(1, 5 * dt);
            const speedUp = Math.min(Math.abs(scrollVel) / 2200, 0.65);

            // Continuous idle swimming + scroll-induced acceleration
            swimUniforms.uTime.value += dt * (1.15 + speedUp * 0.85);
            swimUniforms.uAmp.value = 0.078 + 0.022 * speedUp;

            const tgt = getTargetPose(sy);
            const dx = tgt.x - cur.x;
            const dy = tgt.y - cur.y;
            const k = 1 - Math.exp(-2.4 * dt);
            cur.x += dx * k;
            cur.y += dy * k;
            cur.s += (tgt.s - cur.s) * k;
            cur.yaw += (tgt.yaw - cur.yaw) * k;
            cur.pitch += (tgt.pitch - cur.pitch) * k;
            cur.roll += (tgt.roll - cur.roll) * k;
            cur.opacity += (tgt.opacity - cur.opacity) * k;
            if (koiMat) koiMat.opacity = cur.opacity;

            // Subtle banking & nose steering along scroll arc
            const kTurn = 1 - Math.exp(-3.6 * dt);
            turnYaw += clamp(clamp(-dx * 0.38, -0.24, 0.24) - turnYaw, -0.06, 0.06) * kTurn;
            turnPitch += clamp(clamp(dy * 0.3, -0.18, 0.18) - turnPitch, -0.05, 0.05) * kTurn;
            turnRoll += clamp(clamp(dx * 0.22, -0.14, 0.14) - turnRoll, -0.04, 0.04) * kTurn;

            const aspect = window.innerWidth / Math.max(1, window.innerHeight);
            const fw = fh * aspect;
            // Subtle idle figure-8 drift so the Koi remains alive even when scrollY is stationary
            const idleX = Math.sin(0.55 * elapsed) * 0.03;
            const idleY = Math.sin(0.95 * elapsed) * 0.026;
            rig.position.set((cur.x + idleX) * fw * 0.5, (cur.y + idleY) * fh * 0.5, 0);
            const scale = cur.s * fh;
            body.scale.setScalar(scale);
            const wobbleRoll = Math.sin(0.8 * elapsed) * 0.048;
            const wobbleYaw = Math.sin(0.65 * elapsed) * 0.075;
            rig.rotation.set(
              cur.roll + turnRoll + wobbleRoll,
              cur.yaw + turnYaw + wobbleYaw,
              cur.pitch + turnPitch,
              'XYZ'
            );

            const kCam = 1 - Math.exp(-dt / 0.12);
            camera.rotation.y += (-pointer.tx * 0.01745 - camera.rotation.y) * kCam;
            camera.rotation.x += (pointer.ty * 0.01745 - camera.rotation.x) * kCam;

            koiRenderer.render(scene, camera);
          } else {
            lastTime = now;
          }
          koiRaf = requestAnimationFrame(tickKoi);
        };
        koiRaf = requestAnimationFrame(tickKoi);

        const onResizeKoi = () => {
          if (disposed || !koiRenderer) return;
          cachedPoses = getPoses();
          camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
          camera.updateProjectionMatrix();
          koiRenderer.setSize(window.innerWidth, window.innerHeight);
        };
        window.addEventListener('resize', onResizeKoi, { passive: true });
        let koiResizeObs: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined' && pageRef.current) {
          koiResizeObs = new ResizeObserver(() => {
            if (!disposed) cachedPoses = getPoses();
          });
          koiResizeObs.observe(pageRef.current);
        }
        let fontsCancelled = false;
        document.fonts?.ready?.then(() => {
          if (!disposed && !fontsCancelled) cachedPoses = getPoses();
        });
        koiCleanup = () => {
          fontsCancelled = true;
          window.removeEventListener('resize', onResizeKoi);
          koiResizeObs?.disconnect();
          koiGeom?.dispose?.();
          koiMat?.dispose?.();
          koiTex?.dispose?.();
          envTex?.dispose?.();
          pmrem.dispose();
        };
      } catch {
        // Degrade gracefully to day/violet/night backdrops
      }
    };

    const win = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId = 0;
    let timeoutId = 0;
    if (isDesktop && !reducedMotion) {
      timeoutId = window.setTimeout(() => {
        if (typeof win.requestIdleCallback === 'function') {
          idleId = win.requestIdleCallback(() => void initKoi(), { timeout: 1000 });
        } else {
          void initKoi();
        }
      }, 3000);
    }

    return () => {
      disposed = true;
      clearTimeout(nightBackdropTimer);
      if (idleId && win.cancelIdleCallback) win.cancelIdleCallback(idleId);
      if (timeoutId) clearTimeout(timeoutId);
      if (progScrollTimerRef.current) clearTimeout(progScrollTimerRef.current);
      if (revealFallbackTimer) clearTimeout(revealFallbackTimer);
      if (pondRaf) cancelAnimationFrame(pondRaf);
      if (koiRaf) cancelAnimationFrame(koiRaf);
      revealObserver?.disconnect();
      window.removeEventListener('scroll', updateCrossfade);
      document.removeEventListener('visibilitychange', updateCrossfade);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      if (resizePondListener) window.removeEventListener('resize', resizePondListener);
      if (gl) {
        if (pondBuf) gl.deleteBuffer(pondBuf);
        if (pondTex) gl.deleteTexture(pondTex);
        if (pondProg) gl.deleteProgram(pondProg);
      }
      koiCleanup?.();
      koiRenderer?.dispose?.();
      if (pondVideoRef.current) {
        pondVideoRef.current.pause();
        pondVideoRef.current.removeAttribute('src');
        pondVideoRef.current.load();
      }
      blobUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Keep active navigation pill and #end reading-mode flag synchronized with scroll position
  useEffect(() => {
    const ids = ['preview', 'features', 'workflow', 'plans'];
    const syncNav = () => {
      const sy = window.scrollY || document.documentElement.scrollTop || 0;
      const readingLine = sy + Math.min(160, (window.innerHeight || 900) * 0.25);
      const endEl = endRef.current;
      const endTop = endEl ? endEl.getBoundingClientRect().top + sy : Infinity;
      pageRef.current?.classList.toggle('nl-ending-reading', sy >= endTop - 80);

      let current = '';
      for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (el.getBoundingClientRect().top + sy <= readingLine) current = id;
      }
      setActiveNav(current);
    };
    syncNav();
    window.addEventListener('scroll', syncNav, { passive: true });
    window.addEventListener('resize', syncNav, { passive: true });
    return () => {
      window.removeEventListener('scroll', syncNav);
      window.removeEventListener('resize', syncNav);
    };
  }, []);

  const activeSamples = SAMPLE_FIXTURES[objective];
  const activeSample = activeSamples.find((s) => s.id === selectedCreatorId) ?? activeSamples[0];
  const memoryItems = t('fourMemory.memories', { returnObjects: true }) as Array<{
    code: string;
    name: string;
    tag: string;
    desc: string;
  }>;
  const activeMemoryItem = memoryItems.find((m) => m.code.toLowerCase() === activeMemory) ?? memoryItems[0];

  const filteredDiscovery = DISCOVERY_SAMPLES.filter((c) => {
    if (discPlatform !== 'ALL' && c.platform !== discPlatform) return false;
    if (discSource !== 'ALL' && c.sourceType !== discSource) return false;
    return true;
  });

  const allocatedM = DISCOVERY_SAMPLES.filter((c) => selectedMix.includes(c.id)).reduce((sum, c) => sum + c.rateM, 0);
  const remainingBudgetM = Number((budgetCapM - allocatedM).toFixed(1));
  const allocatedPct = Number(((allocatedM / budgetCapM) * 100).toFixed(1));

  // Shared-campaign synchronization: Counteroffer on Channel A (f1) + other selected channels against the same budgetCapM
  const baseRateM = 12;
  const otherAllocatedM = DISCOVERY_SAMPLES.filter((c) => c.id !== 'f1' && selectedMix.includes(c.id)).reduce(
    (sum, c) => sum + c.rateM,
    0
  );
  const counterDeltaPct = Number((((counterOfferM - baseRateM) / baseRateM) * 100).toFixed(1));
  const counterRemainingM = Number((budgetCapM - (counterOfferM + otherAllocatedM)).toFixed(1));
  const activeStage = LIFECYCLE_STAGES[activeStageIdx] ?? LIFECYCLE_STAGES[0];

  return (
    <MotionConfig reducedMotion="user">
      <div ref={pageRef} className="nl-page anim">
        {/* Original 171ac46 Fixed Scene Stack */}
        <div className="nl-scene" aria-hidden="true">
          <div ref={dayLayerRef} className="nl-scene-layer nl-layer-day">
            <video
              ref={pondVideoRef}
              className="nl-pond-video"
              src={POND_VIDEO_URL}
              poster="/auth-video-poster.webp"
              muted
              loop
              playsInline
              preload="metadata"
              crossOrigin="anonymous"
            />
            <canvas ref={pondCanvasRef} id="pondfx" className="nl-pondfx" />
          </div>
          <div ref={violetLayerRef} className="nl-scene-layer nl-layer-violet" />
          <div ref={nightLayerRef} className="nl-scene-layer nl-layer-night" />
          <canvas ref={koiCanvasRef} id="koifx" className="nl-koifx" />
        </div>

        <main className="nl-main">
          {/* Section 1: Original Hero + Glass Pill Nav + Official Brand & Slogan */}
          <section id="hero" data-scroll-section aria-label="Giới thiệu InfluencerMatch">
            <nav className="nl-nav" aria-label={isEn ? 'Main navigation' : 'Điều hướng chính'} data-in>
              <BrandLogo href="/" variant="cinematic" className="nl-logo" onClick={(e) => scrollToSection(e, 'top')} />

              <div className="nl-nav-center">
                {[
                  { id: 'preview', label: t('nav.aiPreview') },
                  { id: 'features', label: t('nav.discovery') },
                  { id: 'workflow', label: t('nav.lifecycle') },
                  { id: 'plans', label: t('nav.plans') },
                ].map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className={`nl-nav-item${activeNav === item.id ? ' is-active' : ''}`}
                    onClick={(e) => scrollToSection(e, item.id)}
                  >
                    {activeNav === item.id && (
                      <motion.span
                        layoutId="nl-nav-active-pill"
                        className="nl-nav-active-bg"
                        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      />
                    )}
                    <span className="nl-nav-item-label">{item.label}</span>
                  </a>
                ))}
              </div>

              <div className="nl-nav-right">
                <PreferenceControls compact />
                <details ref={mobileMenuRef} className="nl-mobile-menu">
                  <summary aria-label={t('common:actions.openMenu', { ns: 'common' })}>
                    <span aria-hidden="true">☰</span>
                  </summary>
                  <div>
                    <a href="#preview" onClick={(e) => scrollToSection(e, 'preview')}>{t('nav.aiPreview')}</a>
                    <a href="#features" onClick={(e) => scrollToSection(e, 'features')}>{t('nav.discovery')}</a>
                    <a href="#workflow" onClick={(e) => scrollToSection(e, 'workflow')}>{t('nav.lifecycle')}</a>
                    <a href="#plans" onClick={(e) => scrollToSection(e, 'plans')}>{t('nav.plans')}</a>
                    <Link to="/login">{t('nav.login')}</Link>
                    <Link to="/register">{t('nav.register')}</Link>
                  </div>
                </details>
                <Link to="/login" className="nl-nav-pill grey nl-nav-login">
                  {t('nav.login')}
                </Link>
                <Link to="/register" className="nl-nav-pill primary">
                  {isEn ? 'Register' : 'Đăng ký'}
                </Link>
              </div>
            </nav>

            <div className="nl-hero-stage">
              <div className="nl-hero-copy">
                <h1 className="nl-hero-h1">
                  <span className="nl-hero-line"><span data-in>{t('hero.line1')}</span></span>
                  <span className="nl-hero-line"><span data-in>{t('hero.line2')}</span></span>
                </h1>
                <p className="nl-hero-sub" data-in>{t('hero.subtitle')}</p>

                <div className="nl-hero-btns" data-in>
                  <Link to="/register" className="nl-btn fill nl-studio-btn-primary">
                    <span>{isEn ? 'Start — Free' : 'Bắt đầu — Miễn phí'}</span>
                    <ArrowRightSvg />
                  </Link>
                  <a href="#preview" className="nl-btn ghost nl-studio-btn-ghost" onClick={(e) => scrollToSection(e, 'preview')}>
                    <span>{t('hero.ctaPrimary')}</span>
                  </a>
                </div>
              </div>

              <button
                type="button"
                className="nl-scroll-hint"
                aria-label={t('hero.scrollCue')}
                onClick={scrollToStudio}
                data-in
              >
                <span>{isEn ? 'Explore platform' : 'Tìm hiểu nền tảng'}</span>
                <svg className="nl-scroll-arrow" viewBox="0 0 22 22" fill="none" aria-hidden="true">
                  <path d="M11 3 v15 M5 12 l6 6 6 -6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          </section>

          {/* Section 2: Studio Introduction */}
          <section ref={studioRef} id="studio" data-scroll-section aria-labelledby="landing-studio-title">
            <div className="nl-studio-content">
              <h2 id="landing-studio-title" className="nl-studio-h2 nl-reveal">
                {isEn ? 'Find suitable creators,' : 'Tìm nhà sáng tạo phù hợp,'}
                <br />
                <span className="nl-accent">
                  {isEn ? 'manage collaborations clearly.' : 'quản lý hợp tác rõ ràng.'}
                  <svg className="nl-studio-underline" viewBox="0 0 220 28" fill="none" aria-hidden="true">
                    <path d="M4 13C63-1 147-1 215 13M46 24C100 12 151 13 184 22" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                  </svg>
                </span>
              </h2>
              <p className="nl-lede nl-studio-lede nl-reveal">
                {isEn
                  ? 'Discover channels, inspect explainable match evidence, and track agreements from brief to acceptance.'
                  : 'Khám phá kênh, đối chiếu bằng chứng phù hợp và theo dõi hợp tác từ brief đến nghiệm thu.'}
              </p>
              <div className="nl-studio-btns nl-reveal">
                <Link to="/register" className="nl-btn fill">
                  <span>{isEn ? 'Start — Free' : 'Bắt đầu — miễn phí'}</span>
                  <ArrowRightSvg />
                </Link>
                <a href="#workflow" className="nl-btn ghost" onClick={(e) => scrollToSection(e, 'workflow')}>
                  <span>{isEn ? 'View workflow' : 'Xem quy trình'}</span>
                </a>
              </div>
            </div>
          </section>

          {/* Section 3: Connected Interactive AI Matching + Four-Memory SVG Pipeline */}
          <section id="preview" data-scroll-section className="nl-preview" aria-labelledby="landing-preview-title">
            <div ref={dashRef} id="dash" className="nl-reveal">
              <div className="nl-ai-wrap">
                <div className="nl-ai-head">
                  <div>
                    <h2 id="landing-preview-title" style={{ margin: 0, fontSize: 18, color: '#fff' }}>
                      {isEn ? 'Interactive Campaign Matching & Four-Memory' : 'Gợi ý AI & Mô hình Four-Memory'}
                    </h2>
                  </div>
                  <span className="nl-sim-pill">{t('preview.simBadge')}</span>
                </div>

                <div className="nl-ai-tabs" role="tablist" aria-label={t('preview.title')}>
                  {(['conversion', 'awareness', 'launch'] as ObjectiveKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={objective === key}
                      className={`nl-ai-tab${objective === key ? ' is-active' : ''}`}
                      onClick={() => {
                        setObjective(key);
                        setSelectedCreatorId(SAMPLE_FIXTURES[key][0].id);
                        setExpandedId(null);
                      }}
                    >
                      {t(`preview.objectives.${key}`)}
                    </button>
                  ))}
                </div>

                <div className="nl-ai-stage">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <div className="nl-ai-rows">
                      {activeSamples.map((item, idx) => {
                        const isExp = expandedId === item.id;
                        const isSel = activeSample.id === item.id;
                        return (
                          <motion.div
                            key={item.id}
                            layout
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                            className={`nl-ai-card${idx === 0 ? ' is-top' : ''}${isSel ? ' is-selected' : ''}`}
                            onClick={() => setSelectedCreatorId(item.id)}
                          >
                            <div className="nl-ai-card-top">
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', color: '#fff' }}>
                                  <span className="nl-ai-rank im-tabular">#{idx + 1}</span>
                                  <strong>{isEn ? item.nameEn : item.nameVi}</strong>
                                </div>
                                <div className="im-tabular" style={{ fontSize: 12.5, color: 'rgba(244,242,255,0.72)', marginTop: 2 }}>
                                  {item.platform} · {item.followers} · {isEn ? item.rateEn : item.rateVi}
                                </div>
                              </div>

                              <div className="nl-ai-plate im-tabular">
                                <strong>{item.score}<small style={{ fontSize: 11, opacity: 0.7 }}>/100</small></strong>
                                <span className={`nl-ai-conf ${item.strong ? 'is-strong' : 'is-moderate'}`}>
                                  {isEn ? item.confEn : item.confVi}
                                </span>
                              </div>
                            </div>

                            <p style={{ margin: '8px 0 0', fontSize: 13.5, color: 'rgba(244,242,255,0.88)' }}>
                              {isEn ? item.reasonEn : item.reasonVi}
                            </p>

                            <button
                              type="button"
                              className="nl-ai-toggle"
                              aria-expanded={isExp}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedCreatorId(item.id);
                                setExpandedId(isExp ? null : item.id);
                              }}
                            >
                              {isExp
                                ? (isEn ? 'Hide rationale ▴' : 'Thu gọn lý do ▴')
                                : (isEn ? 'Inspect rationale ▾' : 'Xem lý do chi tiết ▾')}
                            </button>

                            {isExp && (
                              <div className="nl-ai-drawer">
                                <div><span>{isEn ? 'Match highlight' : 'Điểm khớp chính'}</span><strong>{isEn ? item.fitEn : item.fitVi}</strong></div>
                                <div><span>{isEn ? 'Data source' : 'Nguồn dữ liệu'}</span><strong>{isEn ? item.sourceEn : item.sourceVi}</strong></div>
                                <div>
                                  <span>{isEn ? 'Score interpretation' : 'Ý nghĩa điểm'}</span>
                                  <strong>{isEn ? 'Criteria fit, not conversion odds' : 'Độ khớp tiêu chí, không phải tỷ lệ chốt'}</strong>
                                </div>
                              </div>
                            )}
                          </motion.div>
                        );
                      })}
                    </div>
                  </AnimatePresence>

                  {/* Connected SVG Four-Memory Pipeline */}
                  <div className="nl-m14-graph-panel" aria-label={isEn ? 'Four-Memory signal connection' : 'Luồng tín hiệu Four-Memory'}>
                    <div className="nl-m14-graph-head">
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: '#fff' }}>
                        {isEn ? activeSample.nameEn : activeSample.nameVi}
                      </span>
                      <span className={`nl-ai-conf ${activeSample.strong ? 'is-strong' : 'is-moderate'}`}>
                        {isEn ? activeSample.confEn : activeSample.confVi}
                      </span>
                    </div>

                    <svg className="nl-m14-svg" viewBox="0 0 360 176" role="img" aria-label="M1 to M4 TOPSIS MMR signal diagram">
                      {/* Animated SVG connections from M1–M4 to TOPSIS */}
                      {[
                        { key: 'm1' as MemoryCode, label: 'M1', y: 24, val: activeSample.signals.m1 },
                        { key: 'm2' as MemoryCode, label: 'M2', y: 64, val: activeSample.signals.m2 },
                        { key: 'm3' as MemoryCode, label: 'M3', y: 104, val: activeSample.signals.m3 },
                        { key: 'm4' as MemoryCode, label: 'M4', y: 144, val: activeSample.signals.m4 },
                      ].map((n) => {
                        const isNodeActive = activeMemory === n.key;
                        return (
                          <g key={n.key}>
                            <path
                              d={`M 98 ${n.y} C 154 ${n.y}, 158 84, 206 84`}
                              fill="none"
                              stroke={isNodeActive ? '#c4b5fd' : 'rgba(196,181,253,0.34)'}
                              strokeWidth={isNodeActive ? 2.2 : 1.3}
                              className="nl-m14-flow-line"
                            />
                            <rect
                              x="6"
                              y={n.y - 14}
                              width="92"
                              height="28"
                              rx="8"
                              fill={isNodeActive ? 'rgba(109, 40, 217, 0.56)' : 'rgba(255,255,255,0.06)'}
                              stroke={isNodeActive ? '#c4b5fd' : 'rgba(255,255,255,0.16)'}
                            />
                            <text x="16" y={n.y + 4} fill="#c4b5fd" fontSize="11" fontWeight="700">{n.label}</text>
                            <text x="86" y={n.y + 4} fill="#ffffff" fontSize="11" fontWeight="700" textAnchor="end">{n.val}</text>
                          </g>
                        );
                      })}

                      {/* TOPSIS -> MMR */}
                      <path
                        d="M 278 84 L 298 84"
                        fill="none"
                        stroke="#4ade80"
                        strokeWidth="2"
                        className="nl-m14-flow-line"
                      />
                      <rect x="206" y="54" width="72" height="60" rx="12" fill="rgba(109, 40, 217, 0.36)" stroke="rgba(196,181,253,0.65)" />
                      <text x="242" y="76" fill="#c4b5fd" fontSize="10" fontWeight="700" textAnchor="middle">TOPSIS</text>
                      <text x="242" y="98" fill="#ffffff" fontSize="17" fontWeight="700" textAnchor="middle">{activeSample.score}</text>

                      <rect x="298" y="60" width="56" height="48" rx="10" fill="rgba(33,107,80,0.32)" stroke="rgba(74,222,128,0.45)" />
                      <text x="326" y="81" fill="#4ade80" fontSize="10" fontWeight="700" textAnchor="middle">MMR</text>
                      <text x="326" y="96" fill="#ffffff" fontSize="10" fontWeight="600" textAnchor="middle">
                        {isEn ? 'Diverse' : 'Đa dạng'}
                      </text>
                    </svg>

                    <div className="nl-m14-pills" role="group" aria-label="M1-M4">
                      {(['m1', 'm2', 'm3', 'm4'] as MemoryCode[]).map((code) => (
                        <button
                          key={code}
                          type="button"
                          className={`nl-m14-pill-btn${activeMemory === code ? ' is-active' : ''}`}
                          onClick={() => setActiveMemory(code)}
                        >
                          {code.toUpperCase()} · {activeSample.signals[code]}
                        </button>
                      ))}
                    </div>

                    {activeMemoryItem && (
                      <div className="nl-m14-note">
                        <strong style={{ color: '#fff' }}>{activeMemoryItem.code} · {activeMemoryItem.name}: </strong>
                        <span>{activeMemoryItem.desc}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <span style={{ fontSize: 12, color: 'rgba(244,242,255,0.68)' }}>{t('preview.disclaimer')}</span>
                  <button type="button" className="nl-ai-toggle" aria-expanded={showTech} onClick={() => setShowTech((v) => !v)}>
                    {showTech ? t('fourMemory.techToggleHide') : t('fourMemory.techToggleShow')}
                  </button>
                </div>
                {showTech && (
                  <div style={{ fontSize: 12.5, color: 'rgba(244,242,255,0.84)', padding: '10px 14px', borderRadius: 10, background: 'rgba(255,255,255,0.06)' }}>
                    {isEn
                      ? 'TOPSIS computes Match Score from M1–M4; MMR performs subsequent diversity-aware reranking. Evidence Confidence stays distinct from Match Score.'
                      : 'TOPSIS tính Điểm phù hợp từ M1–M4; MMR tái xếp hạng đa dạng ở bước sau. Độ tin cậy bằng chứng tách riêng với Match Score.'}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Section 4: Interactive Creator Discovery + Commercial Intelligence (Budget & Counteroffer) */}
          <section ref={packsRef} id="features" data-scroll-section aria-labelledby="landing-features-title">
            <div className="nl-features-unified">
              <header className="nl-features-header nl-reveal">
                <div className="nl-studio-badge">
                  <span className="nl-studio-badge-sparkle">✦</span>
                  <span>{isEn ? 'Discovery & Commercial Intelligence' : 'Khám phá & Trí tuệ Thương mại'}</span>
                </div>
                <h2 id="landing-features-title" className="nl-packs-h2">
                  {isEn ? 'Inspect channels, ' : 'Đánh giá kênh, '}
                  <span className="nl-accent">{isEn ? 'optimize budgets.' : 'tối ưu ngân sách.'}</span>
                </h2>
                <p className="nl-lede nl-packs-lede">
                  {isEn
                    ? 'Compare OAuth-synced vs public sources, test Rate-Card allocation, and benchmark counteroffers.'
                    : 'Phân biệt nguồn OAuth với hồ sơ công khai, thử phân bổ theo Rate Card và đối chiếu đề xuất giá.'}
                </p>
              </header>

              <div className="nl-suite-stack nl-reveal">
                {/* Interactive Creator Discovery Showcase */}
                <div className="nl-disc-showcase">
                  <div className="nl-disc-toolbar">
                    <div>
                      <div className="nl-pack-eyebrow" style={{ marginBottom: 4 }}>
                        {isEn ? 'CREATOR DISCOVERY (SAMPLE)' : 'KHÁM PHÁ NHÀ SÁNG TẠO (MẪU)'}
                      </div>
                      <h3 style={{ margin: 0, fontSize: 17, color: '#fff' }}>
                        {isEn ? 'Filter by platform & data provenance' : 'Lọc theo nền tảng & tính minh bạch nguồn dữ liệu'}
                      </h3>
                    </div>

                    <div className="nl-disc-filters">
                      {(['ALL', 'TikTok', 'Facebook', 'Instagram'] as DiscoveryPlatform[]).map((p) => (
                        <button
                          key={p}
                          type="button"
                          className={`nl-disc-chip${discPlatform === p ? ' is-active' : ''}`}
                          onClick={() => setDiscPlatform(p)}
                        >
                          {p === 'ALL' ? (isEn ? 'All' : 'Tất cả') : p}
                        </button>
                      ))}
                      <button
                        type="button"
                        className={`nl-disc-chip${discSource === 'oauth' ? ' is-active' : ''}`}
                        onClick={() => setDiscSource((s) => (s === 'oauth' ? 'ALL' : 'oauth'))}
                      >
                        {isEn ? 'OAuth only' : 'Chỉ OAuth'}
                      </button>
                      <button
                        type="button"
                        className="nl-disc-chip"
                        onClick={() => setDiscView((v) => (v === 'grid' ? 'list' : 'grid'))}
                      >
                        {discView === 'grid' ? (isEn ? 'View: Grid' : 'Xem: Lưới') : (isEn ? 'View: List' : 'Xem: Danh sách')}
                      </button>
                    </div>
                  </div>

                  <div className={`nl-disc-grid${discView === 'list' ? ' is-list' : ''}`}>
                    <AnimatePresence initial={false}>
                      {filteredDiscovery.map((c) => (
                        <motion.div
                          key={c.id}
                          layout
                          initial={{ opacity: 0, scale: 0.97 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.97 }}
                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                          className="nl-disc-card"
                        >
                          <div className="nl-disc-card-body">
                            <strong style={{ color: '#fff', fontSize: 14, display: 'block' }}>
                              {isEn ? c.nameEn : c.nameVi}
                            </strong>
                            <div className="im-tabular" style={{ fontSize: 12.5, color: 'rgba(244,242,255,0.74)', marginTop: 4 }}>
                              {c.platform} · {c.followers} · {formatVnd(c.rateM, isEn)}
                            </div>
                          </div>
                          <div className="nl-disc-card-foot">
                            <span className={`nl-ai-conf ${c.strong ? 'is-strong' : 'is-moderate'}`}>
                              {isEn ? c.confEn : c.confVi}
                            </span>
                            <span className={`nl-disc-provenance ${c.sourceType === 'oauth' ? 'is-oauth' : 'is-public'}`}>
                              {c.sourceType === 'oauth'
                                ? (isEn ? 'OAuth synced' : 'Đồng bộ OAuth')
                                : (isEn ? 'Public snapshot' : 'Công khai mẫu')}
                            </span>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                </div>

                {/* Commercial Intelligence: Budget Optimizer & Counteroffer Advisor */}
                <div className="nl-comm-grid">
                  <div className="nl-comm-panel">
                    <div>
                      <div className="nl-pack-eyebrow">{isEn ? 'BUDGET OPTIMIZER (SAMPLE)' : 'BUDGET OPTIMIZER (MẪU)'}</div>
                      <h3 className="nl-pack-title" style={{ marginTop: 4 }}>
                        {isEn ? 'Interactive Rate-Card Allocation' : 'Thử phân bổ theo Rate Card'}
                      </h3>
                      <div className="nl-disc-filters" style={{ marginTop: 10 }}>
                        {[25, 35, 45].map((cap) => (
                          <button
                            key={cap}
                            type="button"
                            className={`nl-disc-chip im-tabular${budgetCapM === cap ? ' is-active' : ''}`}
                            onClick={() => setBudgetCapM(cap)}
                          >
                            {isEn ? `Cap ₫${cap}M` : `Trần ${cap}tr ₫`}
                          </button>
                        ))}
                      </div>
                      <div className="nl-disc-filters" style={{ marginTop: 8 }}>
                        {DISCOVERY_SAMPLES.map((c) => {
                          const on = selectedMix.includes(c.id);
                          return (
                            <button
                              key={c.id}
                              type="button"
                              className={`nl-disc-chip im-tabular${on ? ' is-active' : ''}`}
                              onClick={() =>
                                setSelectedMix((prev) =>
                                  prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                                )
                              }
                            >
                              {c.platform} ({c.rateM}M)
                            </button>
                          );
                        })}
                      </div>
                      <div className="nl-budget-bar" aria-hidden="true" style={{ marginTop: 14 }}>
                        <div
                          className="nl-budget-a"
                          style={{
                            width: `${Math.min(100, allocatedPct)}%`,
                            background: remainingBudgetM < 0 ? '#fbbf24' : '#a78bfa',
                          }}
                        />
                      </div>
                    </div>

                    <div className="nl-comm-metrics im-tabular">
                      <div>
                        <span>{isEn ? 'Allocated' : 'Đã phân bổ'}</span>
                        <strong>{formatVnd(allocatedM, isEn)} ({allocatedPct}%)</strong>
                      </div>
                      <div>
                        <span>{remainingBudgetM < 0 ? (isEn ? 'Over budget' : 'Vượt trần') : (isEn ? 'Remaining' : 'Còn lại')}</span>
                        <strong style={{ color: remainingBudgetM < 0 ? '#fbbf24' : '#ffffff' }}>
                          {formatVnd(Math.abs(remainingBudgetM), isEn)}
                        </strong>
                      </div>
                      <div>
                        <span>{isEn ? 'Status' : 'Trạng thái'}</span>
                        <strong style={{ color: remainingBudgetM >= 0 ? '#4ade80' : '#fbbf24' }}>
                          {remainingBudgetM >= 0 ? (isEn ? 'Within cap' : 'Trong hạn mức') : (isEn ? 'Over cap' : 'Vượt hạn mức')}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="nl-comm-panel">
                    <div>
                      <div className="nl-pack-eyebrow">{isEn ? 'COUNTEROFFER ADVISOR (SAMPLE)' : 'COUNTEROFFER ADVISOR (MẪU)'}</div>
                      <h3 className="nl-pack-title" style={{ marginTop: 4 }}>
                        {isEn ? 'Live Counteroffer Benchmark' : 'Đối chiếu đề xuất giá trực tiếp'}
                      </h3>
                      <p className="nl-pack-body" style={{ marginTop: 2, fontSize: 12.5 }}>
                        {isEn
                          ? `Channel A vs ₫12M Rate Card · Cap ₫${budgetCapM}M (+${formatVnd(otherAllocatedM, true)} mix).`
                          : `Kênh A vs Rate Card 12tr · Trần ${budgetCapM}tr (+${formatVnd(otherAllocatedM, false)} mix).`}
                      </p>
                      <div className="nl-disc-filters" style={{ marginTop: 10 }}>
                        {COUNTEROFFER_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            className={`nl-disc-chip im-tabular${counterOfferM === opt ? ' is-active' : ''}`}
                            onClick={() => setCounterOfferM(opt)}
                          >
                            {opt}M
                          </button>
                        ))}
                      </div>
                      <div className="nl-budget-bar" aria-hidden="true" style={{ marginTop: 14 }}>
                        <div className="nl-budget-a" style={{ width: `${Math.min(100, (baseRateM / budgetCapM) * 100)}%` }} />
                        <div
                          className="nl-budget-b"
                          style={{
                            width: `${Math.min(100, (Math.max(0, counterOfferM - baseRateM) / budgetCapM) * 100)}%`,
                            background: '#fbbf24',
                          }}
                        />
                      </div>
                    </div>

                    <div className="nl-comm-metrics im-tabular">
                      <div>
                        <span>{isEn ? 'Counteroffer' : 'Đề xuất mới'}</span>
                        <strong>{formatVnd(counterOfferM, isEn)} (+{counterDeltaPct}%)</strong>
                      </div>
                      <div>
                        <span>
                          {counterRemainingM < 0
                            ? (isEn ? `Over (₫${budgetCapM}M)` : `Vượt (trần ${budgetCapM}tr)`)
                            : (isEn ? `Remaining (₫${budgetCapM}M)` : `Dư (trần ${budgetCapM}tr)`)}
                        </span>
                        <strong style={{ color: counterRemainingM < 0 ? '#fbbf24' : '#ffffff' }}>
                          {formatVnd(Math.abs(counterRemainingM), isEn)}
                        </strong>
                      </div>
                      <div>
                        <span>{isEn ? 'Budget Check' : 'Kiểm tra'}</span>
                        <strong style={{ color: counterRemainingM >= 0 ? '#4ade80' : '#fbbf24' }}>
                          {counterRemainingM >= 0 ? (isEn ? 'Within budget' : 'Đủ ngân sách') : (isEn ? 'Needs trim' : 'Cần điều chỉnh')}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section 5: 8-Stage Connected Campaign Lifecycle */}
          <section id="workflow" data-scroll-section className="nl-workflow nl-collaboration" aria-labelledby="landing-workflow-title">
            <header className="nl-collaboration-header">
              <h2 id="landing-workflow-title" className="nl-packs-h2">
                {isEn ? 'Connected campaign ' : 'Quy trình hợp tác '}
                <span className="nl-accent">{isEn ? 'from brief to reporting.' : 'từ brief đến báo cáo.'}</span>
              </h2>
              <p className="nl-packs-lede">
                {isEn
                  ? '8 streamlined, transparent steps helping Brands and Creators collaborate effectively.'
                  : '8 bước tinh gọn, minh bạch, giúp Thương hiệu và Nhà sáng tạo phối hợp hiệu quả.'}
              </p>
            </header>

            <div className="nl-lifecycle-rail nl-reveal">
              <div className="nl-lifecycle-steps" role="tablist" aria-label={isEn ? 'Campaign lifecycle stages' : 'Các bước chu trình chiến dịch'}>
                {LIFECYCLE_STAGES.map((stage, idx) => (
                  <button
                    key={stage.id}
                    type="button"
                    role="tab"
                    aria-selected={activeStageIdx === idx}
                    className={`nl-lifecycle-step${activeStageIdx === idx ? ' is-active' : ''}`}
                    onClick={() => setActiveStageIdx(idx)}
                  >
                    <span className="nl-lifecycle-node" aria-hidden="true">
                      {idx === 0 && (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6M9 16h6"/></svg>
                      )}
                      {idx === 1 && (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
                      )}
                      {idx === 2 && (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 3v3M20.5 4.5h-3"/></svg>
                      )}
                      {idx === 3 && (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/></svg>
                      )}
                      {idx === 4 && (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/></svg>
                      )}
                      {idx === 5 && (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><polygon points="7 4 20 12 7 20 7 4"/></svg>
                      )}
                      {idx === 6 && (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m9 12 2 2 4-4"/><circle cx="12" cy="12" r="9"/></svg>
                      )}
                      {idx === 7 && (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v18h18"/><rect x="7" y="10" width="3" height="7" rx="0.5"/><rect x="12" y="6" width="3" height="11" rx="0.5"/><rect x="17" y="13" width="3" height="4" rx="0.5"/></svg>
                      )}
                    </span>
                    <span className="nl-lifecycle-step-num im-tabular">0{idx + 1}</span>
                    <span className="nl-lifecycle-step-name">{isEn ? stage.en : stage.vi}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="nl-lifecycle-roles nl-reveal">
              <div className="nl-lifecycle-role-box">
                <span className="nl-lifecycle-role-icon" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/></svg>
                </span>
                <div>
                  <strong>{isEn ? 'Brand Workspace' : 'Phía Thương hiệu'}</strong>
                  <p>{isEn ? activeStage.brandEn : activeStage.brandVi}</p>
                </div>
              </div>
              <div className="nl-lifecycle-role-box">
                <span className="nl-lifecycle-role-icon" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                </span>
                <div>
                  <strong>{isEn ? 'Creator Workspace' : 'Phía Nhà sáng tạo'}</strong>
                  <p>{isEn ? activeStage.creatorEn : activeStage.creatorVi}</p>
                </div>
              </div>
            </div>

            <div className="nl-lifecycle-ctas nl-reveal">
              <Link to="/register" className="nl-btn fill">{isEn ? 'Register Brand' : 'Đăng ký thương hiệu'} <ArrowRightSvg /></Link>
              <Link to="/login" className="nl-btn ghost">{isEn ? 'Creator Sign In' : 'Đăng nhập nhà sáng tạo'}</Link>
            </div>
          </section>

          {/* Section 6: Original #end with LandingPlans + Original Footer */}
          <section ref={endRef} id="end" data-scroll-section>
            <LandingPlans />

            <footer id="footer" className="nl-footer" aria-label={isEn ? 'Platform information and links' : 'Thông tin và liên kết nền tảng'}>
              <div className="nl-foot-grid">
                <div className="nl-foot-brand">
                  <BrandLogo href="/" variant="cinematic" className="nl-logo" onClick={(e) => scrollToSection(e, 'top')} />
                  <p className="nl-foot-tagline">{t('footer.tagline')}</p>
                </div>
                <div className="nl-foot-col">
                  <h4>{isEn ? 'Explore' : 'Khám phá'}</h4>
                  <ul>
                    <li><a href="#features" onClick={(e) => scrollToSection(e, 'features')}>{isEn ? 'Find creators' : 'Tìm nhà sáng tạo'}</a></li>
                    <li><a href="#preview" onClick={(e) => scrollToSection(e, 'preview')}>{isEn ? 'AI Matching Preview' : 'Gợi ý AI'}</a></li>
                    <li><a href="#workflow" onClick={(e) => scrollToSection(e, 'workflow')}>{isEn ? 'Workflow' : 'Quản lý hợp tác'}</a></li>
                  </ul>
                </div>
                <div className="nl-foot-col">
                  <h4>{isEn ? 'Legal' : 'Pháp lý'}</h4>
                  <ul>
                    <li><a href="/terms-of-service" target="_blank" rel="noopener noreferrer">{t('footer.terms')}</a></li>
                    <li><a href="/privacy-policy" target="_blank" rel="noopener noreferrer">{t('footer.privacy')}</a></li>
                  </ul>
                </div>
              </div>

              <div className="nl-foot-bottom">
                <span>© 2026 InfluencerMatch.</span>
              </div>
            </footer>
          </section>
        </main>
      </div>
    </MotionConfig>
  );
}
