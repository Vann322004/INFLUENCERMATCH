import type { Creator, BrandCampaignItem, DiscoveryCache } from './types';
import { DOMAIN_CLUSTERS, STOP_WORDS } from './types';
import type { CampaignResponse } from '../../../../types/api/campaign.types';

// Stock photos and generated placeholders are not channel profile photos.
export const creatorProfileImage = (value: unknown): string => {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value.trim(), window.location.origin);
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    const placeholders = ['ui-avatars.com', 'unsplash.com', 'pravatar.cc', 'randomuser.me'];
    if (placeholders.some(host => url.hostname === host || url.hostname.endsWith('.' + host))) return '';
    // Signed TikTok CDN URLs cannot be renewed by the browser. Avoid requesting
    // already-expired images; CreatorAvatar renders local initials instead.
    if (url.hostname === 'tiktokcdn.com' || url.hostname.endsWith('.tiktokcdn.com')) {
      const expires = url.searchParams.get('x-expires');
      if (expires && /^\d+$/.test(expires) && Number(expires) <= Date.now() / 1000) return '';
    }
    return url.href;
  } catch { return ''; }
};

const NICHE_LABELS_VI: Record<string, string> = {
  FOOD: 'Ẩm thực',
  BEAUTY: 'Làm đẹp',
  SKINCARE: 'Chăm sóc da',
  MAKEUP: 'Trang điểm',
  HAIRCARE: 'Chăm sóc tóc',
  HAIR_CARE: 'Chăm sóc tóc',
  FRAGRANCE: 'Nước hoa',
  NAIL_ART: 'Chăm sóc móng',
  COSMETIC_TATTOO: 'Phun xăm thẩm mỹ',
  LIP_SWATCH: 'Son môi',
  COSMETICS_REVIEW: 'Review mỹ phẩm',
  FASHION: 'Thời trang',
  LIFESTYLE: 'Đời sống',
  TECH: 'Công nghệ',
  TECHNOLOGY: 'Công nghệ',
  GAMING: 'Gaming',
  TRAVEL: 'Du lịch',
  FITNESS: 'Thể thao & Sức khỏe',
  HEALTH: 'Sức khỏe',
  AUTOMOTIVE: 'Ô tô & Xe máy',
  MOM_BABY: 'Mẹ & Bé',
  MOTHER_BABY: 'Mẹ & Bé',
  PERSONAL_CARE: 'Chăm sóc cá nhân',
  FOOD_BEVERAGE: 'Ẩm thực & Đồ uống',
  SPORTS: 'Thể thao',
  HOME: 'Gia dụng & Nhà cửa',
  EDUCATION: 'Giáo dục',
  FINANCE: 'Tài chính',
  ENTERTAINMENT: 'Giải trí',
  PETS: 'Thú cưng',
};

const NICHE_LABELS_EN: Record<string, string> = {
  FOOD: 'Food & Beverage',
  BEAUTY: 'Beauty',
  SKINCARE: 'Skincare',
  MAKEUP: 'Makeup',
  HAIRCARE: 'Haircare',
  HAIR_CARE: 'Haircare',
  FRAGRANCE: 'Fragrance',
  NAIL_ART: 'Nail Art',
  COSMETIC_TATTOO: 'Cosmetic Tattoo',
  LIP_SWATCH: 'Lip Swatch',
  COSMETICS_REVIEW: 'Cosmetics Review',
  FASHION: 'Fashion',
  LIFESTYLE: 'Lifestyle',
  TECH: 'Technology',
  TECHNOLOGY: 'Technology',
  GAMING: 'Gaming',
  TRAVEL: 'Travel',
  FITNESS: 'Fitness & Health',
  HEALTH: 'Health & Wellness',
  AUTOMOTIVE: 'Automotive',
  MOM_BABY: 'Mom & Baby',
  MOTHER_BABY: 'Mom & Baby',
  PERSONAL_CARE: 'Personal Care',
  FOOD_BEVERAGE: 'Food & Beverage',
  SPORTS: 'Sports',
  HOME: 'Home & Living',
  EDUCATION: 'Education',
  FINANCE: 'Finance',
  ENTERTAINMENT: 'Entertainment',
  PETS: 'Pets',
};

