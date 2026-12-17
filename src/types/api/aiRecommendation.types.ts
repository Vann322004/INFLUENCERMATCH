// Types for AI Recommendation (Four-Memory) and Historical Runs based on OpenAPI Swagger spec

export type DisplayMode = 'BEST_MATCH' | 'BUDGET_READY_FIRST' | 'DIVERSIFIED_MATCH';
export type CandidateSource = 'SHORTLIST' | 'DISCOVERY';

export interface ScoreBreakdownDto {
  m1Score: number | null;            // M1: Historical Creator Reputation
  m2Score: number | null;            // M2: Public Performance Metrics
  m3Score: number | null;            // M3: Semantic Fit (PGVector Embedding & Content Relevance)
  m4Score: number | null;            // M4: Brand Taste/Affinity (Feedback Loop & Brand Prioritization)
  followerScore?: number | null;
  engagementScore?: number | null;
  semanticMatchScore?: number | null;
  nicheMatchScore?: number | null;
  finalScore?: number | null;        // Điểm tổng hợp theo thang 0–100
  m1Availability?: string | null;
  rScore?: number | null;
  m1EvidenceWarnings?: string[] | null;
  tScore?: number | null;
  kScore?: number | null;
  rAvailability?: 'AVAILABLE' | 'UNAVAILABLE' | null;
  tAvailability?: 'AVAILABLE' | 'UNAVAILABLE' | null;
  kAvailability?: 'AVAILABLE' | 'UNAVAILABLE' | 'NOT_APPLICABLE' | null;
  eligibleEvaluatedCollaborations?: number | null;
  distinctBrandCount?: number | null;
  maxBrandShare?: number | null;
  m4LearnedScore?: number | null;
  m4ExplicitScore?: number | null;
  m4EffectiveScore?: number | null;
  m4Source?: string | null;
  confidenceScore?: number | null;
  confidenceTier?: string | null;
}

export interface ReasoningCardDto {
  summary: string;            // Đoạn tóm tắt lý do
  reasons: string[];          // Danh sách gạch đầu dòng lý do
  explanationAvailable: boolean;
  evidenceWarnings?: string[]; // Cảnh báo dữ liệu (thiếu metric, provisional...)
  confidenceScore?: number | null;
  confidenceTier?: string | null;
}

export type PriceStatus =
  | 'CONFIRMED_WITHIN_BUDGET'
  | 'DECLARED_ESTIMATE'
  | 'PRICE_UNKNOWN'
  | 'ESTIMATED_OVER_BUDGET'
  | 'CONFIRMED_OVER_BUDGET';

export type FeeEstimateSource =
  | 'RATE_CARD'
  | 'HISTORICAL_MEDIAN'
  | 'MARKET_BENCHMARK'
  | 'QUOTE_REQUIRED';

export interface FeeEstimateDto {
  source: FeeEstimateSource;
  estimatedFeeVnd: number | null;
  minFeeVnd?: number | null;
  maxFeeVnd?: number | null;
  unitFeeVnd?: number | null;
  quantity?: number | null;
  deliverableSummary?: string | null;
  assumedSingleDeliverable?: boolean | null;
  benchmarkLevel?: 'SPECIFIC' | 'GENERAL' | null;
  pricingConfidence?: 'HIGH' | 'MEDIUM' | 'LOW' | null;
  basis?: string | null;
}

export interface CreatorRecommendationItemDto {
  creatorId: string;
  masterId?: string;
  platform: string;
  displayName: string;
  userName: string;
  avatarUrl?: string;
  followers: number | null;
  avgViews?: number | null;
  avgLikes?: number | null;
  engagementRate?: number | null;
  niche: string;
  category?: string;
  creatorType?: string;
  shortlistStatus?: 'SAVED' | 'READY_TO_CONTACT' | 'CONTACTED' | 'REMOVED';
  finalScore: number | null;
  scoreBreakdown?: ScoreBreakdownDto;
  reasoning?: ReasoningCardDto;
  priceStatus?: PriceStatus;
  feeEstimate?: FeeEstimateDto | null;
  isScoreReady?: boolean;
  isProvisional?: boolean;
  claimed?: boolean;
  inShortlist?: boolean;
  recommendationTier?: string | null;
}

export interface ExcludedCandidate {
  creatorId: string;
  masterId?: string | null;
  platform?: string;
  displayName?: string;
  userName?: string;
  avatarUrl?: string;
  exclusionType?: string;
  reasons?: string[];
  message?: string;
}

export interface RecommendationRunMetadata {
  evaluatedCreatorIds?: string[];
  evaluatedCount?: number;
  scoringAsOf?: string;
  historyCutoff?: string;
  evidencePolicyVersion?: string;
  historySelectionPolicyVersion?: string;
  m1PolicyVersion?: string;
  m1Weights?: number[];
  m4PolicyVersion?: string;
  m4HistorySelectionPolicyVersion?: string;
  m4HistoryWindowMonths?: number;
  m4HistoryCutoff?: string;
  m4ExcludedCampaignId?: string;
  m4ReviewEvidenceCount?: number;
  m4HistoryReadStatus?: 'AVAILABLE' | 'EMPTY' | 'READ_FAILED';
  effectiveWeights?: number[] | null;
  criticWeights?: number[] | null;
  businessWeights?: number[] | null;
  lambdaUsed?: number | null;
  weightingMode?: string;
  rankingMode?: string;
  mainPoolSize?: number;
  provisionalPoolSize?: number;
  excludedCount?: number;
}

export interface RecommendationResponseDto {
  recommendationRunId: string;
  campaignId: string;
  contextVersion: number;
  totalCandidates: number;
  recommendations: CreatorRecommendationItemDto[];
  provisionalRecommendations?: CreatorRecommendationItemDto[];
  excludedCandidates?: ExcludedCandidate[];
  runMetadata?: RecommendationRunMetadata | null;
}

export interface RecommendationRun {
  scoringSnapshot?: CreatorRecommendationItemDto[] | null;
  runMetadata?: RecommendationRunMetadata | null;
  excludedCandidates?: ExcludedCandidate[];
  id: string;
  campaignId?: string;
  brandProfileId?: string;
  contextVersion: number;
  candidateSource?: string;
  scoringPolicyVersion?: string;
  status: string;
  candidatesCount: number;
  queryBrief?: string;
  createdAt: string;
  campaign?: any;
  brandProfile?: any;
}

export type FeedbackAction = 'ACCEPT' | 'REJECT';

export interface RecommendationFeedbackRequest {
  creatorId: string;
  action: FeedbackAction;
  reasonCode?: string;
  reasonNote?: string;
}

export interface RecommendationFeedbackResponse {
  campaignId: string;
  creatorId: string;
  action: string;
  reasonCode?: string;
  previousContextVersion?: number;
  newContextVersion?: number;
  totalExcludedCount?: number;
  message?: string;
}

export interface CandidatePreflightItem {
  creatorId: string;
  creatorName?: string | null;
  platform?: string | null;
  status: 'ELIGIBLE' | 'PENDING_VERIFICATION' | 'INELIGIBLE' | string;
  reasons: string[];
}

export interface RecommendationPreflightDto {
  campaignId: string;
  totalCandidates: number;
  eligibleCount: number;
  pendingDataCount: number;
  ineligibleCount: number;
  items: CandidatePreflightItem[];
}
