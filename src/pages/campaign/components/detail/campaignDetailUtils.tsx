import React from 'react';
import { Tag, Avatar } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { InstagramOutlined } from '@ant-design/icons';
import type { CampaignCreatorRow } from './campaignDetailTypes';

// ── Bộ chuyển dịch & chuẩn hóa Tiếng Việt / Tiếng Anh ──
export const translateObjective = (obj?: string, isEn = false): string => {
  if (!obj) return isEn ? 'Not set' : 'Chưa thiết lập';
  const upper = obj.toUpperCase();
  if (upper.includes('AWARE')) return isEn ? 'BRAND AWARENESS' : 'NHẬN DIỆN THƯƠNG HIỆU';
  if (upper === 'CONVERSION' || upper.includes('CONVERT') || upper.includes('SALE')) return isEn ? 'SALES CONVERSION' : 'CHUYỂN ĐỔI BÁN HÀNG';
  if (upper === 'TRAFFIC') return isEn ? 'TRAFFIC GROWTH' : 'TĂNG LƯỢT TRUY CẬP';
  if (upper.includes('ENGAGE')) return isEn ? 'ENGAGEMENT' : 'TĂNG TƯƠNG TÁC';
  if (upper.includes('CONSIDER')) return isEn ? 'CONSIDERATION' : 'CÂN NHẮC MUA HÀNG';
  return obj;
};

const NICHE_CODE_VI: Record<string, string> = {
  FOOD: 'Ẩm thực', BEAUTY: 'Làm đẹp', SKINCARE: 'Chăm sóc da', MAKEUP: 'Trang điểm',
  HAIRCARE: 'Chăm sóc tóc', HAIR_CARE: 'Chăm sóc tóc', FRAGRANCE: 'Nước hoa',
  NAIL_ART: 'Chăm sóc móng', COSMETIC_TATTOO: 'Phun xăm thẩm mỹ', LIP_SWATCH: 'Son môi',
  COSMETICS_REVIEW: 'Review mỹ phẩm', FASHION: 'Thời trang', LIFESTYLE: 'Phong cách sống',
  TECH: 'Công nghệ', TECHNOLOGY: 'Công nghệ', GAMING: 'Gaming', TRAVEL: 'Du lịch',
  FITNESS: 'Thể thao & Fitness', HEALTH: 'Sức khỏe', AUTOMOTIVE: 'Ô tô & Xe máy',
  MOM_BABY: 'Mẹ & Bé', MOTHER_BABY: 'Mẹ & Bé', PERSONAL_CARE: 'Chăm sóc cá nhân',
  FOOD_BEVERAGE: 'Ẩm thực & Đồ uống', SPORTS: 'Thể thao', HOME: 'Gia dụng',
  EDUCATION: 'Giáo dục', FINANCE: 'Tài chính', ENTERTAINMENT: 'Giải trí', PETS: 'Thú cưng',
  UNKNOWN: 'Chưa phân loại', GENERAL: 'Tổng hợp',
};

const NICHE_CODE_EN: Record<string, string> = {
  FOOD: 'Food & Beverage', BEAUTY: 'Beauty', SKINCARE: 'Skincare', MAKEUP: 'Makeup',
  HAIRCARE: 'Haircare', HAIR_CARE: 'Haircare', FRAGRANCE: 'Fragrance',
  NAIL_ART: 'Nail Art', COSMETIC_TATTOO: 'Cosmetic Tattoo', LIP_SWATCH: 'Lip Swatch',
  COSMETICS_REVIEW: 'Cosmetics Review', FASHION: 'Fashion', LIFESTYLE: 'Lifestyle',
  TECH: 'Technology', TECHNOLOGY: 'Technology', GAMING: 'Gaming', TRAVEL: 'Travel',
  FITNESS: 'Sports & Fitness', HEALTH: 'Health & Wellness', AUTOMOTIVE: 'Automotive',
  MOM_BABY: 'Mom & Baby', MOTHER_BABY: 'Mom & Baby', PERSONAL_CARE: 'Personal Care',
  FOOD_BEVERAGE: 'Food & Beverage', SPORTS: 'Sports', HOME: 'Home & Living',
  EDUCATION: 'Education', FINANCE: 'Finance', ENTERTAINMENT: 'Entertainment', PETS: 'Pets',
  UNKNOWN: 'Unclassified', GENERAL: 'General',
};