const NICHE_ALIAS_TO_CODE: Record<string, string> = {
  'ẩm thực': 'FOOD',
  'thực phẩm': 'FOOD',
  'ẩm thực & nhà hàng': 'FOOD',
  'review đồ ăn': 'FOOD',
  'review đồ ăn vặt và gia dụng': 'FOOD',
  'food': 'FOOD',
  'food & beverage': 'FOOD_BEVERAGE',
  'làm đẹp': 'BEAUTY',
  'mỹ phẩm': 'BEAUTY',
  'mỹ phẩm & làm đẹp': 'BEAUTY',
  'làm đẹp & mỹ phẩm': 'BEAUTY',
  'chăm sóc da & làm đẹp': 'BEAUTY',
  'sức khỏe và làm đẹp': 'BEAUTY',
  'chăm sóc cá nhân và đời sống': 'BEAUTY',
  'chăm sóc cá nhân': 'PERSONAL_CARE',
  'beauty': 'BEAUTY',
  'cosmetics': 'BEAUTY',
  'chăm sóc da': 'SKINCARE',
  'chăm sóc da mặt': 'SKINCARE',
  'dưỡng da': 'SKINCARE',
  'skincare': 'SKINCARE',
  'trang điểm': 'MAKEUP',
  'makeup': 'MAKEUP',
  'chăm sóc tóc': 'HAIRCARE',
  'chăm sóc và tạo kiểu tóc': 'HAIRCARE',
  'haircare': 'HAIRCARE',
  'hair care': 'HAIRCARE',
  'nước hoa': 'FRAGRANCE',
  'nước hoa và xịt thơm': 'FRAGRANCE',
  'fragrance': 'FRAGRANCE',
  'perfume': 'FRAGRANCE',
  'làm móng': 'NAIL_ART',
  'chăm sóc và trang trí móng': 'NAIL_ART',
  'nail art': 'NAIL_ART',
  'nails': 'NAIL_ART',
  'phun xăm thẩm mỹ': 'COSMETIC_TATTOO',
  'cosmetic tattoo': 'COSMETIC_TATTOO',
  'son môi và thử màu son': 'LIP_SWATCH',
  'lip swatch': 'LIP_SWATCH',
  'review mỹ phẩm': 'COSMETICS_REVIEW',
  'cosmetics review': 'COSMETICS_REVIEW',
  'thời trang': 'FASHION',
  'trang phục': 'FASHION',
  'fashion': 'FASHION',
  'đời sống': 'LIFESTYLE',
  'phong cách sống': 'LIFESTYLE',
  'lối sống & sáng tạo': 'LIFESTYLE',
  'chăm sóc gia đình': 'LIFESTYLE',
  'review chân thực': 'LIFESTYLE',
  'đánh giá sản phẩm': 'LIFESTYLE',
  'lifestyle': 'LIFESTYLE',
  'công nghệ': 'TECH',
  'công nghệ & điện thoại / pc': 'TECH',
  'đánh giá công nghệ': 'TECH',
  'điện tử': 'TECH',
  'tech': 'TECH',
  'technology': 'TECH',
  'gia dụng': 'HOME',
  'đồ gia dụng': 'HOME',
  'đồ gia dụng thông minh': 'HOME',
  'đồ gia dụng & săn sale': 'HOME',
  'đánh giá đồ gia dụng và phụ kiện': 'HOME',
  'home': 'HOME',
  'home & living': 'HOME',
  'thú cưng': 'PETS',
  'chăm sóc thú cưng': 'PETS',
  'pets': 'PETS',
  'sức khỏe': 'HEALTH',
  'health': 'HEALTH',
  'mẹ & bé': 'MOTHER_BABY',
  'mẹ và bé': 'MOTHER_BABY',
  'mom & baby': 'MOTHER_BABY',
  'du lịch': 'TRAVEL',
  'du lịch & trải nghiệm': 'TRAVEL',
  'travel': 'TRAVEL',
  'giải trí': 'ENTERTAINMENT',
  'giải trí, đời sống': 'ENTERTAINMENT',
  'truyền thông & giải trí': 'ENTERTAINMENT',
  'entertainment': 'ENTERTAINMENT',
  'giáo dục': 'EDUCATION',
  'đồ dùng học tập': 'EDUCATION',
  'education': 'EDUCATION',
  'thể thao': 'SPORTS',
  'sports': 'SPORTS',
  'game': 'GAMING',
  'gaming': 'GAMING',
  'ô tô': 'AUTOMOTIVE',
  'xe cộ': 'AUTOMOTIVE',
  'automotive': 'AUTOMOTIVE',
  'tài chính': 'FINANCE',
  'finance': 'FINANCE',
};

