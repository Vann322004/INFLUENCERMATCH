export interface Creator {
  id: string;
  name: string;
  username: string;
  avatar: string;
  isVerified: boolean;
  isSimilarFallback?: boolean;
  expansionReasons?: string[];
  campaignEligibility?: 'MEETS_REQUIREMENTS' | 'OUTSIDE_REQUIREMENTS' | 'INSUFFICIENT_DATA';
  eligibilityReasons?: string[];
  discoveryScope?: string;
  matchRate: number;
  matchLevel: 'high' | 'medium' | 'low';
  matchReason?: string;
  platforms: ('tiktok' | 'instagram' | 'facebook')[];
  categories: string[];
  sourceCategories?: string[];
  hasReportedEngagement?: boolean;
  hasReportedPrice?: boolean;
  bio: string;
  followers: string;
  followersCount: number;
  engagementRate: string;
  engagementValue: number;
  avgPrice: string;
  avgPriceValue: number;
  priceSource?: string;
  location: string;
  language?: string;
  saved?: boolean;
  freshnessStatus?: string | null;
  collectedAt?: string | null;
  observedAt?: string | null;
}

export interface BrandCampaignItem {
  targetCreatorCount?: number;
  id: string;
  name: string;
  imageUrl?: string | null;
  tag: string;
  target?: string;
  suggestedCategory?: string;
  budget?: string;
  targetAudience?: string;
  category?: string;
  channels?: string[];
  status?: string;
  productService?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  startDate?: string | null;
  requirements?: string;
  totalBudgetVnd?: number;
  followerMin?: number;
  followerMax?: number;
}

export interface DiscoveryCache {
  creators: Creator[];
  campaigns: BrandCampaignItem[];
  matchedCampaign: BrandCampaignItem | null;
  selectedCampaignId: string | null;
  categoriesList: string[];
  lastUpdated: number;
}

export const DOMAIN_CLUSTERS = {
  TECH: ['công nghệ', 'tech', 'sạc', 'điện tử', 'phụ kiện', 'laptop', 'điện thoại', 'máy tính', 'gadget', 'game', 'gaming', 'tai nghe', 'audio', 'số', 'thiết bị'],
  BEAUTY: ['mỹ phẩm', 'làm đẹp', 'skincare', 'chăm sóc da', 'son', 'makeup', 'trang điểm', 'nước hoa', 'dưỡng da'],
  FOOD: ['thực phẩm', 'ẩm thực', 'ăn uống', 'food', 'nấu ăn', 'quán', 'món ăn', 'đồ ăn', 'đầu bếp'],
  FASHION: ['thời trang', 'trang phục', 'quần áo', 'ootd', 'giày', 'sneaker', 'túi xách', 'outfit'],
  FITNESS: ['sức khỏe', 'thể thao', 'cơ bắp', 'fitness', 'gym', 'yoga', 'workout', 'thể hình'],
};

export const STOP_WORDS = new Set([
  'sản phẩm', 'chiến dịch', 'quảng bá', 'dự án', 'mục tiêu', 'phẩm', 'hàng',
  'thương hiệu', 'và', 'cho', 'của', 'với', 'trong', 'các', 'những', 'để', 'mới'
]);

