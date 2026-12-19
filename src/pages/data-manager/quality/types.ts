export interface QualityItem {
  candidateId?: string;
  staging?: boolean;
  metricId: string;
  creatorType?: 'KOC' | 'KOL' | string;
  creatorId: string;
  platform: 'tiktok' | 'instagram' | 'youtube' | 'facebook' | string;
  userName: string;
  displayName: string;
  avatarUrl?: string;
  profileUrl: string;
  niche: string;
  contentSummary: string;
  dataConfidence?: number | null; // composite data-quality score, not completeness
  dataCompleteness?: DataCompleteness;
  followers?: number | null;
  bio?: string;
  collectedAt: string;
  qualityReviewedAt?: string | null;
  qualityReviewedBy?: string | null;
  auditImpact?: {
    discoveryEligible: boolean;
    visibilityReason: string;
    decision?: {
      action: string; reason: string; reviewedBy: string; reviewedAt: string;
      beforeType: string; beforeNiche: string; beforeEligible: boolean | null; afterEligible: boolean | null;
    } | null;
  };
}

export interface CompletenessField {
  key: string;
  label: string;
  present: boolean;
  detail: string;
}

export interface DataCompleteness {
  presentCount: number;
  totalCount: number;
  percent: number;
  fields: CompletenessField[];
}

export interface ConflictProfile {
  id: string;
  platform: 'tiktok' | 'instagram' | 'youtube' | 'facebook' | string;
  userName: string;
  displayName: string;
  avatarUrl: string;
  followers: number;
  engagementRate: number;
  niche: string;
  bioContact?: string;
  profileUrl: string;
  bioSummary: string;
}

export interface IdentityConflictItem {
  id: string;
  matchScore: number;
  conflictType: 'CROSS_PLATFORM_DUPLICATE' | 'SIMILAR_HANDLE_SAME_NICHE' | 'CONTACT_INFO_OVERLAP' | string;
  conflictLabel: string;
  detectedReason: string;
  evidenceTags: string[];
  profileA: ConflictProfile;
  profileB: ConflictProfile;
  status: 'PENDING' | 'MERGED' | 'RESOLVED_SEPARATE';
  detectedAt: string;
}

export interface QualityOverview {
  pendingCount: number;
  accuracyRate: number;
  standardizedTodayCount: number;
}

export const PLATFORM_COLOR_MAP: Record<string, string> = {
  tiktok: 'default',
  facebook: 'blue',
  instagram: 'magenta',
  youtube: 'red',
};