export const translateNiche = (niche?: string, isEn = false): string => {
  if (!niche) return '';
  const code = niche.trim().toUpperCase().replace(/[\s-]+/g, '_');
  const exact = isEn ? NICHE_CODE_EN[code] : NICHE_CODE_VI[code];
  if (exact) return exact;
  const lower = niche.toLowerCase();
  if (lower.includes('beauty') || lower.includes('mỹ phẩm') || lower.includes('làm đẹp')) return isEn ? 'Beauty' : 'Làm đẹp';
  if (lower.includes('skin') || lower.includes('chăm sóc da')) return isEn ? 'Skincare' : 'Chăm sóc da';
  if (lower.includes('lifestyle') || lower.includes('phong cách') || lower.includes('đời sống')) return isEn ? 'Lifestyle' : 'Phong cách sống';
  if (lower.includes('fashion') || lower.includes('thời trang')) return isEn ? 'Fashion' : 'Thời trang';
  if (lower.includes('food') || lower.includes('ẩm thực') || lower.includes('ăn uống')) return isEn ? 'Food & Beverage' : 'Ẩm thực';
  if (lower.includes('tech') || lower.includes('công nghệ')) return isEn ? 'Technology' : 'Công nghệ';
  if (lower.includes('travel') || lower.includes('du lịch')) return isEn ? 'Travel' : 'Du lịch';
  if (lower.includes('fitness') || lower.includes('thể thao')) return isEn ? 'Sports & Fitness' : 'Thể thao & Fitness';
  if (lower.includes('family') || lower.includes('mẹ bé') || lower.includes('mẹ & bé') || lower.includes('mother')) return isEn ? 'Mom & Baby' : 'Mẹ & Bé';
  if (lower.includes('home') || lower.includes('gia dụng') || lower.includes('nhà cửa')) return isEn ? 'Home & Living' : 'Gia dụng';
  if (lower.includes('entertain') || lower.includes('giải trí')) return isEn ? 'Entertainment' : 'Giải trí';
  if (lower.trim() === 'unknown') return isEn ? 'Unclassified' : 'Chưa phân loại';
  return niche;
};

export const getNicheClass = (niche?: string): string => {
  if (!niche) return '';
  const lower = niche.toLowerCase();
  if (lower.includes('beauty') || lower.includes('làm đẹp')) return 'beauty';
  if (lower.includes('skin') || lower.includes('da')) return 'skincare';
  if (lower.includes('life') || lower.includes('sống')) return 'lifestyle';
  if (lower.includes('fashion') || lower.includes('thời trang')) return 'fashion';
  if (lower.includes('tech') || lower.includes('công nghệ')) return 'tech';
  return '';
};


export const PlatformBrandChip: React.FC<{ platform: string; showLabel?: boolean }> = ({
  platform,
  showLabel = true,
}) => {
  const u = String(platform || '').toUpperCase();
  const label = ({ TIKTOK: 'TikTok', INSTAGRAM: 'Instagram', FACEBOOK: 'Facebook' } as Record<string, string>)[u] || 'Khác';
  const cls = u === 'TIKTOK' ? 'is-tiktok' : u === 'INSTAGRAM' ? 'is-instagram' : u === 'FACEBOOK' ? 'is-facebook' : '';
  return (
    <span className="cdetail-plat-pill">
      <span className={`cdetail-plat-badge ${cls}`} aria-hidden="true">
        {u === 'TIKTOK' ? (
          <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
            <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z" />
          </svg>
        ) : u === 'INSTAGRAM' ? (
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
            <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
            <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
          </svg>
        ) : u === 'FACEBOOK' ? (
          <span style={{ fontWeight: 800, fontSize: 10, lineHeight: 1 }}>f</span>
        ) : (
          u.slice(0, 2)
        )}
      </span>
      {showLabel && <span>{label}</span>}
    </span>
  );
};