const isEnglishDocument = (): boolean =>
  typeof document !== 'undefined' && document.documentElement.lang?.toLowerCase().startsWith('en');

/**
 * Translates a canonical niche/category code (or legacy alias) into the active UI language.
 */
export const formatCreatorNicheLabel = (val: string, isEn = isEnglishDocument()): string => {
  const trimmed = String(val || '').trim();
  if (!trimmed) return '';
  const codeFromCode = trimmed.toUpperCase().replace(/\s+/g, '_');
  const resolvedCode = NICHE_LABELS_VI[codeFromCode]
    ? codeFromCode
    : NICHE_ALIAS_TO_CODE[trimmed.toLowerCase()];
  if (resolvedCode) {
    return (isEn ? NICHE_LABELS_EN[resolvedCode] : NICHE_LABELS_VI[resolvedCode]) ?? trimmed;
  }
  return trimmed;
};

// Hàm chuyển đổi Creator từ Backend sang format hiển thị trên giao diện
export const mapApiCreatorToUi = (item: any): Creator => {
  const followersNum = item.followers ?? item.follower_count ?? item.followerCount ?? item.followersCount ?? 0;
  const followersText = followersNum >= 1_000_000
    ? `${(followersNum / 1_000_000).toFixed(1)}M`
    : followersNum >= 1_000
    ? `${Math.round(followersNum / 1_000)}K`
    : `${followersNum}`;

  const platformRaw = (item.platform?.toLowerCase() || 'tiktok');
  const platformLower = (platformRaw === 'instagram' || platformRaw === 'facebook')
    ? (platformRaw as 'tiktok' | 'instagram' | 'facebook')
    : 'tiktok';
  
  // Chuẩn hóa engagementRate: Backend/crawler lưu dạng số thập phân tỷ lệ (ví dụ 0.0489 = 4.89%)
  const rawEng = item.engagementRate ?? item.engagement_rate ?? item.engagementValue;
  let engVal = 0;
  if (typeof rawEng === 'number' && !isNaN(rawEng)) {
    if (rawEng > 0 && rawEng <= 1) {
      engVal = Number((rawEng * 100).toFixed(2));
    } else if (rawEng > 100) {
      engVal = Number((rawEng / 10).toFixed(2));
    } else {
      engVal = Number(rawEng.toFixed(2));
    }
  }

  // Tính ước lượng giá dựa theo quy mô follower thực tế thay vì mock $800
  const rawPrice = item.avgPriceValue ?? item.price ?? item.estimatedFee ?? item.estimated_fee;
  const hasReportedPrice = typeof rawPrice === 'number' && Number.isFinite(rawPrice) && rawPrice >= 0;
  const priceVal = hasReportedPrice ? rawPrice : 0;
  const hasReportedEngagement = typeof rawEng === 'number' && Number.isFinite(rawEng);

  const cleanUsername = (item.userName || item.user_name || item.username || '').replace(/^@+/, '');
  const cleanName = item.displayName || item.display_name || item.name || cleanUsername || 'Creator';
  const avatarRaw = item.avatarUrl || item.avatar_url || item.avatar;
  const avatarUrl = creatorProfileImage(avatarRaw);
  const isVerified = Boolean(item.verifiedByInfluencerMatch ?? item.verified ?? item.is_verified ?? item.isVerified);
  const expansionReasons: string[] = Array.isArray(item.expansionReasons)
    ? item.expansionReasons.filter((r: unknown): r is string => typeof r === 'string' && r.trim().length > 0)
    : [];
  const isSimilarFallback = Boolean(
    item.isSimilarFallback ?? item.isExpandedMatch ?? item.is_fallback ?? item.expandedMatch
  ) || expansionReasons.length > 0;
  const expansionReasonLabels: Record<string, string> = {
    LOCATION: 'Mở rộng khu vực',
    FOLLOWERS: 'Mở rộng tệp follower (±20%)',
    TOPIC: 'Mở rộng chủ đề liên quan',
    PLATFORM_MISMATCH: 'Khác nền tảng yêu cầu',
    OUTSIDE_FOLLOWER_RANGE: 'Ngoài khoảng follower yêu cầu',
    EXCLUDED_BY_FEEDBACK: 'Thuộc danh sách loại trừ của chiến dịch',
    MISSING_PLATFORM: 'Chưa xác định nền tảng',
    MISSING_FOLLOWERS: 'Chưa có số liệu follower',
  };
  const fallbackReasonText = expansionReasons.map(code => expansionReasonLabels[code] ?? code).join(' · ');
  const priceSource = item.priceSource || item.feeSource || item.fee_source || (item.rateCard ? 'RATE_CARD' : 'ESTIMATED');

  const cleanNiche = item.niche && String(item.niche).toUpperCase() !== 'UNKNOWN' && String(item.niche).trim() !== ''
    ? String(item.niche)
    : 'LIFESTYLE';

  // Tách ngành hàng nếu có dấu phẩy hoặc chấm phẩy thành các tag riêng biệt
  const rawParsed = cleanNiche
    .split(/[,;]/)
    .map((s: string) => formatCreatorNicheLabel(s))
    .filter(Boolean);
  let categoriesList = rawParsed.length > 0 ? rawParsed : [formatCreatorNicheLabel(cleanNiche)];

  // Làm sạch các tag rác: nếu KOC là Nông sản / Thực phẩm / Mẹ & Bé / Làm đẹp nhưng bị gắn nhầm "Điện tử"
  const textProfile = `${cleanName} ${cleanUsername} ${cleanNiche} ${item.contentSummary || ''}`.toLowerCase();
  const isFoodNiche = /nông sản|thực phẩm|ẩm thực|nấu ăn|đặc sản|ăn vặt/i.test(textProfile);
  const isBeautyNiche = /mỹ phẩm|làm đẹp|skincare|son|makeup|dưỡng da|chăm sóc da/i.test(textProfile);
  const isMomBabyNiche = /mẹ và bé|bỉm|sữa|trẻ em|gia đình/i.test(textProfile);

  if (isFoodNiche) {
    categoriesList = categoriesList.filter((c) => !/điện tử|tech|công nghệ|thiết bị/i.test(c));
    if (!categoriesList.some((c) => /thực phẩm|ẩm thực|nông sản/i.test(c))) categoriesList.unshift('Thực phẩm & Nông sản');
  } else if (isBeautyNiche) {
    categoriesList = categoriesList.filter((c) => !/điện tử|tech|công nghệ|gia dụng/i.test(c));
    if (!categoriesList.some((c) => /mỹ phẩm|làm đẹp/i.test(c))) categoriesList.unshift('Mỹ phẩm & Làm đẹp');
  } else if (isMomBabyNiche) {
    categoriesList = categoriesList.filter((c) => !/điện tử|tech|công nghệ/i.test(c));
    if (!categoriesList.some((c) => /mẹ và bé/i.test(c))) categoriesList.unshift('Mẹ và Bé');
  }

  const cleanBio = typeof item.bio === 'string' ? item.bio.trim() : '';

  return {
    id: item.creatorId || item.id || item.creator_id || cleanUsername,
    name: cleanName,
    username: cleanUsername,
    avatar: avatarUrl,
    isVerified,
    isSimilarFallback,
    expansionReasons,
    campaignEligibility: item.campaignEligibility || 'MEETS_REQUIREMENTS',
    eligibilityReasons: Array.isArray(item.eligibilityReasons) ? item.eligibilityReasons.map(String) : [],
    discoveryScope: item.discoveryScope || undefined,
    matchRate: 0,
    matchLevel: 'medium',
    matchReason: formatMatchReasonText(
      item.reason || item.matchReason || fallbackReasonText,
      Array.isArray(item.eligibilityReasons) ? item.eligibilityReasons.map(String) : [],
      item.campaignEligibility,
    ),
    platforms: [platformLower],
    categories: categoriesList.slice(0, 3),
    sourceCategories: String(item.niche || item.category || '').split(/[,;]/).map(value => value.trim()).filter(Boolean),
    hasReportedEngagement,
    hasReportedPrice,
    bio: cleanBio,
    followers: followersText,
    followersCount: followersNum,
    engagementRate: hasReportedEngagement ? `${engVal}%` : 'Chưa có',
    engagementValue: engVal,
    avgPrice: hasReportedPrice ? `$${priceVal.toLocaleString()}` : 'Chưa có',
    avgPriceValue: priceVal,
    priceSource,
    location: item.location || 'Việt Nam',
    language: 'vi',
    saved: false,
      freshnessStatus: item.freshnessStatus ?? null,
      collectedAt: item.collectedAt ?? null,
      observedAt: item.observedAt ?? null,
  };
};