export const getStageInfo = (stage?: string) => {
  switch (stage) {
    case 'OUTREACHED':
      return { text: 'Đã gửi lời mời', color: '#F59E0B', deliverable: 'Chờ Nhà sáng tạo phản hồi', delColor: 'gold' };
    case 'REPLIED':
      return { text: 'Đã phản hồi', color: '#0284C7', deliverable: 'Đang thảo luận', delColor: 'cyan' };
    case 'NEGOTIATING':
      return { text: 'Đang đàm phán', color: '#7C3AED', deliverable: 'Thương lượng cát-xê', delColor: 'blue' };
    case 'AGREED':
    case 'CONTRACT_SIGNED':
      return { text: 'Đã ký hợp đồng', color: '#10B981', deliverable: 'Đã chốt hợp tác', delColor: 'green' };
    case 'CONTENT_PENDING':
      return { text: 'Đang chờ nội dung', color: '#7C3AED', deliverable: 'Đang sản xuất video', delColor: 'purple' };
    case 'CONTENT_APPROVED':
      return { text: 'Nội dung đã duyệt', color: '#10B981', deliverable: 'Sẵn sàng đăng bài', delColor: 'green' };
    case 'POSTED':
      return { text: 'Đã lên bài', color: '#059669', deliverable: 'Đang đo lường KPI', delColor: 'green' };
    case 'PAID':
    case 'COMPLETED':
      return { text: 'Đã hoàn tất', color: '#10B981', deliverable: 'Đã nghiệm thu', delColor: 'green' };
    case 'REJECTED':
    case 'NOT_INTERESTED':
      return { text: 'Từ chối', color: '#EF4444', deliverable: 'Dừng hợp tác', delColor: 'red' };
    default:
      return { text: stage || 'Đang kết nối', color: '#7C3AED', deliverable: 'Đang triển khai', delColor: 'blue' };
  }
};

// Global In-Memory Cache (loại bỏ hoàn toàn reload flash và giật lag khi chuyển trang qua lại)


export const getCreatorTableColumns = (): ColumnsType<CampaignCreatorRow> => [
  {
    title: 'Nhà sáng tạo',
    dataIndex: 'name',
    key: 'name',
    render: (text, record) => (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Avatar src={record.avatar} size={40} />
        <div>
          <div style={{ fontWeight: 700, color: '#0F172A', fontSize: 13 }}>{text}</div>
          <div style={{ fontSize: 12, color: '#64748B' }}>{record.username}</div>
        </div>
      </div>
    ),
  },
  {
    title: 'Nền tảng',
    dataIndex: 'platform',
    key: 'platform',
    render: (platform) => {
      const isTikTok = platform === 'tiktok';
      return (
        <span className={`cdetail-platform-badge ${isTikTok ? 'tiktok' : ''}`}>
          {isTikTok ? (
            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z" />
            </svg>
          ) : platform === 'instagram' ? (
            <InstagramOutlined style={{ fontSize: 12, color: '#E1306C' }} />
          ) : null}
          {platform.toUpperCase()}
        </span>
      );
    },
  },
  {
    title: 'Người theo dõi',
    dataIndex: 'followers',
    key: 'followers',
    render: (val) => <span style={{ fontWeight: 700, color: '#0F172A' }}>{val}</span>,
  },
  {
    title: 'Chi phí thỏa thuận',
    dataIndex: 'fee',
    key: 'fee',
    render: (val) => <span style={{ fontWeight: 700, color: '#6D28D9' }}>{val}</span>,
  },
  {
    title: 'Tiến độ hợp tác',
    dataIndex: 'stageText',
    key: 'stageText',
    render: (text) => (
      <span className="cdetail-creator-status confirmed">{text}</span>
    ),
  },
  {
    title: 'Nội dung cam kết',
    dataIndex: 'deliverableStatus',
    key: 'deliverableStatus',
    render: (text, record) => <Tag color={record.deliverableColor}>{text}</Tag>,
  },
];