export const formatEligibilityReasons = (reasons?: string[]): string => {
  if (!reasons || reasons.length === 0) return '';
  const labels: Record<string, string> = {
    PLATFORM_MISMATCH: 'Khác nền tảng yêu cầu',
    OUTSIDE_FOLLOWER_RANGE: 'Ngoài khoảng follower yêu cầu',
    EXCLUDED_BY_FEEDBACK: 'Thuộc danh sách loại trừ của chiến dịch',
    MISSING_PLATFORM: 'Chưa xác định nền tảng',
    MISSING_FOLLOWERS: 'Chưa có số liệu follower',
  };
  return reasons.map((r) => labels[r] || r).join(' · ');
};

const formatCompactCount = (n: number): string => {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
};

const platformLabelVi = (p?: string): string => {
  const low = (p || '').toLowerCase();
  if (low === 'tiktok') return 'TikTok';
  if (low === 'instagram') return 'Instagram';
  if (low === 'facebook') return 'Facebook';
  return p && ['tiktok', 'instagram', 'facebook'].includes(low) ? p.toUpperCase() : 'Khác';
};

export const formatMatchReasonText = (
  rawReason?: string,
  eligibilityReasons?: string[],
  campaignEligibility?: string,
  context?: {
    creatorFollowers?: string;
    creatorFollowersCount?: number;
    creatorPlatform?: string;
    campaign?: BrandCampaignItem | null;
  },
): string => {
  if (eligibilityReasons && eligibilityReasons.length > 0) {
    const camp = context?.campaign;
    const mapped = eligibilityReasons.map((code) => {
      if (code === 'OUTSIDE_FOLLOWER_RANGE' && camp && (camp.followerMin != null || camp.followerMax != null)) {
        const minStr = camp.followerMin != null ? formatCompactCount(camp.followerMin) : '0';
        const maxStr = camp.followerMax != null ? formatCompactCount(camp.followerMax) : '∞';
        const currentStr = context?.creatorFollowers && context.creatorFollowers !== 'Chưa có'
          ? context.creatorFollowers
          : (context?.creatorFollowersCount ? formatCompactCount(context.creatorFollowersCount) : '');
        return currentStr
          ? `Ngoài khoảng follower (${currentStr} so với ${minStr} – ${maxStr})`
          : `Ngoài khoảng follower (${minStr} – ${maxStr})`;
      }
      if (code === 'PLATFORM_MISMATCH' && camp?.channels?.length) {
        const expected = camp.channels.map(platformLabelVi).join('/');
        const actual = platformLabelVi(context?.creatorPlatform);
        return actual
          ? `Khác nền tảng (${actual} · chiến dịch cần ${expected})`
          : `Khác nền tảng (chiến dịch cần ${expected})`;
      }
      return formatEligibilityReasons([code]);
    });
    const joined = mapped.join(' · ');
    if (campaignEligibility === 'INSUFFICIENT_DATA') return `Thiếu dữ liệu: ${joined}`;
    return joined;
  }

  const translatedEligibility = formatEligibilityReasons(eligibilityReasons);
  if (campaignEligibility === 'OUTSIDE_REQUIREMENTS' && translatedEligibility) {
    return translatedEligibility;
  }
  if (campaignEligibility === 'INSUFFICIENT_DATA' && translatedEligibility) {
    return `Thiếu dữ liệu: ${translatedEligibility}`;
  }
  if (!rawReason) return translatedEligibility;

  const codeLabels: Record<string, string> = {
    OUTSIDE_FOLLOWER_RANGE: 'Ngoài khoảng follower yêu cầu',
    PLATFORM_MISMATCH: 'Khác nền tảng yêu cầu',
    EXCLUDED_BY_FEEDBACK: 'Thuộc danh sách loại trừ của chiến dịch',
    MISSING_PLATFORM: 'Chưa xác định nền tảng',
    MISSING_FOLLOWERS: 'Chưa có số liệu follower',
    LOCATION: 'Mở rộng khu vực',
    FOLLOWERS: 'Mở rộng tệp follower (±20%)',
    TOPIC: 'Mở rộng chủ đề liên quan',
  };
  let formatted = rawReason;
  for (const [code, label] of Object.entries(codeLabels)) {
    formatted = formatted.replace(new RegExp(`\\b${code}\\b`, 'g'), label);
  }
  return formatted;
};

// Display only the profile bio; missing evidence must not become generated prose.
export const getDisplayBio = (creator: { bio?: string; categories?: string[]; name?: string; platform?: string }): string => {
  const rawBio = (creator.bio || '').trim();
  return rawBio || 'Chưa có tiểu sử';
};

// Động cơ tính toán mức độ phù hợp AI (AI Compatibility Engine)
export const computeCreatorMatch = (
  creator: Creator,
  camp: BrandCampaignItem
): { matchRate: number; matchLevel: 'high' | 'medium' | 'low'; reason: string } => {
  // 1. Chuẩn hóa từ khóa chiến dịch
  const rawCampText = [
    camp.name || '',
    camp.tag || '',
    camp.target || '',
    camp.suggestedCategory || '',
  ].join(' ').toLowerCase();

  const cCats = (creator.categories || []).map((c) => c.toLowerCase());
  const primaryCat = cCats[0] || '';
  const cBio = (creator.bio || '').toLowerCase();
  const cName = (creator.name || '').toLowerCase();
  const creatorFullText = `${cCats.join(' ')} ${cBio} ${cName}`;

  // 2. Xác định Domain chính của Campaign
  const isCampTech = DOMAIN_CLUSTERS.TECH.some((kw) => rawCampText.includes(kw));
  const isCampBeauty = DOMAIN_CLUSTERS.BEAUTY.some((kw) => rawCampText.includes(kw));
  const isCampFood = DOMAIN_CLUSTERS.FOOD.some((kw) => rawCampText.includes(kw));
  const isCampFashion = DOMAIN_CLUSTERS.FASHION.some((kw) => rawCampText.includes(kw));
  const isCampFitness = DOMAIN_CLUSTERS.FITNESS.some((kw) => rawCampText.includes(kw));

  // 3. Xác định Domain cốt lõi của Creator (ưu tiên primary category)
  const isCreatorPrimaryTech = DOMAIN_CLUSTERS.TECH.some((kw) => primaryCat.includes(kw));
  const isCreatorPrimaryBeauty = DOMAIN_CLUSTERS.BEAUTY.some((kw) => primaryCat.includes(kw));
  const isCreatorPrimaryFood = DOMAIN_CLUSTERS.FOOD.some((kw) => primaryCat.includes(kw));
  const isCreatorPrimaryFashion = DOMAIN_CLUSTERS.FASHION.some((kw) => primaryCat.includes(kw));
  const isCreatorPrimaryFitness = DOMAIN_CLUSTERS.FITNESS.some((kw) => primaryCat.includes(kw));

  // Tín hiệu thứ cấp từ toàn bộ profile
  const isCreatorTech = DOMAIN_CLUSTERS.TECH.some((kw) => creatorFullText.includes(kw));
  const isCreatorBeauty = DOMAIN_CLUSTERS.BEAUTY.some((kw) => creatorFullText.includes(kw));
  const isCreatorFood = DOMAIN_CLUSTERS.FOOD.some((kw) => creatorFullText.includes(kw));
  const isCreatorFashion = DOMAIN_CLUSTERS.FASHION.some((kw) => creatorFullText.includes(kw));
  const isCreatorFitness = DOMAIN_CLUSTERS.FITNESS.some((kw) => creatorFullText.includes(kw));

  let categoryScore = 15;
  let isStrictMismatch = false;

  if (isCampTech) {
    if (isCreatorPrimaryTech) {
      categoryScore = 46; // Khớp chuẩn xác ngành cốt lõi
    } else if (isCreatorTech && !isCreatorPrimaryFood && !isCreatorPrimaryBeauty) {
      categoryScore = 32; // Ngành bổ trợ công nghệ / gia dụng
    } else if (isCreatorPrimaryFood || isCreatorPrimaryBeauty || isCreatorPrimaryFitness) {
      isStrictMismatch = true; // Lệch ngành nghiêm trọng
      categoryScore = 5;
    } else {
      categoryScore = 15;
    }
  } else if (isCampBeauty) {
    if (isCreatorPrimaryBeauty) {
      categoryScore = 46;
    } else if (isCreatorBeauty && !isCreatorPrimaryFood && !isCreatorPrimaryTech) {
      categoryScore = 32;
    } else if (isCreatorPrimaryTech || isCreatorPrimaryFood) {
      isStrictMismatch = true;
      categoryScore = 5;
    } else {
      categoryScore = 15;
    }
  } else if (isCampFood) {
    if (isCreatorPrimaryFood) {
      categoryScore = 46;
    } else if (isCreatorFood && !isCreatorPrimaryTech) {
      categoryScore = 32;
    } else if (isCreatorPrimaryTech) {
      isStrictMismatch = true;
      categoryScore = 5;
    } else {
      categoryScore = 15;
    }
  } else if (isCampFashion) {
    if (isCreatorPrimaryFashion) {
      categoryScore = 46;
    } else if (isCreatorFashion || isCreatorBeauty) {
      categoryScore = 30;
    } else if (isCreatorPrimaryFood || isCreatorPrimaryTech) {
      isStrictMismatch = true;
      categoryScore = 5;
    } else {
      categoryScore = 15;
    }
  } else {
    // Trường hợp chung: tính theo mức độ trùng lặp từ khóa
    const validWords = rawCampText
      .split(/[\s,./&+-]+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
    const matchedCount = validWords.filter((w) => creatorFullText.includes(w)).length;
    categoryScore = matchedCount >= 2 ? 42 : matchedCount === 1 ? 30 : 15;
  }

  // 4. Điểm chất lượng tương tác (Engagement Score): tính động theo mức độ tương tác thực tế
  const eng = creator.engagementValue || 0;
  let engagementScore = 8;
  if (eng >= 30.0) engagementScore = 26;
  else if (eng >= 15.0) engagementScore = 24;
  else if (eng >= 8.0) engagementScore = 21;
  else if (eng >= 4.0) engagementScore = 17;
  else if (eng >= 2.0) engagementScore = 13;

  // 5. Điểm quy mô người theo dõi & Kiểm tra tiêu chuẩn Follower của chiến dịch
  const followers = creator.followersCount || 0;
  if (camp.followerMin && followers < camp.followerMin) {
    return {
      matchRate: 35,
      matchLevel: 'low',
      reason: `Lượng follower (${creator.followers}) thấp hơn mức tối thiểu yêu cầu của chiến dịch (${camp.followerMin.toLocaleString('vi-VN')} followers).`,
    };
  }
  if (camp.followerMax && followers > camp.followerMax) {
    return {
      matchRate: 40,
      matchLevel: 'low',
      reason: `Lượng follower (${creator.followers}) vượt quá mức tối đa yêu cầu của chiến dịch (${camp.followerMax.toLocaleString('vi-VN')} followers).`,
    };
  }
  let followerScore = 10;
  if (followers >= 50000 && followers <= 300000) followerScore = 16;
  else if (followers > 300000 && followers <= 1000000) followerScore = 14;
  else if (followers > 1000000) followerScore = 12;

  const verifyScore = creator.isVerified ? 4 : 1;

  // 6. Seed băm phân hóa mượt mà cho từng Creator
  const seed = `${creator.id || creator.username}_${camp.id || camp.name}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 37 + seed.charCodeAt(i)) & 0x7fffffff;
  }
  const variance = (hash % 11) - 5; // Dao động mượt -5% đến +5%

  let finalScore = categoryScore + engagementScore + followerScore + verifyScore + variance;

  // Xử lý khi lệch ngành nghiêm trọng
  if (isStrictMismatch) {
    finalScore = Math.min(48, Math.max(28, 30 + (hash % 15)));
    const catStr = creator.categories.length > 0 ? creator.categories.slice(0, 2).join(', ') : 'Khác';
    return {
      matchRate: finalScore,
      matchLevel: 'low',
      reason: `Ngành hàng chính (${catStr}) không phù hợp với chiến dịch "${camp.name || 'Công nghệ'}". Đã lọc ra khỏi danh sách ưu tiên.`,
    };
  }

  finalScore = Math.min(97, Math.max(55, finalScore));
  const level: 'high' | 'medium' | 'low' =
    finalScore >= 80 ? 'high' : finalScore >= 65 ? 'medium' : 'low';

  let reason = '';
  if (finalScore >= 90) {
    reason = `Độ phù hợp xuất sắc (${finalScore}%). Đúng ngành hàng cốt lõi, tỷ lệ tương tác ${creator.engagementRate} vượt trội.`;
  } else if (finalScore >= 78) {
    reason = `Phù hợp tốt (${finalScore}%). Kênh có tệp khán giả phù hợp mở rộng và tương tác ổn định ${creator.engagementRate}.`;
  } else {
    reason = `Khả quan (${finalScore}%). Tương tác ${creator.engagementRate}, cần cân nhắc thêm độ phù hợp chi tiết trước khi gửi lời mời.`;
  }

  return { matchRate: finalScore, matchLevel: level, reason };
};

// Map Campaign response sang BrandCampaignItem
export const mapApiCampaignToItem = (c: CampaignResponse | any): BrandCampaignItem => {
  const tag = (c.niches && c.niches.length > 0)
    ? c.niches.join(', ')
    : (c.productService || 'Chiến dịch');
  const target = (c.targetAudiences && c.targetAudiences.length > 0)
    ? c.targetAudiences.join(', ')
    : `Mục tiêu: ${c.objective || 'Tiếp cận'}`;
  const suggestedCategory = (c.niches && c.niches.length > 0)
    ? c.niches[0]
    : c.productService;

  // Normalize category: ưu tiên niches[0], rồi đến productService, rồi tag
  const category = suggestedCategory || tag || undefined;

  return {
    id: c.id,
    imageUrl: c.imageUrl,
    status: c.status,
    productService: c.productService ?? null,
    createdAt: c.createdAt ?? null,
    updatedAt: c.updatedAt ?? null,
    startDate: c.startDate ?? null,
    channels: Array.isArray(c.platforms) ? c.platforms.map((platform: string) => platform.toLowerCase()) : [],
    targetCreatorCount: Number(c.targetCreatorCount || c.creatorQuantity) || 1,
    name: c.name,
    tag,
    target,
    suggestedCategory,
    category,
    budget: (c.totalBudget ?? c.budgetMax) != null ? `${((c.totalBudget ?? c.budgetMax)! / 1000000).toFixed(1)}M VND` : undefined,
    totalBudgetVnd: (c.totalBudget ?? c.budgetMax) != null ? Number(c.totalBudget ?? c.budgetMax) : undefined,
    followerMin: c.followerMin !== undefined && c.followerMin !== null ? Number(c.followerMin) : undefined,
    followerMax: c.followerMax !== undefined && c.followerMax !== null ? Number(c.followerMax) : undefined,
  };
};

// Global discovery client-side cache
let globalDiscoveryCache: DiscoveryCache | null = null;

export const loadCachedDiscovery = (): DiscoveryCache | null => {
  return null;
};

export const updateDiscoveryCache = (partial: Partial<DiscoveryCache>) => {
  if (!globalDiscoveryCache) {
    globalDiscoveryCache = {
      creators: [],
      campaigns: [],
      matchedCampaign: null,
      selectedCampaignId: null,
      categoriesList: [],
      lastUpdated: Date.now(),
    };
  }
  globalDiscoveryCache = { ...globalDiscoveryCache, ...partial, lastUpdated: Date.now() };
  try {
    if (partial.creators) {
      localStorage.setItem('IM_DISCOVERY_CREATORS', JSON.stringify(partial.creators));
    }
    if (partial.matchedCampaign !== undefined) {
      if (partial.matchedCampaign) {
        localStorage.setItem('IM_MATCHED_CAMPAIGN', JSON.stringify(partial.matchedCampaign));
      } else {
        localStorage.removeItem('IM_MATCHED_CAMPAIGN');
      }
    }
  } catch {}
};

